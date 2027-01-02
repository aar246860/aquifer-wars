import { REPAIR, type BuildingType, type UnitType } from '../data';
import { BRANCHES, BUILDINGS, FACTION_NAME, FIELD_NAME, UNITS, unitFor } from '../i18n/names';
import type { MorphSpec } from '../data/branches';
import type { Sim } from '../engine/sim';
import type { Building, PlayerId, Unit } from '../engine/types';
import type { CursorMode } from './game';
import { said } from './touch/device';
import { LIST, NEXT, t } from '../i18n';

/** `morph`: the one that a unit has got from the branch of its side. */
export type Stance = 'siege' | 'implicit' | 'burrow' | 'morph';
export type AimMode = 'move' | 'amove' | 'patrol' | 'gather' | 'repair' | 'rally' | 'cast' | 'skill';
export type CardAction =
  | { a: 'aim'; mode: AimMode }
  | { a: 'order'; c: 'stop' | 'hold' }
  /** Changes the stance of the units that have this one, and of no others in the selection. */
  | { a: 'toggle'; stance: Stance }
  | { a: 'holdFire'; on: boolean }
  | { a: 'buildPage' }
  | { a: 'place'; type: BuildingType }
  | { a: 'train'; type: UnitType }
  | { a: 'branches' }
  | { a: 'locked'; why: string }
  | { a: 'cancel' };

export type IconName =
  | 'move' | 'stop' | 'attack' | 'hold' | 'patrol' | 'gather' | 'build' | 'repair' | 'rally' | 'cancel'
  | 'wall' | 'deploy' | 'undeploy' | 'implicit' | 'ceasefire' | 'fire' | 'burrow' | 'surface';

export interface CardButton {
  id: string;
  name: string;
  /** Letter, or Esc. */
  hotkey: string;
  icon: { glyph: IconName } | { sprite: UnitType | BuildingType };
  action: CardAction;
  active?: boolean;
  /** Tech lock: the button is greyed out and says why. */
  locked?: string;
  /** Not affordable right now. */
  poor?: boolean;
  /** Seconds until it can be used again, and which share of the whole wait that is. */
  cooling?: { seconds: number; share: number };
  cost?: { data: number; compute: number; bandwidth: number };
  text: string;
  extra?: string;
}

const glyph = (id: string, name: string, hotkey: string, icon: IconName, action: CardAction, text: string, more: Partial<CardButton> = {}): CardButton =>
  ({ id, name, hotkey, icon: { glyph: icon }, action, text, ...more });

/** The units of a selection that have a stance; a toggle must not touch the others. */
export function withStance(units: readonly Unit[], stance: Stance, sim?: Sim): number[] {
  if (stance === 'morph') {
    if (!sim) return [];
    const all = units.filter((u) => morphOf(sim, u.owner)?.unit === u.type), rest = all.filter((u) => !sim.traits!.second(u));
    // A mixed group comes into step before it changes back.
    return (rest.length > 0 ? rest : all).map((u) => u.id);
  }
  const able = units.filter((u) => UNITS[u.type][stance]);
  // A pack that is only half dug in digs in completely first.
  const above = stance === 'burrow' ? able.filter((u) => !under(u)) : [];
  return (above.length > 0 ? above : able).map((u) => u.id);
}
/** What the branch in force makes of one kind of unit. */
const morphOf = (sim: Sim, p: PlayerId): MorphSpec | null => { const id = sim.traits?.branch(p)?.id; return id ? BRANCHES[id].morph : null; };
const under = (u: Unit): boolean => u.mode === 'burrowed' || u.mode === 'burrowing';

const CANCEL = (text: string): CardButton => glyph('cancel', t('取消'), 'Esc', 'cancel', { a: 'cancel' }, text);

/** Where commands go when W, A, S and D are kept for scrolling. No command uses these letters otherwise. */
export const MOVED_KEYS: Readonly<Record<string, string>> = { A: 'Q', S: 'X', D: 'Z' };
export const freeScrollKeys = (card: readonly (CardButton | null)[]): (CardButton | null)[] =>
  card.map((b) => (b && MOVED_KEYS[b.hotkey] ? { ...b, hotkey: MOVED_KEYS[b.hotkey] } : b));

/** The 3x3 command card for the current selection. Pure function of the game state. */
export function cardFor(sim: Sim, me: PlayerId, selected: (Unit | Building)[], buildPage: boolean, mode: CursorMode): (CardButton | null)[] {
  const card = new Array<CardButton | null>(9).fill(null);
  const own = selected.filter((e) => e.owner === me);
  if (own.length === 0) return card;
  const p = sim.players[me];
  const lock = (requires: readonly BuildingType[]): string | undefined => {
    if (sim.unlocked(me, requires)) return undefined;
    const missing = requires.filter((r) => !sim.has(me, r)).map((r) => BUILDINGS[r].name);
    return missing.length > 0 ? t('需要先建造：{0}', missing.join(LIST)) : undefined;
  };

  const units = own.filter((e): e is Unit => e.kind === 'unit');
  if (units.length === 0) {
    const b = own[0] as Building;
    const d = BUILDINGS[b.type];
    if (!b.done) { card[8] = CANCEL(t('取消施工，退回 75% 造價。')); return card; }
    d.produces.forEach((id, i) => {
      const u = UNITS[id], price = sim.cost(me, u.data), compute = sim.cost(me, u.compute), own = morphOf(sim, me), form = own?.unit === id ? own : null;
      const locked = lock(u.requires);
      card[i] = {
        id: `train-${id}`, name: form?.name ?? u.name, hotkey: u.hotkey, icon: { sprite: id }, action: { a: 'train', type: id },
        cost: { data: price, compute, bandwidth: sim.orderSize(me, id) },
        poor: p.data < price || p.compute < compute,
        text: form?.text ?? u.blurb, extra: u.counter, ...(locked ? { locked } : {}),
      };
    });
    if (d.produces.length > 0) {
      card[5] = glyph('rally', t('集結點'), 'R', 'rally', { a: 'aim', mode: 'rally' }, t('新單位完成後前往此處；指定資源則自動採集。'), { active: mode.m === 'rally' });
    }
    if (d.role === 'hall' && sim.traits) card[7] = glyph('branches', t('分支資料'), 'B', 'implicit', { a: 'branches' }, t('查看我方與對手的分支、規則與弱點。'));
    if (b.queue.length > 0) card[8] = CANCEL(t('取消佇列最後一項，全額退款。'));
    return card;
  }

  const workers = units.filter((u) => UNITS[u.type].role === 'worker');
  if (buildPage && workers.length > 0) {
    Object.values(BUILDINGS).filter((b) => b.faction === p.faction).forEach((b, i) => {
      const locked = lock(b.requires);
      const needs = [b.role === 'ultimate' && sim.siteProblem(me, b.id, 0, 0) === 'onlyOne' ? t('已有一座') : '', b.needsField ? t('須在{0}內', FIELD_NAME[p.faction]) : '', b.mutation ? t('消耗 1 隻{0}', unitFor(p.faction, 'worker').name) : '', b.role === 'extractor' ? t('須建於超算節點上') : ''].filter(Boolean).join(NEXT);
      card[i] = {
        id: `build-${b.id}`, name: b.name, hotkey: b.hotkey, icon: { sprite: b.id }, action: { a: 'place', type: b.id },
        active: mode.m === 'build' && mode.type === b.id,
        cost: { data: b.data, compute: b.compute, bandwidth: 0 }, poor: p.data < b.data || p.compute < b.compute,
        text: b.blurb, ...(needs ? { extra: needs } : {}), ...(locked ? { locked } : {}),
      };
    });
    card[8] = CANCEL(t('返回指令。'));
    return card;
  }

  card[0] = glyph('move', t('移動'), 'M', 'move', { a: 'aim', mode: 'move' }, said(t('前往指定位置，途中不交戰。Shift 可串接多點。'), t('前往指定位置，途中不交戰。')), { active: mode.m === 'move' });
  card[1] = glyph('stop', t('停止'), 'S', 'stop', { a: 'order', c: 'stop' }, t('取消所有命令。'));
  card[2] = glyph('attack', t('攻擊移動'), 'A', 'attack', { a: 'aim', mode: 'amove' }, t('沿途自動索敵交戰；直接點選敵人則集火。'), { active: mode.m === 'amove' });
  card[3] = glyph('hold', t('原地警戒'), 'H', 'hold', { a: 'order', c: 'hold' }, t('不移動，只攻擊射程內的敵人。'), { active: units.every((u) => u.orders[0]?.t === 'hold') });
  card[4] = glyph('patrol', t('巡邏'), 'P', 'patrol', { a: 'aim', mode: 'patrol' }, said(t('在兩點間往返並攻擊來敵。Shift 可增加折返點。'), t('在兩點間往返並攻擊來敵。')), { active: mode.m === 'patrol' });

  const casters = units.filter((u) => UNITS[u.type].wall);
  const morph = morphOf(sim, me), changed = morph?.stance ? units.filter((u) => u.type === morph.unit) : [];
  const guns = units.filter((u) => UNITS[u.type].siege);
  const infantry = units.filter((u) => UNITS[u.type].implicit && !changed.includes(u));
  const combat: CardButton[] = [], work: CardButton[] = [];
  if (casters.length > 0) {
    const w = UNITS[casters[0].type].wall!;
    const ready = casters.some((u) => u.abilityCd === 0 && u.energy >= w.energy);
    const ticks = Math.min(...casters.map((u) => u.abilityCd)), wait = Math.ceil(ticks / 24);
    combat.push(glyph('wall', t('邊界力場牆'), 'F', 'wall', { a: 'aim', mode: 'cast' },
      t('生成 {0} 格力場，阻擋行軍並吸收砲火，持續 {1} 秒。', w.tiles, w.duration),
      { active: mode.m === 'cast', poor: !ready, extra: !ready && wait > 0 ? t('能量 {0}，冷卻 {1} 秒（剩 {2} 秒）', w.energy, w.cooldown, wait) : t('能量 {0}，冷卻 {1} 秒', w.energy, w.cooldown), ...(wait > 0 ? { cooling: { seconds: wait, share: Math.min(1, ticks / (w.cooldown * 24)) } } : {}) }));
  }
  if (changed.length > 0) {
    const { first, second } = morph!.stance!, on = !!first && changed.every((u) => sim.traits!.second(u)), next = on ? first : second;
    combat.push(glyph('stance', next.name, 'E', next.icon, { a: 'toggle', stance: 'morph' }, next.text, { active: on }));
  }
  const adepts = units.filter((u) => UNITS[u.type].skill);
  if (adepts.length > 0) {
    const s = UNITS[adepts[0].type].skill!, ticks = Math.min(...adepts.map((u) => u.abilityCd)), wait = Math.ceil(ticks / 24);
    combat.push(glyph('skill', s.name, 'T', 'surface', { a: 'aim', mode: 'skill' }, s.text,
      { active: mode.m === 'skill', poor: ticks > 0, extra: wait > 0 ? t('射程 {0} 格，冷卻 {1} 秒（剩 {2} 秒）', s.range, s.cooldown, wait) : t('射程 {0} 格，冷卻 {1} 秒', s.range, s.cooldown), ...(wait > 0 ? { cooling: { seconds: wait, share: Math.min(1, ticks / (s.cooldown * 24)) } } : {}) }));
  }
  if (guns.length > 0) {
    const down = guns.every((u) => u.mode === 'siege' || u.mode === 'deploying');
    combat.push(glyph('siege', down ? t('機動模式') : t('架設模式'), 'D', down ? 'undeploy' : 'deploy', { a: 'toggle', stance: 'siege' },
      down ? t('恢復機動，1.5 秒。') : t('1.5 秒展開，射程 9.5 格、濺射傷害 42；無法移動。'), { active: down, extra: t('架設開火每發 +22 CFL 熱度，滿 100 癱瘓 3 秒') }));
    const cold = guns.every((u) => u.holdFire);
    combat.push(glyph('ceasefire', cold ? t('恢復射擊') : t('停火散熱'), 'V', cold ? 'fire' : 'ceasefire', { a: 'holdFire', on: !cold },
      cold ? t('解除停火。') : t('強制停火，CFL 熱度立即開始下降。'), { active: cold }));
  }
  if (infantry.length > 0) {
    const on = infantry.every((u) => u.mode === 'implicit');
    combat.push(glyph('implicit', t('隱式穩定模式'), 'E', 'implicit', { a: 'toggle', stance: 'implicit' }, t('移速 -50%，受到傷害 -35%。'), { active: on }));
  }
  const diggers = units.filter((u) => UNITS[u.type].burrow);
  if (diggers.length > 0) {
    const down = diggers.every(under);
    combat.push(glyph('burrow', down ? t('鑽出') : t('潛地'), 'B', down ? 'surface' : 'burrow', { a: 'toggle', stance: 'burrow' },
      down ? t('1 秒後回到地面，恢復移動，但無法攻擊。') : t('1 秒潛入地下：隱形、無法移動，尖刺貫穿 5.5 格直線上所有敵人。'),
      { active: down, extra: t('敵方主堡與 T2 單位 6 格內、其他完工建築 4 格內會被偵測') }));
  }
  if (workers.length > 0) {
    const gather = glyph('gather', t('採集'), 'G', 'gather', { a: 'aim', mode: 'gather' }, t('前往觀測井群或已建擷取站的超算節點。'), { active: mode.m === 'gather' });
    const build = glyph('build', t('建造'), 'B', 'build', { a: 'buildPage' }, t('開啟{0}建築選單。', FACTION_NAME[p.faction]));
    const repair = workers.some((u) => UNITS[u.type].mechanical)
      ? [glyph('repair', t('現場修復'), 'R', 'repair', { a: 'aim', mode: 'repair' }, t('修復友方機械單位與建築，每 {0} 點結構消耗 1 數據。', REPAIR.hpPerData), { active: mode.m === 'repair' })] : [];
    // The right button covers gathering, so that is what a crowded card drops first.
    // B already means digging in when diggers are selected too.
    const can = diggers.length > 0 ? [] : [build];
    work.push(...(combat.length > 0 ? [...can, ...repair, gather] : [gather, ...can, ...repair]));
  }
  // Four slots are left. Abilities of soldiers come first, whatever no longer fits is left out.
  [...combat, ...work].slice(0, 4).forEach((b, i) => { card[5 + i] = b; });
  return card;
}
