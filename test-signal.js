export const FFT_SIZE = 16384;

export function spectrumDb(signal) {
  const n = FFT_SIZE;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    re[i] = signal[i] * (0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a));
  }
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos((2 * Math.PI * k) / size);
      const wi = -Math.sin((2 * Math.PI * k) / size);
      for (let i = k; i < n; i += size) {
        const xr = re[i + half] * wr - im[i + half] * wi;
        const xi = re[i + half] * wi + im[i + half] * wr;
        re[i + half] = re[i] - xr;
        im[i + half] = im[i] - xi;
        re[i] += xr;
        im[i] += xi;
      }
    }
  }
  return Float32Array.from({ length: n / 2 }, (_, i) => 20 * Math.log10(Math.hypot(re[i], im[i]) / n));
}

export function tones(midiNotes, sampleRate = 48000, harmonics = 8) {
  const out = new Float32Array(FFT_SIZE);
  for (const midi of midiNotes) {
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    for (let h = 1; h <= harmonics; h++) {
      const w = (2 * Math.PI * f0 * h) / sampleRate;
      for (let i = 0; i < FFT_SIZE; i++) out[i] += (0.1 / h ** 1.3) * Math.sin(w * i + h * midi);
    }
  }
  return out;
}

export const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const rumble = (random, length) => {
  let value = 0;
  return Float32Array.from({ length }, () => (value = value * 0.995 + (random() - 0.5) * 0.002));
};

export const noise = (random) => Float32Array.from({ length: FFT_SIZE }, () => (random() - 0.5) * 0.2);

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (midi) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
