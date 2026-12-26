import { AIRBORNE, GRAPH, KARST, UNITS } from '../data';
import { applyDamage, blockedAt } from './combat';
import { DT, TILE, secs } from './constants';
import { clearRoute } from './movement';
import type { Sim } from './sim';
import type { Entity, PlayerId, Strike, Unit } from './types';

/** Aims a skill. What it does is announced first, so that whoever sees it coming can walk away. False if there is nobody to aim at. */
export function castSkill(sim: Sim, u: Unit, x: number, y: number): boolean {
  const s = UNITS[u.type].skill!, chosen = s.kind === 'graph' ? markable(sim, u.owner, x, y) : null;
  if (s.kind === 'graph' && !chosen) return false;
  u.abilityCd = secs(s.cooldown);
  u.turret = u.facing = Math.atan2(y - u.y, x - u.x);
  u.lastCombat = sim.tick;
  const base = { id: sim.newId(), owner: u.owner, by: u.id, x0: u.x, y0: u.y, at: sim.tick, gen: 0 };
  if (s.kind === 'karst') {
    // A boundary wall holds the conduit up: the water comes out in front of it.
    const wall = blockedAt(sim, u.owner, u.x, u.y, x, y), ex = wall?.x ?? x, ey = wall?.y ?? y;
    const way = Math.sqrt((ex - u.x) ** 2 + (ey - u.y) ** 2) / TILE;
    sim.strikes.push({ ...base, k: 'karst', x: ex, y: ey, due: sim.tick + secs(KARST.swell + way / KARST.speed) });
  }
  if (chosen) { x = chosen.x; y = chosen.y; setMark(sim, chosen, u.owner, u.id, 0); }
  sim.events.push({ e: 'skill', owner: u.owner, id: u.id, kind: s.kind, x: u.x, y: u.y, tx: x, ty: y });
  return true;
}

/** The closest visible enemy around a place that carries no mark yet. */
export function markable(sim: Sim, owner: PlayerId, x: number, y: number): Unit | null {
  let found: Unit | null = null, best = GRAPH.grab * TILE;
  for (const o of sim.units.values()) {
    if (o.owner === owner || o.dead || o.mark || !sim.canSee(owner, o)) continue;
    const d = sim.edgeDistance(x, y, o);
    if (d < best) { best = d; found = o; }
  }
  return found;
}

function setMark(sim: Sim, u: Unit, owner: PlayerId, by: number, gen: number): void {
  u.mark = { owner, by, gen, until: sim.tick + secs(GRAPH.lasts) };
  sim.events.push({ e: 'mark', x: u.x, y: u.y, id: u.id, owner, gen });
}

/** Those a mark would discharge into, the closest first. The picture shows the same ones. */
export function linked(sim: Sim, owner: PlayerId, x: number, y: number, self = 0): Unit[] {
  const reach = UNITS.graph.skill!.radius * TILE, near: { u: Unit; d: number }[] = [];
  for (const u of sim.units.values()) {
    if (u.owner === owner || u.dead || u.id === self) continue;
    const d = sim.edgeDistance(x, y, u);
    if (d <= reach) near.push({ u, d });
  }
  return near.sort((a, b) => a.d - b.d || a.u.id - b.u.id).slice(0, GRAPH.links).map((n) => n.u);
}

/** The mark goes over to some of those it hits before it hurts them, so that one falls after the other. */
function discharge(sim: Sim, s: Strike): void {
  const hit = linked(sim, s.owner, s.x, s.y);
  sim.events.push({ e: 'chain', x: s.x, y: s.y, owner: s.owner, gen: s.gen, to: hit.map((u) => ({ id: u.id, x: u.x, y: u.y })) });
  if (s.gen < GRAPH.depth) for (const u of hit.filter((o) => !o.mark).slice(0, GRAPH.heirs)) setMark(sim, u, s.owner, s.by, s.gen + 1);
  for (const u of hit) applyDamage(sim, u, UNITS.graph.skill!.damage, 'normal', s.by, s.owner);
}

export function stepStrikes(sim: Sim): void {
  if (sim.strikes.length === 0) return;
  const due = sim.strikes.filter((s) => s.due <= sim.tick);
  if (due.length === 0) return;
  sim.strikes = sim.strikes.filter((s) => s.due > sim.tick);
  for (const s of due) if (s.k === 'graph') discharge(sim, s); else erupt(sim, s);
}

/** Enemies whose body reaches into a circle. */
function within(sim: Sim, s: Strike, radius: number): Entity[] {
  const out: Entity[] = [];
  for (const u of sim.units.values()) if (u.owner !== s.owner && !u.dead && sim.edgeDistance(s.x, s.y, u) <= radius) out.push(u);
  for (const b of sim.buildings.values()) if (b.owner !== s.owner && !b.dead && sim.edgeDistance(s.x, s.y, b) <= radius) out.push(b);
  return out;
}

/** The pressurised conduit breaks through and throws everybody up. Whoever hid in the ground is thrown out of it. */
function erupt(sim: Sim, s: Strike): void {
  const { damage, radius } = UNITS.karst.skill!, victims = within(sim, s, radius * TILE), up: number[] = [];
  for (const e of victims) {
    applyDamage(sim, e, damage, 'normal', s.by, s.owner);
    if (e.kind === 'unit' && !e.dead) { fling(sim, e, s.x, s.y); up.push(e.id); }
  }
  sim.events.push({ e: 'erupt', owner: s.owner, x: s.x, y: s.y, hits: victims.length, up });
}

/** Into the air and away from a place: no walking, no shooting, and every hit counts for more. */
export function fling(sim: Sim, u: Unit, x: number, y: number): void {
  if (u.mode === 'burrowed' || u.mode === 'burrowing' || u.mode === 'surfacing') {
    u.mode = 'normal';
    u.modeTimer = 0;
    u.exposed = false;
    sim.events.push({ e: 'mode', id: u.id, x: u.x, y: u.y, mode: 'normal' });
  }
  u.air = secs(AIRBORNE.time);
  u.want = false;
  // Whoever stands right on top flies off somewhere, but always the same way.
  const d = Math.sqrt((u.x - x) ** 2 + (u.y - y) ** 2), a = d > 3 ? Math.atan2(u.y - y, u.x - x) : u.id * 2.4, step = (AIRBORNE.reach[UNITS[u.type].armor === 'heavy' ? 1 : 0] * TILE) / u.air;
  u.push = { x: Math.cos(a) * step, y: Math.sin(a) * step, left: u.air };
  clearRoute(u);
}

/** True while the unit is in the air. */
export function stepAir(sim: Sim, u: Unit): boolean {
  if (u.air === 0) return false;
  u.air--;
  if (u.air === 0) sim.events.push({ e: 'land', id: u.id, x: u.x, y: u.y, heavy: UNITS[u.type].armor === 'heavy' });
  return true;
}

/** Ready to be used now. */
export const skillReady = (u: Unit): boolean => !!UNITS[u.type].skill && u.abilityCd === 0 && u.air === 0 && u.stun === 0;
/** Share of the way that the crack has come, 0-1. */
export const crackAt = (s: Strike, tick: number): number => Math.max(0, Math.min(1, (tick - s.at) * DT / Math.max(DT, (s.due - s.at) * DT - KARST.swell)));
