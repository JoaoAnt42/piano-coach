const SPREAD_BINS = 8;
const MARGIN_DB = 6;

export function noiseFloor(spectra) {
  const loudest = spectra[0].map((_, bin) => spectra.reduce((max, db) => Math.max(max, db[bin]), -Infinity));
  if (loudest.every((level) => level === -Infinity)) return null;
  return loudest.map((_, bin) => {
    const near = loudest.subarray(Math.max(0, bin - SPREAD_BINS), bin + SPREAD_BINS + 1);
    return Math.max(...near) + MARGIN_DB;
  });
}
