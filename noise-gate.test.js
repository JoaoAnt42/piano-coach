import test from 'node:test';
import assert from 'node:assert/strict';
import { noiseGate } from './noise-gate.js';

test('counts the microphone as muted when every level is exactly zero', () =>
  assert.equal(noiseGate(new Array(21).fill(0)), null));

test('is not muted when some levels are above zero', () =>
  assert.equal(noiseGate([0, 0, 0.001]), 0.0005));

test('gates at three times the median level', () =>
  assert.equal(noiseGate([0.003, 0.001, 0.002, 0.004, 0.0015]), 0.006));

test('never gates below 0.0005', () => assert.equal(noiseGate([0.0001, 0.0002, 0.0001]), 0.0005));
