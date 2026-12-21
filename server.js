import http from 'node:http';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openHistory } from './history.js';
import { MAX_WRONG } from './recorder.js';

export const PAGE_FILES = [
  'index.html',
  'api.js',
  'attack.js',
  'detector.js',
  'drill.js',
  'levels.js',
  'mic-source.js',
  'noise-floor.js',
  'progress.js',
  'recorder.js',
  'report.js',
  'staff.js',
];

const HOST = '127.0.0.1';
const PORT = 8123;
const MAX_BODY_BYTES = 10 * 1024;
const LEVELS = ['notes'];
const VIEWS = ['letter', 'treble', 'bass'];
const RESULTS = ['hit', 'missed'];
const KEY_NAME = /^[A-G]\d?$/;
const JSON_TYPE = /^application\/json\s*(;\s*charset=[\w-]+)?\s*$/i;
const CONTENT_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

const isText = (value) => typeof value === 'string';
const isTime = (value) => isText(value) && !Number.isNaN(Date.parse(value));
const isDuration = (value) => value === null || (Number.isFinite(value) && value >= 0);
const isNames = (value) => Array.isArray(value) && value.length <= MAX_WRONG && value.every(isText);

const isAnswer = (body) =>
  typeof body === 'object' &&
  body !== null &&
  !Array.isArray(body) &&
  isTime(body.at) &&
  LEVELS.includes(body.level) &&
  VIEWS.includes(body.view) &&
  isText(body.asked) &&
  KEY_NAME.test(body.asked) &&
  RESULTS.includes(body.result) &&
  isDuration(body.ms) &&
  isNames(body.wrong);

const pick = ({ at, level, view, asked, result, ms, wrong }) => ({ at, level, view, asked, result, ms, wrong });

const send = (response, status, body, headers = {}) => {
  response.writeHead(status, body === undefined ? headers : { 'Content-Type': 'application/json', ...headers });
  response.end(body === undefined ? undefined : JSON.stringify(body));
};

const readBody = (request, response) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        send(response, 413, undefined, { Connection: 'close' });
        request.destroy();
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });

const parseJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

async function postAnswer({ history, request, response }) {
  if (!JSON_TYPE.test(request.headers['content-type'] ?? '')) return send(response, 400);
  const text = await readBody(request, response);
  if (text === null) return undefined;
  const body = parseJson(text);
  if (!isAnswer(body)) return send(response, 400);
  if (!history) return send(response, 500);
  history.save(pick(body));
  return send(response, 204);
}

function getProgress({ history, query, response }) {
  const view = new URLSearchParams(query).get('view');
  if (!VIEWS.includes(view)) return send(response, 400);
  if (!history) return send(response, 500);
  return send(response, 200, history.progress(view));
}

async function getPageFile({ root, path, response }) {
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (!PAGE_FILES.includes(file)) return send(response, 404);
  const extension = file.slice(file.lastIndexOf('.'));
  const content = await readFile(join(root, file));
  response.writeHead(200, { 'Content-Type': CONTENT_TYPES[extension], 'Cache-Control': 'no-cache' });
  return response.end(content);
}

export function createServer({ history, root }) {
  return http.createServer(async (request, response) => {
    const [path, query = ''] = request.url.split('?');
    try {
      if (request.method === 'POST' && path === '/api/answers') await postAnswer({ history, request, response });
      else if (request.method === 'GET' && path === '/api/progress') getProgress({ history, query, response });
      else if (request.method === 'GET') await getPageFile({ root, path, response });
      else send(response, 404);
    } catch (error) {
      console.error(error);
      if (response.headersSent) response.destroy();
      else send(response, error.code === 'ENOENT' ? 404 : 500);
    }
  });
}

export const databasePath = (env) =>
  env.PIANO_COACH_DB || join(env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'piano-coach', 'history.db');

export function openOrNull(path) {
  try {
    return openHistory(path);
  } catch (error) {
    console.error(`History unavailable, answers will not be saved: ${error.message}`);
    return null;
  }
}

const thisFile = fileURLToPath(import.meta.url);

if (process.argv[1] && realpathSync(process.argv[1]) === thisFile) {
  createServer({ history: openOrNull(databasePath(process.env)), root: dirname(thisFile) }).listen(PORT, HOST, () => {
    console.log(`Piano coach at http://localhost:${PORT}`);
  });
}
