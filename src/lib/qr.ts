/**
 * Minimal offline QR Code generator (Byte mode, Error Correction Level L, Versions 1..6)
 * Produces a boolean matrix for crisp inline SVG rendering of LAN Quick Share URLs.
 */

const CAPACITY_L = [0, 17, 32, 53, 78, 106, 134]; // max bytes per version (EC-L)
const TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172];
const EC_CODEWORDS_L = [0, 7, 10, 15, 20, 26, 18]; // per block
const NUM_BLOCKS_L = [0, 1, 1, 1, 1, 1, 2];
const ALIGNMENT_CENTERS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
];

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGenerator(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

function putBits(buf: number[], val: number, len: number) {
  for (let i = len - 1; i >= 0; i--) {
    buf.push((val >> i) & 1);
  }
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (version <= 6 && bytes.length > CAPACITY_L[version]) version++;
  if (version > 6) {
    // Fallback empty pattern if URL is unexpectedly huge
    return [[true]];
  }

  const totalCw = TOTAL_CODEWORDS[version];
  const ecPerBlock = EC_CODEWORDS_L[version];
  const blocks = NUM_BLOCKS_L[version];
  const dataCwTotal = totalCw - ecPerBlock * blocks;

  const bits: number[] = [];
  putBits(bits, 0b0100, 4); // Byte mode
  putBits(bits, bytes.length, 8); // Length (8 bits for versions 1..9)
  for (const b of bytes) putBits(bits, b, 8);

  const maxBits = dataCwTotal * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataBytes.push(v);
  }
  const pads = [0xec, 0x11];
  let pi = 0;
  while (dataBytes.length < dataCwTotal) {
    dataBytes.push(pads[pi % 2]);
    pi++;
  }

  // Split into RS blocks & interleave
  const blockSize = Math.floor(dataCwTotal / blocks);
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < blocks; b++) {
    const slice = Uint8Array.from(dataBytes.slice(offset, offset + blockSize));
    offset += blockSize;
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, ecPerBlock));
  }

  const finalBits: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < blocks; b++) putBits(finalBits, dataBlocks[b][i], 8);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < blocks; b++) putBits(finalBits, ecBlocks[b][i], 8);
  }

  const size = 17 + version * 4;
  const mod: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setModule = (x: number, y: number, val: boolean, lock = true) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    mod[y][x] = val;
    if (lock) reserved[y][x] = true;
  };

  const drawFinder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const dark = dist !== 2 && dist !== 4;
        setModule(x, y, dark, true);
      }
    }
  };

  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version];
  for (const cy of centers) {
    for (const cx of centers) {
      if (reserved[cy][cx]) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          setModule(cx + dx, cy + dy, dist !== 1, true);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setModule(i, 6, i % 2 === 0, true);
    setModule(6, i, i % 2 === 0, true);
  }

  // Dark module & reserve format info areas
  setModule(8, size - 8, true, true);
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  // Place data bits (zig-zag upward/downward)
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const y = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (reserved[y][x]) continue;
        const bit = bitIdx < finalBits.length ? finalBits[bitIdx++] === 1 : false;
        // Mask 0: (x + y) % 2 === 0
        const masked = (x + y) % 2 === 0 ? !bit : bit;
        mod[y][x] = masked;
      }
    }
    upward = !upward;
  }

  // Format bits for EC Level L (01) + Mask 0 (000) -> 0x77C4
  const fmt = 0x77c4;
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >> i) & 1) === 1;
    // Vertical left + bottom
    if (i < 6) setModule(8, i, bit, true);
    else if (i < 8) setModule(8, i + 1, bit, true);
    else setModule(8, size - 15 + i, bit, true);
    // Horizontal top-right + top-left
    if (i < 8) setModule(size - 1 - i, 8, bit, true);
    else if (i < 9) setModule(7, 8, bit, true);
    else setModule(14 - i, 8, bit, true);
  }

  return mod.map((row) => row.map((v) => Boolean(v)));
}
