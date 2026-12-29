// Which characters of a text the cut typefaces do not have: node scripts/corridor/letters.mjs <file or text> ...
import { existsSync, readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
function characters(file) {
  const b = readFileSync(`assets/fonts/${file}`), have = new Set(), tables = []; let p = 48;
  const base128 = () => { let v = 0, x; do { x = b[p++]; v = v * 128 + (x & 127); } while (x & 128); return v; };
  for (let i = 0; i < b.readUInt16BE(12); i++) { const flags = b[p++], tag = flags & 63, version = flags >> 6; if (tag === 63) p += 4; const plain = base128(), glyphs = tag === 10 || tag === 11; tables.push({ tag, length: (glyphs ? version !== 3 : version !== 0) ? base128() : plain }); }
  const all = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))); let at = 0;
  for (const { tag, length } of tables) {
    if (tag === 0) { const t = all.subarray(at, at + length); for (let k = 0; k < t.readUInt16BE(2); k++) { const o = t.readUInt32BE(4 + k * 8 + 4), f = t.readUInt16BE(o);
      if (f === 4) { const n = t.readUInt16BE(o + 6) / 2; for (let s = 0; s < n; s++) for (let c = t.readUInt16BE(o + 16 + n * 2 + s * 2); c <= t.readUInt16BE(o + 14 + s * 2) && c < 0xffff; c++) have.add(c); }
      else if (f === 12) for (let s = 0; s < t.readUInt32BE(o + 12); s++) for (let c = t.readUInt32BE(o + 16 + s * 12); c <= t.readUInt32BE(o + 20 + s * 12); c++) have.add(c); } }
    at += length;
  }
  return have;
}
const [serif, sans, story] = ['serif', 'sans', 'sans-story'].map((n) => characters(`aquifer-${n}.woff2`));
const text = process.argv.slice(2).map((a) => (existsSync(a) ? readFileSync(a, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '') : a)).join('');
const far = [...new Set(text)].filter((c) => c.codePointAt(0) > 0x7e), none = (...h) => far.filter((c) => !h.some((s) => s.has(c.codePointAt(0)))).join('');
console.log('nowhere:', none(sans, story)); console.log('not in the serif:', none(serif)); console.log('not in the first sans:', none(sans));
