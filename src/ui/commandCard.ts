import { BUILDINGS, FACTION_NAME, FIELD_NAME, REPAIR, UNITS, orderBandwidth, unitFor, type BuildingType, type UnitType } from '../data';
import type { Sim } from '../engine/sim';
import type { Building, PlayerId, Unit } from '../engine/types';
import type { CursorMode } from './game';

export type Stance = 'siege' | 'implicit' | 'burrow';
export type AimMode = 'move' | 'amove' | 'patrol' | 'gather' | 'repair' | 'rally' | 'cast';
export type CardAction =
  | { a: 'aim'; mode: AimMode }
  | { a: 'order'; c: 'stop' | 'hold' }
  /** Changes the stance of the units that have this one, and of no others in the selection. */
  | { a: 'toggle'; stance: Stance }
  | { a: 'holdFire'; on: boolean }
  | { a: 'buildPage' }
  | { a: 'place'; type: BuildingType }
  | { a: 'train'; type: UnitType }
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
export function withStance(units: readonly Unit[], stance: Stance): number[] {
  const able = units.filter((u) => UNITS[u.type][stance]);
  // A pack that is only half dug in digs in completely first.
  const above = stance === 'burrow' ? able.filter((u) => !under(u)) : [];
  return (above.length > 0 ? above : able).map((u) => u.id);
}
const under = (u: Unit): boolean => u.mode === 'burrowed' || u.mode === 'burrowing';

const CANCEL = (text: string): CardButton => glyph('cancel', '取消', 'Esc', 'cancel', { a: 'cancel' }, text);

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
    const missing = requires.filter((r) => !sim.has(me, r)).map((r) => BUILDINGS[r].name);
    return missing.length > 0 ? `需要先建造：${missing.join('、')}` : undefined;
  };

  const units = own.filter((e): e is Unit => e.kind === 'unit');
  if (units.length === 0) {
    const b = own[0] as Building;
    const d = BUILDINGS[b.type];
    if (!b.done) { card[8] = CANCEL('取消施工，退回 75% 造價。'); return card; }
    d.produces.forEach((id, i) => {
      const u = UNITS[id];
      const locked = lock(u.requires);
      card[i] = {
        id: `train-${id}`, name: u.name, hotkey: u.hotkey, icon: { sprite: id }, action: { a: 'train', type: id },
        cost: { data: u.data, compute: u.compute, bandwidth: orderBandwidth(u) },
        poor: p.data < u.data || p.compute < u.compute,
        text: u.blurb, extra: u.counter, ...(locked ? { locked } : {}),
      };
    });
    if (d.produces.length > 0) {
      card[5] = glyph('rally', '集結點', 'R', 'rally', { a: 'aim', mode: 'rally' }, '新單位完成後前往此處；指定資源則自動採集。', { active: mode.m === 'rally' });
    }
    if (b.queue.length > 0) card[8] = CANCEL('取消佇列最後一項，全額退款。');
    return card;
  }

  const workers = units.filter((u) => UNITS[u.type].role === 'worker');
  if (buildPage && workers.length > 0) {
    Object.values(BUILDINGS).filter((b) => b.faction === p.faction).forEach((b, i) => {
      const locked = lock(b.requires);
      const needs = [b.role === 'ultimate' && sim.siteProblem(me, b.id, 0, 0) === 'onlyOne' ? '已有一座' : '', b.needsField ? `須在${FIELD_NAME[p.faction]}內` : '', b.mutation ? `消耗 1 隻${unitFor(p.faction, 'worker').name}` : '', b.role === 'extractor' ? '須建於超算節點上' : ''].filter(Boolean).join('；');
      card[i] = {
        id: `build-${b.id}`, name: b.name, hotkey: b.hotkey, icon: { sprite: b.id }, action: { a: 'place', type: b.id },
        active: mode.m === 'build' && mode.type === b.id,
        cost: { data: b.data, compute: b.compute, bandwidth: 0 }, poor: p.data < b.data || p.compute < b.compute,
        text: b.blurb, ...(needs ? { extra: needs } : {}), ...(locked ? { locked } : {}),
      };
    });
    card[8] = CANCEL('返回指令。');
    return card;
  }

  card[0] = glyph('move', '移動', 'M', 'move', { a: 'aim', mode: 'move' }, '前往指定位置，途中不交戰。Shift 可串接多點。', { active: mode.m === 'move' });
  card[1] = glyph('stop', '停止', 'S', 'stop', { a: 'order', c: 'stop' }, '取消所有命令。');
  card[2] = glyph('attack', '攻擊移動', 'A', 'attack', { a: 'aim', mode: 'amove' }, '沿途自動索敵交戰；直接點選敵人則集火。', { active: mode.m === 'amove' });
  card[3] = glyph('hold', '原地警戒', 'H', 'hold', { a: 'order', c: 'hold' }, '不移動，只攻擊射程內的敵人。', { active: units.every((u) => u.orders[0]?.t === 'hold') });
  card[4] = glyph('patrol', '巡邏', 'P', 'patrol', { a: 'aim', mode: 'patrol' }, '在兩點間往返並攻擊來敵。Shift 可增加折返點。', { active: mode.m === 'patrol' });

  const casters = units.filter((u) => UNITS[u.type].wall);
  const guns = units.filter((u) => UNITS[u.type].siege);
  const infantry = units.filter((u) => UNITS[u.type].implicit);
  const combat: CardButton[] = [], work: CardButton[] = [];
  if (casters.length > 0) {
    const w = UNITS[casters[0].type].wall!;
    const ready = casters.some((u) => u.abilityCd === 0 && u.energy >= w.energy);
    const ticks = Math.min(...casters.map((u) => u.abilityCd)), wait = Math.ceil(ticks / 24);
    combat.push(glyph('wall', '邊界力場牆', 'F', 'wall', { a: 'aim', mode: 'cast' },
      `生成 ${w.tiles} 格力場，阻擋行軍並吸收砲火，持續 ${w.duration} 秒。`,
      { active: mode.m === 'cast', poor: !ready, extra: `能量 ${w.energy}，冷卻 ${w.cooldown} 秒${!ready && wait > 0 ? `（剩 ${wait} 秒）` : ''}`, ...(wait > 0 ? { cooling: { seconds: wait, share: Math.min(1, ticks / (w.cooldown * 24)) } } : {}) }));
  }
  if (guns.length > 0) {
    const down = guns.every((u) => u.mode === 'siege' || u.mode === 'deploying');
    combat.push(glyph('siege', down ? '機動模式' : '架設模式', 'D', down ? 'undeploy' : 'deploy', { a: 'toggle', stance: 'siege' },
      down ? '恢復機動，1.5 秒。' : '1.5 秒展開，射程 9.5 格、濺射傷害 42；無法移動。', { active: down, extra: '架設開火每發 +22 CFL 熱度，滿 100 癱瘓 3 秒' }));
    const cold = guns.every((u) => u.holdFire);
    combat.push(glyph('ceasefire', cold ? '恢復射擊' : '停火散熱', 'V', cold ? 'fire' : 'ceasefire', { a: 'holdFire', on: !cold },
      cold ? '解除停火。' : '強制停火，CFL 熱度立即開始下降。', { active: cold }));
  }
  if (infantry.length > 0) {
    const on = infantry.every((u) => u.mode === 'implicit');
    combat.push(glyph('implicit', '隱式穩定模式', 'E', 'implicit', { a: 'toggle', stance: 'implicit' }, '移速 -50%，受到傷害 -35%。', { active: on }));
  }
  const diggers = units.filter((u) => UNITS[u.type].burrow);
  if (diggers.length > 0) {
    const down = diggers.every(under);
    combat.push(glyph('burrow', down ? '鑽出' : '潛地', 'B', down ? 'surface' : 'burrow', { a: 'toggle', stance: 'burrow' },
      down ? '1 秒後回到地面，恢復移動，但無法攻擊。' : '1 秒潛入地下：隱形、無法移動，尖刺貫穿 5.5 格直線上所有敵人。',
      { active: down, extra: '敵方主堡與 T2 單位 6 格內、其他完工建築 4 格內會被偵測' }));
  }
  if (workers.length > 0) {
    const gather = glyph('gather', '採集', 'G', 'gather', { a: 'aim', mode: 'gather' }, '前往觀測井群或已建擷取站的超算節點。', { active: mode.m === 'gather' });
    const build = glyph('build', '建造', 'B', 'build', { a: 'buildPage' }, `開啟${FACTION_NAME[p.faction]}建築選單。`);
    const repair = workers.some((u) => UNITS[u.type].mechanical)
      ? [glyph('repair', '現場修復', 'R', 'repair', { a: 'aim', mode: 'repair' }, `修復友方機械單位與建築，每 ${REPAIR.hpPerData} 點結構消耗 1 數據。`, { active: mode.m === 'repair' })] : [];
    // The right button covers gathering, so that is what a crowded card drops first.
    // B already means digging in when diggers are selected too.
    const can = diggers.length > 0 ? [] : [build];
    work.push(...(combat.length > 0 ? [...can, ...repair, gather] : [gather, ...can, ...repair]));
  }
  // Four slots are left. Abilities of soldiers come first, whatever no longer fits is left out.
  [...combat, ...work].slice(0, 4).forEach((b, i) => { card[5 + i] = b; });
  return card;
}
