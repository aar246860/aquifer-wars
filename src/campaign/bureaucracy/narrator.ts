import { Story } from 'inkjs';
import { english } from '../../i18n';
import type { Line, Who } from '../cast';
import compiled from './ink/arc.json?raw';
import { ARC } from './en';

/**
 * The story of the arc, written in ink (ink/*.ink) and compiled to ink/arc.json. It works both ways: the script reads the
 * battlefield through `reading(name)`, and through `order(name, value)` it makes something happen there. What later chapters
 * remember are variables of the script itself.
 */
export interface Memory { audit_logs_collected: number; boomerang_triggered: boolean; overload_compliance: number; ally_trust: number; registry_access: boolean; anvil_stays: boolean; objections: number }
export const FRESH: Readonly<Memory> = { audit_logs_collected: 0, boomerang_triggered: false, overload_compliance: 60, ally_trust: 1, registry_access: false, anvil_stays: false, objections: 0 };
const NAMES = Object.keys(FRESH) as (keyof Memory)[];

export type Value = number | string | boolean;
/** The battlefield as the script sees it. Without one, readings are 0 and orders go nowhere. */
export interface Host { read(name: string): Value; order(name: string, value: Value): void }
const NOWHERE: Host = { read: () => 0, order: () => undefined };

const CREW: readonly string[] = ['lin', 'zhou', 'mist', 'eos'] satisfies Who[];
export type Desk = 'council' | 'audit';
export type Paper = 'doc' | 'paper' | 'seal' | 'note';
export type Said =
  | { by: 'crew'; line: Line }
  | { by: Desk; text: string; /** An entry in the file on us. */ mark: boolean; /** The one that ends everything. */ ruling: boolean }
  | { by: Paper; text: string };

/** The Chinese sentence is the key, as everywhere in the game. */
const inPlace = (text: string): string => (english ? ARC[text as keyof typeof ARC] ?? text : text);

/** What is kept between two chapters: the state of the script, and its variables in case the script has changed since. */
export interface Kept { ink: string; memory: Memory }

export class Narrator {
  private readonly story = new Story(compiled);
  host: Host = NOWHERE;
  private readonly start: string;

  constructor(kept?: Kept) {
    this.story.BindExternalFunction('reading', (name: string) => this.host.read(name), true);
    this.story.BindExternalFunction('order', (name: string, value: Value) => this.host.order(name, value), false);
    this.start = this.story.state.toJson();
    if (kept) this.restore(kept);
  }

  /** Exactly where it was, or, after a change of the script, at least with everything it remembers. */
  restore({ ink, memory }: Kept): void {
    try { this.story.state.LoadJson(ink); } catch { this.story.state.LoadJson(this.start); }
    for (const k of NAMES) this.story.variablesState.$(k, memory[k]);
  }
  keep(): Kept { return { ink: this.story.state.toJson(), memory: this.memory }; }

  get memory(): Memory { return Object.fromEntries(NAMES.map((k) => [k, this.story.variablesState.$(k)])) as unknown as Memory; }
  /** Pieces of the chain in hand, and whether they are enough to show it to anybody. */
  get evidence(): number { return this.story.EvaluateFunction('evidence') as number; }
  get holds(): boolean { return !!this.story.EvaluateFunction('chain_holds'); }

  /** Everything that is said at this place of the script, up to its end or to a question. */
  tell(knot: string): Said[] { this.story.ChoosePathString(knot); return this.go(); }
  get answers(): string[] { return this.story.currentChoices.map((c) => inPlace(c.text.trim())); }
  answer(i: number): Said[] { this.story.ChooseChoiceIndex(i); return this.go(); }

  private go(): Said[] {
    const out: Said[] = [];
    while (this.story.canContinue) {
      const raw = this.story.Continue()?.trim() ?? '', tags = this.story.currentTags ?? [];
      if (!raw) continue;
      const text = inPlace(raw).replace(/<(\w+)>/g, (_, name: string) => String(this.host.read(name))), by = tags[0] ?? '';
      if (CREW.includes(by)) out.push({ by: 'crew', line: { who: by as Who, text, ...(by === 'mist' ? { known: true as const } : {}), ...(tags.includes('alarm') ? { mood: 'WARNING' as const } : {}) } });
      else if (by === 'council' || by === 'audit') out.push({ by, text, mark: tags.includes('mark'), ruling: tags.includes('ruling') });
      else out.push({ by: by as Paper, text });
    }
    return out;
  }
}

/** Reads anything and never throws: whatever cannot be understood is as in the beginning. */
export function parseMemory(raw: unknown): Memory {
  const m = { ...FRESH } as Record<string, Value>;
  if (typeof raw !== 'object' || raw === null) return m as unknown as Memory;
  for (const k of NAMES) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === typeof FRESH[k] && (typeof v !== 'number' || (Number.isFinite(v) && v >= 0))) m[k] = v as Value;
  }
  return m as unknown as Memory;
}
