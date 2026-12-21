import test from 'node:test';
import assert from 'node:assert/strict';
import { reportText, wrongKeyText } from './report.js';
import { sessionText } from './report.js';

const hit = (prompt, ms) => ({ type: 'hit', prompt, ms });
const missed = (prompt, heard) => ({ type: 'missed', prompt, heard });
const misheard = (prompt, heard) => ({ type: 'misheard', prompt, heard });

test('names the exact key asked on a staff', () => {
  const e5 = { title: '', answer: 'E', group: 'E, clave de sol', staff: { clef: 'treble', midi: 76 } };
  assert.equal(
    reportText('notes', [hit(e5, null), hit(e5, 1250), misheard(e5, 'E4'), missed(e5, null)]),
    [
      'Apanhados: 2',
      'Não apanhados: 1',
      '  E5, clave de sol, ouvi nada',
      'Ouvi outra coisa: 1',
      '  pedi E5, clave de sol, ouvi E4',
      '',
      'Tempo médio, do mais lento para o mais rápido:',
      '  E, clave de sol: 1,3 s (1x)',
    ].join('\n'),
  );
});

test('names a letter prompt by its letter', () => {
  const e = { title: 'E', answer: 'E', group: 'E', staff: null };
  assert.match(reportText('notes', [misheard(e, 'F4')]), /^ {2}pedi E, ouvi F4$/m);
});

test('names the finger and hand in level 2', () => {
  const placing = { title: 'E', answer: 'E: dedo 3', group: 'Pôr o dedo 3, mão direita', staff: null };
  assert.match(reportText('hand', [missed(placing, 'G4')]), /^ {2}E, pôr o dedo 3, mão direita, ouvi G4$/m);
});

test('names a chord by itself and leaves out times when there are none', () => {
  const am = { title: 'Am', answer: 'C → Am', group: 'C → Am', staff: null };
  assert.equal(
    reportText('chords', [missed(am, 'C')]),
    ['Apanhados: 0', 'Não apanhados: 1', '  Am, ouvi C', 'Ouvi outra coisa: 0'].join('\n'),
  );
});

test('names the wrong key by letter, and with its octave on a staff', () => {
  assert.equal(wrongKeyText({ staff: null }, 'F4'), 'Tocaste F');
  assert.equal(wrongKeyText({ staff: null }, 'F#4'), 'Tocaste F#');
  assert.equal(wrongKeyText({ staff: { clef: 'treble', midi: 76 } }, 'E4'), 'Tocaste E4');
});

const asked = (key) => ({ title: key, answer: key, group: key, asked: key, staff: null });
const E = asked('E');
const G = asked('G');
const HEADER = 'Comparado com sessões anteriores:';

test('AC5 compares each key with earlier sessions, slowest first', () => {
  const events = [hit(E, 1000), hit(G, 3000), hit(E, 2000), hit(E, null), missed(asked('B'), null)];
  const progress = [{ asked: 'E', averageMs: 2000, wrongShare: 0 }, { asked: 'B', averageMs: 900, wrongShare: 0 }];
  assert.equal(
    sessionText({ level: 'notes', events, progress, unsaved: 0 }),
    [reportText('notes', events), '', HEADER, '  G: 3,0 s (primeira vez)', '  E: 1,5 s (antes 2,0 s)'].join('\n'),
  );
});

test('AC5 shows every key as a first time for an empty history', () => {
  const events = [hit(E, 1200), hit(G, 800)];
  assert.equal(
    sessionText({ level: 'notes', events, progress: [], unsaved: 0 }),
    [reportText('notes', events), '', HEADER, '  E: 1,2 s (primeira vez)', '  G: 0,8 s (primeira vez)'].join('\n'),
  );
});

test('AC10 says the history could not be read when there is none to compare with', () => {
  const events = [hit(E, 1200)];
  const text = sessionText({ level: 'notes', events, progress: null, unsaved: 0 });
  assert.ok(text.startsWith(`${reportText('notes', events)}\n\n`));
  assert.match(text, /^Não consegui ler o histórico\.$/m);
  assert.doesNotMatch(text, /antes|primeira vez/);
});

test('AC6 says how many answers were not saved, in the singular and the plural', () => {
  const events = [hit(E, 1200)];
  const progress = [{ asked: 'E', averageMs: 2000, wrongShare: 0 }];
  const saved = sessionText({ level: 'notes', events, progress, unsaved: 0 });
  assert.doesNotMatch(saved, /gravada/);
  assert.equal(sessionText({ level: 'notes', events, progress, unsaved: 1 }), `${saved}\n\n1 resposta não ficou gravada.`);
  assert.equal(sessionText({ level: 'notes', events, progress, unsaved: 3 }), `${saved}\n\n3 respostas não ficaram gravadas.`);
  const unread = sessionText({ level: 'notes', events, progress: null, unsaved: 2 });
  assert.ok(unread.endsWith('\n\n2 respostas não ficaram gravadas.'));
  assert.match(unread, /^Não consegui ler o histórico\.$/m);
});

test('AC5 leaves levels 2 and 10 with the plain report', () => {
  const placing = { title: 'E', answer: 'E: dedo 3', group: 'Pôr o dedo 3, mão direita', asked: 'E', staff: null };
  const am = { title: 'Am', answer: 'C → Am', group: 'C → Am', staff: null };
  const progress = [{ asked: 'E', averageMs: 2000, wrongShare: 0 }];
  const handEvents = [hit(placing, 1500)];
  const chordEvents = [missed(am, 'C')];
  assert.equal(sessionText({ level: 'hand', events: handEvents, progress, unsaved: 0 }), reportText('hand', handEvents));
  assert.equal(sessionText({ level: 'chords', events: chordEvents, progress: null, unsaved: 0 }), reportText('chords', chordEvents));
});

const pairOf = (left, right) => ({
  title: `${left} + ${right}`,
  answer: `${left} + ${right}`,
  group: `${left} + ${right}`,
  detail: '',
  staff: null,
  hands: { left, right },
});

test('AC5 names a pair as its two letters and lists the slowest pair first', () => {
  const eg = pairOf('E', 'G');
  const df = pairOf('D', 'F');
  const events = [hit(eg, 1000), hit(df, 3000), hit(eg, 2000), missed(eg, 'E3'), misheard(df, 'A4')];
  const expected = [
    'Apanhados: 3',
    'Não apanhados: 1',
    '  E + G, ouvi E3',
    'Ouvi outra coisa: 1',
    '  pedi D + F, ouvi A4',
    '',
    'Tempo médio, do mais lento para o mais rápido:',
    '  D + F: 3,0 s (1x)',
    '  E + G: 1,5 s (2x)',
  ].join('\n');
  assert.equal(reportText('pairs', events), expected);
  assert.equal(sessionText({ level: 'pairs', events, progress: null, unsaved: 0 }), expected);
});

test('AC3 names the wrong key with its side when a pair is asked', () => {
  const eg = pairOf('E', 'G');
  assert.equal(wrongKeyText(eg, 'A4'), 'Tocaste A na direita');
  assert.equal(wrongKeyText(eg, 'A5'), 'Tocaste A na direita');
  assert.equal(wrongKeyText(eg, 'E3'), 'Tocaste E na esquerda');
  assert.equal(wrongKeyText(eg, 'F#2'), 'Tocaste F# na esquerda');
});

const riffNote = (letter, before) => ({
  title: letter,
  answer: letter,
  detail: '',
  group: before ? `${before} → ${letter}` : null,
  staff: null,
  riff: { notes: ['E', 'G', 'D'], index: 0 },
});

test('AC7 names a riff note by its letter and lists the slowest change first, with no history', () => {
  const first = riffNote('E', null);
  const eg = riffNote('G', 'E');
  const gd = riffNote('D', 'G');
  const events = [hit(first, null), hit(eg, 1000), hit(gd, 3000), hit(eg, 2000), missed(gd, 'A4'), misheard(eg, 'F4')];
  const expected = [
    'Apanhados: 4',
    'Não apanhados: 1',
    '  D, ouvi A4',
    'Ouvi outra coisa: 1',
    '  pedi G, ouvi F4',
    '',
    'Tempo médio, do mais lento para o mais rápido:',
    '  G → D: 3,0 s (1x)',
    '  E → G: 1,5 s (2x)',
  ].join('\n');
  assert.equal(reportText('riffs', events), expected);
  const progress = [{ asked: 'G', averageMs: 2000, wrongShare: 0 }];
  assert.equal(sessionText({ level: 'riffs', events, progress, unsaved: 0 }), expected);
  assert.equal(sessionText({ level: 'riffs', events, progress: null, unsaved: 2 }), expected);
});
