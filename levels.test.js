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

test('level 10 asks for the four chords with their notes, never the same twice', () => {
  const prompts = chain('chords', 'letter', 300);
  assert.deepEqual([...new Set(prompts.map((p) => p.title))].sort(), ['Am', 'C', 'F', 'G']);
  assert.ok(noRepeats(prompts.map((p) => p.title)));
  for (const p of prompts) assert.deepEqual([p.detail, p.staff], [CHORD_LINES[p.title], null]);
});

test('level 10 accepts only its chord', () => {
  const [{ title, accepts }] = chain('chords', 'letter', 1);
  assert.equal(accepts(title), true);
  assert.ok(Object.keys(CHORD_LINES).filter((c) => c !== title).every((c) => !accepts(c)));
});

test('level 10 groups a chord by the change from the previous one', () => {
  const prompts = chain('chords', 'letter', 50);
  assert.equal(prompts[0].group, null);
  prompts.slice(1).forEach((p, i) => {
    assert.equal(p.group, `${prompts[i].title} → ${p.title}`);
    assert.equal(p.answer, p.group);
  });
});

const PAIR_LETTERS = (p) => [p.hands.left, p.hands.right];
const UNTELLABLE = new Set(['CG', 'DA', 'EB', ...[...LETTERS].map((l) => l + l)]);

test('AC1 level 3 asks for a letter in each hand, shown as two letters joined by a plus', () => {
  for (const p of chain('pairs', 'letter', 200)) {
    const [left, right] = PAIR_LETTERS(p);
    assert.match(left + right, /^[A-G]{2}$/);
    assert.deepEqual([p.title, p.answer, p.group], Array(3).fill(`${left} + ${right}`));
    assert.deepEqual([p.detail, p.staff], ['', null]);
  }
});

test('AC4 level 3 never asks for a pair the microphone cannot tell apart, and reaches all 39 others', () => {
  const prompts = chain('pairs', 'letter', 4000);
  const seen = new Set(prompts.map((p) => PAIR_LETTERS(p).join('')));
  for (const pair of seen) assert.ok(!UNTELLABLE.has(pair), pair);
  assert.equal(seen.size, 39);
});

test('AC2 level 3 never keeps a hand on the letter of the pair before', () => {
  const prompts = chain('pairs', 'letter', 1000);
  prompts.slice(1).forEach((p, i) => {
    const [before, now] = [PAIR_LETTERS(prompts[i]), PAIR_LETTERS(p)];
    assert.notEqual(now[0], before[0]);
    assert.notEqual(now[1], before[1]);
  });
});

test('AC2 level 3 accepts both keys on their own sides in any octave there, and nothing else', () => {
  for (const { hands: { left, right }, accepts } of chain('pairs', 'letter', 30)) {
    const other = [...LETTERS].find((l) => ![left, right].includes(l));
    for (const low of [1, 2, 3]) {
      for (const high of [4, 5, 6, 7]) assert.equal(accepts(`${left}${low}+${right}${high}`), true, `${left}${low}+${right}${high}`);
    }
    const refused = [
      `${left}3`,
      `${right}4`,
      `${right}3+${left}4`,
      `${left}3+${right}3`,
      `${left}4+${right}4`,
      `${left}3+${other}4`,
      `${other}3+${right}4`,
      `${left}3+${right}4+${other}5`,
      `${left}3+${left}4+${right}5`,
      `${left}#3+${right}4`,
      `${left}3+${right}#4`,
    ];
    for (const heard of refused) assert.equal(accepts(heard), false, heard);
    assert.equal(accepts(null), false);
  }
});

test('AC7 level 3 includes a left letter at octave 3 or below and a right letter at octave 4 or above', () => {
  for (const { hands: { left, right }, includes } of chain('pairs', 'letter', 30)) {
    const other = [...LETTERS].find((l) => ![left, right].includes(l));
    for (const key of [`${left}1`, `${left}3`, `${right}4`, `${right}6`]) assert.equal(includes(key), true, key);
    for (const key of [`${left}4`, `${right}3`, `${other}3`, `${other}4`, `${left}#3`, `${right}#4`, null]) {
      assert.equal(includes(key), false, String(key));
    }
  }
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

const allowedKeys = (view) => {
  if (view === 'letter') return [...LETTERS];
  const [low, high] = RANGES[view];
  return Array.from({ length: high - low + 1 }, (_, i) => low + i).filter(isWhite).map(noteName);
};

const tally = (view, weights, count, seed) => {
  const random = seeded(seed);
  const counts = new Map();
  for (let i = 0; i < count; i++) {
    const { asked } = LEVELS.notes.next({ previous: null, random, view, weights });
    counts.set(asked, (counts.get(asked) ?? 0) + 1);
  }
  return counts;
};

test('AC4 level 1 names the key asked: the letter, or the exact key on a staff', () => {
  for (const p of chain('notes', 'letter', 30)) assert.equal(p.asked, p.title);
  for (const view of ['treble', 'bass']) {
    for (const p of chain('notes', view, 30)) assert.equal(p.asked, noteName(p.staff.midi));
  }
});

test('AC4 level 1 asks a heavy key clearly more than a light one and still asks for every key', () => {
  for (const view of ['letter', 'treble', 'bass']) {
    const keys = allowedKeys(view);
    const [heavy, light] = [keys[2], keys[3]];
    const counts = tally(view, new Map([[heavy, 3], [light, 0.5]]), 6000, 21);
    assert.ok(counts.get(heavy) > 3 * counts.get(light), `${view}: ${heavy} ${counts.get(heavy)} against ${light} ${counts.get(light)}`);
    assert.deepEqual([...counts.keys()].sort(), [...keys].sort(), view);
  }
});

test('AC4 level 1 keeps the odds equal without weights, with an empty map, and for keys not in the map', () => {
  for (const weights of [undefined, new Map(), new Map([['Z9', 3]])]) {
    const random = seeded(33);
    const counts = new Map();
    for (let i = 0; i < 7000; i++) {
      const { title } = LEVELS.notes.next({ previous: null, random, view: 'letter', weights });
      counts.set(title, (counts.get(title) ?? 0) + 1);
    }
    assert.deepEqual([...counts.keys()].sort(), [...LETTERS]);
    for (const [letter, count] of counts) assert.ok(count > 800 && count < 1200, `${letter}: ${count}`);
  }
});

test('AC4 level 1 never repeats the previous letter, whatever the weights', () => {
  const random = seeded(9);
  const weights = new Map([['A', 3], ['E4', 3]]);
  for (const view of ['letter', 'treble']) {
    let previous = null;
    const letters = [];
    for (let i = 0; i < 400; i++) {
      previous = LEVELS.notes.next({ previous, random, view, weights });
      letters.push(previous.answer);
    }
    assert.ok(noRepeats(letters), view);
    assert.ok(new Set(letters).size > 1);
  }
});

test('AC4 level 1 gives each key exactly its share of the odds', () => {
  const weights = new Map([['A', 6]]);
  const pickAt = (share) => LEVELS.notes.next({ previous: null, random: () => share, view: 'letter', weights }).title;
  assert.deepEqual([0, 0.49, 0.5, 0.99].map(pickAt), ['A', 'A', 'B', 'G']);
});

const SONGS = {
  seven: 'E E G E D C B',
  smoke: 'B D E B D F E B D E D B',
  ode: 'E E F G G F E D C C D E E D D',
};

const walkRiff = (song, count) => {
  const prompts = [];
  let previous = null;
  for (let i = 0; i < count; i++) {
    previous = LEVELS.riffs.next({ previous, song });
    prompts.push(previous);
  }
  return prompts;
};

for (const [song, text] of Object.entries(SONGS)) {
  const letters = text.split(' ');

  test(`AC2 riff ${song} asks for its notes in order and starts again after the last`, () => {
    const prompts = walkRiff(song, letters.length * 2 + 1);
    assert.deepEqual(prompts.map((p) => p.answer), [...letters, ...letters, letters[0]]);
    assert.deepEqual(prompts.map((p) => p.title), [...letters, ...letters, letters[0]]);
  });

  test(`AC2 riff ${song} marks repeated notes, groups each change and carries the riff`, () => {
    const prompts = walkRiff(song, letters.length * 2 + 1);
    prompts.forEach((p, i) => {
      const at = i % letters.length;
      const letter = letters[at];
      const before = letters[(at + letters.length - 1) % letters.length];
      const repeated = i > 0 && letter === before;
      const where = `${song} prompt ${i}`;
      assert.equal(Boolean(p.again), repeated, where);
      assert.equal(p.detail, repeated ? 'solta e toca outra vez' : '', where);
      assert.equal(p.group, at === 0 ? null : `${before} → ${letter}`, where);
      assert.deepEqual([...p.riff.notes], letters, where);
      assert.equal(p.riff.index, at, where);
      assert.equal(p.staff, null, where);
    });
  });

  test(`AC2 riff ${song} accepts the asked letter in any octave and nothing else`, () => {
    for (const [i, p] of walkRiff(song, letters.length).entries()) {
      const letter = letters[i];
      for (let octave = 1; octave <= 7; octave++) assert.equal(p.accepts(`${letter}${octave}`), true, `${letter}${octave}`);
      assert.ok([...LETTERS].filter((l) => l !== letter).every((l) => !p.accepts(`${l}4`)), letter);
      assert.equal(p.accepts(`${letter}#4`), false, `${letter}#4`);
      assert.equal(p.accepts(null), false);
    }
  });
}
