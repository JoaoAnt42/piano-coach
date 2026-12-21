import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecorder } from './recorder.js';

const NOW = Date.parse('2026-12-21T10:00:00.000Z');
const e = { title: 'E', answer: 'E', group: 'E', asked: 'E', staff: null };
const g = { title: 'G', answer: 'G', group: 'G', asked: 'G', staff: null };
const e4 = { title: '', answer: 'E', group: 'E, clave de sol', asked: 'E4', staff: { clef: 'treble', midi: 64 } };

const hit = (prompt, ms) => ({ type: 'hit', prompt, ms });
const missed = (prompt, heard) => ({ type: 'missed', prompt, heard });
const misheard = (prompt, heard) => ({ type: 'misheard', prompt, heard });

const setup = ({ view = 'letter', send } = {}) => {
  const sent = [];
  const recorder = createRecorder({
    view,
    now: () => NOW,
    send: (answer) => {
      sent.push(answer);
      return send ? send(answer, sent.length) : Promise.resolve();
    },
  });
  return { recorder, sent };
};

test('AC3 sends one answer per hit, with its time, view and the time of the answer', () => {
  const { recorder, sent } = setup({ view: 'treble' });
  recorder.record(hit(e4, 1250));
  recorder.record(hit(e4, null));
  assert.deepEqual(sent, [
    { at: '2026-12-21T10:00:00.000Z', level: 'notes', view: 'treble', asked: 'E4', result: 'hit', ms: 1250, wrong: [] },
    { at: '2026-12-21T10:00:00.000Z', level: 'notes', view: 'treble', asked: 'E4', result: 'hit', ms: null, wrong: [] },
  ]);
});

test('AC3 sends a miss without a time', () => {
  const { recorder, sent } = setup();
  recorder.record(missed(g, 'Em'));
  assert.deepEqual(sent, [
    { at: '2026-12-21T10:00:00.000Z', level: 'notes', view: 'letter', asked: 'G', result: 'missed', ms: null, wrong: [] },
  ]);
});

test('AC3 gathers the wrong keys heard and starts again after each answer', () => {
  const { recorder, sent } = setup();
  recorder.record(misheard(e, 'F4'));
  recorder.record(misheard(e, 'G3'));
  assert.equal(sent.length, 0);
  recorder.record(hit(e, 3000));
  recorder.record(hit(g, 900));
  recorder.record(misheard(g, 'A2'));
  recorder.record(missed(g, null));
  assert.deepEqual(sent.map((a) => a.wrong), [['F4', 'G3'], [], ['A2']]);
});

test('AC3 keeps what was heard on an unfinished prompt out of the answers', () => {
  const { recorder, sent } = setup();
  recorder.record(misheard(e, 'F4'));
  assert.deepEqual(sent, []);
});

test('AC3 sends at most 50 wrong keys, as the server allows', () => {
  const { recorder, sent } = setup();
  for (let i = 0; i < 60; i++) recorder.record(misheard(e, 'F4'));
  recorder.record(hit(e, 1000));
  assert.equal(sent.length, 1);
  assert.ok(sent[0].wrong.length > 0 && sent[0].wrong.length <= 50, String(sent[0].wrong.length));
});

test('AC6 counts the answers that failed to send, without sending them again', async () => {
  const { recorder, sent } = setup({ send: (answer, n) => (n === 2 ? Promise.resolve() : Promise.reject(new Error('down'))) });
  recorder.record(hit(e, 1000));
  recorder.record(hit(g, 1000));
  recorder.record(hit(e, 1000));
  assert.equal(await recorder.unsaved(), 2);
  assert.equal(sent.length, 3);
  assert.equal(await recorder.unsaved(), 2);
});

test('AC6 gives 0 when nothing was recorded or every answer was sent', async () => {
  const { recorder } = setup();
  assert.equal(await recorder.unsaved(), 0);
  recorder.record(hit(e, 1000));
  assert.equal(await recorder.unsaved(), 0);
});

test('AC6 waits for the sends under way before counting', async () => {
  let fail;
  const { recorder } = setup({ send: () => new Promise((resolve, reject) => (fail = reject)) });
  recorder.record(hit(e, 1000));
  let settled = false;
  const counted = recorder.unsaved().then((n) => {
    settled = true;
    return n;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false);
  fail(new Error('timed out'));
  assert.equal(await counted, 1);
});
