import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BUILDINGS, UNITS } from '../src/data';
import { FACE } from '../src/ui/shell/faces';

const FONTS = 'assets/fonts';

/** The characters of a WOFF2 file. All its tables are one brotli stream; the character map is never transformed. */
function characters(file: string): Set<number> {
  const b = readFileSync(join(FONTS, file)), have = new Set<number>(), tables: { tag: number; length: number }[] = [];
  expect(b.toString('latin1', 0, 4)).toBe('wOF2');
  let p = 48;
  const base128 = (): number => { let v = 0, x: number; do { x = b[p++]; v = v * 128 + (x & 127); } while (x & 128); return v; };
  for (let i = 0; i < b.readUInt16BE(12); i++) {
    const flags = b[p++], tag = flags & 63, version = flags >> 6;
    if (tag === 63) p += 4;
    const plain = base128(), glyphs = tag === 10 || tag === 11;
    tables.push({ tag, length: (glyphs ? version !== 3 : version !== 0) ? base128() : plain });
  }
  const all = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20)));
  let at = 0;
  for (const { tag, length } of tables) {
    if (tag === 0) {
      const t = all.subarray(at, at + length);
      for (let k = 0; k < t.readUInt16BE(2); k++) {
        const o = t.readUInt32BE(4 + k * 8 + 4), format = t.readUInt16BE(o);
        if (format === 4) {
          const n = t.readUInt16BE(o + 6) / 2;
          for (let s = 0; s < n; s++) for (let c = t.readUInt16BE(o + 16 + n * 2 + s * 2); c <= t.readUInt16BE(o + 14 + s * 2) && c < 0xffff; c++) have.add(c);
        } else if (format === 12) for (let s = 0; s < t.readUInt32BE(o + 12); s++) for (let c = t.readUInt32BE(o + 16 + s * 12); c <= t.readUInt32BE(o + 20 + s * 12); c++) have.add(c);
      }
    }
    at += length;
  }
  return have;
}

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const spoken = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
const sources = [...files('src').filter((f) => /\.tsx?$/.test(f)), 'index.html'];
const second = files('src/campaign/bureaucracy').filter((f) => /\.(tsx?|ink)$/.test(f));
const missing = (text: string, ...have: Set<number>[]): string => [...new Set(text)].filter((c) => c.codePointAt(0)! > 0x7e && !have.some((h) => h.has(c.codePointAt(0)!))).join('');
const [serif, grand, sans, story, arc, digits] = ['serif', 'serif-arc', 'sans', 'sans-story', 'sans-arc', 'digits'].map((n) => characters(`aquifer-${n}.woff2`));

describe('typefaces', () => {
  it('hold every character that the game can show; else run scripts/fonts.py again', () => {
    expect(sans.size).toBeGreaterThan(600);
    for (const f of sources.filter((x) => !second.includes(x))) expect(missing(spoken(f), sans, story), f).toBe('');
    for (const f of second) expect(missing(spoken(f), sans, story, arc), f).toBe('');
    // The screens themselves do without the second file.
    for (const f of sources.filter((x) => /^src.(ui|data|render)\b/.test(x))) expect(missing(spoken(f), sans), f).toBe('');
  });
  it('have the names and headings in the serif', () => {
    const names = [...Object.values(UNITS), ...Object.values(BUILDINGS)].map((d) => d.name).join('') + Object.values(FACE).map((f) => f.who).join('');
    const headed = (list: string[]): string => list.flatMap((f) => [...spoken(f).matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/g)].map((m) => m[1])).join('');
    const heads = headed(sources.filter((f) => !second.includes(f)));
    const titles = files('src/campaign/missions').flatMap((f) => [...spoken(f).matchAll(/\b(?:title|victory): (?:t\()?'([^']*)'/g)].map((m) => m[1])).join('');
    const again = second.flatMap((f) => [...spoken(f).matchAll(/\b(?:title|victory): t\('([^']*)'|^(?:- )?(.*?)\s*#\s*(?:doc|seal|note)\b/gm)].map((m) => m[1] ?? m[2])).join('');
    expect(again.length).toBeGreaterThan(100);
    expect(missing(again + headed(second), serif, grand)).toBe('');
    expect(titles.length).toBeGreaterThan(20);
    expect(missing(`${names}${heads}${titles}第關戰後`, serif)).toBe('');
  });
  it('have figures of one width, and every ASCII character', () => {
    for (const have of [serif, sans, digits]) for (let c = 0x20; c < 0x7f; c++) expect(have.has(c)).toBe(true);
    expect(readFileSync('src/ui/styles.css', 'utf8')).toMatch(/body \{[^}]*font-variant-numeric: tabular-nums/);
  });
  it('stay light, and the story is fetched only where it speaks', () => {
    const size = (n: string): number => statSync(join(FONTS, `aquifer-${n}.woff2`)).size;
    expect(size('serif') + size('sans') + size('digits')).toBeLessThan(356 * 1024);
    expect(size('sans-story')).toBeLessThan(130 * 1024);
    expect(size('sans-arc')).toBeLessThan(60 * 1024);
    expect(size('serif-arc')).toBeLessThan(60 * 1024);
    for (const [name, have, others] of [['sans-story', story, [sans]], ['sans-arc', arc, [sans, story]], ['serif-arc', grand, [serif]]] as const) {
      const range = new RegExp(`aquifer-${name}\\.[^}]*unicode-range: ([^;]*);`).exec(readFileSync('src/ui/fonts.css', 'utf8'))![1].split(', ').map((u) => parseInt(u.slice(2), 16));
      expect(new Set(range)).toEqual(new Set([...have].filter((c) => c > 0x7e)));
      expect(range.filter((c) => others.some((o) => o.has(c)))).toEqual([]);
    }
  });
  it('are the only ones that are named, beside what stands in for them', () => {
    for (const f of [...sources, ...files('src').filter((x) => x.endsWith('.css'))]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/JhengHei|正黑體|Bahnschrift|Consolas|Cascadia|fonts\.googleapis/i);
  });
});

describe('notices', () => {
  const text = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
  it('name every font and lie beside its licence', () => {
    for (const f of readdirSync(FONTS).filter((x) => x.endsWith('.woff2'))) {
      expect(text).toContain(f);
      const licence = join(FONTS, `${f.replace(/(-story|-arc)?\.woff2$/, '')}.LICENSE.txt`);
      expect(existsSync(licence), licence).toBe(true);
      expect(readFileSync(licence, 'utf8')).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/i);
    }
  });
  it('name every icon and its author, as does the page', () => {
    const used = [...readFileSync('src/ui/glyphs.ts', 'utf8').matchAll(/^ {2}\/\/ ([\w-]+)\/([\w-]+)$/gm)];
    expect(used.length).toBe(25);
    for (const [, , icon] of used) expect(text).toContain(icon);
    const about = readFileSync('src/ui/shell/parts.tsx', 'utf8').toLowerCase();
    for (const [, author] of used) expect(about).toContain(author.replace('-', ' '));
  });
});
