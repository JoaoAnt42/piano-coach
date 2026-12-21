const ACCEPT_FRAMES = 3;
const WRONG_FRAMES = 8;

const includes = (prompt, key) => Boolean(prompt) && (prompt.includes ?? prompt.accepts)(key);

export function createDrill({ next, wrongFrames = WRONG_FRAMES }) {
  const events = [];
  let previous = null;
  let target = next(null);
  let changeStartedAt = null;
  let accepted = 0;
  let armed = false;
  let lastNamedWasAsked = false;
  let wrong = { name: null, frames: 0 };

  const advance = (event, now) => {
    events.push(event);
    previous = target;
    target = next(target);
    changeStartedAt = now;
    accepted = 0;
    armed = false;
    wrong = { name: null, frames: 0 };
    return event;
  };

  const updateArming = (name, asked, attack) => {
    if (attack) {
      armed = true;
      accepted = 0;
    }
    if (name !== null && !asked && lastNamedWasAsked) armed = false;
    if (name !== null) lastNamedWasAsked = asked;
  };

  const wrongKeyIn = (name) =>
    name?.split('+').find((key) => !includes(target, key) && !includes(previous, key)) ?? null;

  return {
    get target() {
      return target;
    },
    events,
    hear(name, now, attack = false) {
      const asked = target.accepts(name);
      if (target.again) updateArming(name, asked, attack);
      accepted = asked && (armed || !target.again) ? accepted + 1 : 0;
      if (accepted >= ACCEPT_FRAMES) {
        const ms = changeStartedAt === null ? null : now - changeStartedAt;
        return advance({ type: 'hit', prompt: target, ms }, now);
      }
      const key = wrongKeyIn(name);
      wrong = { name: key, frames: key === null ? 0 : key === wrong.name ? wrong.frames + 1 : 1 };
      if (wrong.frames === wrongFrames) {
        const event = { type: 'misheard', prompt: target, heard: key };
        events.push(event);
        return event;
      }
      return null;
    },
    skip(heard) {
      return advance({ type: 'missed', prompt: target, heard }, null);
    },
  };
}

const average = (times) => times.reduce((a, b) => a + b, 0) / times.length;

export function summarise(events, keyOf = (prompt) => prompt.group) {
  const hits = events.filter((e) => e.type === 'hit');
  const times = new Map();
  for (const { prompt, ms } of hits) {
    const key = keyOf(prompt);
    if (typeof ms !== 'number' || !key) continue;
    times.set(key, [...(times.get(key) ?? []), ms]);
  }
  return {
    hits: hits.length,
    missed: events.filter((e) => e.type === 'missed'),
    misheard: events.filter((e) => e.type === 'misheard'),
    groups: [...times]
      .map(([group, ms]) => ({ group, count: ms.length, averageMs: average(ms) }))
      .sort((a, b) => b.averageMs - a.averageMs),
  };
}

export const SESSION_MS = 120000;

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export const timeLeft = (startedAt, now) => Math.max(0, SESSION_MS - (now - startedAt));

export function clockText(ms) {
  const seconds = Math.max(0, Math.ceil(ms / MS_PER_SECOND));
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, '0');
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest}`;
}
