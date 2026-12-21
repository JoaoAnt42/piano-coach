import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openHistory } from './history.js';

const answer = (overrides) => ({
  at: '2026-12-21T10:00:00.000Z',
  level: 'notes',
  view: 'letter',
  asked: 'E',
  result: 'hit',
  ms: 1000,
  wrong: [],
  ...overrides,
});

const inMemory = (t) => {
  const history = openHistory(':memory:');
  t.after(() => history.close());
  return history;
};

const byKey = (rows) => [...rows].sort((a, b) => a.asked.localeCompare(b.asked));

test('AC3 keeps every answer in a file that is created and read again after closing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'piano-coach-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'nested', 'folder', 'history.db');
  const first = answer({ result: 'missed', ms: null, wrong: ['F4', 'G3'] });
  const second = answer({ asked: 'G', ms: 850.5 });
  const third = answer({ view: 'treble', asked: 'E4', ms: 0 });

  const before = openHistory(path);
  before.save(first);
  before.save(second);
  before.close();
  const after = openHistory(path);
  assert.deepEqual(after.progress('letter'), [{ asked: 'G', averageMs: 850.5, wrongShare: 0 }]);
  after.save(third);
  after.close();

  const raw = new DatabaseSync(path, { readOnly: true });
  const rows = raw.prepare('SELECT * FROM answers ORDER BY id').all();
  raw.close();
  assert.deepEqual(
    rows.map(({ id, wrong, ...rest }) => ({ ...rest, wrong: JSON.parse(wrong) })),
    [first, second, third],
  );
  assert.deepEqual(rows.map((r) => r.id), [rows[0].id, rows[0].id + 1, rows[0].id + 2]);
  assert.equal(typeof rows[0].wrong, 'string');
});

test('AC11 throws when the database cannot be opened', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'piano-coach-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'plain-file');
  writeFileSync(file, 'x');
  assert.throws(() => openHistory(join(file, 'inside', 'history.db')));
});

test('AC5 averages the timed hits of each key and counts the share with a wrong key first', (t) => {
  const history = inMemory(t);
  history.save(answer({ asked: 'E', ms: 1000 }));
  history.save(answer({ asked: 'E', ms: 2000, wrong: ['F4'] }));
  history.save(answer({ asked: 'G', ms: 3000, wrong: ['A3', 'B3'] }));
  assert.deepEqual(byKey(history.progress('letter')), [
    { asked: 'E', averageMs: 1500, wrongShare: 0.5 },
    { asked: 'G', averageMs: 3000, wrongShare: 1 },
  ]);
});

test('AC5 leaves out misses, hits without a time, and keys without a timed hit', (t) => {
  const history = inMemory(t);
  history.save(answer({ asked: 'E', ms: 1000 }));
  history.save(answer({ asked: 'E', result: 'missed', ms: null, wrong: ['F4'] }));
  history.save(answer({ asked: 'E', ms: null }));
  history.save(answer({ asked: 'A', result: 'missed', ms: null }));
  history.save(answer({ asked: 'B', ms: null }));
  assert.deepEqual(history.progress('letter'), [{ asked: 'E', averageMs: 1000, wrongShare: 0 }]);
});

test('AC5 keeps each view apart and gives nothing for an empty history', (t) => {
  const history = inMemory(t);
  assert.deepEqual(history.progress('letter'), []);
  history.save(answer({ view: 'letter', asked: 'E', ms: 1000 }));
  history.save(answer({ view: 'treble', asked: 'E4', ms: 2000 }));
  assert.deepEqual(history.progress('letter'), [{ asked: 'E', averageMs: 1000, wrongShare: 0 }]);
  assert.deepEqual(history.progress('treble'), [{ asked: 'E4', averageMs: 2000, wrongShare: 0 }]);
  assert.deepEqual(history.progress('bass'), []);
});

test('AC5 uses the last 10 hits of a key by id, not by their time', (t) => {
  const history = inMemory(t);
  for (let i = 0; i < 2; i++) history.save(answer({ ms: 1000, at: `2026-12-21T12:0${i}:00.000Z` }));
  for (let i = 0; i < 10; i++) history.save(answer({ ms: 3000, wrong: i < 5 ? ['F4'] : [], at: `2026-12-21T09:0${i}:00.000Z` }));
  assert.deepEqual(history.progress('letter'), [{ asked: 'E', averageMs: 3000, wrongShare: 0.5 }]);
});
