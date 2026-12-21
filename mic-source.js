import { createAttackDetector } from './attack.js';
import { noiseFloor } from './noise-floor.js';

const FFT_SIZE = 16384;
const RECENT_SAMPLES = 2048;
const FRAME_MS = 50;
const NOISE_SAMPLE_MS = 1000;
const SILENT_START_MS = 1500;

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
  const wave = new Float32Array(FFT_SIZE);
  const detectAttack = createAttackDetector();
  const openedAt = performance.now();
  let startedAt = openedAt;
  const windowMs = (FFT_SIZE / context.sampleRate) * 1000;
  const noise = [];
  let floor = null;
  let timer = null;

  const stop = () => {
    clearInterval(timer);
    releaseStream();
    return context.close();
  };

  return new Promise((resolve, reject) => {
    timer = setInterval(() => {
      const now = performance.now();
      analyser.getFloatFrequencyData(spectrum);

      if (floor === null) {
        const silent = spectrum.every((level) => level === -Infinity);
        if (silent && now - openedAt < SILENT_START_MS) startedAt = now;
        if (now - startedAt < windowMs) return;
        noise.push(spectrum.slice());
        if (now - startedAt < windowMs + NOISE_SAMPLE_MS) return;
        floor = noiseFloor(noise);
        if (floor === null) {
          reject(new MutedMicrophoneError());
          stop().catch(() => {});
          return;
        }
        resolve({ stop });
        return;
      }

      analyser.getFloatTimeDomainData(wave);
      const recent = wave.subarray(FFT_SIZE - RECENT_SAMPLES);
      const level = Math.sqrt(recent.reduce((sum, x) => sum + x * x, 0) / recent.length);
      const attack = detectAttack(recent);
      const heard = listen(spectrum, context.sampleRate, FFT_SIZE, floor)?.name ?? null;
      onFrame({ now, level, heard, attack });
    }, FRAME_MS);
  });
}
