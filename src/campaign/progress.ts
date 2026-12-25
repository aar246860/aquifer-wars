import type { Difficulty } from '../ai';

/** What later missions remember. Every one of them is planted, touched again and paid back (docs/NARRATIVE_BIBLE.md, chapter 3). */
export interface Choices {
  /** Mission 1: what the speaker was told. */
  report?: 'honest' | 'partial';
  /** Mission 1: people of the drilling crew who did not come home. */
  losses?: number;
  /** Mission 1: the ceasefire was called over the antenna of the survey car. */
  relay?: boolean;
  /** Mission 1: injection rigs that still stand. */
  rigs?: number;
  /** Mission 2: the observation post in the fault. */
  station?: 'lost' | 'saved';
  /** Mission 3: old wells that were lit, of four; and whether the borrowed vehicle came home. */
  wells?: number;
  anvil?: boolean;
  /** Mission 4: the town was without water for longer than a minute. */
  dry?: boolean;
  /** Mission 5: the survey car of the former colleagues still drives. */
  spared?: boolean;
  /** Mission 6: the drawing with the fault in it has been signed. */
  signed?: boolean;
}
export interface Progress { won: string[]; level: Difficulty; /** Missions whose turning point has been reached: one may start again from there. */ turned: string[]; choices: Choices }

const KEY = 'aquifer-wars/campaign/1';
const fresh = (): Progress => ({ won: [], level: 'standard', turned: [], choices: {} });
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Some browsers refuse storage to a page opened from a file; then the progress lasts as long as the page. */
const storage = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Reads anything and never throws: what cannot be understood is left out. */
export function parseProgress(text: string | null): Progress {
  const p = fresh();
  let raw: unknown;
  try { raw = JSON.parse(text ?? ''); } catch { return p; }
  if (typeof raw !== 'object' || raw === null) return p;
  const { won, level, turned, choices } = raw as Record<string, unknown>;
  p.won = names(won); p.turned = names(turned);
  if (level === 'easy') p.level = 'easy';
  if (typeof choices === 'object' && choices !== null) {
    const c = choices as Record<string, unknown>, count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    if (c.report === 'honest' || c.report === 'partial') p.choices.report = c.report;
    if (count(c.losses)) p.choices.losses = c.losses;
    if (typeof c.relay === 'boolean') p.choices.relay = c.relay;
    if (count(c.rigs)) p.choices.rigs = c.rigs;
    if (count(c.wells)) p.choices.wells = c.wells;
    if (c.station === 'lost' || c.station === 'saved') p.choices.station = c.station;
    for (const k of ['anvil', 'dry', 'spared', 'signed'] as const) if (typeof c[k] === 'boolean') p.choices[k] = c[k];
  }
  return p;
}

export class ProgressBook {
  private p: Progress;
  constructor(private readonly store: Store | null = storage()) {
    let text: string | null = null;
    try { text = store?.getItem(KEY) ?? null; } catch { /* as if nothing had been saved */ }
    this.p = parseProgress(text);
  }
  get now(): Readonly<Progress> { return this.p; }
  private change(next: Partial<Progress>): void {
    this.p = { ...this.p, ...next };
    try { this.store?.setItem(KEY, JSON.stringify(this.p)); } catch { /* full or forbidden: the game goes on */ }
  }
  setLevel(level: Difficulty): void { this.change({ level }); }
  turn(id: string): void { if (!this.p.turned.includes(id)) this.change({ turned: [...this.p.turned, id] }); }
  win(id: string, choices: Choices): void { this.change({ won: this.p.won.includes(id) ? this.p.won : [...this.p.won, id], choices: { ...this.p.choices, ...choices } }); }
  clear(): void { this.p = fresh(); try { this.store?.removeItem(KEY); } catch { /* nothing to remove */ } }
}
