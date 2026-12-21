const MIN_WEIGHT = 0.5;
const MAX_WEIGHT = 3;

const isEntry = (entry) =>
  typeof entry === 'object' &&
  entry !== null &&
  typeof entry.asked === 'string' &&
  Number.isFinite(entry.averageMs) &&
  Number.isFinite(entry.wrongShare);

export const parseProgress = (body) => (Array.isArray(body) && body.every(isEntry) ? body : null);

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const clamp = (value) => Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, value));

export function keyWeights(progress) {
  if (!progress?.length) return new Map();
  const typical = median(progress.map((p) => p.averageMs));
  return new Map(
    progress.map(({ asked, averageMs, wrongShare }) => {
      const slowness = typical > 0 ? averageMs / typical : 1;
      return [asked, clamp(slowness * (1 + wrongShare))];
    }),
  );
}
