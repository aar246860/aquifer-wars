import { AQUIFER, DARCY, ECONOMY, SHIELD, yieldAt, type UnitType } from '../data';
import { BUILDINGS, UNITS } from '../i18n/names';
import { influence } from '../engine/aquifer';
import { TILE } from '../engine/constants';
import { Sim } from '../engine/sim';
import type { Building, Resource, Unit } from '../engine/types';
import { after } from './guide';
import { said } from './touch/device';
import { t } from '../i18n';

/**
 * The lesson: four short chapters, the analyticals against the numerics, opened from the menu or with `?tutorial`.
 * Every chapter is a staged match of its own on the real simulation, like the ones in scenarios.ts. The lesson only
 * watches; whatever it wants to happen goes through the same commands as everything else.
 */
export interface Mark { x: number; y: number; r: number }
/** What the lesson has to know of the interface. */
export interface Hands { selection: ReadonlySet<number>; aiming: boolean }

interface Step {
  text: string;
  why: string;
  /** A figure that moves while the player waits. */
  live?: () => string;
  mark?: () => Mark | null;
  /** Buttons of the command card that lead on. */
  glow?: readonly string[];
  enter?: () => void;
  done: (h: Hands) => boolean;
}
interface Chapter {
  title: string;
  /** What has been arranged and would be different in a real match. */
  note: string;
  sim: Sim;
  view: { x: number; y: number };
  steps: Step[];
  /** What went wrong, once the chapter cannot be passed any more. */
  lost?: () => string | null;
}

export type LessonState = 'running' | 'passed' | 'failed' | 'finished';
export interface LessonView {
  chapter: number; chapters: number; title: string; note: string; state: LessonState;
  steps: { text: string; state: 'done' | 'now' | 'next' }[];
  why: string; live: string;
}

const at = (t: number): number => t * TILE;
const percent = (share: number): string => `${Math.round(share * 100)}%`;
const line = (sim: Sim, owner: 0 | 1, type: UnitType, n: number, x: number, y: number, dy: number): Unit[] =>
  Array.from({ length: n }, (_, i) => sim.spawnUnit(owner, type, at(x), at(y) + i * dy));
/** The workers at home are not part of the scene; at work they do not show up as idle. */
function busy(sim: Sim): void {
  const units = [...sim.units.values()].filter((u) => u.owner === 0 && UNITS[u.type].role === 'worker').map((u) => u.id);
  sim.issue({ c: 'gather', player: 0, units, target: sim.wells[0].id });
}
const loadAt = (head: number): number => Math.round(ECONOMY.carry * yieldAt(head));

/** Head of the western wells at the start. From full it would take more than a minute and a half to see an effect. */
export const LOW_HEAD = 60;

function wells(): Chapter {
  const sim = new Sim({ seed: 1 });
  const workers = [...sim.units.values()].filter((u) => u.owner === 0);
  const home = sim.wells.filter((w) => w.tx < 14 && w.ty < 14), west = home.filter((w) => w.tx <= 3);
  for (const w of west) w.head = LOW_HEAD;
  // The well in the corner has too few neighbours to run low; sending everybody there does not count.
  const crowded = west.filter((w) => w.ty > 4);
  const first = west.find((w) => w.ty === 8)!, other = home.find((w) => w.tx === 12)!;
  const mining = (u: Unit): Resource | undefined => { const o = u.orders[0]; return !u.dead && o?.t === 'gather' ? sim.resources.get(o.target) : undefined; };
  const lowest = (): Resource => west.reduce((a, b) => (b.head < a.head ? b : a));
  let dry = first;
  const gauge = (w: Resource): string => t('水位 {0}，每趟 {1} 數據', Math.floor(w.head), loadAt(w.head));
  const ring = (w: Resource): Mark => ({ x: w.x, y: w.y, r: 40 });
  return {
    title: t('採集與水位'), sim, view: { x: at(10), y: at(9) },
    note: t('本章設定：左側井群的初始水位預先調為 {0}，正式對局從 {1} 開始。', LOW_HEAD, AQUIFER.full),
    steps: [
      {
        text: said(t('按住左鍵拖曳，框選 5 名工兵'), t('按「框選」，再拖曳框住 5 名工兵')), why: t('工兵採回的數據用來建造與生產。'),
        mark: () => ({ x: workers.reduce((s, u) => s + u.x, 0) / workers.length, y: workers.reduce((s, u) => s + u.y, 0) / workers.length, r: 84 }),
        done: (h) => workers.filter((u) => h.selection.has(u.id)).length === workers.length,
      },
      {
        text: said(t('在標記的觀測井上按右鍵'), t('點選標記的觀測井')), why: t('工兵會自動往返採集。'), mark: () => ring(first),
        done: () => workers.filter((u) => crowded.some((w) => w === mining(u))).length >= 4,
      },
      {
        text: t('等水位下降，看每趟採回量變少'),
        why: t('擠在同一處抽水，洩降會互相疊加。水位低於 {0} 之後，每趟採回量開始減少。', AQUIFER.fullYield),
        live: () => gauge(lowest()), mark: () => ring(lowest()),
        done: () => loadAt(lowest().head) < ECONOMY.carry,
      },
      {
        text: said(t('框選 2 到 3 名工兵，右鍵點另一處標記的井'), t('框選 2 到 3 名工兵，再點另一處標記的井')), why: t('分散抽水，原本的井就會回升到 {0} 以上。', AQUIFER.fullYield),
        enter: () => { dry = lowest(); }, live: () => gauge(dry), mark: () => ring(other),
        done: () => dry.head >= AQUIFER.fullYield && workers.filter((u) => { const w = mining(u); return w && influence(w, dry) === 0; }).length >= 2,
      },
    ],
  };
}

function economy(): Chapter {
  const sim = new Sim({ seed: 1 }), { analyticExtractor: tower, darcy: camp } = BUILDINGS, { theis } = UNITS;
  sim.spawnBuilding(0, 'boundary', 13, 9, true);
  sim.players[0].data = 400;
  const crew = [...sim.units.values()].filter((u) => u.owner === 0), node = [...sim.resources.values()].find((r) => r.res === 'compute' && r.tx < 24)!;
  // Two of them stand ready, the others are at work like in every match.
  sim.issue({ c: 'gather', player: 0, units: crew.slice(0, 3).map((u) => u.id), target: sim.wells.find((w) => w.tx === 3 && w.ty === 4)!.id });
  for (let i = 0; i < 20; i++) sim.step();
  const mine = (type: Building['type']): Building | undefined => [...sim.buildings.values()].find((b) => b.owner === 0 && b.type === type && !b.dead);
  const works = (b: Building | undefined): string => (!b ? '' : b.done ? t('{0}已完工', BUILDINGS[b.type].name) : t('{0}施工 {1}%', BUILDINGS[b.type].name, Math.floor(b.progress * 100)));
  const frame = (b: Building | undefined, r: number): Mark | null => (b ? { x: b.x, y: b.y, r } : null);
  const soldiers = (): number => [...sim.units.values()].filter((u) => u.owner === 0 && u.type === 'theis').length;
  return {
    title: t('建造、生產與算力'), sim, view: { x: at(12), y: at(9.5) },
    note: t('本章設定：{0}已建好，數據增為 400；正式對局從 {1} 開始。', BUILDINGS.boundary.name, ECONOMY.startData),
    steps: [
      {
        text: said(t('選 1 名工兵，按 B、{0}，左鍵點標記的超算節點', tower.hotkey), t('選 1 名工兵，按「建造」選{0}，移到標記的超算節點', tower.name)), why: t('{0}只能建在超算節點上。沒有它就沒有算力，連第一名尖兵都生產不了。', tower.name),
        mark: () => ({ x: node.x, y: node.y, r: 44 }), glow: ['build', `build-${tower.id}`], done: () => !!mine(tower.id),
      },
      {
        text: said(t('再按 B、{0}，在標記處蓋{1}', camp.hotkey, camp.name), t('再按「建造」，在標記處蓋{0}', camp.name)), why: t('兵營要先有{0}，並蓋在它的力場內。解析派的工兵放下建築就能離開。', BUILDINGS.boundary.name),
        live: () => works(mine(tower.id)), mark: () => ({ x: at(16.5), y: at(12.5), r: 58 }), glow: ['build', `build-${camp.id}`], done: () => !!mine(camp.id),
      },
      {
        text: said(t('選 2 名工兵，右鍵點完工的{0}', tower.name), t('選 2 名工兵，再點完工的{0}', tower.name)), why: t('工兵不會自動去採集算力，要由你指派。每趟帶回 {0} 算力。', ECONOMY.carry),
        live: () => (mine(tower.id)?.done ? t('算力 {0}/{1}', sim.players[0].compute, theis.compute) : works(mine(tower.id))), mark: () => frame(mine(tower.id), 44), glow: ['gather'],
        done: () => sim.players[0].compute >= theis.compute,
      },
      {
        text: said(t('點選完工的{0}，按 {1} 生產{2}', camp.name, theis.hotkey, after(theis.name)), t('點選完工的{0}，再點圖示生產{1}', camp.name, theis.name)), why: t('每名需要 {0} 數據、{1} 算力，並使用 {2} 頻寬。頻寬不足時，再蓋一座{3}。', theis.data, theis.compute, theis.bandwidth, BUILDINGS.boundary.name),
        live: () => { const b = mine(camp.id), q = b?.queue[0]; return q ? t('{0}生產 {1}%', theis.name, Math.floor((1 - q.left / q.total) * 100)) : works(b); }, mark: () => frame(mine(camp.id), 58), glow: [`train-${theis.id}`],
        done: () => soldiers() > 0,
      },
    ],
  };
}

function ground(): Chapter {
  const sim = new Sim({ seed: 2 });
  busy(sim);
  const squad = line(sim, 0, 'theis', 4, 16.5, 22.9, 40);
  const [dug, loose] = [sim.spawnUnit(1, 'mesh', at(24.6), at(32.4)), sim.spawnUnit(1, 'mesh', at(29.4), at(32.4))];
  // Eyes on both rams, from further away than the squad opens fire by itself.
  sim.spawnBuilding(0, 'boundary', 22, 28, true);
  const rams = [dug, loose].map((u) => u.id);
  for (const u of [dug, loose]) u.facing = u.turret = -Math.PI / 2;
  sim.issue({ c: 'toggleMode', player: 1, units: [dug.id] });
  sim.issue({ c: 'hold', player: 1, units: rams });
  sim.issue({ c: 'holdFire', player: 1, units: rams, on: true });
  sim.fog[0].reveal(at(20), at(25), 13);
  for (let i = 0; i < 40; i++) sim.step();
  const alive = (): Unit[] => squad.filter((u) => !u.dead), full = UNITS.theis.shield, siege = UNITS.mesh.siege!;
  const shields = (): string => { const u = alive()[0]; return u ? t('護盾 {0}，上限 {1}', Math.floor(u.shield), Math.round(sim.shieldCap(u))) : ''; };
  return {
    title: t('斷層與網格'), sim, view: { x: at(21), y: at(25) }, note: t('本章設定：敵方攻城車已下令停火。'),
    steps: [
      {
        text: said(t('框選 4 名尖兵，右鍵走進標記的深色斷層帶'), t('框選 4 名尖兵，再點標記的深色斷層帶')), why: t('解析解要求地層均質，斷層會破壞這個前提。'),
        live: shields, mark: () => ({ x: at(24.6), y: at(22.6), r: 60 }), done: () => alive().length > 0 && alive().every((u) => sim.onFault(u)),
      },
      {
        text: t('退回斷層外的標記'), why: t('在斷層上，解析派護盾幾秒內流失到 {0}：由 {1} 降為 {2}。離開後會慢慢回充。', percent(SHIELD.faultFactor), full, Math.round(full * SHIELD.faultFactor)),
        live: shields, mark: () => ({ x: at(16.5), y: at(23.5), r: 60 }), done: () => alive().every((u) => !sim.onFault(u)),
      },
      {
        text: said(t('左鍵點選地面有加密網格的那輛攻城車'), t('取消選取，再點地面有加密網格的那輛攻城車')), why: t('有網格表示它已經架設，網格也會延伸到它瞄準的目標。另一輛還能移動。'),
        done: (h) => h.selection.has(dug.id),
      },
      {
        text: said(t('框選尖兵，按 A 再左鍵點那輛攻城車'), t('框選尖兵，再點那輛攻城車')), why: t('架設後射程 {0} 格，但不能移動。趁它落單時近身攻擊。', siege.weapon.range),
        mark: () => (dug.dead ? null : { x: dug.x, y: dug.y, r: 40 }), done: () => dug.dead,
      },
    ],
    lost: () => (alive().length === 0 ? t('尖兵全數損失。') : null),
  };
}

/** Attackers in the last chapter: too many for the squad alone, few enough with the ultimate. */
const RAID = [9, 8] as const;

function ace(): Chapter {
  const sim = new Sim({ seed: 31 });
  busy(sim);
  // Bandwidth for the squad, back at the base.
  for (const ty of [8, 11]) sim.spawnBuilding(0, 'boundary', 14, ty, true);
  sim.spawnBuilding(0, 'sanctum', 8, 24, true);
  const squad = [...line(sim, 0, 'theis', 4, 17, 23.2, 46), ...line(sim, 0, 'theis', 4, 15.4, 23.4, 46)];
  const raid = [...line(sim, 1, 'upwind', RAID[0], 25.6, 21, 34), ...line(sim, 1, 'upwind', RAID[1], 26.8, 21.4, 34)];
  for (const u of raid) u.facing = u.turret = Math.PI;
  Object.assign(sim.players[0], { data: 400, compute: 300 });
  sim.issue({ c: 'hold', player: 0, units: squad.map((u) => u.id) });
  sim.issue({ c: 'hold', player: 1, units: raid.map((u) => u.id) });
  sim.fog[0].reveal(at(21), at(24), 13);
  for (let i = 0; i < 20; i++) sim.step();
  const alive = (): Unit[] => squad.filter((u) => !u.dead), foes = (): number => raid.filter((u) => !u.dead).length;
  const middle = (): Mark | null => {
    const s = alive();
    return s.length > 0 ? { x: s.reduce((a, u) => a + u.x, 0) / s.length, y: s.reduce((a, u) => a + u.y, 0) / s.length, r: 84 } : null;
  };
  const count = (): string => t('我方 {0} 名，敵軍 {1} 名', alive().length, foes());
  return {
    title: t('王牌施放'), sim, view: { x: at(21), y: at(25) }, note: t('本章設定：記憶核聖殿與算力已經備妥。'),
    steps: [
      {
        text: said(t('按 U 準備王牌'), t('按王牌圖示')), why: t('敵軍 {0} 名，我方只有 {1} 名，硬守會全滅。按下後敵軍就會進攻。', raid.length, squad.length),
        live: count, done: (h) => h.aiming || sim.players[0].stats.ultimates > 0,
      },
      {
        text: said(t('左鍵點自己部隊的中央'), t('把落點拖曳到自己部隊的中央，再按「施放」')), why: t('{0} 秒內，場中我方受到的傷害有 {1} 延後結算；站在斷層上只有 {2}。', DARCY.duration, percent(DARCY.stored), percent(DARCY.storedOnFault)),
        enter: () => sim.issue({ c: 'amove', player: 1, units: raid.filter((u) => !u.dead).map((u) => u.id), x: at(16), y: at(24.4) }),
        live: count, mark: middle, done: () => sim.players[0].stats.ultimates > 0,
      },
      { text: t('守住陣地，擊退敵軍'), why: t('時間到時，延後的傷害有 {0} 化為波前，反震周圍敵軍。', percent(DARCY.released)), live: count, done: () => foes() === 0 },
    ],
    lost: () => (alive().length === 0 && foes() > 0 ? t('陣地失守。敵軍靠近後再放王牌，並瞄準自己的部隊。') : null),
  };
}

const CHAPTERS: readonly (() => Chapter)[] = [wells, economy, ground, ace];
export const CHAPTER_COUNT = CHAPTERS.length;

export class Lesson {
  private readonly now: Chapter;
  private step = 0;
  private state: LessonState = 'running';
  private reason = '';

  /** Starting a chapter again is the same as starting it: the scene is built anew. */
  constructor(readonly chapter = 0) {
    this.now = CHAPTERS[chapter]();
    this.now.steps[0].enter?.();
  }

  get sim(): Sim { return this.now.sim; }
  get focus(): { x: number; y: number } { return this.now.view; }

  /** Call after every tick. At most one step passes per tick, so each of them shows. */
  observe(hands: Hands): void {
    if (this.state !== 'running') return;
    const { steps, lost } = this.now;
    if (steps[this.step].done(hands)) {
      if (++this.step === steps.length) this.state = this.chapter + 1 === CHAPTER_COUNT ? 'finished' : 'passed';
      else steps[this.step].enter?.();
      return;
    }
    const reason = lost?.();
    if (reason) { this.state = 'failed'; this.reason = reason; }
  }

  mark(): Mark | null { return this.state === 'running' ? this.now.steps[this.step].mark?.() ?? null : null; }

  /** Buttons that the step asks for. */
  get glow(): readonly string[] { return this.state === 'running' ? this.now.steps[this.step].glow ?? [] : []; }

  view(): LessonView {
    const { title, note, steps } = this.now, now = this.state === 'running' ? steps[this.step] : undefined;
    return {
      chapter: this.chapter, chapters: CHAPTER_COUNT, title, note, state: this.state,
      steps: steps.map((s, i) => ({ text: s.text, state: i < this.step ? 'done' : i === this.step ? 'now' : 'next' })),
      why: this.state === 'failed' ? this.reason : now?.why ?? '', live: now?.live?.() ?? '',
    };
  }
}
