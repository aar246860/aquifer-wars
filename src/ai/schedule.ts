import { ECONOMY } from '../data';
import type { MatchRuleset } from '../data/ruleset';
import type { AiStyle } from './ai';

/** When a computer player does what, in seconds, and how it weighs the army. The rules of the match set it once. */
export interface Schedule {
  /** Factor on every other point in time. */
  time: number;
  firstWave: number; waveGap: number;
  expandAt: number; ultimateFrom: number;
  /** Seconds before it spends anything on its second stage; null: as its faction usually does. */
  branchFrom: number | null;
  maxWorkers: number; maxBarracks: number;
  /** Factor on the line units that stand for every heavy one. */
  line: number;
  /** Seconds in which the army stays small because nobody can come. */
  lull: number;
  /** Seconds until which buildings come before soldiers: their price is kept aside. */
  saves: number;
  /** Barracks that have to stand before the ultimate building. */
  barracksFirst: number;
}

/** Seconds before the first attack, between the end of one and the start of the next, and before it saves for its ultimate building. */
const FIRST_WAVE = 240, WAVE_GAP = 60, ULTIMATE_FROM = 270;
/** Parts of a ceasefire after which it expands, chooses its branch and saves for the ultimate building; until `lull` it keeps hardly any army. */
const PEACE = { expand: 0.22, branch: 0.3, ultimate: 0.45, lull: 0.35, workers: 8, barracks: 1, line: 0.3 };
/** Seconds before the first wave from which everything goes into the army. */
const ARMING = 75;
/** With everything unlocked and a full account. */
const RUSH = { time: 0.4, firstWave: 150, waveGap: 35, expand: 45, branch: 6, ultimate: 12, workers: 4, barracks: 1, line: 0.5 };
/** Most workers of one of four. */
const CROWDED = { usual: 20, turbo: 16 };
/** Everybody alone against three: factor on the time before the first attack, or whoever is picked by two at once is out before the match has begun. */
const ALONE = { usual: 1.35, turbo: 1.15 };

export function scheduleOf(rules: MatchRuleset | null | undefined, style: AiStyle): Schedule {
  const s: Schedule = {
    time: 1, firstWave: style.firstWave ?? FIRST_WAVE, waveGap: style.waveGap ?? WAVE_GAP,
    expandAt: style.expandAt ?? 300, ultimateFrom: style.ultimateFrom ?? ULTIMATE_FROM, branchFrom: null,
    maxWorkers: style.maxWorkers ?? 26, maxBarracks: style.maxBarracks ?? 4, line: 1, lull: 0, saves: 0, barracksFirst: 2,
  };
  const peace = rules?.ceasefire ?? 0;
  if (!rules) return s;
  if (!peace && !rules.turbo) {
    if (rules.bandwidth && !rules.teams) s.firstWave *= ALONE.usual;
    return s;
  }
  // An easy opponent takes as much longer as it does by the standard rules.
  const slow = s.ultimateFrom / ULTIMATE_FROM;
  if (peace) {
    s.firstWave = peace;
    s.expandAt = Math.min(s.expandAt, peace * PEACE.expand * slow);
    s.ultimateFrom = Math.min(s.ultimateFrom, peace * PEACE.ultimate * slow);
    s.branchFrom = peace * PEACE.branch * slow;
    s.maxWorkers += PEACE.workers; s.maxBarracks += PEACE.barracks;
    s.line = PEACE.line; s.lull = peace * PEACE.lull;
  }
  if (rules.turbo) {
    s.time = RUSH.time * slow;
    if (!peace) s.firstWave = RUSH.firstWave * slow;
    s.waveGap = RUSH.waveGap * slow;
    s.expandAt = Math.min(s.expandAt, RUSH.expand * slow);
    s.ultimateFrom = RUSH.ultimate * slow; s.branchFrom = RUSH.branch * slow;
    if (!peace) { s.maxWorkers += RUSH.workers; s.maxBarracks += RUSH.barracks; }
    s.line = RUSH.line; s.lull = Math.min(s.lull, 40); s.barracksFirst = 1;
  }
  // Where bandwidth is scarce, workers must not take half of it.
  if (rules.bandwidth && rules.bandwidth < ECONOMY.maxBandwidth) s.maxWorkers = Math.min(s.maxWorkers, rules.turbo ? CROWDED.turbo : CROWDED.usual);
  if (rules.bandwidth && rules.bandwidth < ECONOMY.maxBandwidth && !rules.teams && !peace) s.firstWave *= ALONE.turbo;
  s.saves = s.firstWave - ARMING;
  return s;
}
