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

export const sessionText = () => '';
