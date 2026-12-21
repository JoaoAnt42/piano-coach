const ACCEPT_FRAMES = 3;
const WRONG_FRAMES = 8;

export function createDrill({ next, wrongFrames = WRONG_FRAMES }) {
  const events = [];
  let previous = null;
  let target = next(null);
  let changeStartedAt = null;
  let accepted = 0;
  let wrong = { name: null, frames: 0 };

  const advance = (event, now) => {
    events.push(event);
    previous = target;
    target = next(target);
    changeStartedAt = now;
    accepted = 0;
    wrong = { name: null, frames: 0 };
    return event;
  };

  const isWrong = (name) => Boolean(name) && !target.accepts(name) && !previous?.accepts(name);

  return {
    get target() {
      return target;
    },
    events,
    hear(name, now) {
      accepted = target.accepts(name) ? accepted + 1 : 0;
      if (accepted >= ACCEPT_FRAMES) {
        const ms = changeStartedAt === null ? null : now - changeStartedAt;
        return advance({ type: 'hit', prompt: target, ms }, now);
      }
      const repeated = name === wrong.name ? wrong.frames + 1 : 1;
      wrong = isWrong(name) ? { name, frames: repeated } : { name: null, frames: 0 };
      if (wrong.frames === wrongFrames) {
        const event = { type: 'misheard', prompt: target, heard: name };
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

export function summarise(events) {
  const hits = events.filter((e) => e.type === 'hit');
  const times = new Map();
  for (const { prompt, ms } of hits) {
    if (typeof ms !== 'number' || !prompt.group) continue;
    times.set(prompt.group, [...(times.get(prompt.group) ?? []), ms]);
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

export const SESSION_MS = 0;
export const timeLeft = () => undefined;
export const clockText = () => undefined;
