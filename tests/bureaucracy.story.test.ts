import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The compiler of the script is a plain module that runs before the game exists.
import { compile } from '../scripts/ink.mjs';
import { CAST } from '../src/campaign/cast';
import { ArcBook, KEY, parseShelf } from '../src/campaign/bureaucracy/book';
import { ARC } from '../src/campaign/bureaucracy/en';
import { FRESH, Narrator, parseMemory, type Said } from '../src/campaign/bureaucracy/narrator';
import { ProgressBook } from '../src/campaign/progress';
import { memoryStore } from './arcPlay';

const HOME = 'src/campaign/bureaucracy', INK = join(HOME, 'ink');
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const scripts = files(INK).filter((f) => f.endsWith('.ink')), text = scripts.map((f) => readFileSync(f, 'utf8')).join('\n');
const knots = [...text.matchAll(/^=== (m\d_\w+)/gm)].map((m) => m[1]);
const said = (s: Said): string => (s.by === 'crew' ? s.line.text : s.text);

describe('the script', () => {
  it('is compiled as it is written; else run npm run ink', () => expect(readFileSync(join(INK, 'arc.json'), 'utf8').trim()).toBe((compile() as string).trim()));
  it('is asked only for knots that it has, and has none that nobody asks for', () => {
    const code = files(HOME).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
    const asked = new Set([...code.matchAll(/'(m\d_\w+)'/g)].map((m) => m[1]));
    // Put together from the number of the chapter, or from the ending.
    const made = [1, 2, 3, 4].flatMap((n) => [`m${n}_doc`, `m${n}_brief`, ...(n < 4 ? [`m${n}_evening`] : [])]).concat('m4_ending_a', 'm4_ending_b');
    expect([...asked, ...made].filter((k) => !knots.includes(k))).toEqual([]);
    expect(knots.filter((k) => !asked.has(k) && !made.includes(k))).toEqual([]);
  });
  it('says every line in short words, in both languages', () => {
    const n = new Narrator();
    let lines = 0;
    for (const state of [FRESH, { ...FRESH, audit_logs_collected: 3, boomerang_triggered: true, registry_access: true, anvil_stays: true, overload_compliance: 100 }, { ...FRESH, audit_logs_collected: 1, overload_compliance: 10 }]) for (const k of knots) for (const pick of [0, 1]) for (const reading of [0, 1, 2, 3, 4]) {
      n.restore({ ink: '', memory: state });
      n.host = { read: () => reading, order: () => undefined };
      const all = n.tell(k);
      if (n.answers.length > pick) { for (const a of n.answers) expect(a in ARC, a).toBe(true); all.push(...n.answer(pick)); }
      for (const s of all) {
        lines++;
        expect(said(s)).not.toMatch(/[<>{}#]/);
        // During a battle nobody reads more than one line; a letter has time.
        const most = s.by === 'paper' || /_(brief|evening)$/.test(k) ? 40 : s.by === 'crew' ? 30 : 34;
        expect([...said(s)].length, `${k}: ${said(s)}`).toBeLessThanOrEqual(most);
      }
    }
    expect(lines).toBeGreaterThan(500);
  });
  it('has an English line for every Chinese one, with the same places to fill', () => {
    const holes = (s: string): string[] => (s.match(/\{\d\}|<\w+>/g) ?? []).sort();
    for (const [zh, en] of Object.entries(ARC)) { expect(holes(en), zh).toEqual(holes(zh)); expect(en, zh).toMatch(/^[\x20-\x7e]+$/); expect(en.length, en).toBeLessThanOrEqual(150); }
    for (const l of text.split('\n')) {
      const line = l.replace(/\/\/.*/, '').trim(), choice = /^\+.*\[([^\]]+)\]/.exec(line)?.[1], bare = choice ?? line.replace(/^-\s*(?:\d+|else):\s*/, '').replace(/^-\s+/, '').replace(/\s*#.*$/, '').trim();
      if (/[㐀-鿿]/.test(bare)) expect(bare in ARC, bare).toBe(true);
    }
  });
});

describe('what is remembered', () => {
  it('goes from chapter to chapter, and the script asks for what it needs', () => {
    const n = new Narrator();
    expect(n.memory).toEqual(FRESH);
    expect([n.evidence, n.holds]).toEqual([0, false]);
    n.restore({ ink: '', memory: { ...FRESH, audit_logs_collected: 3 } }); expect(n.holds).toBe(true);
    n.restore({ ink: '', memory: { ...FRESH, boomerang_triggered: true } }); expect(n.holds).toBe(true);
    n.restore({ ink: '', memory: { ...FRESH, audit_logs_collected: 2, registry_access: true } }); expect(n.holds).toBe(false);
  });
  it('survives a save in the middle of a question', () => {
    const a = new Narrator();
    a.host = { read: () => 3, order: () => undefined };
    a.tell('m2_evening');
    const kept = JSON.parse(JSON.stringify(a.keep())) as ReturnType<Narrator['keep']>, b = new Narrator(kept);
    expect(b.answers).toEqual(a.answers);
    expect(b.answers.length).toBe(2);
    b.answer(1);
    expect(b.memory.anvil_stays).toBe(true);
    expect(a.memory.anvil_stays).toBe(false);
  });
  it('is still there when the script has changed or the save is damaged', () => {
    for (const ink of ['', '{', '{"inkSaveVersion":1}', 'null', '[]']) {
      const n = new Narrator({ ink, memory: { ...FRESH, audit_logs_collected: 3, overload_compliance: 80 } });
      expect(n.memory).toMatchObject({ audit_logs_collected: 3, overload_compliance: 80 });
      expect(n.tell('m4_brief').length).toBeGreaterThan(2);
    }
    expect(parseMemory({ audit_logs_collected: 'many', overload_compliance: NaN, ally_trust: -4, boomerang_triggered: 1, other: true })).toEqual(FRESH);
    for (const bad of [null, '', '{', '[]', '7', '{"level":3,"won":"levy","starts":[null,4,{"ink":7}],"endings":true}']) expect(() => new ArcBook({ ...memoryStore(), getItem: () => bad }).memory).not.toThrow();
    expect(parseShelf('{"won":["levy",4],"level":"easy"}')).toMatchObject({ won: ['levy'], level: 'easy' });
  });
  it('only ever adds proof, and reaches the chapters that come later', () => {
    const store = memoryStore(), book = new ArcBook(store), kept = (m: object) => ({ ink: '', memory: { ...FRESH, ...m } });
    book.win('levy', 0, kept({ registry_access: true }));
    book.win('exemption', 1, kept({ registry_access: true, audit_logs_collected: 1 }));
    book.win('boomerang', 2, kept({ registry_access: true, audit_logs_collected: 1 }));
    // Played again, better: chapter 4 hears of it. Played again, worse: nothing is lost.
    book.win('exemption', 1, kept({ registry_access: true, audit_logs_collected: 3 }));
    book.win('exemption', 1, kept({ audit_logs_collected: 0 }));
    const again = new ArcBook(store);
    expect(again.start(3)!.memory).toMatchObject({ audit_logs_collected: 3, registry_access: true });
    expect(again.start(2)!.memory).toMatchObject({ audit_logs_collected: 3, registry_access: true });
    expect(again.now.won).toEqual(['levy', 'exemption', 'boomerang']);
  });
  it('lies beside the save of the six missions and never touches it', () => {
    const store = memoryStore(), old = '{"won":["ideal"],"level":"easy","turned":[],"choices":{"report":"honest"}}';
    store.setItem('aquifer-wars/campaign/1', old);
    const book = new ArcBook(store);
    book.setLevel('standard'); book.win('levy', 0, { ink: '', memory: { ...FRESH } }); book.end('a', true);
    expect(store.getItem('aquifer-wars/campaign/1')).toBe(old);
    expect(new ProgressBook(store).now.won).toEqual(['ideal']);
    expect(KEY).not.toBe('aquifer-wars/campaign/1');
  });
  it('goes on without a store, or with one that refuses', () => {
    const refuse = (): never => { throw new Error('no'); };
    for (const s of [null, { getItem: refuse, setItem: refuse, removeItem: refuse }]) { const b = new ArcBook(s); expect(() => b.win('levy', 0, { ink: '', memory: { ...FRESH } })).not.toThrow(); expect(b.now.won).toEqual(['levy']); }
  });
});

/**
 * Everything is invented. Whatever a name, a calendar or a real institution could look like must not be there, in the script, the code or its comments.
 * The words themselves are only here as hashes (unsaid.json): a list in plain text would be an index of what the story is not about.
 */
describe('nobody and nowhere real', () => {
  const mine = ['tests', 'e2e'].flatMap((d) => files(d)).filter((f) => /bureaucracy|arcPlay|arcDrive/.test(f)), read = [...files(HOME), 'docs/bureaucracy_arc_plan.md', ...mine].filter((f) => !f.endsWith('arc.json')).map((f) => [f, readFileSync(f, 'utf8')] as const);
  const never = JSON.parse(readFileSync('tests/unsaid.json', 'utf8')) as { han: string[]; latin: string[] }, hash = (w: string): string => createHash('sha256').update(w).digest('hex').slice(0, 16);
  it('no word of the list, in either language', () => {
    const han = new Set(never.han), latin = new Set(never.latin), seen = new Map<string, boolean>(), hit = (w: string, list: Set<string>): boolean => { let v = seen.get(w); if (v === undefined) seen.set(w, v = list.has(hash(w))); return v; };
    expect([han.size, latin.size].every((n) => n > 15)).toBe(true);
    for (const [f, s] of read) {
      for (const [run] of s.matchAll(/[㐀-鿿]+/g)) for (let i = 0; i < run.length; i++) for (const n of [2, 3, 4]) if (i + n <= run.length) expect(hit(run.slice(i, i + n), han), `${f}: ${run}`).toBe(false);
      for (const [w] of s.matchAll(/[A-Za-z]{3,}/g)) expect(hit(w.toLowerCase(), latin), `${f}: ${w}`).toBe(false);
    }
  });
  it('no date and no address', () => {
    const date = new RegExp(['(?:19|20)\\d\\d(?:\\s*\u5e74|[-/]\\d)', '\\d+\\s*\u6708\\s*\\d+', '[\u671f\u9031][\u4e00\u4e8c\u4e09\u56db\u4e94\u516d]'].join('|')), address = /[\w.]+@[\w-]+\.\w|\b\d{2,4}-\d{6,8}\b/;
    for (const [f, s] of read) { expect(date.exec(s)?.[0], f).toBeUndefined(); expect(address.exec(s)?.[0], f).toBeUndefined(); }
  });
  it('only the known cast speaks, and only offices speak for the council', () => {
    const tags = new Set([...text.matchAll(/^(?!\s*\/\/).*?[㐀-鿿].*?#\s*(\w+)/gm)].map((m) => m[1]));
    expect([...tags].filter((k) => !(k in CAST) && !['council', 'audit', 'doc', 'paper', 'seal', 'note'].includes(k))).toEqual([]);
  });
  it('somebody who is called by a name is one of the cast', () => {
    for (const [f, s] of read) for (const m of s.matchAll(/老([㐀-鿿])(?=[的，。：、　」；\s]|代)/g)) expect(['周'], `${f}: ${m[0]}`).toContain(m[1]);
  });
});
