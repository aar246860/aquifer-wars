import { english } from '../i18n';
import type { Line } from './cast';

/** Seconds a line stays: time to read it. An English sentence takes about three letters for one Chinese character. */
export const secondsFor = (text: string): number => Math.max(2, Math.min(6, 1.1 + (english ? 0.05 : 0.14) * [...text].length));
/** Characters that appear per second, and thereby how long a mouth moves. */
export const TYPING = english ? 48 : 18;

/** Puts the figures of the moment into a line: `{lowest}` and the like. */
export const filled = (text: string, facts: Readonly<Record<string, unknown>>): string => text.replace(/\{(\w+)\}/g, (all, k: string) => (k in facts ? String(facts[k]) : all));

export interface OnAir { line: Line; age: number; /** Counts up with every line, so that a listener notices a new one. */ n: number }

/** One channel: lines come one after another. It only shows; no rule of a mission waits for it. */
export class Radio {
  private readonly queue: Line[] = [];
  private now: OnAir | null = null;
  private count = 0;

  get onAir(): OnAir | null { return this.now; }
  get busy(): boolean { return this.now !== null || this.queue.length > 0; }

  /** `cutIn` drops whatever is still waiting or being said. */
  say(lines: readonly Line[], cutIn = false): void {
    if (cutIn) { this.queue.length = 0; this.now = null; }
    this.queue.push(...lines);
    if (!this.now) this.next();
  }

  /** To the following line, or to silence. */
  next(): void {
    const line = this.queue.shift();
    this.now = line ? { line, age: 0, n: ++this.count } : null;
  }

  update(dt: number): void {
    if (!this.now) return;
    this.now.age += dt;
    if (this.now.age >= secondsFor(this.now.line.text)) this.next();
  }
}
