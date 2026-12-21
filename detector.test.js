import test from 'node:test';
import assert from 'node:assert/strict';
import { chromaFromSpectrum, matchChord } from './detector.js';
import { FFT_SIZE, spectrumDb, tones } from './test-signal.js';

const hear = (notes) =>
  matchChord(chromaFromSpectrum(spectrumDb(tones(notes)), 48000, FFT_SIZE))?.name ?? null;

const PLAYED = {
  C: [60, 64, 67],
  G: [55, 59, 62],
  Am: [57, 60, 64],
  F: [53, 57, 60],
};

for (const [name, notes] of Object.entries(PLAYED)) {
  test(`hears ${name} in root position`, () => assert.equal(hear(notes), name));
  test(`hears ${name} with the root in the left hand`, () =>
    assert.equal(hear([notes[0] - 12, ...notes]), name));
}

test('does not take a single note for a chord', () => assert.equal(hear([60]), null));
test('does not take two notes of C for the chord', () => assert.equal(hear([60, 67]), null));
test('hears nothing in silence', () =>
  assert.equal(matchChord(chromaFromSpectrum(new Float32Array(8192).fill(-Infinity), 48000, FFT_SIZE)), null));
