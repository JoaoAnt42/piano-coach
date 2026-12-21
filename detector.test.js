import test from 'node:test';
import assert from 'node:assert/strict';
import { chromaFromSpectrum, matchChord, matchNote, matchPair } from './detector.js';
import { FFT_SIZE, noise, noteName, seeded, spectrumDb, tones } from './test-signal.js';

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

const heardNote = (signal) => matchNote(spectrumDb(signal), 48000, FFT_SIZE);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const isBlack = (midi) => noteName(midi).includes('#');
const E2 = 40;
const A5 = 81;

test('hears each white key from E2 to A5 with its letter and octave', () => {
  for (const midi of range(E2, A5).filter((m) => !isBlack(m))) {
    const note = heardNote(tones([midi]));
    assert.deepEqual([note?.name, note?.midi], [noteName(midi), midi], noteName(midi));
  }
});

test('hears each black key from E2 to A5 as a black key', () => {
  for (const midi of range(E2, A5).filter(isBlack)) {
    const note = heardNote(tones([midi]));
    assert.deepEqual([note?.name, note?.midi], [noteName(midi), midi], noteName(midi));
  }
});

test('hears no note in silence', () =>
  assert.equal(matchNote(new Float32Array(8192).fill(-Infinity), 48000, FFT_SIZE), null));

test('hears no note in noise', () => {
  for (const seed of [1, 2, 3]) assert.equal(heardNote(noise(seeded(seed))), null, `seed ${seed}`);
});

test('hears the right octave of a dull note with only two harmonics', () => {
  for (const midi of range(E2, A5).filter((m) => !isBlack(m) && m >= 55)) {
    assert.equal(heardNote(tones([midi], 48000, 2))?.name, noteName(midi));
  }
});

const heardPair = (notes) => matchPair(spectrumDb(tones(notes)), 48000, FFT_SIZE)?.name ?? null;
const whiteKeys = (from, to) => range(from, to).filter((m) => !isBlack(m));

test('AC1 hears every askable pair as its two keys, low first', () => {
  const pairs = whiteKeys(48, 59).flatMap((low) => whiteKeys(60, 71).map((high) => [low, high]));
  const askable = pairs.filter(([low, high]) => ![12, 19].includes(high - low));
  assert.equal(askable.length, 39);
  for (const [low, high] of askable) assert.equal(heardPair([low, high]), `${noteName(low)}+${noteName(high)}`);
});

test('AC7 hears a single key as that key alone', () => {
  for (const midi of [48, 52, 59, 60, 67, 71]) assert.equal(heardPair([midi]), noteName(midi));
});

test('AC9 names two keys on the same side of middle C as those two keys', () => {
  assert.equal(heardPair([60, 62]), 'C4+D4');
  assert.equal(heardPair([48, 52]), 'C3+E3');
});

test('names only the lower key when the higher one is among its overtones', () => {
  assert.equal(heardPair([48, 60]), 'C3');
  assert.equal(heardPair([48, 67]), 'C3');
});

test('AC8 hears no pair in noise', () => {
  for (const seed of [1, 2, 3]) {
    assert.equal(matchPair(spectrumDb(noise(seeded(seed))), 48000, FFT_SIZE), null, `seed ${seed}`);
  }
});

test('does not count a key that is barely brushed', () => {
  const heardOver = (loud, faint) => {
    const brushed = tones([faint]);
    return matchPair(spectrumDb(tones([loud]).map((x, i) => x + brushed[i] * 0.1)), 48000, FFT_SIZE)?.name;
  };
  assert.equal(heardOver(57, 60), 'A3');
  assert.equal(heardOver(59, 69), 'B3');
});
