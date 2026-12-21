import test from 'node:test';
import assert from 'node:assert/strict';
import { createAttackDetector } from './attack.js';
import { FFT_SIZE, rumble, seeded, tones } from './test-signal.js';

const RATE = 48000;
const FRAME = 2048;
const STEP = 2400;
const CYCLES = 300;
const KEY = 69 + 12 * Math.log2((CYCLES * RATE) / FFT_SIZE / 440);
const QUIET = 0.05;
const ROOM = 1;

const frames = (signal) => {
  const found = [];
  for (let end = FRAME; end <= signal.length; end += STEP) found.push(signal.subarray(end - FRAME, end));
  return found;
};

const level = (wave) => Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length);

const ringing = (seconds, pressedAt = []) => {
  const key = tones([KEY]);
  const room = rumble(seeded(11), RATE * seconds);
  return Float32Array.from(room, (noise, i) => {
    let sound = 0;
    for (const start of [0, ...pressedAt]) {
      if (i >= start) sound += key[(i - start) % FFT_SIZE] * Math.exp(-(i - start) / (RATE * 3));
    }
    return sound * QUIET + noise * ROOM;
  });
};

test('a key held and slowly fading is never an attack, though the volume jumps around', () => {
  const waves = frames(ringing(4));
  const heard = createAttackDetector();
  const levels = waves.map(level);
  assert.ok(levels.some((now, i) => i > 0 && now > 1.15 * levels[i - 1]));
  assert.deepEqual(waves.map(heard).filter(Boolean), []);
});

test('pressing the ringing key again is an attack', () => {
  const pressedAt = 3 * FFT_SIZE;
  const heard = createAttackDetector();
  const attacks = frames(ringing(3, [pressedAt])).map((wave, i) => ({ attack: heard(wave), end: FRAME + i * STEP }));
  const before = attacks.filter(({ end }) => end <= pressedAt);
  const after = attacks.filter(({ end }) => end > pressedAt).slice(0, 2);
  assert.deepEqual(before.filter(({ attack }) => attack), []);
  assert.ok(after.some(({ attack }) => attack));
});

test('the first two frames are never an attack', () => {
  const key = tones([KEY]).subarray(0, FRAME);
  const loudening = [1, 4, 16].map((gain) => key.map((x) => x * gain * QUIET));
  const heard = createAttackDetector();
  assert.deepEqual(loudening.map(heard), [false, false, true]);
});

const attackAt = (...gains) => {
  const key = tones([KEY]).subarray(0, FRAME);
  return gains.map((gain) => key.map((x) => x * gain * QUIET)).map(createAttackDetector()).at(-1);
};

test('a rise just above the threshold is an attack and one just below is not', () => {
  assert.equal(attackAt(1, 1, 1.18), true);
  assert.equal(attackAt(1, 1, 1.12), false);
});

test('a rise counts against the lower of the last two frames, whichever it is', () => {
  assert.equal(attackAt(1, 1.1, 1.2), true);
  assert.equal(attackAt(2, 1, 1.2), true);
});
