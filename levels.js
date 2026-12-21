import { noteName } from './detector.js';
import { CLEF_NAMES } from './staff.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const WHITE_PITCHES = [0, 2, 4, 5, 7, 9, 11];
const STAFF_RANGES = { treble: [60, 81], bass: [40, 60] };
const HANDS = ['direita', 'esquerda'];
const FINGERS = 5;
const NOTES_PER_POSITION = 4;
const LEFT_HAND_RANGE = [48, 59];
const RIGHT_HAND_RANGE = [60, 71];
const RIGHT_HAND_OCTAVE = 4;
const HIDING_INTERVALS = [12, 19];
export const RIFFS = {
  seven: { name: 'Seven Nation Army', notes: 'E E G E D C B'.split(' ') },
  smoke: { name: 'Smoke on the Water', notes: 'B D E B D F E B D E D B'.split(' ') },
  ode: { name: 'Hino da Alegria', notes: 'E E F G G F E D C C D E E D D'.split(' ') },
};
const CHORDS = [
  { name: 'C', letters: 'C E G' },
  { name: 'G', letters: 'G B D' },
  { name: 'Am', letters: 'A C E' },
  { name: 'F', letters: 'F A C' },
];

const choose = (options, random) => options[Math.floor(random() * options.length)];

const chooseWeighted = (options, weightOf, random) => {
  const total = options.reduce((sum, option) => sum + weightOf(option), 0);
  let remaining = random() * total;
  return options.find((option) => (remaining -= weightOf(option)) < 0) ?? options.at(-1);
};
const letterOf = (midi) => noteName(midi)[0];
const isWhite = (midi) => WHITE_PITCHES.includes(midi % 12);
const anyOctave = (letter) => (heard) => heard?.[0] === letter && heard[1] !== '#';

const whiteKeys = ([low, high]) =>
  Array.from({ length: high - low + 1 }, (_, i) => low + i).filter(isWhite);

const PAIRS = whiteKeys(LEFT_HAND_RANGE).flatMap((low) =>
  whiteKeys(RIGHT_HAND_RANGE)
    .filter((high) => !HIDING_INTERVALS.includes(high - low))
    .map((high) => ({ left: letterOf(low), right: letterOf(high) })),
);

const nextNote = ({ previous, random, view, weights }) => {
  const before = previous?.answer;
  const weightOf = (key) => weights?.get(key) ?? 1;
  if (view in STAFF_RANGES) {
    const midis = whiteKeys(STAFF_RANGES[view]).filter((m) => letterOf(m) !== before);
    const midi = chooseWeighted(midis, (m) => weightOf(noteName(m)), random);
    const letter = letterOf(midi);
    return {
      accepts: (heard) => heard === noteName(midi),
      title: '',
      detail: '',
      answer: letter,
      asked: noteName(midi),
      group: `${letter}, ${CLEF_NAMES[view]}`,
      staff: { clef: view, midi },
    };
  }
  const letter = chooseWeighted(LETTERS.filter((l) => l !== before), weightOf, random);
  return {
    accepts: anyOctave(letter),
    title: letter,
    detail: '',
    answer: letter,
    asked: letter,
    group: letter,
    staff: null,
  };
};

const fingerAt = (index, hand) => (hand === 'direita' ? index + 1 : FINGERS - index);

const nextHandNote = ({ previous, random }) => {
  const continuing = previous?.position && previous.position.played < NOTES_PER_POSITION;
  const { start, hand, played } = continuing
    ? previous.position
    : { start: Math.floor(random() * LETTERS.length), hand: choose(HANDS, random), played: 0 };
  const indexes = Array.from({ length: FINGERS }, (_, i) => i);
  const allowed = indexes.filter((i) => LETTERS[(start + i) % LETTERS.length] !== previous?.title);
  const index = choose(allowed, random);
  const letter = LETTERS[(start + index) % LETTERS.length];
  const finger = fingerAt(index, hand);
  const placing = played === 0;
  return {
    accepts: anyOctave(letter),
    title: letter,
    detail: placing ? `dedo ${finger}, mão ${hand}` : 'sem mexer a mão',
    answer: `${letter}: dedo ${finger}`,
    group: `${placing ? 'Pôr o dedo' : 'Dedo'} ${finger}, mão ${hand}`,
    staff: null,
    position: { start, hand, played: played + 1 },
  };
};

const nextChord = ({ previous, random }) => {
  const { name, letters } = choose(CHORDS.filter((c) => c.name !== previous?.title), random);
  const group = previous ? `${previous.title} → ${name}` : null;
  return {
    accepts: (heard) => heard === name,
    title: name,
    detail: letters,
    answer: group ?? name,
    group,
    staff: null,
  };
};

export const handOf = (key) => (Number(key.at(-1)) < RIGHT_HAND_OCTAVE ? 'esquerda' : 'direita');

const nextPair = ({ previous, random }) => {
  const free = PAIRS.filter(({ left, right }) => left !== previous?.hands.left && right !== previous?.hands.right);
  const hands = choose(free, random);
  const name = `${hands.left} + ${hands.right}`;
  const playsLeft = (key) => anyOctave(hands.left)(key) && handOf(key) === 'esquerda';
  const playsRight = (key) => anyOctave(hands.right)(key) && handOf(key) === 'direita';
  return {
    accepts: (heard) => {
      const keys = heard?.split('+') ?? [];
      return keys.length === 2 && playsLeft(keys[0]) && playsRight(keys[1]);
    },
    includes: (key) => playsLeft(key) || playsRight(key),
    lingers: (key) => anyOctave(hands.left)(key) || anyOctave(hands.right)(key),
    title: name,
    detail: '',
    answer: name,
    group: name,
    staff: null,
    hands,
  };
};

const nextRiffNote = ({ previous, song }) => {
  const { notes } = RIFFS[song];
  const index = previous ? (previous.riff.index + 1) % notes.length : 0;
  const letter = notes[index];
  const before = notes.at(index - 1);
  const repeated = previous !== null && letter === before;
  return {
    accepts: anyOctave(letter),
    title: letter,
    answer: letter,
    detail: repeated ? 'solta e toca outra vez' : '',
    group: index === 0 ? null : `${before} → ${letter}`,
    staff: null,
    again: repeated,
    riff: { notes, index },
  };
};

export const LEVELS = {
  notes: { next: nextNote },
  hand: { next: nextHandNote },
  riffs: { next: nextRiffNote },
  pairs: { next: nextPair },
  chords: { next: nextChord },
};
