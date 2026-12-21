const SPREAD_BINS = 8;
const MARGIN_DB = 15;
const QUIET_SHARE = 0.25;

export function noiseFloor(spectra) {
  if (spectra.every((db) => db.every((level) => level === -Infinity))) return null;
  const readings = new Float32Array(spectra.length);
  const usual = spectra[0].map((_, bin) => {
    spectra.forEach((db, i) => (readings[i] = db[bin]));
    return readings.sort()[Math.floor(spectra.length * QUIET_SHARE)];
  });
  return usual.map((_, bin) => {
    const near = usual.subarray(Math.max(0, bin - SPREAD_BINS), bin + SPREAD_BINS + 1);
    return Math.max(...near) + MARGIN_DB;
  });
}
