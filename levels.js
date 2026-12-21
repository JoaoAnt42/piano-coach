const empty = () => ({ accepts: () => false, title: '', detail: '', answer: '', group: '', staff: null });

export const LEVELS = {
  notes: { next: empty },
  hand: { next: empty },
  chords: { next: empty },
};
