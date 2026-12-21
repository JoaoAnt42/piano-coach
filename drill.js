const ACCEPT_FRAMES = 3;
const MISHEARD_FRAMES = 8;

export function createDrill({ chords, random = Math.random }) {
  const pickAfter = (current) => {
    const options = chords.filter((c) => c !== current);
    return options[Math.floor(random() * options.length)];
  };

  const events = [];
  let previous = null;
  let target = pickAfter(null);
  let changeStartedAt = null;
  let streak = { name: null, frames: 0 };

  const advance = (event, now) => {
    events.push(event);
    previous = target;
    target = pickAfter(target);
    changeStartedAt = now;
    streak = { name: null, frames: 0 };
    return event;
  };

  return {
    get target() {
      return target;
    },
    events,
    hear(name, now) {
      streak = name === streak.name ? { name, frames: streak.frames + 1 } : { name, frames: 1 };
      if (name === target && streak.frames >= ACCEPT_FRAMES) {
        const ms = changeStartedAt === null ? null : now - changeStartedAt;
        return advance({ type: 'hit', from: previous, to: target, ms }, now);
      }
      if (name && name !== target && name !== previous && streak.frames === MISHEARD_FRAMES) {
        const event = { type: 'misheard', target, heard: name };
        events.push(event);
        return event;
      }
      return null;
    },
    skip(heard) {
      const event = { type: 'missed', from: previous, to: target, heard };
      advance(event, null);
      return event;
    },
  };
}

export function summarise(events) {
  const hits = events.filter((e) => e.type === 'hit');
  const missed = events.filter((e) => e.type === 'missed');
  const changes = new Map();
  for (const { from, to, ms } of hits) {
    if (ms === null) continue;
    const key = `${from} → ${to}`;
    changes.set(key, [...(changes.get(key) ?? []), ms]);
  }
  return {
    hits: hits.length,
    missed: missed.length,
    misheard: events.filter((e) => e.type === 'misheard'),
    missedChords: missed,
    changes: [...changes]
      .map(([change, times]) => ({
        change,
        count: times.length,
        averageMs: times.reduce((a, b) => a + b, 0) / times.length,
      }))
      .sort((a, b) => b.averageMs - a.averageMs),
  };
}
