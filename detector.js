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

export function chromaFromSpectrum(db, sampleRate, fftSize) {
  const hzPerBin = sampleRate / fftSize;
  const first = Math.ceil(LOWEST_HZ / hzPerBin);
  const last = Math.floor(HIGHEST_HZ / hzPerBin);
  let loudest = -Infinity;
  for (let i = first; i <= last; i++) loudest = Math.max(loudest, db[i]);

  const chroma = new Array(12).fill(0);
  if (!Number.isFinite(loudest)) return chroma;

  for (let i = first; i <= last; i++) {
    const [left, mid, right] = [db[i - 1], db[i], db[i + 1]];
    if (mid < loudest - PEAK_RANGE_DB || mid <= left || mid < right) continue;
    const offset = (0.5 * (left - right)) / (left - 2 * mid + right);
    const midi = 69 + 12 * Math.log2(((i + offset) * hzPerBin) / 440);
    const nearest = Math.round(midi);
    if (Math.abs(midi - nearest) > 0.4) continue;
    chroma[((nearest % 12) + 12) % 12] += 10 ** (mid / 40);
  }
  return normalise(chroma);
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

export function matchNote() {
  return null;
}
