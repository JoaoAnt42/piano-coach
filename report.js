import { noteName } from './detector.js';
import { summarise } from './drill.js';
import { CLEF_NAMES } from './staff.js';

const PROMPT_NAMES = {
  notes: ({ staff, title }) => (staff ? `${noteName(staff.midi)}, ${CLEF_NAMES[staff.clef]}` : title),
  hand: ({ title, group }) => `${title}, ${group.toLowerCase()}`,
  chords: ({ title }) => title,
};

export const seconds = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

export function reportText(level, events) {
  const { hits, missed, misheard, groups } = summarise(events);
  const name = PROMPT_NAMES[level];
  const times = groups.map((g) => `  ${g.group}: ${seconds(g.averageMs)} (${g.count}x)`);
  return [
    `Apanhados: ${hits}`,
    `Não apanhados: ${missed.length}`,
    ...missed.map((e) => `  ${name(e.prompt)}, ouvi ${e.heard ?? 'nada'}`),
    `Ouvi outra coisa: ${misheard.length}`,
    ...misheard.map((e) => `  pedi ${name(e.prompt)}, ouvi ${e.heard}`),
    ...(times.length ? ['', 'Tempo médio, do mais lento para o mais rápido:', ...times] : []),
  ].join('\n');
}

export function wrongKeyText({ staff }, heard) {
  return `Tocaste ${staff ? heard : heard.replace(/\d+$/, '')}`;
}

const FIRST_LEVEL = 'notes';
const COMPARISON_HEADING = 'Comparado com sessões anteriores:';
const UNREADABLE_HISTORY = 'Não consegui ler o histórico.';

const average = (times) => times.reduce((a, b) => a + b, 0) / times.length;

const sessionTimes = (events) => {
  const times = new Map();
  for (const { type, prompt, ms } of events) {
    if (type !== 'hit' || typeof ms !== 'number') continue;
    times.set(prompt.asked, [...(times.get(prompt.asked) ?? []), ms]);
  }
  return [...times]
    .map(([asked, ms]) => ({ asked, averageMs: average(ms) }))
    .sort((a, b) => b.averageMs - a.averageMs);
};

const comparisonLine = ({ asked, averageMs }, progress) => {
  const before = progress.find((p) => p.asked === asked);
  return `  ${asked}: ${seconds(averageMs)} (${before ? `antes ${seconds(before.averageMs)}` : 'primeira vez'})`;
};

const comparisonText = (events, progress) => {
  if (!progress) return UNREADABLE_HISTORY;
  const times = sessionTimes(events);
  if (!times.length) return null;
  return [COMPARISON_HEADING, ...times.map((t) => comparisonLine(t, progress))].join('\n');
};

const unsavedText = (unsaved) =>
  unsaved === 1 ? '1 resposta não ficou gravada.' : `${unsaved} respostas não ficaram gravadas.`;

export function sessionText({ level, events, progress, unsaved }) {
  const report = reportText(level, events);
  if (level !== FIRST_LEVEL) return report;
  const sections = [report, comparisonText(events, progress), unsaved > 0 ? unsavedText(unsaved) : null];
  return sections.filter((section) => section !== null).join('\n\n');
}
