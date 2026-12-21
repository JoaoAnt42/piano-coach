import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from './levels.js';
import { noteName, seeded } from './test-signal.js';

const LETTERS = 'ABCDEFG';
const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
const isWhite = (midi) => WHITE.has(midi % 12);
const SOLFEGE = /(?<!\p{L})(Dó|Ré|Mi|Fá|Sol|Lá|Si)(?!\p{L})/u;

const chain = (level, view, count, seed = 7) => {
  const random = seeded(seed);
  const prompts = [];
  let previous = null;
  for (let i = 0; i < count; i++) {
    previous = LEVELS[level].next({ previous, random, view });
    prompts.push(previous);
  }
  return prompts;
};

const noRepeats = (letters) => letters.every((letter, i) => i === 0 || letter !== letters[i - 1]);

const RANGES = { treble: [60, 81], bass: [40, 60] };
const CLEF_NAMES = { treble: 'clave de sol', bass: 'clave de fá' };

test('level 1 with letters asks for white keys, never the same letter twice', () => {
  const prompts = chain('notes', 'letter', 300);
  assert.ok(prompts.every((p) => /^[A-G]$/.test(p.title) && p.staff === null));
  assert.ok(noRepeats(prompts.map((p) => p.title)));
});

test('level 1 with letters accepts the letter in any octave and nothing else', () => {
  const [{ title, accepts }] = chain('notes', 'letter', 1);
  for (let octave = 1; octave <= 7; octave++) assert.equal(accepts(`${title}${octave}`), true, `${title}${octave}`);
  const others = [...LETTERS].filter((l) => l !== title);
  assert.ok(others.every((l) => !accepts(`${l}4`)));
  assert.equal(accepts(`${title}#4`), false);
});

test('level 1 with letters groups by the letter and answers with it', () => {
  for (const p of chain('notes', 'letter', 20)) {
    assert.match(p.title, /^[A-G]$/);
    assert.deepEqual([p.group, p.answer], [p.title, p.title]);
  }
});

for (const [clef, [low, high]] of Object.entries(RANGES)) {
  test(`level 1 on the ${clef} staff asks for white keys in range, never the same letter twice`, () => {
    const prompts = chain('notes', clef, 300);
    for (const p of prompts) {
      assert.equal(p.title, '');
      assert.equal(p.staff?.clef, clef);
      assert.ok(p.staff.midi >= low && p.staff.midi <= high && isWhite(p.staff.midi), String(p.staff.midi));
      assert.equal(p.group, `${noteName(p.staff.midi)[0]}, ${CLEF_NAMES[clef]}`);
    }
    assert.ok(noRepeats(prompts.map((p) => noteName(p.staff.midi)[0])));
  });

  test(`level 1 on the ${clef} staff accepts only the exact key`, () => {
    for (const { staff, accepts } of chain('notes', clef, 40)) {
      assert.ok(staff);
      const exact = noteName(staff.midi);
      assert.equal(accepts(exact), true, exact);
      assert.equal(accepts(noteName(staff.midi + 12)), false, noteName(staff.midi + 12));
      assert.equal(accepts(noteName(staff.midi - 12)), false, noteName(staff.midi - 12));
      assert.equal(accepts(noteName(staff.midi + 1)), false, noteName(staff.midi + 1));
    }
  });
}

const FINGER_INDEX = { direita: (finger) => finger - 1, esquerda: (finger) => 5 - finger };

const read = (prompt) => {
  const [, letter, finger] = prompt.answer.match(/^([A-G]): dedo ([1-5])$/) ?? [];
  const [, hand] = (prompt.group ?? '').match(/mão (direita|esquerda)$/) ?? [];
  return { letter, finger: Number(finger), hand };
};

const startOf = (placing) => {
  const { letter, finger, hand } = read(placing);
  return (LETTERS.indexOf(letter) - FINGER_INDEX[hand]?.(finger) + 7) % 7;
};

const positions = (count, seed = 11) => {
  const prompts = chain('hand', 'letter', count * 4, seed);
  return Array.from({ length: count }, (_, i) => prompts.slice(i * 4, i * 4 + 4));
};

test('level 2 places the hand, then asks for three notes from the same five white keys', () => {
  for (const block of positions(60)) {
    const [placing, ...rest] = block;
    const { finger, hand } = read(placing);
    assert.equal(placing.detail, `dedo ${finger}, mão ${hand}`);
    assert.equal(placing.group, `Pôr o dedo ${finger}, mão ${hand}`);
    const start = startOf(placing);
    for (const prompt of block) {
      const note = read(prompt);
      assert.equal(note.hand, hand);
      assert.equal(prompt.title, note.letter);
      assert.equal(note.letter, LETTERS[(start + FINGER_INDEX[hand](note.finger)) % 7]);
      assert.equal(prompt.staff, null);
    }
    for (const prompt of rest) {
      const note = read(prompt);
      assert.equal(prompt.detail, 'sem mexer a mão');
      assert.equal(prompt.group, `Dedo ${note.finger}, mão ${hand}`);
    }
  }
});

test('level 2 never asks for the same letter twice, also across positions', () => {
  assert.ok(noRepeats(chain('hand', 'letter', 800).map((p) => p.title)));
});

test('level 2 starts positions on any of the seven letters with either hand', () => {
  const seen = new Set(positions(600).map(([placing]) => `${startOf(placing)}${read(placing).hand}`));
  assert.equal(seen.size, 14);
});

test('level 2 accepts the letter in any octave', () => {
  for (const { title, accepts } of chain('hand', 'letter', 12)) {
    assert.equal(accepts(`${title}2`), true);
    assert.equal(accepts(`${title}5`), true);
    assert.equal(accepts(`${LETTERS[(LETTERS.indexOf(title) + 1) % 7]}4`), false);
  }
});

const CHORD_LINES = { C: 'C E G', G: 'G B D', Am: 'A C E', F: 'F A C' };

test('level 3 asks for the four chords with their notes, never the same twice', () => {
  const prompts = chain('chords', 'letter', 300);
  assert.deepEqual([...new Set(prompts.map((p) => p.title))].sort(), ['Am', 'C', 'F', 'G']);
  assert.ok(noRepeats(prompts.map((p) => p.title)));
  for (const p of prompts) assert.deepEqual([p.detail, p.staff], [CHORD_LINES[p.title], null]);
});

test('level 3 accepts only its chord', () => {
  const [{ title, accepts }] = chain('chords', 'letter', 1);
  assert.equal(accepts(title), true);
  assert.ok(Object.keys(CHORD_LINES).filter((c) => c !== title).every((c) => !accepts(c)));
});

test('level 3 groups a chord by the change from the previous one', () => {
  const prompts = chain('chords', 'letter', 50);
  assert.equal(prompts[0].group, null);
  prompts.slice(1).forEach((p, i) => {
    assert.equal(p.group, `${prompts[i].title} → ${p.title}`);
    assert.equal(p.answer, p.group);
  });
});

test('names notes by letter and never as Dó Ré Mi in any level', () => {
  const all = [
    ...chain('notes', 'letter', 100),
    ...chain('notes', 'treble', 100),
    ...chain('notes', 'bass', 100),
    ...chain('hand', 'letter', 100),
    ...chain('chords', 'letter', 100),
  ];
  for (const p of all) {
    for (const text of [p.title, p.detail, p.answer, p.group ?? '']) assert.doesNotMatch(text, SOLFEGE);
  }
  assert.ok(all.filter((p) => p.staff === null).every((p) => /^[A-G]m?$/.test(p.title)));
});
