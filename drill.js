const ACCEPT_FRAMES = 3;
const WRONG_FRAMES = 8;
const FADED_FRAMES = 8;
const WRONG_FRAMES_TO_DISARM = 5;

export function createDrill({ next, acceptFrames = ACCEPT_FRAMES, wrongFrames = WRONG_FRAMES }) {
  const events = [];
  let previous = null;
  let target = next(null);
  let changeStartedAt = null;
  let accepted = 0;
  let armed = false;
  let lastNamedWasAsked = false;
  let wrongSinceAttack = 0;
  let framesWithoutPrevious = 0;
  let wrong = { name: null, frames: 0 };

  const advance = (event, now) => {
    events.push(event);
    previous = target;
    target = next(target);
    changeStartedAt = now;
    accepted = 0;
    armed = false;
    framesWithoutPrevious = 0;
    wrong = { name: null, frames: 0 };
    return event;
  };

  const updateArming = (name, asked, attack) => {
    if (attack) {
      armed = true;
      accepted = 0;
      wrongSinceAttack = 0;
    }
    if (name === null) return;
    if (!asked) wrongSinceAttack += 1;
    if (!asked && (lastNamedWasAsked || wrongSinceAttack >= WRONG_FRAMES_TO_DISARM)) armed = false;
    lastNamedWasAsked = asked;
  };

  const belongs = (key) => (target.includes ?? target.accepts)(key);
  const lingers = (key) =>
    framesWithoutPrevious < FADED_FRAMES && Boolean((previous?.lingers ?? previous?.accepts)?.(key));

  return {
    get target() {
      return target;
    },
    events,
    hear(name, now, attack = false) {
      const asked = target.accepts(name);
      if (target.again) updateArming(name, asked, attack);
      accepted = asked && (armed || !target.again) ? accepted + 1 : 0;
      if (accepted >= acceptFrames) {
        const ms = changeStartedAt === null ? null : now - changeStartedAt;
        return advance({ type: 'hit', prompt: target, ms }, now);
      }
      const keys = name?.split('+') ?? [];
      if (framesWithoutPrevious < FADED_FRAMES) framesWithoutPrevious = keys.some(lingers) ? 0 : framesWithoutPrevious + 1;
      const key = keys.find((each) => !belongs(each) && !lingers(each)) ?? null;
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
