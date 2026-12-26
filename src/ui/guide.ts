import { BUILDINGS, ECONOMY, FIELD_NAME, UNITS, buildingFor, orderBandwidth, unitFor, type BuildingDef } from '../data';
import { MAP_H, MAP_W, TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Building, PlayerId, Resource, Unit } from '../engine/types';

/**
 * The way from an empty base to the first soldiers, told while a real match runs. It only looks at the match and never touches it:
 * every sentence follows from what stands on the map, so that whoever goes another way is still told the right thing next.
 */
export interface Advice {
  text: string;
  /** Place on the ground that the sentence is about. */
  mark: { x: number; y: number; r: number } | null;
  /** Buttons of the command card that lead on. */
  glow: readonly string[];
  /** What the shortcut beside the sentence picks: so many workers, or this building; and whether their list of buildings opens. */
  go: { workers: number; page: boolean } | { building: number } | null;
}
export interface GuideView { steps: { text: string; state: 'done' | 'now' | 'next' }[]; hint: string; go: boolean; finished: boolean }

/** So many soldiers make the first group. */
export const SQUAD_SIZE = 3;

const own = (sim: Sim, me: PlayerId): Building[] => [...sim.buildings.values()].filter((b) => b.owner === me && !b.dead);
const workers = (sim: Sim, me: PlayerId): Unit[] => [...sim.units.values()].filter((u) => u.owner === me && !u.dead && UNITS[u.type].role === 'worker');
const spot = (e: { x: number; y: number }, r: number): Advice['mark'] => ({ x: e.x, y: e.y, r });
const near = <T extends { x: number; y: number }>(all: readonly T[], to: { x: number; y: number }): T | undefined =>
  all.reduce<T | undefined>((a, b) => (a && Math.hypot(a.x - to.x, a.y - to.y) <= Math.hypot(b.x - to.x, b.y - to.y) ? a : b), undefined);

/** Works a well or a node of this kind, or carries home from one. */
const gathers = (sim: Sim, u: Unit, res: Resource['res']): boolean => { const o = u.orders[0]; return u.cargo?.res === res || (o?.t === 'gather' && sim.resources.get(o.target)?.res === res); };

/** A name that begins with Latin letters keeps its distance from the Chinese before it. */
export const after = (name: string): string => (/^[A-Za-z]/.test(name) ? ` ${name}` : name);

/** What is the matter with this building: it goes up, somebody is on the way to it, or it still has to be ordered. */
function raise(sim: Sim, me: PlayerId, d: BuildingDef, order: string, mark: Advice['mark'], here: (b: Building) => boolean = () => true): Advice {
  const site = own(sim, me).find((b) => b.type === d.id && !b.done && here(b));
  if (site) return { text: `${d.name}施工中（${Math.floor(site.progress * 100)}%）`, mark: spot(site, 44), glow: [], go: null };
  if (workers(sim, me).some((u) => u.orders.some((o) => o.t === 'build' && o.type === d.id))) return { text: `工兵正前往${d.name}的工地`, mark, glow: [], go: null };
  const short = sim.players[me].data < d.data ? `（數據 ${Math.floor(sim.players[me].data)}/${d.data}）` : '';
  return { text: order + short, mark, glow: ['build', `build-${d.id}`], go: { workers: 1, page: true } };
}

/** A free place for a supply building from which its field reaches the node, on the side of the hall. */
function reach(sim: Sim, me: PlayerId, d: BuildingDef, node: Resource, hall: { x: number; y: number }): Advice['mark'] {
  const far = (d.field! - 0.5) * TILE, tiles = Math.ceil(d.field!);
  let best: Advice['mark'] = null, least = Infinity;
  const wells = sim.wells.filter((w) => Math.hypot(w.x - hall.x, w.y - hall.y) < 12 * TILE);
  for (let ty = Math.max(0, node.ty - tiles - 1); ty <= Math.min(MAP_H - d.h, node.ty + tiles + 1); ty++) for (let tx = Math.max(0, node.tx - tiles - 1); tx <= Math.min(MAP_W - d.w, node.tx + tiles + 1); tx++) {
    const x = (tx + d.w / 2) * TILE, y = (ty + d.h / 2) * TILE, away = Math.hypot(x - node.x, y - node.y), cost = Math.hypot(x - hall.x, y - hall.y);
    // The ways of the workers, from the hall to the wells and to the node, had better stay free.
    const tight = away < 2.6 * TILE || cost < 5.2 * TILE || wells.some((w) => Math.hypot(w.x - x, w.y - y) < 3.6 * TILE) ? 1e6 : 0;
    if (away > far || cost + tight >= least || sim.siteProblem(me, d.id, tx, ty)) continue;
    best = { x, y, r: 38 }; least = cost + tight;
  }
  return best;
}

/** How this side comes by compute from here. Null while somebody is bringing it in already, or where there is none to be had. */
export function computeAdvice(sim: Sim, me: PlayerId): Advice | null {
  const { faction } = sim.players[me], mine = own(sim, me), hall = mine.find((b) => BUILDINGS[b.type].role === 'hall') ?? mine[0];
  if (!hall) return null;
  const d = buildingFor(faction, 'extractor'), supply = buildingFor(faction, 'supply'), done = mine.find((b) => b.type === d.id && b.done);
  if (done) {
    if (workers(sim, me).some((u) => gathers(sim, u, 'compute'))) return null;
    return { text: `選 2 名工兵，右鍵點${d.name}採集算力`, mark: spot(done, 44), glow: [], go: { workers: 2, page: false } };
  }
  const site = mine.find((b) => b.type === d.id), nodes = [...sim.resources.values()].filter((r) => r.res === 'compute' && r.amount > 0 && !r.extractor && sim.fog[me].at(r.tx, r.ty) > 0), node = near(nodes, hall);
  if (site) return raise(sim, me, d, '', null);
  if (!node) return null;
  if (d.needsField && !sim.inField(me, node.tx, node.ty, node.w, node.h)) {
    const reaches = (b: Building): boolean => Math.hypot(b.x - node.x, b.y - node.y) <= supply.field! * TILE;
    return raise(sim, me, supply, `選工兵，按 B、${supply.hotkey}，在標記處蓋${supply.name}`, reach(sim, me, supply, node, hall), reaches);
  }
  return raise(sim, me, d, `選工兵，按 B、${d.hotkey}，左鍵點標記的超算節點`, spot(node, 44));
}

export class Guide {
  private readonly passed = [false, false, false];
  /** Soldiers who have ever been there: the first group counts even if somebody of it has fallen. */
  private readonly trained = new Set<number>();
  private pushed = false;
  constructor(private readonly me: PlayerId) {}

  get finished(): boolean { return this.passed.every(Boolean); }

  /** Call after a tick; steps may be passed in any order, and stay passed. */
  observe(sim: Sim): void {
    if (this.finished) return;
    const { me, passed } = this, hall = own(sim, me).find((b) => BUILDINGS[b.type].role === 'hall');
    passed[0] ||= sim.players[me].compute > 0;
    passed[1] ||= own(sim, me).some((b) => b.done && BUILDINGS[b.type].role === 'barracks');
    for (const u of sim.units.values()) {
      if (u.owner !== me || u.dead || UNITS[u.type].role === 'worker') continue;
      this.trained.add(u.id);
      const o = u.orders[0]?.t;
      this.pushed ||= o === 'amove' || o === 'attack' || (!!hall && Math.hypot(u.x - hall.x, u.y - hall.y) > 18 * TILE);
    }
    passed[2] ||= this.trained.size >= SQUAD_SIZE && this.pushed;
  }

  /** What to do now. `attack` is the key that is in force for an attack move. */
  advice(sim: Sim, attack = 'A'): Advice | null {
    const { me, passed } = this, { faction } = sim.players[me], mine = own(sim, me), hall = mine.find((b) => BUILDINGS[b.type].role === 'hall');
    if (this.finished || !hall) return null;
    const hands = workers(sim, me), well = near(sim.wells.filter((w) => w.amount > 0), hall);
    if (well && hands.length > 0 && !hands.some((u) => gathers(sim, u, 'data') || u.orders[0]?.t === 'build' || u.orders[0]?.t === 'construct')) return { text: '框選工兵，右鍵點標記的觀測井採集數據', mark: spot(well, 40), glow: ['gather'], go: { workers: ECONOMY.startWorkers, page: false } };
    const supply = buildingFor(faction, 'supply'), barracks = buildingFor(faction, 'barracks'), line = unitFor(faction, 'line');
    if (!passed[0]) return computeAdvice(sim, me) ?? { text: '等工兵帶回算力', mark: null, glow: [], go: null };
    const camp = mine.find((b) => b.type === barracks.id && b.done);
    if (!passed[1] || !camp) {
      if (!sim.has(me, supply.id)) return raise(sim, me, supply, `${barracks.name}要先有${supply.name}：選工兵，按 B、${supply.hotkey}`, null);
      return raise(sim, me, barracks, `選工兵，按 B、${barracks.hotkey}${barracks.needsField ? `，在${FIELD_NAME[faction]}內` : ''}蓋${barracks.name}`, null);
    }
    const n = this.trained.size + camp.queue.length;
    if (n < SQUAD_SIZE && sim.bandwidthUsed(me) + orderBandwidth(line) > sim.bandwidthCap(me)) return raise(sim, me, supply, `頻寬不足：選工兵，按 B、${supply.hotkey}，再蓋一座${supply.name}`, null);
    if (this.trained.size < SQUAD_SIZE) return { text: n < SQUAD_SIZE ? `點選${barracks.name}，按 ${line.hotkey} 生產${after(line.name)}（${this.trained.size}/${SQUAD_SIZE}）` : `${line.name}生產中（${this.trained.size}/${SQUAD_SIZE}）`, mark: spot(camp, 58), glow: n < SQUAD_SIZE ? [`train-${line.id}`] : [], go: n < SQUAD_SIZE ? { building: camp.id } : null };
    return { text: `框選部隊，按 ${attack}，再左鍵點敵方方向推進`, mark: null, glow: ['attack'], go: null };
  }

  view(sim: Sim, attack: string): GuideView {
    const { faction } = sim.players[this.me], now = this.passed.indexOf(false), advice = this.advice(sim, attack);
    const text = [`建造${buildingFor(faction, 'extractor').name}，取得算力`, `建造${buildingFor(faction, 'barracks').name}`, `生產 ${SQUAD_SIZE} 個單位並推進`];
    return { steps: text.map((t, i) => ({ text: t, state: this.passed[i] ? 'done' : i === now ? 'now' : 'next' })), hint: advice?.text ?? '', go: !!advice?.go, finished: this.finished };
  }
}

const KEY = 'aquifer_wars_guide_v1';
/** Whoever has closed the guide is not shown it again, until they ask for it in the pause menu. Where storage is refused it comes back with the next visit. */
export const guideWanted = (): boolean => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const keepGuide = (on: boolean): void => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* refused */ } };
