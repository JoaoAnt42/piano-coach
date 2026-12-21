import test from 'node:test';
import assert from 'node:assert/strict';
import { createMicSource } from './mic-source.js';

const RATE = 48000;
const NEWEST = 2048;
const FRAME_MS = 50;

const fakeMicrophone = (t, waveAt) => {
  let now = 0;
  const replace = (name, value) => {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  };
  replace('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } });
  replace('AudioContext', class {
    sampleRate = RATE;
    async resume() {}
    async close() {}
    createMediaStreamSource() {
      return { connect() {} };
    }
  });
  replace('AnalyserNode', class {
    constructor(_, { fftSize }) {
      this.fftSize = fftSize;
      this.frequencyBinCount = fftSize / 2;
    }
    getFloatFrequencyData(spectrum) {
      spectrum.fill(-90);
    }
    getFloatTimeDomainData(target) {
      target.set(waveAt(this.fftSize).subarray(0, target.length));
    }
  });
  t.mock.timers.enable({ apis: ['setInterval'] });
  t.mock.method(performance, 'now', () => now);
  return () => {
    now += FRAME_MS;
    t.mock.timers.tick(FRAME_MS);
  };
};

test('the volume and the attack come from the newest sound, not from the oldest in the window', async (t) => {
  let loudness = 0.01;
  const tick = fakeMicrophone(t, (size) =>
    Float32Array.from({ length: size }, (_, i) => (i % 2 ? 1 : -1) * (i < size - NEWEST ? 0.5 : loudness)),
  );
  const frames = [];
  const opening = createMicSource({ listen: () => null, onFrame: (frame) => frames.push(frame) });
  await new Promise(setImmediate);
  for (let i = 0; i < 40; i++) tick();
  const source = await opening;
  frames.length = 0;
  tick();
  loudness = 0.1;
  tick();
  assert.deepEqual(frames.map(({ attack }) => attack), [false, true]);
  assert.deepEqual(frames.map(({ level }) => Number(level.toFixed(3))), [0.01, 0.1]);
  await source.stop();
});
