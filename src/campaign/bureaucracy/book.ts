import type { Difficulty } from '../../ai';
import { FRESH, parseMemory, type Kept, type Memory } from './narrator';

/** What is kept of the arc between two visits. It has a key of its own: the save of the six missions is never touched. */
export interface Shelf {
  level: Difficulty; won: string[];
  /** State of the script at the beginning of chapters 2 to 4, by the number of the chapter counted from 0. */
  starts: Record<number, Kept>;
  endings: { a: boolean; b: boolean; /** The first one without a single trip. */ clean: boolean };
}
export const KEY = 'aquifer-wars/bureaucracy/1';
const fresh = (): Shelf => ({ level: 'standard', won: [], starts: {}, endings: { a: false, b: false, clean: false } });
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const storage = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

/** Reads anything and never throws: what cannot be understood is as if it had not been saved. */
export function parseShelf(text: string | null): Shelf {
  const s = fresh();
  let raw: unknown;
  try { raw = JSON.parse(text ?? ''); } catch { return s; }
  if (typeof raw !== 'object' || raw === null) return s;
  const { level, won, starts, endings } = raw as Record<string, unknown>;
  if (level === 'easy') s.level = 'easy';
  if (Array.isArray(won)) s.won = won.filter((x): x is string => typeof x === 'string');
  if (typeof starts === 'object' && starts !== null) for (const i of [1, 2, 3]) {
    const k = (starts as Record<string, unknown>)[i] as { ink?: unknown; memory?: unknown } | undefined;
    if (k && typeof k === 'object') s.starts[i] = { ink: typeof k.ink === 'string' ? k.ink : '', memory: parseMemory(k.memory) };
  }
  if (typeof endings === 'object' && endings !== null) for (const k of ['a', 'b', 'clean'] as const) s.endings[k] = (endings as Record<string, unknown>)[k] === true;
  return s;
}
/** Proof that has been found once stays found, however a chapter goes the next time. */
const keepProof = (now: Memory, before: Memory | undefined): Memory => (before ? {
  ...now, audit_logs_collected: Math.max(now.audit_logs_collected, before.audit_logs_collected), boomerang_triggered: now.boomerang_triggered || before.boomerang_triggered, registry_access: now.registry_access || before.registry_access,
} : now);

export class ArcBook {
  private s: Shelf;
  constructor(private readonly store: Store | null = storage()) {
    let text: string | null = null;
    try { text = store?.getItem(KEY) ?? null; } catch { /* as if nothing had been saved */ }
    this.s = parseShelf(text);
  }
  get now(): Readonly<Shelf> { return this.s; }
  start(chapter: number): Kept | undefined { return this.s.starts[chapter]; }
  /** Everything that is known so far, for the menu. */
  get memory(): Memory { return this.s.starts[Math.max(0, ...Object.keys(this.s.starts).map(Number))]?.memory ?? { ...FRESH }; }

  private change(next: Partial<Shelf>): void {
    this.s = { ...this.s, ...next };
    try { this.store?.setItem(KEY, JSON.stringify(this.s)); } catch { /* full or forbidden: the game goes on */ }
  }
  setLevel(level: Difficulty): void { this.change({ level }); }
  /** A chapter is over: the next one begins from here, and what was proved reaches the ones after it as well. */
  win(id: string, chapter: number, kept: Kept): void {
    const starts = { ...this.s.starts };
    if (chapter < 3) starts[chapter + 1] = { ...kept, memory: keepProof(kept.memory, starts[chapter + 1]?.memory) };
    for (let i = chapter + 2; i <= 3; i++) if (starts[i]) starts[i] = { ...starts[i], memory: keepProof(starts[i].memory, kept.memory) };
    this.change({ starts, won: this.s.won.includes(id) ? this.s.won : [...this.s.won, id] });
  }
  end(which: 'a' | 'b', clean: boolean): void { const { endings } = this.s; this.change({ endings: { ...endings, [which]: true, clean: endings.clean || (which === 'a' && clean) } }); }
}
