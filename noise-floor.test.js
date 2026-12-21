import test from 'node:test';
import assert from 'node:assert/strict';
import { chromaFromSpectrum, matchChord, matchNote } from './detector.js';
import { noiseFloor } from './noise-floor.js';
import { FFT_SIZE, noteName, rumble, seeded, spectrumDb, tones } from './test-signal.js';

const RATE = 48000;
const STEP = 2400;
const QUIET = 0.05;
const RIGHT_HAND = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84];

const spectra = (signal) => {
  const found = [];
  for (let i = 0; i + FFT_SIZE <= signal.length; i += STEP) found.push(spectrumDb(signal.subarray(i, i + FFT_SIZE)));
  return found;
};

const room = () => {
  const signal = rumble(seeded(4), RATE * 3);
  return { floor: noiseFloor(spectra(signal.subarray(0, RATE))), later: signal.subarray(RATE) };
};

const over = (signal, notes) => tones(notes).map((x, i) => x * QUIET + signal[i]);

test('counts the microphone as muted when it only delivers silence', () => {
  assert.equal(noiseFloor(spectra(new Float32Array(RATE))), null);
});

test('is not muted when only the first readings are silent', () => {
  const signal = rumble(seeded(4), RATE);
  signal.fill(0, 0, FFT_SIZE);
  assert.notEqual(noiseFloor(spectra(signal)), null);
});

test('hears quiet right-hand keys over a rumbling room', () => {
  const { floor, later } = room();
  for (const midi of RIGHT_HAND) {
    const heard = matchNote(spectrumDb(over(later, [midi])), RATE, FFT_SIZE, floor);
    assert.equal(heard?.name, noteName(midi));
  }
});

test('hears a quiet chord over a rumbling room', () => {
  const { floor, later } = room();
  const chroma = chromaFromSpectrum(spectrumDb(over(later, [60, 64, 67])), RATE, FFT_SIZE, floor);
  assert.equal(matchChord(chroma)?.name, 'C');
});

test('hears nothing in the room itself', () => {
  const { floor, later } = room();
  for (const db of spectra(later)) {
    assert.equal(matchNote(db, RATE, FFT_SIZE, floor), null);
    assert.equal(matchChord(chromaFromSpectrum(db, RATE, FFT_SIZE, floor)), null);
  }
});
