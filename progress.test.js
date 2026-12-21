import test from 'node:test';
import assert from 'node:assert/strict';
import { keyWeights, parseProgress } from './progress.js';

const entry = (asked, averageMs, wrongShare = 0) => ({ asked, averageMs, wrongShare });

const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} vs ${expected}`);

test('AC10 accepts a list of entries, an empty one included', () => {
  const body = [entry('E', 1200, 0.25), entry('G', 900)];
  assert.deepEqual(parseProgress(body), body);
  assert.deepEqual(parseProgress([]), []);
});

test('AC10 gives null for anything malformed', () => {
  const malformed = [
    undefined,
    null,
    'text',
    42,
    {},
    { error: 'database failed' },
    { asked: 'E', averageMs: 1000, wrongShare: 0 },
    [null],
    ['E'],
    [{ averageMs: 1000, wrongShare: 0 }],
    [{ asked: 'E', wrongShare: 0 }],
    [{ asked: 'E', averageMs: 1000 }],
    [{ asked: 5, averageMs: 1000, wrongShare: 0 }],
    [{ asked: 'E', averageMs: '1000', wrongShare: 0 }],
    [{ asked: 'E', averageMs: 1000, wrongShare: '0' }],
    [{ asked: 'E', averageMs: null, wrongShare: 0 }],
    [entry('E', 1000), { error: 'x' }],
  ];
  for (const body of malformed) assert.equal(parseProgress(body), null, JSON.stringify(body));
});

test('AC4 weighs each key by its time against the median, held between 0.5 and 3', () => {
  const weights = keyWeights([entry('A', 1000), entry('B', 2000), entry('C', 3000), entry('D', 100000)]);
  assert.ok(weights instanceof Map);
  assert.deepEqual([...weights.keys()].sort(), ['A', 'B', 'C', 'D']);
  close(weights.get('A'), 0.5, 'A held at the floor');
  close(weights.get('B'), 2000 / 2500, 'B');
  close(weights.get('C'), 3000 / 2500, 'C');
  close(weights.get('D'), 3, 'D held at the ceiling');
});

test('AC4 takes the median of an odd count from the middle key', () => {
  const weights = keyWeights([entry('A', 1000), entry('B', 2000), entry('C', 4000)]);
  close(weights.get('A'), 0.5, 'A');
  close(weights.get('B'), 1, 'B');
  close(weights.get('C'), 2, 'C');
});

test('AC4 raises the weight of a key that is often wrong first', () => {
  const weights = keyWeights([entry('A', 2000), entry('B', 2000, 0.5), entry('C', 2000, 1), entry('D', 1000, 1)]);
  close(weights.get('A'), 1, 'A');
  close(weights.get('B'), 1.5, 'B');
  close(weights.get('C'), 2, 'C');
  close(weights.get('D'), 1, 'D');
});

test('AC4 holds a slow and often wrong key at 3', () => {
  const weights = keyWeights([entry('A', 1000), entry('B', 1000), entry('C', 9000, 1)]);
  close(weights.get('C'), 3, 'C');
});

test('AC10 gives no weights for a history that could not be read or is empty', () => {
  assert.equal(keyWeights(null).size, 0);
  assert.equal(keyWeights([]).size, 0);
});

test('AC4 gives every key the same weight when the typical time is zero', () => {
  const entry = (asked) => ({ asked, averageMs: 0, wrongShare: 0 });
  assert.deepEqual([...keyWeights([entry('A'), entry('B')]).values()], [1, 1]);
});
