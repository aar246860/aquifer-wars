import type { Line } from './cast';

/**
 * Remarks on what really happens in the battle. A rule names facts and what they have to be; of all rules that fit,
 * the one with the most conditions wins, because it knows the most about this moment.
 */
export type Fact = number | string | boolean;
export type Facts = Readonly<Record<string, Fact>>;
/** A value that has to be met exactly, or a range with both ends included. */
export type Condition = Fact | readonly [from: number, to: number];

export interface Storylet {
  id: string;
  when: Readonly<Record<string, Condition>>;
  lines: readonly Line[];
  /** Seconds until it may be said again. Without it: once in a mission. */
  every?: number;
}

export const atLeast = (n: number): Condition => [n, Infinity];
export const atMost = (n: number): Condition => [-Infinity, n];

const fits = (c: Condition, f: Fact | undefined): boolean => (Array.isArray(c) ? typeof f === 'number' && f >= c[0] && f <= c[1] : f === c);

/** Seconds of quiet between two remarks, so that they do not cover the battle. */
export const BREATH = 6;

export class Storylets {
  private readonly said = new Map<string, number>();
  private quietUntil = 0;

  constructor(private readonly rules: readonly Storylet[]) {}

  /** The remark for this moment, or null. `now` in seconds; asking does not yet count as saying. */
  match(facts: Facts, now: number): Storylet | null {
    if (now < this.quietUntil) return null;
    let best: Storylet | null = null, most = 0;
    for (const r of this.rules) {
      const last = this.said.get(r.id);
      if (last !== undefined && (r.every === undefined || now - last < r.every)) continue;
      const keys = Object.keys(r.when);
      if (keys.length < most || !keys.every((k) => fits(r.when[k], facts[k]))) continue;
      // Among equals the one that has been silent the longest.
      if (keys.length === most && (last ?? -1) >= (this.said.get(best!.id) ?? -1)) continue;
      best = r; most = keys.length;
    }
    return best;
  }

  say(r: Storylet, now: number): void {
    this.said.set(r.id, now);
    this.quietUntil = now + BREATH;
  }
}
