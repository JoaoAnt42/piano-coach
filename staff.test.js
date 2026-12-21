import test from 'node:test';
import assert from 'node:assert/strict';
import { renderStaff, staffStep } from './staff.js';

const WHITE_NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiOf = (name) => WHITE_NAMES[name[0]] + 12 * (Number(name[1]) + 1);
const ledgerLines = (svg) => (svg.match(/class="ledger"/g) ?? []).length;
const whiteKeys = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((m) => [0, 2, 4, 5, 7, 9, 11].includes(m % 12));

const STEPS = {
  treble: { C4: -2, D4: -1, E4: 0, F4: 1, G4: 2, A4: 3, B4: 4, C5: 5, D5: 6, E5: 7, F5: 8, G5: 9, A5: 10 },
  bass: { E2: -2, F2: -1, G2: 0, A2: 1, B2: 2, C3: 3, D3: 4, E3: 5, F3: 6, G3: 7, A3: 8, B3: 9, C4: 10 },
};

for (const [clef, notes] of Object.entries(STEPS)) {
  test(`puts each note on the right line or space in the ${clef} clef`, () => {
    for (const [name, step] of Object.entries(notes)) assert.equal(staffStep(midiOf(name), clef), step, name);
  });

  test(`draws the ledger lines of each note in the ${clef} clef`, () => {
    for (const [name, step] of Object.entries(notes)) {
      const expected = step < 0 ? Math.floor(-step / 2) : Math.max(0, Math.floor((step - 8) / 2));
      assert.equal(ledgerLines(renderStaff({ clef, midi: midiOf(name) })), expected, name);
    }
  });
}

test('draws ledger lines for notes beyond the page range too', () => {
  assert.equal(ledgerLines(renderStaff({ clef: 'treble', midi: midiOf('A3') })), 2);
  assert.equal(ledgerLines(renderStaff({ clef: 'bass', midi: midiOf('E4') })), 2);
});

test('draws each position of the staff differently, and each clef differently', () => {
  const drawn = whiteKeys(midiOf('E4'), midiOf('F5')).map((midi) => renderStaff({ clef: 'treble', midi }));
  assert.ok(drawn.every((svg) => svg.startsWith('<svg')));
  assert.equal(new Set(drawn).size, drawn.length);
  assert.notEqual(renderStaff({ clef: 'treble', midi: 60 }), renderStaff({ clef: 'bass', midi: 60 }));
});
