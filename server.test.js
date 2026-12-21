import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHistory } from './history.js';
import { PAGE_FILES, createServer, databasePath, openOrNull } from './server.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const JSON_TYPE = 'application/json';

const answer = {
  at: '2026-12-21T10:00:00.000Z',
  level: 'notes',
  view: 'letter',
  asked: 'E',
  result: 'hit',
  ms: 1200,
  wrong: ['F4'],
};

const fakeHistory = (overrides = {}) => {
  const saved = [];
  return { saved, save: (a) => saved.push(a), progress: () => [], close() {}, ...overrides };
};

const start = async (t, options) => {
  const server = createServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return server.address().port;
};

const request = (port, { method = 'GET', path = '/', headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end(body);
  });

const post = (port, body, type = JSON_TYPE) =>
  request(port, { method: 'POST', path: '/api/answers', headers: type === null ? {} : { 'content-type': type }, body });

const without = (field) => JSON.stringify(Object.fromEntries(Object.entries(answer).filter(([key]) => key !== field)));
const with_ = (changes) => JSON.stringify({ ...answer, ...changes });

const normalise = (name) => name.replace(/^\.?\//, '');

const importsOf = (file) => {
  const source = readFileSync(join(ROOT, file), 'utf8');
  const found = [...source.matchAll(/(?:from|import)\s*\(?\s*['"](\.\/[^'"]+)['"]|(?:src|href)="(\.?\/?[^":#]+)"/g)];
  return found.map((m) => normalise(m[1] ?? m[2]));
};

const pageClosure = () => {
  const seen = new Set(['index.html']);
  const queue = ['index.html'];
  while (queue.length) {
    for (const file of importsOf(queue.shift())) {
      if (seen.has(file)) continue;
      seen.add(file);
      queue.push(file);
    }
  }
  return [...seen];
};

test('AC8 saves a valid answer and answers 204, with or without a charset', async (t) => {
  const history = fakeHistory();
  const port = await start(t, { history, root: ROOT });
  const variants = [JSON_TYPE, 'application/json; charset=utf-8', 'application/json;charset=UTF-8'];
  for (const type of variants) assert.equal((await post(port, JSON.stringify(answer), type)).status, 204, type);
  const edges = [{ ms: null, wrong: [] }, { ms: 0 }, { wrong: Array.from({ length: 50 }, () => 'F4') }, { view: 'treble', asked: 'E4' }, { view: 'bass', asked: 'C2' }];
  for (const changes of edges) assert.equal((await post(port, with_(changes))).status, 204, JSON.stringify(changes));
  assert.equal(history.saved.length, variants.length + edges.length);
  assert.deepEqual(history.saved[0], answer);
});

test('AC8 answers 400 and saves nothing for a malformed or wrong request', async (t) => {
  const history = fakeHistory();
  const port = await start(t, { history, root: ROOT });
  const valid = JSON.stringify(answer);
  const cases = {
    'malformed json': [valid.slice(0, -1)],
    'empty body': [''],
    'not json': ['hello'],
    'null': ['null'],
    'array': [`[${valid}]`],
    'string': ['"x"'],
    'text/plain': [valid, 'text/plain'],
    'form': [valid, 'application/x-www-form-urlencoded'],
    'no content type': [valid, null],
    'lookalike type': [valid, 'application/jsonp'],
    'missing at': [without('at')],
    'missing level': [without('level')],
    'missing view': [without('view')],
    'missing asked': [without('asked')],
    'missing result': [without('result')],
    'missing ms': [without('ms')],
    'missing wrong': [without('wrong')],
    'at not a string': [with_({ at: 5 })],
    'at not a time': [with_({ at: 'yesterday' })],
    'level not a string': [with_({ level: 1 })],
    'view not a string': [with_({ view: 1 })],
    'asked not a string': [with_({ asked: 5 })],
    'result not a string': [with_({ result: true })],
    'ms a string': [with_({ ms: '1200' })],
    'ms infinite': ['{"at":"2026-12-21T10:00:00.000Z","level":"notes","view":"letter","asked":"E","result":"hit","ms":1e999,"wrong":[]}'],
    'wrong not an array': [with_({ wrong: 'F4' })],
    'wrong not names': [with_({ wrong: [4] })],
    'unknown level': [with_({ level: 'hand' })],
    'unknown view': [with_({ view: 'piano' })],
    'unknown result': [with_({ result: 'maybe' })],
    'negative ms': [with_({ ms: -1 })],
    'too many wrong': [with_({ wrong: Array.from({ length: 51 }, () => 'F4') })],
    'asked not a name': [with_({ asked: 'Z9' })],
    'empty asked': [with_({ asked: '' })],
  };
  for (const [label, [body, type]] of Object.entries(cases)) {
    const { status } = await post(port, body, type === undefined ? JSON_TYPE : type);
    assert.equal(status, 400, label);
  }
  assert.deepEqual(history.saved, []);
});

test('AC8 answers 413 and saves nothing for a body over 10 KB', async (t) => {
  const history = fakeHistory();
  const port = await start(t, { history, root: ROOT });
  const { status } = await post(port, with_({ asked: 'E'.repeat(11 * 1024) }));
  assert.equal(status, 413);
  assert.deepEqual(history.saved, []);
});

test('AC8 answers 500 when the database fails', async (t) => {
  const failing = fakeHistory({
    save: () => {
      throw new Error('disk full');
    },
    progress: () => {
      throw new Error('disk full');
    },
  });
  const port = await start(t, { history: failing, root: ROOT });
  assert.equal((await post(port, JSON.stringify(answer))).status, 500);
  assert.equal((await request(port, { path: '/api/progress?view=letter' })).status, 500);
});

test('AC5 answers the progress of a view as a list, and 400 for an unknown view', async (t) => {
  const history = openHistory(':memory:');
  t.after(() => history.close());
  const port = await start(t, { history, root: ROOT });
  assert.equal((await post(port, with_({ asked: 'E', ms: 1000, wrong: [] }))).status, 204);
  assert.equal((await post(port, with_({ asked: 'E', ms: 2000, wrong: ['F4'] }))).status, 204);
  const letter = await request(port, { path: '/api/progress?view=letter' });
  assert.equal(letter.status, 200);
  assert.deepEqual(JSON.parse(letter.body), [{ asked: 'E', averageMs: 1500, wrongShare: 0.5 }]);
  assert.deepEqual(JSON.parse((await request(port, { path: '/api/progress?view=treble' })).body), []);
  for (const path of ['/api/progress?view=piano', '/api/progress?view=', '/api/progress']) {
    assert.equal((await request(port, { path })).status, 400, path);
  }
});

test('AC11 still serves the page when the database did not open, and reports the failures', async (t) => {
  const port = await start(t, { history: null, root: ROOT });
  const page = await request(port, { path: '/' });
  assert.equal(page.status, 200);
  assert.deepEqual(page.body, readFileSync(join(ROOT, 'index.html')));
  assert.equal((await post(port, JSON.stringify(answer))).status, 500);
  assert.equal((await request(port, { path: '/api/progress?view=letter' })).status, 500);
});

test('AC9 serves the page and every module it imports, unchanged and not cached', async (t) => {
  const port = await start(t, { history: null, root: ROOT });
  const files = pageClosure();
  assert.ok(files.length > 6, files.join(', '));
  for (const file of [...files, 'recorder.js', 'progress.js']) {
    assert.ok(PAGE_FILES.map(normalise).includes(file), `PAGE_FILES lacks ${file}`);
  }
  for (const file of files) {
    const res = await request(port, { path: `/${file}` });
    assert.equal(res.status, 200, file);
    assert.deepEqual(res.body, readFileSync(join(ROOT, file)), file);
    assert.equal(res.headers['cache-control'], 'no-cache', file);
  }
  const root = await request(port, { path: '/' });
  assert.deepEqual(root.body, readFileSync(join(ROOT, 'index.html')));
  assert.equal(root.headers['cache-control'], 'no-cache');
  const withQuery = await request(port, { path: '/index.html?v=2' });
  assert.equal(withQuery.status, 200);
  assert.deepEqual(withQuery.body, readFileSync(join(ROOT, 'index.html')));
});

test('AC9 does not serve the tests, the server, the history, or the readme', async (t) => {
  const port = await start(t, { history: null, root: ROOT });
  const hidden = ['server.js', 'history.js', 'server.test.js', 'drill.test.js', 'test-signal.js', 'package.json', 'README.md', 'CLAUDE.local.md'];
  for (const file of hidden) {
    assert.equal(PAGE_FILES.map(normalise).includes(file), false, `PAGE_FILES has ${file}`);
    assert.equal((await request(port, { path: `/${file}` })).status, 404, file);
    assert.equal((await request(port, { path: `/${file}?x=index.html` })).status, 404, `${file} with a query`);
  }
  assert.equal((await request(port, { path: '/api/answers' })).status, 404);
});

test('AC9 does not serve anything outside the folder, also when the path is encoded', async (t) => {
  const outer = mkdtempSync(join(tmpdir(), 'piano-coach-'));
  t.after(() => rmSync(outer, { recursive: true, force: true }));
  const site = join(outer, 'site');
  mkdirSync(site);
  writeFileSync(join(outer, 'secret.txt'), 'OUTSIDE-SECRET');
  writeFileSync(join(site, 'CLAUDE.local.md'), 'LOCAL-SECRET');
  writeFileSync(join(site, 'index.html'), '<p>page</p>');
  const port = await start(t, { history: null, root: site });
  const page = await request(port, { path: '/index.html' });
  assert.equal(page.status, 200);
  assert.equal(page.body.toString(), '<p>page</p>');
  const paths = [
    '/CLAUDE.local.md',
    '/../secret.txt',
    '/../../secret.txt',
    '/%2e%2e/secret.txt',
    '/%2E%2E/secret.txt',
    '/..%2fsecret.txt',
    '/%2e%2e%2fsecret.txt',
    '/..%5csecret.txt',
    '/%252e%252e/secret.txt',
    '/index.html/../secret.txt',
    '/index.html/../CLAUDE.local.md',
    '/../site/CLAUDE.local.md',
    '//secret.txt',
    '/../../../../../../etc/passwd',
    '/%2e%2e/%2e%2e/%2e%2e/%2e%2e/etc/passwd',
    '/index.html%00.js',
  ];
  for (const path of paths) {
    const res = await request(port, { path });
    assert.equal(res.status, 404, path);
    assert.doesNotMatch(res.body.toString(), /SECRET|root:/, path);
  }
});

test('AC3 keeps the history in the data folder unless told otherwise, also when a variable is empty', () => {
  const inHome = join(homedir(), '.local', 'share', 'piano-coach', 'history.db');
  assert.equal(databasePath({}), inHome);
  assert.equal(databasePath({ XDG_DATA_HOME: '', PIANO_COACH_DB: '' }), inHome);
  assert.equal(databasePath({ XDG_DATA_HOME: '/data' }), join('/data', 'piano-coach', 'history.db'));
  assert.equal(databasePath({ XDG_DATA_HOME: '/data', PIANO_COACH_DB: '/x/y.db' }), '/x/y.db');
});

test('AC11 carries on without a history when the database cannot be opened', (t) => {
  t.mock.method(console, 'error', () => {});
  assert.equal(openOrNull(join(fileURLToPath(import.meta.url), 'history.db')), null);
  assert.equal(console.error.mock.callCount(), 1);
});

test('AC8 reads a body of exactly 10 KB', async (t) => {
  const history = fakeHistory();
  const port = await start(t, { history, root: ROOT });
  const body = JSON.stringify(answer).padEnd(10 * 1024);
  assert.equal((await post(port, body)).status, 204);
  assert.equal((await post(port, `${body} `)).status, 413);
  assert.equal(history.saved.length, 1);
});
