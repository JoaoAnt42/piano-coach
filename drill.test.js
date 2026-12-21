import test from 'node:test';
import assert from 'node:assert/strict';
import { clockText, createDrill, summarise, timeLeft } from './drill.js';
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

test('AC7 counts down the time left and never goes below zero', () => {
  assert.equal(timeLeft(5000, 5000), 120000);
  assert.equal(timeLeft(5000, 65000), 60000);
  assert.equal(timeLeft(5000, 124999), 1);
  assert.equal(timeLeft(5000, 125000), 0);
  assert.equal(timeLeft(5000, 200000), 0);
});

test('AC7 shows the time left as minutes and seconds, rounded up to the second', () => {
  assert.equal(clockText(120000), '2:00');
  assert.equal(clockText(119999), '2:00');
  assert.equal(clockText(119000), '1:59');
  assert.equal(clockText(118001), '1:59');
  assert.equal(clockText(60000), '1:00');
  assert.equal(clockText(59001), '1:00');
  assert.equal(clockText(59000), '0:59');
  assert.equal(clockText(9000), '0:09');
  assert.equal(clockText(1), '0:01');
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(-500), '0:00');
});

test('AC7 reads 1:59 one second into a session and 0:00 once it has run out', () => {
  assert.equal(clockText(timeLeft(1000, 2000)), '1:59');
  assert.equal(clockText(timeLeft(1000, 121000)), '0:00');
  assert.equal(clockText(timeLeft(1000, 500000)), '0:00');
});

const NOTE_ORDER = 'CDEFGAB';
const byPitch = (a, b) => Number(a.at(-1)) * 7 + NOTE_ORDER.indexOf(a[0]) - (Number(b.at(-1)) * 7 + NOTE_ORDER.indexOf(b[0]));
const joined = (...keys) => keys.sort(byPitch).join('+');
const pairDrill = () => {
  const random = seeded(5);
  return createDrill({ next: (previous) => LEVELS.pairs.next({ previous, random, view: 'letter' }), wrongFrames: 4 });
};
const bothKeys = ({ hands: { left, right } }) => joined(`${left}3`, `${right}4`);
const strangerTo = (...prompts) =>
  [...NOTE_ORDER].find((l) => prompts.every(({ hands }) => hands.left !== l && hands.right !== l));

test('AC2 a pair needs three frames in a row with both keys, in any octave', () => {
  const drill = pairDrill();
  const { left, right } = drill.target.hands;
  assert.equal(hold(drill, bothKeys(drill.target), 0, 2).length, 0);
  assert.equal(hold(drill, `${left}3`, 100, 1).length, 0);
  assert.equal(hold(drill, joined(`${left}2`, `${right}5`), 150, 1).length, 0);
  assert.equal(hold(drill, joined(`${left}3`, `${right}4`), 200, 1).length, 0);
  const [event] = hold(drill, joined(`${left}1`, `${right}6`), 250, 1);
  assert.equal(event?.type, 'hit');
});

test('AC7 one right key alone is never shown as wrong', () => {
  for (const side of [['left', 3], ['right', 4]]) {
    const drill = pairDrill();
    const prompt = drill.target;
    assert.deepEqual(hold(drill, `${prompt.hands[side[0]]}${side[1]}`, 0, 30), [], side[0]);
    assert.equal(drill.target, prompt);
  }
});

test('AC7 a key still ringing from the pair before is not shown as wrong', () => {
  const drill = pairDrill();
  const first = drill.target;
  assert.equal(hold(drill, bothKeys(first), 0, 3)[0]?.type, 'hit');
  const second = drill.target;
  const { left, right } = first.hands;
  const ringing = [`${left}3`, `${right}4`, joined(`${left}3`, `${right}4`), joined(`${left}3`, `${second.hands.right}4`)];
  for (const name of ringing) assert.deepEqual(hold(drill, name, 1000, 30), [], name);
  assert.equal(drill.target, second);
});

test('AC3 a wrong key next to a right one gives one misheard with only that key, and the prompt stays', () => {
  const cases = (prompt) => {
    const { left, right } = prompt.hands;
    const x = strangerTo(prompt);
    return [
      [joined(`${left}3`, `${x}4`), `${x}4`],
      [joined(`${x}3`, `${right}4`), `${x}3`],
      [joined(`${right}3`, `${left}4`), `${right}3`],
    ];
  };
  for (const index of [0, 1, 2]) {
    const drill = pairDrill();
    const prompt = drill.target;
    const [name, heard] = cases(prompt)[index];
    assert.equal(hold(drill, name, 0, 3).length, 0);
    assert.deepEqual(hold(drill, name, 150, 1), [{ type: 'misheard', prompt, heard }]);
    assert.deepEqual(hold(drill, name, 200, 60), []);
    assert.equal(drill.target, prompt);
    assert.equal(hold(drill, bothKeys(prompt), 4000, 3)[0]?.type, 'hit');
  }
});

test('AC3 counts frames of the wrong key even when the other key changes, and starts again without it', () => {
  const drill = pairDrill();
  const prompt = drill.target;
  const { left, right } = prompt.hands;
  const x = `${strangerTo(prompt)}4`;
  const frames = [joined(`${left}3`, x), x, joined(`${right}4`, x), joined(`${left}2`, x)];
  const events = frames.map((name, i) => drill.hear(name, i * 50)).filter(Boolean);
  assert.deepEqual(events, [{ type: 'misheard', prompt, heard: x }]);

  const other = pairDrill();
  const restarted = [x, x, x, `${right}4`, x, x, x].map((name, i) => other.hear(name, i * 50));
  assert.deepEqual(restarted.filter(Boolean), []);
  assert.deepEqual(other.hear(x, 400), { type: 'misheard', prompt: other.target, heard: x });
});

const feed = (drill, frames) => frames.map(([name, attack = false], i) => drill.hear(name, i * 50, attack));
const typesOf = (results) => results.map((event) => event?.type ?? null);
const held = (name, count) => Array.from({ length: count }, () => [name]);
const pressed = (name) => [[name, true], [name], [name]];
const repeatedE = () => ({ title: 'E', group: 'E', again: true, accepts: (heard) => heard?.[0] === 'E' && heard[1] !== '#' });
const repeatingDrill = () => createDrill({ next: repeatedE });
const riffDrill = (song) => createDrill({ next: (previous) => LEVELS.riffs.next({ previous, song }) });

test('AC3 holding the key never passes the repeated second note of a riff', () => {
  const drill = riffDrill('seven');
  const results = feed(drill, held('E4', 40));
  assert.deepEqual(typesOf(results).filter(Boolean), ['hit']);
  assert.equal(drill.target.riff.index, 1);
  assert.equal(drill.target.answer, 'E');
});

test('AC3 a repeated note passed by a press does not let the next repeat pass while the key is held', () => {
  const drill = repeatingDrill();
  const results = feed(drill, [...pressed('E4'), ...held('E4', 30)]);
  assert.deepEqual(typesOf(results).filter(Boolean), ['hit']);
});

test('AC4 pressing the key again passes the repeated second note of a riff', () => {
  const drill = riffDrill('seven');
  const results = feed(drill, [...held('E4', 13), ...pressed('E4')]);
  assert.deepEqual(typesOf(results).flatMap((type, i) => (type ? [i] : [])), [2, 15]);
  assert.equal(drill.target.answer, 'G');
});

test('AC4 the frame with the press can count, and a press just before the note is heard also arms it', () => {
  const counting = feed(repeatingDrill(), pressed('E4'));
  assert.deepEqual(typesOf(counting), [null, null, 'hit']);
  const early = feed(repeatingDrill(), [[null, true], ...held('E4', 3)]);
  assert.deepEqual(typesOf(early), [null, null, null, 'hit']);
});

test('AC9 a wrong key pressed while the right one is held does not pass the repeat, and a new press does', () => {
  const sequences = [
    [...held('E4', 2), ['F4', true], ...held('E4', 10)],
    [['E4', true], ['E4'], ['F4', true], ...held('E4', 10)],
  ];
  for (const [index, sequence] of sequences.entries()) {
    const drill = repeatingDrill();
    const target = drill.target;
    assert.deepEqual(typesOf(feed(drill, sequence)).filter(Boolean), [], `sequence ${index}`);
    assert.deepEqual(typesOf(feed(drill, pressed('E4'))), [null, null, 'hit'], `sequence ${index}`);
    assert.notEqual(drill.target, target);
  }
});

test('AC9 silence between frames does not disarm a pressed repeat', () => {
  const results = feed(repeatingDrill(), [['E4', true], [null], ...held('E4', 3)]);
  assert.deepEqual(typesOf(results), [null, null, null, null, 'hit']);
});

test('AC9 a skip disarms the repeat, so the key still held does not pass the next one', () => {
  const drill = repeatingDrill();
  feed(drill, [['E4', true]]);
  assert.equal(drill.skip('E4').type, 'missed');
  assert.deepEqual(typesOf(feed(drill, held('E4', 10))).filter(Boolean), []);
  assert.deepEqual(typesOf(feed(drill, pressed('E4'))), [null, null, 'hit']);
});

test('AC3 starts counting again when one wrong key gives way to another', () => {
  const drill = pairDrill();
  const prompt = drill.target;
  const [x, y] = [`${strangerTo(prompt)}4`, `${strangerTo(prompt)}5`];
  const events = [x, x, y, y, y, y].map((name, i) => drill.hear(name, i * 50));
  assert.deepEqual(events, [null, null, null, null, null, { type: 'misheard', prompt, heard: y }]);
});

test('AC7 waits for eight frames before showing a wrong key, so a fading key is not shown', () => {
  const drill = createDrill({ next: () => LEVELS.pairs.next({ previous: null, random: () => 0 }) });
  const x = `${strangerTo(drill.target)}4`;
  assert.deepEqual(hold(drill, x, 0, 7), []);
  assert.equal(hold(drill, x, 350, 1)[0]?.type, 'misheard');
});

test('AC7 a held pair that fades into another octave is not shown as wrong', () => {
  const drill = pairDrill();
  const { left, right } = drill.target.hands;
  hold(drill, bothKeys(drill.target), 0, 3);
  assert.deepEqual(hold(drill, joined(`${left}3`, `${right}3`), 150, 30), []);
});

test('AC3 shows the previous answer as wrong when it is played again after fading', () => {
  const drill = newDrill();
  hold(drill, 'C', 0, 3);
  assert.deepEqual(hold(drill, 'C', 150, 20), []);
  assert.deepEqual(hold(drill, null, 1150, 7), []);
  assert.deepEqual(hold(drill, 'C', 1500, 8), []);
  assert.deepEqual(hold(drill, null, 1900, 8), []);
  assert.deepEqual(hold(drill, 'C', 2300, 8), [{ type: 'misheard', prompt: G, heard: 'C' }]);
});

test('AC9 can ask for more frames before accepting', () => {
  const drill = createDrill({ next: () => C, acceptFrames: 4 });
  assert.deepEqual(hold(drill, 'C', 0, 3), []);
  assert.equal(hold(drill, 'C', 150, 1)[0]?.type, 'hit');
});

test('AC9 two wrong keys in a row while the right one is held do not pass the repeat', () => {
  const twoWrong = [...held('E4', 2), ['F4', true], ...held('F4', 5), ['F4', true], ...held('G4', 8), ...held('E4', 10)];
  const drill = repeatingDrill();
  assert.deepEqual(typesOf(feed(drill, twoWrong)).filter((type) => type === 'hit'), []);
  assert.deepEqual(typesOf(feed(drill, pressed('E4'))), [null, null, 'hit']);
});

test('AC4 the right key pressed after a wrong one passes, though the wrong one is still heard for a few frames', () => {
  const results = feed(repeatingDrill(), [...held('F4', 3), ['F4', true], ...held('F4', 3), ...held('E4', 3)]);
  assert.equal(results.at(-1)?.type, 'hit');
});

test('AC4 a second press starts the count again', () => {
  const results = feed(repeatingDrill(), [['E4', true], ['E4'], ['E4', true], ...held('E4', 2)]);
  assert.deepEqual(typesOf(results), [null, null, null, null, 'hit']);
});
