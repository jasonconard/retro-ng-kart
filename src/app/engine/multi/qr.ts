/**
 * A small QR code encoder (ISO/IEC 18004), enough for a party's link: byte mode
 * (UTF-8), error correction level M, versions 1 to 10 (up to 213 bytes), the mask
 * with the lowest penalty. No library: the game's own, tested against known codes
 * (qr.spec.ts).
 */

export interface QrCode {
  /** Modules per side (21 for version 1, +4 a version) */
  size: number;
  version: number;
  mask: number;
  /** Dark modules, row by row (index: y * size + x) */
  modules: Uint8Array;
}

/**
 * Level M, by version (index 0: version 1): ECC codewords per block, then the
 * blocks' groups (count, data codewords each)
 */
const LEVEL_M: readonly (readonly [number, number, number, number?, number?])[] =
  [
    [10, 1, 16],
    [16, 1, 28],
    [26, 1, 44],
    [18, 2, 32],
    [24, 2, 43],
    [16, 4, 27],
    [18, 4, 31],
    [22, 2, 38, 2, 39],
    [22, 3, 36, 2, 37],
    [26, 4, 43, 1, 44],
  ];

/** The alignment patterns' centers, by version */
const ALIGNMENT: readonly (readonly number[])[] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

/** Level M's two bits in the format information */
const FORMAT_M = 0;
/** The bytes padding the data */
const PAD = [0xec, 0x11];

export const QR_MAX_VERSION = LEVEL_M.length;

function dataCodewords(version: number): number {
  const [, count1, data1, count2 = 0, data2 = 0] = LEVEL_M[version - 1];
  return count1 * data1 + count2 * data2;
}

/** The bytes a version can hold (byte mode) */
export function qrCapacity(version: number): number {
  const header = 4 + (version < 10 ? 8 : 16);
  return Math.floor((dataCodewords(version) * 8 - header) / 8);
}

// ---- Reed-Solomon over GF(256), polynomial 0x11D ----

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x1_00) {
      x ^= 0x1_1d;
    }
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255];
  }
}

function multiply(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

/** The generator polynomial of `degree` (its coefficients, highest first, the 1 left out) */
function generator(degree: number): Uint8Array {
  const poly = new Uint8Array(degree);
  poly[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      poly[j] = multiply(poly[j], root);
      if (j + 1 < degree) {
        poly[j] ^= poly[j + 1];
      }
    }
    root = multiply(root, 2);
  }
  return poly;
}

/** The ECC codewords of a block */
export function reedSolomon(data: ArrayLike<number>, degree: number): Uint8Array {
  const gen = generator(degree);
  const result = new Uint8Array(degree);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ result[0];
    result.copyWithin(0, 1);
    result[degree - 1] = 0;
    for (let j = 0; j < degree; j++) {
      result[j] ^= multiply(gen[j], factor);
    }
  }
  return result;
}

// ---- The codewords ----

function bitsToBytes(bits: number[]): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) {
      byte = (byte << 1) | (bits[i + j] ?? 0);
    }
    bytes.push(byte);
  }
  return bytes;
}

/** The data codewords: mode, count, the bytes, the terminator, the padding */
function dataBytes(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) {
      bits.push((value >>> i) & 1);
    }
  };
  put(0b0100, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) {
    put(byte, 8);
  }
  const capacity = dataCodewords(version) * 8;
  put(0, Math.min(4, capacity - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  const result = bitsToBytes(bits);
  for (let k = 0; result.length < capacity / 8; k++) {
    result.push(PAD[k % 2]);
  }
  return result;
}

/** The final sequence: the blocks' data interleaved, then their ECC interleaved */
function interleave(data: number[], version: number): number[] {
  const [degree, count1, data1, count2 = 0, data2 = 0] = LEVEL_M[version - 1];
  const blocks: number[][] = [];
  let at = 0;
  for (let b = 0; b < count1 + count2; b++) {
    const length = b < count1 ? data1 : data2;
    blocks.push(data.slice(at, at + length));
    at += length;
  }
  const eccs = blocks.map((block) => [...reedSolomon(block, degree)]);
  const result: number[] = [];
  const longest = Math.max(data1, data2);
  for (let i = 0; i < longest; i++) {
    for (const block of blocks) {
      if (i < block.length) {
        result.push(block[i]);
      }
    }
  }
  for (let i = 0; i < degree; i++) {
    for (const ecc of eccs) {
      result.push(ecc[i]);
    }
  }
  return result;
}

// ---- The matrix ----

class Matrix {
  readonly modules: Uint8Array;
  readonly fixed: Uint8Array;

  constructor(readonly size: number) {
    this.modules = new Uint8Array(size * size);
    this.fixed = new Uint8Array(size * size);
  }

  /** A function module (x: column, y: row) */
  set(x: number, y: number, dark: boolean) {
    const index = y * this.size + x;
    this.modules[index] = dark ? 1 : 0;
    this.fixed[index] = 1;
  }

  dark(x: number, y: number): boolean {
    return this.modules[y * this.size + x] === 1;
  }
}

function drawFinder(matrix: Matrix, cx: number, cy: number) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= matrix.size || y >= matrix.size) {
        continue;
      }
      const ring = Math.max(Math.abs(dx), Math.abs(dy));
      matrix.set(x, y, ring !== 2 && ring !== 4);
    }
  }
}

function drawAlignment(matrix: Matrix, cx: number, cy: number) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      matrix.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
}

/** The format information (`reserve`: its places only, light) */
function drawFormat(matrix: Matrix, mask: number, reserve = false) {
  const data = (FORMAT_M << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x5_37);
  }
  const bits = ((data << 10) | rem) ^ 0x54_12;
  const bit = (i: number) => !reserve && ((bits >>> i) & 1) === 1;
  const size = matrix.size;
  // (around the top left finder)
  for (let i = 0; i <= 5; i++) {
    matrix.set(8, i, bit(i));
  }
  matrix.set(8, 7, bit(6));
  matrix.set(8, 8, bit(7));
  matrix.set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) {
    matrix.set(14 - i, 8, bit(i));
  }
  // (the copy, by the two other finders)
  for (let i = 0; i < 8; i++) {
    matrix.set(size - 1 - i, 8, bit(i));
  }
  for (let i = 8; i < 15; i++) {
    matrix.set(8, size - 15 + i, bit(i));
  }
  // (the dark module)
  matrix.set(8, size - 8, true);
}

/** The version information, from version 7 (`reserve`: its places only, light) */
function drawVersion(matrix: Matrix, version: number, reserve = false) {
  if (version < 7) {
    return;
  }
  let rem = version;
  for (let i = 0; i < 12; i++) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f_25);
  }
  const bits = (version << 12) | rem;
  for (let i = 0; i < 18; i++) {
    const dark = !reserve && ((bits >>> i) & 1) === 1;
    const a = matrix.size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    matrix.set(a, b, dark);
    matrix.set(b, a, dark);
  }
}

function drawFunctions(matrix: Matrix, version: number) {
  const size = matrix.size;
  for (let i = 0; i < size; i++) {
    matrix.set(6, i, i % 2 === 0);
    matrix.set(i, 6, i % 2 === 0);
  }
  drawFinder(matrix, 3, 3);
  drawFinder(matrix, size - 4, 3);
  drawFinder(matrix, 3, size - 4);
  const centers = ALIGNMENT[version - 1];
  const last = centers.length - 1;
  for (let i = 0; i <= last; i++) {
    for (let j = 0; j <= last; j++) {
      // (not over the finders)
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === last) ||
        (i === last && j === 0)
      ) {
        continue;
      }
      drawAlignment(matrix, centers[i], centers[j]);
    }
  }
  // (the format's and the version's places reserved: drawn once the mask is chosen,
  // the masks scored without them, as the reference encoders)
  drawFormat(matrix, 0, true);
  drawVersion(matrix, version, true);
}

function drawData(matrix: Matrix, codewords: number[]) {
  const size = matrix.size;
  const total = codewords.length * 8;
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right = 5;
    }
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const y = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const index = y * size + x;
        if (matrix.fixed[index] || i >= total) {
          continue;
        }
        matrix.modules[index] = (codewords[i >>> 3] >>> (7 - (i & 7))) & 1;
        i++;
      }
    }
  }
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function applyMask(matrix: Matrix, mask: number) {
  const size = matrix.size;
  const test = MASKS[mask];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      if (!matrix.fixed[index] && test(x, y)) {
        matrix.modules[index] ^= 1;
      }
    }
  }
}

const FINDER_LIKE = [1, 0, 1, 1, 1, 0, 1];

/** All light from `from` to `to` (excluded), the outside of the symbol light */
function light(line: Uint8Array, from: number, to: number): boolean {
  for (let k = Math.max(0, from); k < Math.min(line.length, to); k++) {
    if (line[k]) {
      return false;
    }
  }
  return true;
}

/** A row's (or column's) finder-like patterns: 40 points each */
function finderLike(line: Uint8Array): number {
  let score = 0;
  const size = line.length;
  let index = 0;
  while (index <= size - 7) {
    let found = true;
    for (let k = 0; k < 7 && found; k++) {
      found = line[index + k] === FINDER_LIKE[k];
    }
    if (!found) {
      index++;
      continue;
    }
    if (
      index === 0 ||
      index === size - 7 ||
      light(line, index - 4, index) ||
      light(line, index + 7, index + 11)
    ) {
      score += 40;
      index += 7;
    } else {
      // (its last dark three may start the next one)
      index += 4;
    }
  }
  return score;
}

/** The mask's penalty (the standard's four rules): the lowest is used */
export function penalty(modules: Uint8Array, size: number): number {
  let score = 0;
  const at = (x: number, y: number) => modules[y * size + x];
  // Rule 1: runs of 5 or more of a colour, in rows and columns
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < size; a++) {
      let run = 0;
      let colour = -1;
      for (let b = 0; b < size; b++) {
        const value = pass === 0 ? at(b, a) : at(a, b);
        if (value === colour) {
          run++;
        } else {
          if (run >= 5) {
            score += run - 2;
          }
          colour = value;
          run = 1;
        }
      }
      if (run >= 5) {
        score += run - 2;
      }
    }
  }
  // Rule 2: 2×2 blocks of a colour
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const value = at(x, y);
      if (
        value === at(x + 1, y) &&
        value === at(x, y + 1) &&
        value === at(x + 1, y + 1)
      ) {
        score += 3;
      }
    }
  }
  // Rule 3: what looks like a finder (1:1:3:1:1, 4 light modules on a side: the
  // quiet zone around the symbol is light)
  const line = new Uint8Array(size);
  for (let a = 0; a < size; a++) {
    for (let b = 0; b < size; b++) {
      line[b] = at(b, a);
    }
    score += finderLike(line);
    for (let b = 0; b < size; b++) {
      line[b] = at(a, b);
    }
    score += finderLike(line);
  }
  // Rule 4: the share of dark modules, away from half
  let dark = 0;
  for (const value of modules) {
    dark += value;
  }
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

/**
 * The QR code of a text (UTF-8, level M), the smallest version holding it; `mask`
 * forced (tests) or the one of lowest penalty. Throws when the text is too long.
 */
export function encodeQr(text: string, mask?: number): QrCode {
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (version <= QR_MAX_VERSION && qrCapacity(version) < bytes.length) {
    version++;
  }
  if (version > QR_MAX_VERSION) {
    throw new Error(`QR: too long (${bytes.length} bytes)`);
  }
  const codewords = interleave(dataBytes(bytes, version), version);
  const size = version * 4 + 17;
  const base = new Matrix(size);
  drawFunctions(base, version);
  drawData(base, codewords);
  let best: Matrix | null = null;
  let bestMask = 0;
  let bestScore = Infinity;
  for (let m = 0; m < MASKS.length; m++) {
    if (mask !== undefined && m !== mask) {
      continue;
    }
    const matrix = new Matrix(size);
    matrix.modules.set(base.modules);
    matrix.fixed.set(base.fixed);
    applyMask(matrix, m);
    const score = mask === undefined ? penalty(matrix.modules, size) : 0;
    if (score < bestScore) {
      best = matrix;
      bestMask = m;
      bestScore = score;
    }
  }
  drawFormat(best, bestMask);
  drawVersion(best, version);
  return { size, version, mask: bestMask, modules: best.modules };
}

/** The code as an SVG path (one square per dark module, a quiet zone of `margin`) */
export function qrPath(code: QrCode, margin = 0): string {
  let path = "";
  for (let y = 0; y < code.size; y++) {
    for (let x = 0; x < code.size; x++) {
      if (code.modules[y * code.size + x]) {
        path += `M${x + margin} ${y + margin}h1v1h-1z`;
      }
    }
  }
  return path;
}
