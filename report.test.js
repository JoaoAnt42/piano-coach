import test from 'node:test';
import assert from 'node:assert/strict';
import { reportText, wrongKeyText } from './report.js';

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
