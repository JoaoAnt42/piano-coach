const CLEF_PATHS = {
  treble: 'M185 -245Q185 -197 212 -165Q238 -133 287 -133Q329 -133 356 -164Q382 -194 382 -236Q382 -272 357 -299Q332 -326 292 -326H282Q308 -365 364 -365Q433 -365 472 -320Q511 -275 511 -205Q511 -188 507 -160Q503 -131 493 -91Q483 -51 478 -25Q472 1 470 12Q436 2 390 2Q304 2 222 52Q142 102 96 184Q50 266 50 361Q50 451 91 530Q132 609 192 675Q253 741 314 801Q300 854 291 906Q282 958 282 1012Q282 1059 288 1100Q295 1142 307 1177Q320 1217 341 1252Q362 1288 386 1311Q409 1334 427 1334Q451 1334 493 1249Q514 1206 524 1156Q534 1106 534 1049Q534 978 515 908Q496 837 460 775Q423 713 372 666L407 498Q422 500 432 501Q442 502 447 502Q508 502 556 468Q604 433 632 377Q661 321 661 254Q661 177 622 116Q582 54 503 25Q508 8 532 -117Q538 -147 541 -164Q544 -182 545 -195Q546 -208 546 -225Q546 -275 522 -314Q497 -354 456 -376Q414 -398 363 -398Q311 -398 271 -378Q231 -359 208 -324Q185 -290 185 -245ZM380 31Q400 31 420 35Q441 39 464 45L398 379Q371 373 347 354Q323 334 308 306Q294 279 294 248Q294 223 307 196Q320 170 339 154Q352 142 365 136Q380 129 380 123Q380 120 370 117Q332 126 302 151Q271 176 254 212Q236 247 236 287Q236 330 254 370Q271 410 302 442Q334 474 374 490L345 641Q229 547 174 456Q120 366 120 277Q120 212 154 156Q188 100 247 66Q306 31 380 31ZM495 55Q593 97 593 227Q593 270 571 306Q549 341 512 362Q475 383 429 383ZM341 826Q364 838 390 870Q416 903 440 945Q464 987 479 1030Q494 1072 494 1106Q494 1142 483 1163Q472 1184 445 1184Q421 1184 398 1162Q376 1140 358 1104Q341 1067 331 1022Q321 977 321 930Q321 898 328 872Q334 846 341 826Z',
  bass: 'M50 123Q216 231 288 301Q336 348 373 408Q410 469 432 536Q453 603 453 669Q453 728 435 774Q417 819 383 845Q349 871 302 871Q284 871 264 867Q245 863 224 855Q181 839 158 814Q135 788 135 765Q135 756 143 752Q151 748 158 748Q168 748 183 752Q190 754 196 755Q203 756 210 756Q248 756 272 734Q296 711 296 674Q296 638 266 612Q236 586 195 586Q146 586 111 617Q76 648 76 697Q76 756 109 802Q142 848 198 874Q255 900 324 900Q400 900 460 867Q520 834 556 776Q591 719 591 646Q591 551 538 464Q511 419 476 379Q442 339 389 298Q336 256 256 208Q176 160 57 101ZM648 496Q632 511 632 534Q632 557 648 573Q664 589 687 589Q710 589 726 573Q742 557 742 534Q742 511 726 496Q710 480 687 480Q664 480 648 496ZM648 716Q632 731 632 754Q632 777 648 793Q664 809 687 809Q710 809 726 793Q742 777 742 754Q742 731 726 716Q710 700 687 700Q664 700 648 716Z',
};

export const CLEF_NAMES = { treble: 'clave de sol', bass: 'clave de fá' };

const CLEFS = {
  treble: { bottomMidi: 64, anchorStep: 2, anchorGlyphY: 250, x: 14 },
  bass: { bottomMidi: 43, anchorStep: 6, anchorGlyphY: 644, x: 12 },
};

const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const STEP_HEIGHT = 10;
const TOP_STEP = 13;
const BOTTOM_STEP = -5;
const WIDTH = 250;
const NOTE_X = 185;
const NOTE_RX = 15;
const NOTE_RY = 10;
const LEDGER_HALF = 24;
const GLYPH_SCALE = (2 * STEP_HEIGHT) / 250;

const diatonic = (midi) => 7 * Math.floor(midi / 12) + WHITE_INDEX[midi % 12];
const stepY = (step) => (TOP_STEP - step) * STEP_HEIGHT;
const line = (step, from, to, className) =>
  `<line${className ? ` class="${className}"` : ''} x1="${from}" x2="${to}" y1="${stepY(step)}" y2="${stepY(step)}"/>`;

export function staffStep(midi, clef) {
  return diatonic(midi) - diatonic(CLEFS[clef].bottomMidi);
}

function ellipsePath(cx, cy, rx, ry, angle) {
  const radians = (angle * Math.PI) / 180;
  const dx = rx * Math.cos(radians);
  const dy = rx * Math.sin(radians);
  const arc = `A${rx} ${ry} ${angle} 1 0`;
  return `M${cx - dx} ${cy - dy}${arc} ${cx + dx} ${cy + dy}${arc} ${cx - dx} ${cy - dy}Z`;
}

function wholeNote(cx, cy) {
  const d = ellipsePath(cx, cy, NOTE_RX, NOTE_RY, -18) + ellipsePath(cx, cy, 4.5, 8.5, 35);
  return `<path fill="currentColor" fill-rule="evenodd" stroke="none" d="${d}"/>`;
}

export function renderStaff({ clef, midi }) {
  const { anchorStep, anchorGlyphY, x } = CLEFS[clef];
  const step = staffStep(midi, clef);
  const lines = [0, 2, 4, 6, 8].map((s) => line(s, 4, WIDTH - 4)).join('');
  const ledgers = [];
  for (let s = -2; s >= step; s -= 2) ledgers.push(s);
  for (let s = 10; s <= step; s += 2) ledgers.push(s);
  const ledgerLines = ledgers.map((s) => line(s, NOTE_X - LEDGER_HALF, NOTE_X + LEDGER_HALF, 'ledger')).join('');
  const clefTransform = `translate(${x} ${stepY(anchorStep) + anchorGlyphY * GLYPH_SCALE}) scale(${GLYPH_SCALE} -${GLYPH_SCALE})`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${stepY(BOTTOM_STEP)}" role="img" aria-label="Pauta em ${CLEF_NAMES[clef]} com uma nota" fill="none" stroke="currentColor" stroke-width="1.6">` +
    lines +
    ledgerLines +
    `<path fill="currentColor" stroke="none" transform="${clefTransform}" d="${CLEF_PATHS[clef]}"/>` +
    wholeNote(NOTE_X, stepY(step)) +
    `</svg>`
  );
}
