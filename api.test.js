import test from 'node:test';
import assert from 'node:assert/strict';
import { readProgress, sendAnswer } from './api.js';

const reply = (status, body) => async () => new Response(body, { status });
const hang = (url, { signal }) =>
  new Promise((resolve, reject) => {
    const keepAlive = setInterval(() => {}, 1000);
    signal.addEventListener('abort', () => {
      clearInterval(keepAlive);
      reject(signal.reason);
    });
  });

test('AC10 reads the progress of a view', async () => {
  const progress = [{ asked: 'E', averageMs: 1200, wrongShare: 0 }];
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    return new Response(JSON.stringify(progress));
  };
  assert.deepEqual(await readProgress('treble', { fetch }), progress);
  assert.deepEqual(urls, ['/api/progress?view=treble']);
});

test('AC10 gives null when the progress cannot be read', async () => {
  const down = async () => {
    throw new TypeError('Failed to fetch');
  };
  const cases = { down, hang, error: reply(500, '[]'), html: reply(200, '<p>'), 'error body': reply(200, '{"error":"x"}') };
  for (const [name, fetch] of Object.entries(cases)) {
    assert.equal(await readProgress('letter', { fetch, timeoutMs: 20 }), null, name);
  }
});

test('AC6 sends an answer as JSON', async () => {
  const requests = [];
  const fetch = async (url, { method, headers, body }) => {
    requests.push({ url, method, headers, body });
    return new Response(null, { status: 204 });
  };
  await sendAnswer({ asked: 'E' }, { fetch });
  assert.deepEqual(requests, [
    { url: '/api/answers', method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"asked":"E"}' },
  ]);
});

test('AC6 fails when the answer was not saved', async () => {
  for (const [name, fetch] of Object.entries({ hang, error: reply(500), 'not the server': reply(200, 'ok') })) {
    await assert.rejects(sendAnswer({ asked: 'E' }, { fetch, timeoutMs: 20 }), undefined, name);
  }
});
