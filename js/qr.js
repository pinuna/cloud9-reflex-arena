// Dependency-free QR Code generator — byte mode, error correction level M,
// versions 1–10 (up to 213 bytes). Used by the share card to embed the
// take-home play / verify link, and by the challenge link on the attract
// screen. Everything is computed locally so the booth stays 100% offline.
//
// Reference: ISO/IEC 18004 (QR Code symbol specification). The implementation
// follows the standard steps: byte-mode bit stream -> Reed–Solomon blocks ->
// interleave -> zigzag placement -> mask selection -> format/version info.

const EC_LEVEL_BITS_M = 0b00;

// version -> { ec: EC codewords per block, blocks: [[count, dataCodewords], ...] }
const BLOCKS_M = {
  1: { ec: 10, blocks: [[1, 16]] },
  2: { ec: 16, blocks: [[1, 28]] },
  3: { ec: 26, blocks: [[1, 44]] },
  4: { ec: 18, blocks: [[2, 32]] },
  5: { ec: 24, blocks: [[2, 43]] },
  6: { ec: 16, blocks: [[4, 27]] },
  7: { ec: 18, blocks: [[4, 31]] },
  8: { ec: 22, blocks: [[2, 38], [2, 39]] },
  9: { ec: 22, blocks: [[3, 36], [2, 37]] },
  10: { ec: 26, blocks: [[4, 43], [1, 44]] },
};

const ALIGN = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
};

export const QR_MAX_BYTES = 213;

// ------------------------------------------------------------------ GF(256)

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(function initGf() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

function rsGenerator(n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= gfMul(g[j], EXP[i]);
    }
    g = next;
  }
  return g; // g[0] === 1 (leading coefficient), length n + 1
}

function rsEncode(data, n) {
  const gen = rsGenerator(n);
  const rem = new Array(n).fill(0);
  for (const b of data) {
    const factor = b ^ rem[0];
    rem.shift();
    rem.push(0);
    if (factor !== 0) {
      for (let i = 0; i < n; i++) rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

// ------------------------------------------------------------- bit stream

function dataCodewordsFor(version) {
  const spec = BLOCKS_M[version];
  return spec.blocks.reduce((a, [cnt, dc]) => a + cnt * dc, 0);
}

function byteCapacity(version) {
  const totalBits = dataCodewordsFor(version) * 8;
  const countBits = version <= 9 ? 8 : 16;
  return Math.floor((totalBits - 4 - countBits) / 8);
}

/** Smallest version (1–10, level M) that fits `byteLen` bytes. */
export function qrVersionFor(byteLen) {
  for (let v = 1; v <= 10; v++) {
    if (byteLen <= byteCapacity(v)) return v;
  }
  return 10;
}

function utf8Bytes(text) {
  if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(text));
  const out = [];
  const s = unescape(encodeURIComponent(text));
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  return out;
}

function buildCodewords(bytes, version) {
  const spec = BLOCKS_M[version];
  const totalData = dataCodewordsFor(version);
  const bits = [];
  const push = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };

  push(0b0100, 4);                                   // byte mode
  push(bytes.length, version <= 9 ? 8 : 16);         // character count
  for (const b of bytes) push(b, 8);                 // data
  const capBits = totalData * 8;
  const term = Math.min(4, capBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  const pad = [0xec, 0x11];
  let pi = 0;
  while (data.length < totalData) data.push(pad[pi++ % 2]);

  // split into blocks
  const blocks = [];
  let off = 0;
  for (const [cnt, dc] of spec.blocks) {
    for (let i = 0; i < cnt; i++) {
      const dat = data.slice(off, off + dc);
      off += dc;
      blocks.push({ dat, ec: rsEncode(dat, spec.ec) });
    }
  }
  const out = [];
  const maxData = Math.max(...blocks.map(b => b.dat.length));
  for (let i = 0; i < maxData; i++) {
    for (const b of blocks) if (i < b.dat.length) out.push(b.dat[i]);
  }
  for (let i = 0; i < spec.ec; i++) {
    for (const b of blocks) out.push(b.ec[i]);
  }
  return out;
}

// -------------------------------------------------------------- matrix

function formatBits(mask) {
  const data = (EC_LEVEL_BITS_M << 3) | mask; // 5 bits
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;
  return bits; // 15 bits, bit 14 = most significant
}

function versionBits(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if (rem & (1 << i)) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem; // 18 bits
}

function maskFn(mask) {
  switch (mask) {
    case 0: return (r, c) => (r + c) % 2 === 0;
    case 1: return (r) => r % 2 === 0;
    case 2: return (r, c) => c % 3 === 0;
    case 3: return (r, c) => (r + c) % 3 === 0;
    case 4: return (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penalty(m) {
  const n = m.length;
  let score = 0;
  // rule 1: runs of >= 5 same colour
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (m[r][c] === m[r][c - 1]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (m[r][c] === m[r - 1][c]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // rule 2: 2x2 blocks of same colour
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }
  // rule 3: finder-like 1:1:3:1:1 pattern with 4 light modules on one side
  const pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const hit = (arr, i) => {
    for (let k = 0; k < 11; k++) if ((arr[i + k] ? 1 : 0) !== pat[k]) return false;
    return true;
  };
  for (let r = 0; r < n; r++) {
    const row = m[r];
    for (let c = 0; c <= n - 11; c++) {
      if (hit(row, c)) score += 40;
      let rev = true;
      for (let k = 0; k < 11; k++) if ((row[c + k] ? 1 : 0) !== pat[10 - k]) { rev = false; break; }
      if (rev) score += 40;
    }
  }
  for (let c = 0; c < n; c++) {
    const col = [];
    for (let r = 0; r < n; r++) col.push(m[r][c]);
    for (let i = 0; i <= n - 11; i++) {
      if (hit(col, i)) score += 40;
      let rev = true;
      for (let k = 0; k < 11; k++) if ((col[i + k] ? 1 : 0) !== pat[10 - k]) { rev = false; break; }
      if (rev) score += 40;
    }
  }
  // rule 4: dark module balance
  let dark = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) dark++;
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

/**
 * Encode `text` as a QR Code (byte mode, level M).
 * @returns {{version:number, size:number, modules:boolean[][]}}
 */
export function encodeQr(text) {
  if (typeof text !== 'string' || text.length === 0) throw new Error('encodeQr: text required');
  const bytes = utf8Bytes(text);
  if (bytes.length > QR_MAX_BYTES) throw new Error(`encodeQr: text too long (${bytes.length} bytes, max ${QR_MAX_BYTES})`);
  const version = qrVersionFor(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);
  const dataBits = [];
  for (const cw of codewords) for (let i = 7; i >= 0; i--) dataBits.push((cw >>> i) & 1);

  // function-module grid: null = data area, true/false = fixed module
  const base = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (r, c, v) => { if (r >= 0 && r < size && c >= 0 && c < size) base[r][c] = v; };

  const finder = (r0, c0) => {
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        set(r0 + dr, c0 + dc, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3);
  finder(3, size - 4);
  finder(size - 4, 3);

  // timing patterns (row 6 / column 6)
  for (let i = 0; i < size; i++) {
    if (base[6][i] === null) set(6, i, i % 2 === 0);
    if (base[i][6] === null) set(i, 6, i % 2 === 0);
  }

  // alignment patterns
  const pos = ALIGN[version];
  for (const r of pos) {
    for (const c of pos) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // reserve format information area + dark module
  for (let i = 0; i <= 8; i++) {
    if (base[8][i] === null) set(8, i, false);
    if (base[i][8] === null) set(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (base[8][size - 1 - i] === null) set(8, size - 1 - i, false);
    if (base[size - 1 - i][8] === null) set(size - 1 - i, 8, false);
  }
  set(size - 8, 8, true);

  // version information (v7+)
  if (version >= 7) {
    const vb = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vb >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(b, a, bit);
      set(a, b, bit);
    }
  }

  // zigzag data placement
  const raw = Array.from({ length: size }, () => new Array(size).fill(false));
  let bi = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < size; i++) {
      const r = upward ? size - 1 - i : i;
      for (let j = 0; j < 2; j++) {
        const c = col - j;
        if (base[r][c] === null) {
          raw[r][c] = bi < dataBits.length ? dataBits[bi] === 1 : false;
          bi++;
        }
      }
    }
    upward = !upward;
  }

  // choose the mask with the lowest penalty
  let best = null;
  let bestScore = Infinity;
  let bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const fn = maskFn(mask);
    const m = raw.map((row, r) => row.map((v, c) => (base[r][c] !== null ? base[r][c] : (fn(r, c) ? !v : v))));
    const fmt = formatBits(mask);
    const bit = (i) => ((fmt >>> i) & 1) === 1;
    // copy 1
    for (let i = 0; i <= 5; i++) m[i][8] = bit(i);
    m[7][8] = bit(6);
    m[8][8] = bit(7);
    m[8][7] = bit(8);
    for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
    // copy 2
    for (let i = 0; i < 8; i++) m[8][size - 1 - i] = bit(i);
    for (let i = 8; i < 15; i++) m[size - 15 + i][8] = bit(i);
    m[size - 8][8] = true;
    const score = penalty(m);
    if (score < bestScore) { bestScore = score; best = m; bestMask = mask; }
  }

  return { version, size, modules: best, mask: bestMask };
}

/**
 * Draw a QR code onto a 2D canvas at (x, y) with outer size `px` (includes a
 * 4-module quiet zone on the card background drawn by the caller).
 */
export function drawQr(ctx, text, x, y, px, opts = {}) {
  const qr = encodeQr(text);
  const quiet = opts.quiet ?? 4;
  const total = qr.size + quiet * 2;
  const cell = px / total;
  const fg = opts.fg || '#04101f';
  ctx.save();
  ctx.fillStyle = fg;
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (!qr.modules[r][c]) continue;
      const rx = x + (c + quiet) * cell;
      const ry = y + (r + quiet) * cell;
      // small overlap hides hairline seams from fractional cell sizes
      ctx.fillRect(rx - 0.25, ry - 0.25, cell + 0.5, cell + 0.5);
    }
  }
  ctx.restore();
  return qr;
}
