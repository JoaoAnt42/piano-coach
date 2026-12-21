import { noiseGate } from './noise-gate.js';

const FFT_SIZE = 16384;
const FRAME_MS = 50;
const NOISE_SAMPLE_MS = 1000;

export class MutedMicrophoneError extends Error {
  constructor() {
    super('The microphone only delivers silence');
    this.name = 'MutedMicrophoneError';
  }
}

export async function createMicSource({ listen, onFrame }) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const releaseStream = () => stream.getTracks().forEach((track) => track.stop());

  let context;
  let analyser;
  try {
    context = new AudioContext();
    await context.resume();
    analyser = new AnalyserNode(context, { fftSize: FFT_SIZE, smoothingTimeConstant: 0 });
    context.createMediaStreamSource(stream).connect(analyser);
  } catch (error) {
    releaseStream();
    await context?.close().catch(() => {});
    throw error;
  }

  const spectrum = new Float32Array(analyser.frequencyBinCount);
  const wave = new Float32Array(2048);
  const startedAt = performance.now();
  const noise = [];
  let gate = null;
  let timer = null;

  const stop = () => {
    clearInterval(timer);
    releaseStream();
    return context.close();
  };

  return new Promise((resolve, reject) => {
    timer = setInterval(() => {
      analyser.getFloatTimeDomainData(wave);
      const level = Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length);
      const now = performance.now();

      if (gate === null) {
        noise.push(level);
        if (now - startedAt < NOISE_SAMPLE_MS) return;
        gate = noiseGate(noise);
        if (gate === null) {
          reject(new MutedMicrophoneError());
          stop().catch(() => {});
          return;
        }
        resolve({ stop });
        return;
      }

      analyser.getFloatFrequencyData(spectrum);
      const heard = level < gate ? null : (listen(spectrum, context.sampleRate, FFT_SIZE)?.name ?? null);
      onFrame({ now, level, gate, heard });
    }, FRAME_MS);
  });
}
