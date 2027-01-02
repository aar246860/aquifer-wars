import type { BuildingType } from '../data';
import { BUILDINGS, ULTIMATES, buildingFor } from '../i18n/names';
import { TICK_RATE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { PlayerId } from '../engine/types';
import { ultimateProblem } from '../engine/ultimates';
import { t } from '../i18n';

/** Stages of the ace slot, in the order in which a match goes through them. */
export type AceStage = 'barracks' | 'building' | 'site' | 'waiting' | 'ready';

export interface AceState {
  stage: AceStage;
  name: string;
  building: BuildingType;
  /** What is missing or how far it is. */
  label: string;
  /** The thing the label talks about. */
  detail: string;
  /** 0-1 for the bar. */
  progress: number;
  /** Seconds of cooldown that are left; 0 when it waits for something else, or for nothing. */
  left: number;
  /** Short facts for the tooltip. */
  text: string;
  cost: { compute: number; cooldown: number; charge: number };
  /** Distillation charge so far; null for the factions that have none. */
  charge: number | null;
  /** Covers the whole map: goes off at once, there is nothing to aim. */
  global: boolean;
  /** Why a click does nothing yet; empty when it can be cast. */
  why: string;
}

/** Pure function of the game state, shown left of the command card. */
export function aceFor(sim: Sim, me: PlayerId): AceState {
  const p = sim.players[me], d = ULTIMATES[p.faction], hall = BUILDINGS[d.building], barracks = buildingFor(p.faction, 'barracks');
  const short = d.short ?? d.name;
  const base = {
    name: d.name, building: d.building, text: d.text, global: d.radius === 0, left: 0, charge: d.charge > 0 ? p.charge : null,
    cost: { compute: d.compute, cooldown: Math.round(d.cooldown / sim.rush.cooldown), charge: d.charge },
  };
  if (!sim.has(me, d.building)) {
    const site = [...sim.buildings.values()].find((b) => b.owner === me && b.type === d.building && !b.dead);
    if (site) return { ...base, stage: 'site', label: t('施工 {0}%', Math.floor(site.progress * 100)), detail: hall.name, progress: site.progress, why: t('{0}尚未完工', hall.name) };
    if (!sim.unlocked(me, [barracks.id])) return { ...base, stage: 'barracks', label: t('需兵營'), detail: barracks.name, progress: 0, why: t('需要先建造：{0}', barracks.name) };
    return { ...base, stage: 'building', label: t('需終極建築'), detail: hall.name, progress: 0, why: t('需要先建造：{0}', hall.name) };
  }
  const wait = Math.ceil(Math.max(0, p.ultimateAt - sim.tick) / TICK_RATE), problem = ultimateProblem(sim, me);
  if (wait > 0) return { ...base, stage: 'waiting', left: wait, label: t('冷卻 {0} 秒', wait), detail: d.charge > 0 ? t('充能 {0}/{1}', p.charge, d.charge) : short, progress: 1 - (wait * sim.rush.cooldown) / d.cooldown, why: t('冷卻中，剩 {0} 秒', wait) };
  if (problem === 'noCharge') return { ...base, stage: 'waiting', label: t('充能 {0}/{1}', p.charge, d.charge), detail: t('蒸餾命中 +4'), progress: p.charge / d.charge, why: t('蒸餾充能不足') };
  if (problem === 'noCompute') return { ...base, stage: 'waiting', label: t('需算力 {0}', d.compute), detail: short, progress: p.compute / d.compute, why: t('算力經費不足') };
  return { ...base, stage: 'ready', label: t('可施放'), detail: short, progress: 1, why: '' };
}
