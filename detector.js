const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const HARMONIC_WEIGHTS = [1, 0.8, 0.6, 0.5, 0.35, 0.3];
const LOWEST_HZ = 80;
const HIGHEST_HZ = 1400;
const PEAK_RANGE_DB = 45;
const MIN_SCORE = 0.85;
const MIN_TONE_SHARE = 0.35;

const normalise = (v) => {
  const length = Math.hypot(...v);
  return length ? v.map((x) => x / length) : v;
};

const harmonicPitch = (root, harmonic) => (root + Math.round(12 * Math.log2(harmonic))) % 12;

const triad = (root, third) => [root, (root + third) % 12, (root + 7) % 12];

const template = (tones) => {
  const chroma = new Array(12).fill(0);
  for (const tone of tones) {
    HARMONIC_WEIGHTS.forEach((weight, i) => {
      chroma[harmonicPitch(tone, i + 1)] += weight;
    });
  }
  return normalise(chroma);
};

const CHORDS = PITCHES.flatMap((name, root) => [
  { name, tones: triad(root, 4) },
  { name: `${name}m`, tones: triad(root, 3) },
]).map((chord) => ({ ...chord, template: template(chord.tones) }));

const NOTE_LOWEST_HZ = 60;
const NOTE_HIGHEST_HZ = 3000;
const NOTE_RANGE_DB = 30;
const LOWEST_NOTE = 36;
const HIGHEST_NOTE = 88;
const NOTE_HARMONICS = 10;
const CHECKED_HARMONICS = 3;
const MIN_MATCHED_HARMONICS = 2;
const MISSING_HARMONIC_PENALTY = 0.1;
const HARMONIC_TOLERANCE = 0.45;
const MIN_NOTE_SCORE = 0.5;
const FUNDAMENTAL_OPTIONAL_BELOW = 55;
const SCORE_TIE = 1e-9;
const SECOND_KEY_COST = 0.09;
const HIDDEN_KEY_COST = 0.2;
const CLEAR_OVERTONE = 0.75;

const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);

export function spectralPeaks(db, sampleRate, fftSize, { lowHz, highHz, rangeDb, floor }) {
  const hzPerBin = sampleRate / fftSize;
  const first = Math.ceil(lowHz / hzPerBin);
  const last = Math.floor(highHz / hzPerBin);
  const found = [];
  for (let i = first; i <= last; i++) {
    const [left, mid, right] = [db[i - 1], db[i], db[i + 1]];
    if (mid <= left || mid < right || (floor && mid < floor[i])) continue;
    const offset = (0.5 * (left - right)) / (left - 2 * mid + right);
    found.push({ midi: midiOf((i + offset) * hzPerBin), level: mid });
  }
  const loudest = found.reduce((max, { level }) => Math.max(max, level), -Infinity);
  return found
    .filter(({ level }) => level >= loudest - rangeDb)
    .map(({ midi, level }) => ({ midi, amplitude: 10 ** ((level - loudest) / 40) }));
}

export function chromaFromSpectrum(db, sampleRate, fftSize, floor) {
  const peaks = spectralPeaks(db, sampleRate, fftSize, {
    lowHz: LOWEST_HZ,
    highHz: HIGHEST_HZ,
    rangeDb: PEAK_RANGE_DB,
    floor,
  });
  const chroma = new Array(12).fill(0);
  for (const { midi, amplitude } of peaks) {
    const nearest = Math.round(midi);
    if (Math.abs(midi - nearest) > 0.4) continue;
    chroma[((nearest % 12) + 12) % 12] += amplitude;
  }
  return normalise(chroma);
}

const loudestNear = (peaks, midi) =>
  peaks.reduce(
    (best, peak) =>
      Math.abs(peak.midi - midi) <= HARMONIC_TOLERANCE && (!best || peak.amplitude > best.amplitude)
        ? peak
        : best,
    null,
  );

const harmonicsOf = (peaks, root) => {
  const matched = [];
  let penalty = 0;
  for (let harmonic = 1; harmonic <= NOTE_HARMONICS; harmonic++) {
    const peak = loudestNear(peaks, root + 12 * Math.log2(harmonic));
    if (peak) matched.push(peak);
    else if (harmonic <= CHECKED_HARMONICS && !(harmonic === 1 && root < FUNDAMENTAL_OPTIONAL_BELOW))
      penalty += MISSING_HARMONIC_PENALTY;
  }
  return { matched, penalty };
};

const loudness = (peaks) => [...peaks].reduce((sum, peak) => sum + peak.amplitude, 0);

const noteScore = (peaks, total, root) => {
  const { matched, penalty } = harmonicsOf(peaks, root);
  return matched.length >= MIN_MATCHED_HARMONICS ? loudness(matched) / total - penalty : 0;
};

const isOvertoneOf = (low, high) =>
  Array.from({ length: NOTE_HARMONICS - 1 }, (_, i) => low + 12 * Math.log2(i + 2)).some(
    (overtone) => Math.abs(overtone - high) <= HARMONIC_TOLERANCE,
  );

export const noteName = (midi) => `${PITCHES[midi % 12]}${Math.floor(midi / 12) - 1}`;

const notePeaks = (db, sampleRate, fftSize, floor) =>
  spectralPeaks(db, sampleRate, fftSize, {
    lowHz: NOTE_LOWEST_HZ,
    highHz: NOTE_HIGHEST_HZ,
    rangeDb: NOTE_RANGE_DB,
    floor,
  });

const bestNote = (peaks, total) => {
  let best = null;
  for (let midi = LOWEST_NOTE; midi <= HIGHEST_NOTE; midi++) {
    const score = noteScore(peaks, total, midi);
    if (!best || score > best.score - SCORE_TIE) best = { name: noteName(midi), midi, score };
  }
  return best;
};

export function matchNote(db, sampleRate, fftSize, floor) {
  const peaks = notePeaks(db, sampleRate, fftSize, floor);
  if (!peaks.length) return null;
  const best = bestNote(peaks, loudness(peaks));
  return best.score >= MIN_NOTE_SCORE ? best : null;
}

export function matchPair(db, sampleRate, fftSize, floor) {
  const peaks = notePeaks(db, sampleRate, fftSize, floor);
  if (!peaks.length) return null;
  const total = loudness(peaks);
  let best = bestNote(peaks, total);
  const keys = [];
  for (let midi = LOWEST_NOTE; midi <= HIGHEST_NOTE; midi++) {
    const key = { midi, ...harmonicsOf(peaks, midi) };
    if (key.matched.length >= MIN_MATCHED_HARMONICS) keys.push(key);
  }
  for (const low of keys) {
    for (const high of keys) {
      if (high.midi <= low.midi) continue;
      const hidden = isOvertoneOf(low.midi, high.midi) && !(loudestNear(peaks, high.midi)?.amplitude >= CLEAR_OVERTONE);
      const explained = loudness(new Set([...low.matched, ...high.matched])) / total;
      const score = explained - low.penalty - high.penalty - SECOND_KEY_COST - (hidden ? HIDDEN_KEY_COST : 0);
      if (score > best.score - SCORE_TIE) best = { name: `${noteName(low.midi)}+${noteName(high.midi)}`, score };
    }
  }
  return best.score >= MIN_NOTE_SCORE ? { name: best.name } : null;
}

export function matchChord(chroma) {
  const peak = Math.max(...chroma);
  if (!peak) return null;
  let best = null;
  for (const chord of CHORDS) {
    const score = chord.template.reduce((sum, w, i) => sum + w * chroma[i], 0);
    if (!best || score > best.score) best = { name: chord.name, tones: chord.tones, score };
  }
  const complete = best.tones.every((tone) => chroma[tone] >= peak * MIN_TONE_SHARE);
  return complete && best.score >= MIN_SCORE ? { name: best.name, score: best.score } : null;
}

