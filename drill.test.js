import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrill, summarise } from './drill.js';

const hold = (drill, name, from, frames) => {
  const events = [];
  for (let i = 0; i < frames; i++) events.push(drill.hear(name, from + i * 50));
  return events.filter(Boolean);
};
const newDrill = () => createDrill({ chords: ['C', 'G'], random: () => 0 });

test('advances once the asked chord is held', () => {
  const drill = newDrill();
  assert.equal(hold(drill, 'C', 0, 2).length, 0);
  assert.equal(hold(drill, 'C', 100, 1)[0].type, 'hit');
  assert.equal(drill.target, 'G');
});

test('times a change from one accepted chord to the next', () => {
  const drill = newDrill();
  hold(drill, 'C', 0, 3);
  const [hit] = hold(drill, 'G', 2000, 3);
  assert.deepEqual([hit.from, hit.to, hit.ms], ['C', 'G', 2000]);
});

test('does not time the first chord or the one after a skip', () => {
  const drill = newDrill();
  assert.equal(hold(drill, 'C', 0, 3)[0].ms, null);
  drill.skip('Em');
  assert.equal(hold(drill, 'C', 5000, 3)[0].ms, null);
});

test('ignores the previous chord still ringing', () => {
  const drill = newDrill();
  assert.equal(hold(drill, 'C', 0, 30).length, 1);
});

test('records a held wrong chord once', () => {
  const drill = newDrill();
  assert.deepEqual(hold(drill, 'Em', 0, 30), [{ type: 'misheard', target: 'C', heard: 'Em' }]);
});

test('never asks for the same chord twice in a row', () => {
  const drill = createDrill({ chords: ['C', 'G', 'Am', 'F'] });
  for (let i = 0; i < 200; i++) {
    const asked = drill.target;
    drill.skip(null);
    assert.notEqual(drill.target, asked);
  }
});

test('lists the slowest change first', () => {
  const hit = (from, to, ms) => ({ type: 'hit', from, to, ms });
  const { changes } = summarise([hit('C', 'G', 1000), hit('G', 'F', 3000), hit('C', 'G', 2000)]);
  assert.deepEqual(changes, [
    { change: 'G → F', count: 1, averageMs: 3000 },
    { change: 'C → G', count: 2, averageMs: 1500 },
  ]);
});
