import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrill, summarise } from './drill.js';
import { LEVELS } from './levels.js';
import { noteName, seeded } from './test-signal.js';

const hold = (drill, name, from, frames) => {
  const events = [];
  for (let i = 0; i < frames; i++) events.push(drill.hear(name, from + i * 50));
  return events.filter(Boolean);
};

const exactly = (name) => ({ title: name, group: name, accepts: (heard) => heard === name });
const C = exactly('C');
const G = exactly('G');
const newDrill = () => createDrill({ next: (previous) => (previous === C ? G : C) });

test('advances once the asked prompt is held', () => {
  const drill = newDrill();
  assert.equal(hold(drill, 'C', 0, 2).length, 0);
  assert.equal(hold(drill, 'C', 100, 1)[0].type, 'hit');
  assert.equal(drill.target, G);
});

test('times a change from one accepted prompt to the next', () => {
  const drill = newDrill();
  hold(drill, 'C', 0, 3);
  const [hit] = hold(drill, 'G', 2000, 3);
  assert.deepEqual(hit, { type: 'hit', prompt: G, ms: 2000 });
});

test('does not time the first prompt or the one after a skip', () => {
  const drill = newDrill();
  assert.equal(hold(drill, 'C', 0, 3)[0].ms, null);
  assert.deepEqual(drill.skip('Em'), { type: 'missed', prompt: G, heard: 'Em' });
  assert.equal(drill.target, C);
  assert.equal(hold(drill, 'C', 5000, 3)[0].ms, null);
});

test('ignores the previous prompt still ringing', () => {
  const drill = newDrill();
  assert.equal(hold(drill, 'C', 0, 30).length, 1);
});

test('records a held wrong answer once', () => {
  const drill = newDrill();
  assert.deepEqual(hold(drill, 'Em', 0, 30), [{ type: 'misheard', prompt: C, heard: 'Em' }]);
});

test('hits on three accepted frames even when the names differ', () => {
  const anyOctave = { title: 'E', group: 'E', accepts: (heard) => heard?.[0] === 'E' };
  const drill = createDrill({ next: () => anyOctave });
  assert.equal(drill.hear('E3', 0), null);
  assert.equal(drill.hear('E4', 50), null);
  assert.equal(drill.hear('E5', 100).type, 'hit');
});

test('starts counting again when a frame is not accepted', () => {
  const anyOctave = { title: 'E', group: 'E', accepts: (heard) => heard?.[0] === 'E' };
  const drill = createDrill({ next: () => anyOctave });
  const frames = ['E3', 'E4', 'F4', 'E4', 'E4'].map((name, i) => drill.hear(name, i * 50));
  assert.deepEqual(frames, [null, null, null, null, null]);
});

const hit = (group, ms) => ({ type: 'hit', prompt: { group }, ms });

test('lists the slowest group first', () => {
  const summary = summarise([hit('C → G', 1000), hit('G → F', 3000), hit('C → G', 2000)]);
  assert.equal(summary.hits, 3);
  assert.deepEqual(summary.groups, [
    { group: 'G → F', count: 1, averageMs: 3000 },
    { group: 'C → G', count: 2, averageMs: 1500 },
  ]);
});

test('keeps placing the hand apart from playing within the position', () => {
  const summary = summarise([
    hit('Pôr o dedo 3, mão direita', 2500),
    hit('Dedo 3, mão direita', 900),
    hit('E, clave de sol', 1200),
    hit('Pôr o dedo 3, mão direita', 3500),
  ]);
  assert.deepEqual(summary.groups, [
    { group: 'Pôr o dedo 3, mão direita', count: 2, averageMs: 3000 },
    { group: 'E, clave de sol', count: 1, averageMs: 1200 },
    { group: 'Dedo 3, mão direita', count: 1, averageMs: 900 },
  ]);
});

test('leaves hits without a time or a group out of the groups', () => {
  const missed = { type: 'missed', prompt: { group: 'C → G' }, heard: null };
  const misheard = { type: 'misheard', prompt: { group: 'C → G' }, heard: 'Em' };
  const summary = summarise([hit('C', null), hit(null, 500), hit('C → G', 800), missed, misheard]);
  assert.equal(summary.hits, 3);
  assert.deepEqual(summary.groups, [{ group: 'C → G', count: 1, averageMs: 800 }]);
  assert.deepEqual([summary.missed, summary.misheard], [[missed], [misheard]]);
});

test('records the right letter in the wrong octave on a staff as wrong', () => {
  const random = seeded(3);
  const drill = createDrill({ next: (previous) => LEVELS.notes.next({ previous, random, view: 'treble' }) });
  const prompt = drill.target;
  const octaveBelow = noteName(prompt.staff.midi - 12);
  assert.deepEqual(hold(drill, octaveBelow, 0, 8), [{ type: 'misheard', prompt, heard: octaveBelow }]);
});

test('a skip counts as one of the four notes of a hand position', () => {
  const random = seeded(5);
  const drill = createDrill({ next: (previous) => LEVELS.hand.next({ previous, random, view: 'letter' }) });
  const details = [];
  for (let i = 0; i < 5; i++) {
    details.push(drill.target.detail === 'sem mexer a mão' ? 'stay' : 'place');
    drill.skip(null);
  }
  assert.deepEqual(details, ['place', 'stay', 'stay', 'stay', 'place']);
});

test('reports a wrong key after the given frames and stays on the prompt until the right one', () => {
  const drill = createDrill({ next: (previous) => (previous === C ? G : C), wrongFrames: 4 });
  assert.equal(hold(drill, 'F', 0, 3).length, 0);
  assert.deepEqual(hold(drill, 'F', 150, 1), [{ type: 'misheard', prompt: C, heard: 'F' }]);
  assert.equal(hold(drill, 'F', 200, 60).length, 0);
  assert.equal(drill.target, C);
  assert.equal(hold(drill, 'C', 4000, 3)[0].type, 'hit');
});
