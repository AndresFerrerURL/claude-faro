/** QR code in binary mode with medium correction. Versions 1 to 10: plenty for a URL. */
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];

const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;

function divisor(degree) {
  const out = Array(degree).fill(0);
  out[degree - 1] = 1;
  for (let i = 0, root = 1; i < degree; i++, root = mul(root, 2)) for (let j = 0; j < degree; j++) out[j] = mul(out[j], root) ^ (out[j + 1] ?? 0);
  return out;
}
function remainder(data, div) {
  const out = Array(div.length).fill(0);
  for (const b of data) {
    const factor = b ^ out.shift();
    out.push(0);
    div.forEach((d, i) => { out[i] ^= mul(d, factor); });
  }
  return out;
}

function codewords(bytes, version) {
  const i = version - 1, capacity = TOTAL[i] - ECC[i] * BLOCKS[i], bits = [];
  const add = (value, length) => { for (let n = length - 1; n >= 0; n--) bits.push(value >>> n & 1); };
  add(4, 4);
  add(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) add(b, 8);
  add(0, Math.min(4, capacity * 8 - bits.length));
  add(0, (8 - bits.length % 8) % 8);
  const data = [];
  for (let n = 0; n < bits.length; n += 8) data.push(parseInt(bits.slice(n, n + 8).join(""), 2));
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);

  const small = Math.floor(capacity / BLOCKS[i]), long = capacity % BLOCKS[i], div = divisor(ECC[i]), blocks = [];
  for (let b = 0, at = 0; b < BLOCKS[i]; b++) {
    const part = data.slice(at, at += small + (b >= BLOCKS[i] - long ? 1 : 0));
    blocks.push({ part, ecc: remainder(part, div) });
  }
  const out = [];
  for (let n = 0; n <= small; n++) for (const b of blocks) if (n < b.part.length) out.push(b.part[n]);
  for (let n = 0; n < ECC[i]; n++) for (const b of blocks) out.push(b.ecc[n]);
  return out;
}

function draw(words, version, mask) {
  const size = version * 4 + 17, grid = Array.from({ length: size }, () => Array(size).fill(null));
  const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) grid[y][x] = dark; };
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  }
  if (version > 1) {
    const last = size - 7, count = Math.floor(version / 7) + 2, step = Math.ceil((last - 6) / (count - 1) / 2) * 2, centers = [6];
    for (let c = last; centers.length < count; c -= step) centers.splice(1, 0, c);
    for (const cx of centers) for (const cy of centers) {
      if ((cx === 6 && cy === 6) || (cx === 6 && cy === last) || (cx === last && cy === 6)) continue;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }
  }
  for (let n = 8; n < size - 8; n++) for (const [x, y] of [[n, 6], [6, n]]) if (grid[y][x] === null) set(x, y, n % 2 === 0);

  let rest = mask; // medium correction = 00
  for (let n = 0; n < 10; n++) rest = rest << 1 ^ (rest >>> 9) * 0x537;
  const format = (mask << 10 | rest) ^ 0x5412, bit = n => (format >>> n & 1) === 1;
  for (let n = 0; n < 6; n++) set(8, n, bit(n));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let n = 9; n < 15; n++) set(14 - n, 8, bit(n));
  for (let n = 0; n < 8; n++) set(size - 1 - n, 8, bit(n));
  for (let n = 8; n < 15; n++) set(8, size - 15 + n, bit(n));
  set(8, size - 8, true);
  if (version >= 7) {
    let rem = version;
    for (let n = 0; n < 12; n++) rem = rem << 1 ^ (rem >>> 11) * 0x1f25;
    const info = version << 12 | rem;
    for (let n = 0; n < 18; n++) { const a = size - 11 + n % 3, b = Math.floor(n / 3), dark = (info >>> n & 1) === 1; set(a, b, dark); set(b, a, dark); }
  }
  grid.forEach((row, y) => row.forEach((v, x) => { reserved[y][x] = v !== null; }));

  const flips = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = (right + 1 & 2) === 0 ? size - 1 - v : v;
      if (reserved[y][x]) continue;
      const dark = i < words.length * 8 && (words[i >>> 3] >>> 7 - (i & 7) & 1) === 1;
      i++;
      grid[y][x] = dark !== (flips[mask](x, y) === 0);
    }
  }
  return grid;
}

function penalty(grid) {
  const size = grid.length, lines = [...grid, ...grid.map((_, x) => grid.map(row => row[x]))];
  let score = 0, dark = 0;
  for (const line of lines) {
    const s = line.map(v => v ? "1" : "0").join("");
    for (const run of s.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    for (let n = 0; n + 11 <= size; n++) { const part = s.slice(n, n + 11); if (part === "10111010000" || part === "00001011101") score += 40; }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (grid[y][x]) dark++;
    if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) score += 3;
  }
  return score + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
}

/** Returns the side of the code and its drawing as an SVG path, white margin included. */
export function qr(text) {
  const bytes = Buffer.from(text), version = TOTAL.findIndex((t, i) => (t - ECC[i] * BLOCKS[i]) * 8 >= 4 + (i < 9 ? 8 : 16) + bytes.length * 8) + 1;
  if (!version) throw new Error("Too much text for the QR code");
  const words = codewords(bytes, version), best = [0, 1, 2, 3, 4, 5, 6, 7].map(m => draw(words, version, m)).sort((a, b) => penalty(a) - penalty(b))[0];
  const path = best.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join("");
  return { size: best.length + 8, path };
}
