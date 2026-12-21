const NOISE_MARGIN = 3;
const MIN_GATE = 0.0005;

export function noiseGate(levels) {
  if (levels.every((level) => level === 0)) return null;
  const median = [...levels].sort((a, b) => a - b)[Math.floor(levels.length / 2)];
  return Math.max(median * NOISE_MARGIN, MIN_GATE);
}
