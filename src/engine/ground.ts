import { AQUIFER, FISSURE, FLOOD, SUBSIDENCE, UNITS } from '../data';
import { HALF_WIDTH, channel } from '../map/layouts/river';
import type { Ellipse } from '../map/mapData';
import { applyDamage } from './combat';
import { DT, MAP_H, MAP_W, TILE, secs } from './constants';
import { clearRoute } from './movement';
import type { Sim } from './sim';
import { rooted, type Crack, type Flood, type PlayerId, type Resource, type Unit } from './types';
import { atan2, cos, sin } from './exact';

/** Clay at the exit of a base, and the wells of the base that hold it up. */
export interface Gate { base: PlayerId; lens: Ellipse; wells: Resource[] }

export function gatesOf(sim: Sim): Gate[] {
  const out: Gate[] = [];
  for (const base of [0, 1] as const) {
    const hx = sim.layout.starts[base].tx + 2, hy = sim.layout.starts[base].ty + 1.5;
    const far = (x: number, y: number): number => Math.sqrt((x - hx) ** 2 + (y - hy) ** 2);
    const wells = sim.wells.filter((w) => !w.rich && far(w.x / TILE, w.y / TILE) <= FISSURE.reach);
    for (const lens of sim.layout.clay) if (far(lens[0], lens[1]) <= FISSURE.reach) out.push({ base, lens, wells });
  }
  return out;
}

/** Has the base drawn so much that the clay at its gate is hollow? */
export const hollow = (g: Gate): boolean => g.wells.filter((w) => w.amount > 0 && w.head < SUBSIDENCE.below).length >= FISSURE.dry;

const inside = ([cx, cy, rx, ry]: Ellipse, x: number, y: number): boolean => ((x / TILE - cx) / rx) ** 2 + ((y / TILE - cy) / ry) ** 2 <= 1;

/** The ground cracks here. It gives way a little later. */
export function crack(sim: Sim, id: number, x: number, y: number): void {
  sim.cracks.push({ id, x, y, at: sim.tick, due: sim.tick + secs(FISSURE.warn) });
  sim.events.push({ e: 'crack', x, y, id });
}

export function stepGround(sim: Sim): void {
  if (sim.sinks.length > 0 && sim.tick >= sim.sinks[0].until) sim.sinks = sim.sinks.filter((s) => sim.tick < s.until);
  if (sim.cracks.length > 0 && sim.cracks[0].due <= sim.tick) {
    const due = sim.cracks.filter((c) => c.due <= sim.tick);
    sim.cracks = sim.cracks.filter((c) => c.due > sim.tick);
    for (const c of due) giveWay(sim, c);
  }
  if (!sim.restless) return;
  if (sim.tick % 6 === 0) for (const base of [0, 1] as const) if (sim.tick >= sim.gateAt[base]) tread(sim, base);
  if (sim.layout.id === 'river') stepFlood(sim);
}

/** A crowd that marches or fights on hollow clay: it cracks where most of them stand, and gives way under whoever does not leave. */
function tread(sim: Sim, base: PlayerId): void {
  const soft = sim.gates.filter((g) => g.base === base && hollow(g));
  if (soft.length === 0) return;
  const on: Unit[] = [], r = (FISSURE.radius * TILE) ** 2;
  for (const u of sim.units.values()) {
    if (u.dead || u.air > 0 || u.pit > 0 || u.mode === 'burrowed' || UNITS[u.type].role === 'worker' || !(u.moving || sim.tick - u.lastShot < secs(2)) || sim.traits?.footloose(u)) continue;
    if (soft.some((g) => inside(g.lens, u.x, u.y))) on.push(u);
  }
  let most = FISSURE.tread - 1, spot: Unit | null = null;
  for (const u of on) {
    const n = on.filter((o) => (o.x - u.x) ** 2 + (o.y - u.y) ** 2 <= r).length;
    // Never one hole beside the other.
    if (n > most && ![...sim.cracks, ...sim.sinks].some((s) => (s.x - u.x) ** 2 + (s.y - u.y) ** 2 < r * 4)) { most = n; spot = u; }
  }
  if (!spot) return;
  sim.gateAt[base] = sim.tick + secs(FISSURE.every);
  crack(sim, sim.newId(), spot.x, spot.y);
}

const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

/** The ground makes no difference between the sides. What it does counts for the other one: somebody has let them walk into it. */
function hurt(sim: Sim, u: Unit, damage: number): void {
  applyDamage(sim, u, damage * (UNITS[u.type].splashTaken ?? 1), 'normal', 0, other(u.owner));
}

function giveWay(sim: Sim, c: Crack): void {
  const r = FISSURE.radius * TILE, ids: number[] = [], owners: PlayerId[] = [];
  sim.sinks.push({ id: c.id, x: c.x, y: c.y, until: sim.tick + secs(SUBSIDENCE.duration) });
  // Taken away in the order of their ends, whatever else has put some there.
  sim.sinks.sort((a, b) => a.until - b.until);
  for (const u of sim.units.values()) {
    const dx = c.x - u.x, dy = c.y - u.y;
    if (u.dead || u.air > 0 || dx * dx + dy * dy > r * r || sim.traits?.footloose(u)) continue;
    ids.push(u.id); owners.push(u.owner);
    hurt(sim, u, FISSURE.damage);
    if (u.dead || rooted(u) || u.modeTimer > 0) continue;
    const ticks = secs(FISSURE.fall), k = 0.35 / ticks;
    u.pit = secs(FISSURE.pit);
    u.push = { x: dx * k, y: dy * k, left: ticks, swept: true };
    u.want = false;
    clearRoute(u);
  }
  sim.events.push({ e: 'subside', x: c.x, y: c.y, ids, owners });
}

/** True while the unit lies in a hole. The last part of that time it scrambles over the nearest edge, so that nobody is left standing in there. */
export function stepPit(sim: Sim, u: Unit): boolean {
  if (u.pit === 0) return false;
  u.pit--;
  const ticks = secs(FISSURE.climb), r = FISSURE.radius * TILE;
  if (u.pit !== ticks) return true;
  const s = sim.sinks.find((k) => (k.x - u.x) ** 2 + (k.y - u.y) ** 2 < r * r), to = s && wayOut(sim, u, s, r + u.r + 4);
  if (to) u.push = { x: (to.x - u.x) / ticks, y: (to.y - u.y) / ticks, left: ticks, swept: true };
  return true;
}

/** Straight outwards from a middle to a distance, or a little to the side where something stands in the way. */
function wayOut(sim: Sim, u: Unit, from: { x: number; y: number }, r: number): { x: number; y: number } | null {
  const dx = u.x - from.x, dy = u.y - from.y, a = dx * dx + dy * dy > 9 ? atan2(dy, dx) : u.id * 2.4;
  for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
    const x = from.x + cos(a + turn) * r, y = from.y + sin(a + turn) * r;
    if (sim.nav.clearLine(u.x, u.y, x, y, u.r)) return { x, y };
  }
  return null;
}

/** Where a unit goes that stands on cracked ground or where the river is about to come; null if it stands on solid ground. */
export function stepAside(sim: Sim, u: Unit): { x: number; y: number } | null {
  const f = sim.flood, off = f && !flooded(f, sim.tick, u.y / TILE) && crestAt(f, sim.tick) < (f.dir > 0 ? u.y / TILE : MAP_H - u.y / TILE) ? acrossRiver(u.x, u.y) : 99;
  if (Math.abs(off) < FLOOD_HALF + 0.2) {
    const x = u.x + ((off < 0 ? -1 : 1) * (FLOOD_HALF + 0.7) - off) * TILE;
    if (sim.nav.clearLine(u.x, u.y, x, u.y, u.r)) return { x, y: u.y };
  }
  if (sim.cracks.length === 0) return null;
  const r = FISSURE.radius * TILE + u.r;
  const c = sim.cracks.find((k) => (k.x - u.x) ** 2 + (k.y - u.y) ** 2 < r * r);
  if (!c) return null;
  return wayOut(sim, u, c, r + 14);
}

// ---- the river ----------------------------------------------------------------------------------

/** How far the crest has come, in tiles from the edge where it entered; below zero while the river only shines. */
export const crestAt = (f: Flood, tick: number): number => (tick - f.at) * DT * FLOOD.speed;
/** Is this row, in tiles, under high water? */
export function flooded(f: Flood, tick: number, ty: number): boolean {
  const way = f.dir > 0 ? ty : MAP_H - ty, crest = crestAt(f, tick);
  return way <= crest && way > crest - FLOOD.length;
}
/** Tiles from the middle of the channel. */
export const acrossRiver = (x: number, y: number): number => x / TILE - MAP_W / 2 - channel(y / TILE - MAP_H / 2);
export const FLOOD_HALF = HALF_WIDTH + FLOOD.spill;

function stepFlood(sim: Sim): void {
  const { tick } = sim, since = tick - secs(FLOOD.first);
  if (since >= 0 && since % secs(FLOOD.every) === 0) {
    sim.flood = { dir: sim.rng.next() < 0.5 ? 1 : -1, at: tick + secs(FLOOD.warn), hit: [], wells: [] };
    sim.events.push({ e: 'flood', phase: 'warn', dir: sim.flood.dir });
  }
  const f = sim.flood;
  if (!f || tick < f.at) return;
  if (tick === f.at) sim.events.push({ e: 'flood', phase: 'crest', dir: f.dir });
  if (crestAt(f, tick) > MAP_H + FLOOD.length) { sim.flood = null; return; }
  const ids: number[] = [], owners: PlayerId[] = [];
  let x = 0, y = 0;
  for (const u of sim.units.values()) {
    if (u.dead || u.air > 0 || u.push?.swept || u.mode === 'burrowed' || !flooded(f, tick, u.y / TILE)) continue;
    const off = acrossRiver(u.x, u.y);
    if (Math.abs(off) >= FLOOD_HALF) continue;
    if (!f.hit.includes(u.id)) { f.hit.push(u.id); ids.push(u.id); owners.push(u.owner); x += u.x; y += u.y; hurt(sim, u, FLOOD.damage); }
    if (u.dead || rooted(u) || u.modeTimer > 0) continue;
    // To the bank that is closer, and along with the water where no bridge is in the way.
    const ticks = secs(FLOOD.carry), side = off < 0 || (off === 0 && u.id % 2 === 0) ? -1 : 1, dx = side * (FLOOD_HALF + 0.35 - Math.abs(off)) * TILE, along = f.dir * FLOOD.throw * TILE;
    const dy = sim.nav.clearLine(u.x, u.y, u.x + dx, u.y + along, u.r) ? along : 0;
    u.push = { x: dx / ticks, y: dy / ticks, left: ticks, swept: true };
    u.want = false;
    clearRoute(u);
  }
  if (ids.length > 0) sim.events.push({ e: 'swept', x: x / ids.length, y: y / ids.length, ids, owners });
  for (const w of sim.wells) {
    if (w.recharge <= AQUIFER.recharge || w.amount <= 0 || f.wells.includes(w.id) || !flooded(f, tick, w.y / TILE)) continue;
    f.wells.push(w.id);
    if (w.head >= AQUIFER.full - 1) continue;
    w.head = Math.min(AQUIFER.full, w.head + FLOOD.refill);
    sim.events.push({ e: 'refill', x: w.x, y: w.y, id: w.id });
  }
}
