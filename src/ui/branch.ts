import type { BranchDef, BranchId } from '../data/branches';
import { TICK_RATE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Notice, PlayerId } from '../engine/types';
import { LIST, t } from '../i18n';
import { BRANCHES, buildingFor, pairFor } from '../i18n/names';

/** How far the second stage has come: buildings missing, open to choose, being worked out, its power on cooldown, its power ready. */
export type BranchStep = 'locked' | 'open' | 'building' | 'waiting' | 'ready';
export interface BranchState {
  step: BranchStep;
  chosen: BranchDef | null;
  pair: readonly [BranchDef, BranchDef];
  label: string;
  detail: string;
  /** 0-1 for the bar. */
  progress: number;
  /** Seconds of cooldown that are left. */
  left: number;
  /** Why the choice, or the power, cannot be had yet. Empty when it can. */
  why: string;
  /** What the other side has chosen. It is announced to both, so this gives nothing away. Always null among `many`: there the bar of the sides tells it. */
  foe: BranchDef | null;
  many: boolean;
  /** Seconds until a choice takes effect. */
  seconds: number;
}

/** Pure function of the game state, or null in a match without second stages. */
export function branchFor(sim: Sim, me: PlayerId): BranchState | null {
  const { traits } = sim;
  if (!traits) return null;
  const s = traits.stages[me], { faction, data, compute } = sim.players[me], pair = pairFor(faction), many = sim.players.length > 2, other = many ? null : traits.stages[me === 0 ? 1 : 0].branch, seconds = Math.round(pair[0].seconds / sim.rush.research);
  const base = { many, seconds, pair, foe: other && BRANCHES[other], chosen: s.branch && BRANCHES[s.branch], left: 0 };
  const hall = t('需要先建造：{0}', buildingFor(faction, 'hall').name);
  if (!s.branch) {
    const [d] = pair, why = traits.problem(me, d.id);
    if (why === 'needHall') return { ...base, step: 'locked', label: t('需主堡'), detail: '', progress: 0, why: hall };
    if (why === 'needStage') {
      const missing = d.requires.map((r) => buildingFor(faction, r)).filter((b) => !sim.has(me, b.id));
      return { ...base, step: 'locked', label: t('尚未升階'), detail: missing[0].name, progress: 1 - missing.length / d.requires.length, why: t('需要先建造：{0}', missing.map((b) => b.name).join(LIST)) };
    }
    const poor = why === 'noData' ? t('現地數據不足') : why === 'noCompute' ? t('算力經費不足') : '';
    return { ...base, step: 'open', label: t('選擇分支'), detail: poor || t('二選一'), progress: Math.min(1, data / d.data, compute / d.compute), why: poor };
  }
  const d = BRANCHES[s.branch];
  if (!s.ready) {
    const k = Math.min(1, 1 - s.left / (seconds * TICK_RATE));
    return { ...base, step: 'building', label: t('升階 {0}%', Math.floor(k * 100)), detail: d.short, progress: k, why: t('升階完成後才能施放') };
  }
  const wait = Math.ceil(Math.max(0, s.powerAt - sim.tick) / TICK_RATE), problem = traits.powerProblem(me), detail = d.power.short;
  if (wait > 0) return { ...base, step: 'waiting', left: wait, label: t('冷卻 {0} 秒', wait), detail, progress: 1 - (wait * sim.rush.cooldown) / d.power.cooldown, why: t('冷卻中，剩 {0} 秒', wait) };
  if (problem === 'noCompute') return { ...base, step: 'waiting', label: t('需算力 {0}', d.power.compute), detail, progress: compute / d.power.compute, why: t('算力經費不足') };
  if (problem) return { ...base, step: 'waiting', label: t('需主堡'), detail, progress: 0, why: hall };
  return { ...base, step: 'ready', label: t('可施放'), detail, progress: 1, why: '' };
}

/** Why a click on this card would be refused, or null. */
export const refusal = (sim: Sim, me: PlayerId, id: BranchId): Notice | null => (sim.traits ? sim.traits.problem(me, id) : 'branchLocked');
