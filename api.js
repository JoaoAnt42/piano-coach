import { parseProgress } from './progress.js';

const PROGRESS_TIMEOUT_MS = 2000;
const SEND_TIMEOUT_MS = 3000;

export async function readProgress(view, { fetch = globalThis.fetch, timeoutMs = PROGRESS_TIMEOUT_MS } = {}) {
  try {
    const response = await fetch(`/api/progress?view=${view}`, { signal: AbortSignal.timeout(timeoutMs) });
    return response.ok ? parseProgress(await response.json()) : null;
  } catch {
    return null;
  }
}

export async function sendAnswer(answer, { fetch = globalThis.fetch, timeoutMs = SEND_TIMEOUT_MS } = {}) {
  const response = await fetch('/api/answers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(answer),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status !== 204) throw new Error(`HTTP ${response.status}`);
}
