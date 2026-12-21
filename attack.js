const JUMP_RATIO = 1.15;
const WARMUP_FRAMES = 2;

const edgeEnergy = (wave) => {
  let sum = 0;
  for (let i = 1; i < wave.length; i++) {
    const step = wave[i] - wave[i - 1];
    sum += step * step;
  }
  return Math.sqrt(sum / (wave.length - 1));
};

export function createAttackDetector() {
  let older = 0;
  let newer = 0;
  let seen = 0;
  return (wave) => {
    const now = edgeEnergy(wave);
    const attack = seen >= WARMUP_FRAMES && now > JUMP_RATIO * Math.min(older, newer);
    older = newer;
    newer = now;
    seen++;
    return attack;
  };
}
