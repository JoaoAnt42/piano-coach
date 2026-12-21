import { chromaFromSpectrum, matchChord } from './detector.js';

const FFT_SIZE = 16384;
const FRAME_MS = 50;
const NOISE_SAMPLE_MS = 1000;
const NOISE_MARGIN = 3;
const MIN_LEVEL = 0.0005;

export async function createMicSource({ onFrame, onReady }) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const context = new AudioContext();
  await context.resume();
  const analyser = new AnalyserNode(context, { fftSize: FFT_SIZE, smoothingTimeConstant: 0 });
  context.createMediaStreamSource(stream).connect(analyser);

  const spectrum = new Float32Array(analyser.frequencyBinCount);
  const wave = new Float32Array(2048);
  const startedAt = performance.now();
  const noise = [];
  let gate = null;

  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(wave);
    const level = Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length);
    const now = performance.now();

    if (gate === null) {
      noise.push(level);
      if (now - startedAt < NOISE_SAMPLE_MS) return;
      const median = noise.sort((a, b) => a - b)[Math.floor(noise.length / 2)];
      gate = Math.max(median * NOISE_MARGIN, MIN_LEVEL);
      onReady({ gate, sampleRate: context.sampleRate });
      return;
    }

    analyser.getFloatFrequencyData(spectrum);
    const chord =
      level < gate ? null : matchChord(chromaFromSpectrum(spectrum, context.sampleRate, FFT_SIZE));
    onFrame({ now, level, gate, chord });
  }, FRAME_MS);

  return {
    stop() {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      return context.close();
    },
  };
}
