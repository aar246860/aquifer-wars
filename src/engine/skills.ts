import { AIRBORNE, KARST, UNITS } from '../data';
import { applyDamage, blockedAt } from './combat';
import { DT, TILE, secs } from './constants';
import { clearRoute } from './movement';
import type { Sim } from './sim';
import type { Entity, Strike, Unit } from './types';

/** Aims a skill. What it does is announced on the ground first, so that whoever sees it coming can walk away. */
export function castSkill(sim: Sim, u: Unit, x: number, y: number): void {
  const s = UNITS[u.type].skill!;
  u.abilityCd = secs(s.cooldown);
  u.turret = u.facing = Math.atan2(y - u.y, x - u.x);
  u.lastCombat = sim.tick;
  const base = { id: sim.newId(), owner: u.owner, by: u.id, x0: u.x, y0: u.y, at: sim.tick };
  if (s.kind === 'karst') {
    // A boundary wall holds the conduit up: the water comes out in front of it.
    const wall = blockedAt(sim, u.owner, u.x, u.y, x, y), ex = wall?.x ?? x, ey = wall?.y ?? y;
    const way = Math.sqrt((ex - u.x) ** 2 + (ey - u.y) ** 2) / TILE;
    sim.strikes.push({ ...base, k: 'karst', x: ex, y: ey, due: sim.tick + secs(KARST.swell + way / KARST.speed) });
  }
  sim.events.push({ e: 'skill', owner: u.owner, id: u.id, kind: s.kind, x: u.x, y: u.y, tx: x, ty: y });
}

export function stepStrikes(sim: Sim): void {
  if (sim.strikes.length === 0) return;
  const due = sim.strikes.filter((s) => s.due <= sim.tick);
  if (due.length === 0) return;
  sim.strikes = sim.strikes.filter((s) => s.due > sim.tick);
  for (const s of due) erupt(sim, s);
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
