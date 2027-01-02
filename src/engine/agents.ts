import { BUILDINGS, CHARGE, DISTILL, OOD, SQUAD, UNITS } from '../data';
import { DT, TILE, secs } from './constants';
import type { Sim } from './sim';
import type { Entity, Unit } from './types';
import { cos, sin } from './exact';

const WIDEST_RING = Math.max(...Object.values(UNITS).map((d) => d.calibration ?? 0)) * TILE;

/** What keeps a unit in distribution here: a guard's ring beats the field of a building. */
export function calibration(sim: Sim, u: Unit): 'guard' | 'building' | null {
  let guard = false;
  sim.hash.forEachNear(u.x, u.y, WIDEST_RING, (o) => {
    const r = UNITS[o.type].calibration;
    if (r && !o.dead && o.owner === u.owner && (o.x - u.x) ** 2 + (o.y - u.y) ** 2 <= (r * TILE) ** 2) guard = true;
  });
  if (guard) return 'guard';
  for (const b of sim.buildings.values()) {
    const r = BUILDINGS[b.type].calibration;
    if (r && b.done && !b.dead && b.owner === u.owner && (b.x - u.x) ** 2 + (b.y - u.y) ** 2 <= (r * TILE) ** 2) return 'building';
  }
  return null;
}

function drifting(sim: Sim, u: Unit): boolean {
  return sim.tick - sim.fog[u.owner].discovered(u.x, u.y) < secs(OOD.freshFor)
    || sim.tick - u.lastShot < secs(OOD.firingWindow);
}

/** Faction rules of the agents. Returns true while the unit hallucinates and obeys nobody. */
export function stepAgent(sim: Sim, u: Unit): boolean {
  const d = UNITS[u.type];
  if (u.distillCd > 0) u.distillCd--;
  if (d.siphon) siphon(sim, u, d.siphon * TILE);
  if (!d.ood) return false;
  // An airdropped squad never drifts while its core stands.
  if (u.squad && u.runaway === 0 && sim.entity(u.squad.core)) return false;

  const anchor = calibration(sim, u);
  if (u.runaway > 0) {
    u.runaway = anchor === OOD.endsRunaway ? 0 : u.runaway - 1;
    if (u.runaway === 0) { u.ood = OOD.afterRunaway; return false; }
    if (u.runaway % 8 === 0) misfire(sim, u, d.weapon.range * TILE);
    return true;
  }
  if (anchor || !drifting(sim, u)) u.ood = Math.max(0, u.ood - OOD.cool * DT);
  else u.ood = Math.min(OOD.max, u.ood + OOD.gain * DT * (sim.traits?.drift(u) ?? 1));
  if (u.ood < OOD.max) return false;
  startRunaway(sim, u);
  return true;
}

export function startRunaway(sim: Sim, u: Unit): void {
  u.ood = OOD.max;
  u.runaway = secs(OOD.runaway);
  u.target = 0;
  sim.events.push({ e: 'runaway', id: u.id, x: u.x, y: u.y });
}

/** A shot at nothing: it turns the turret and hurts nobody. */
function misfire(sim: Sim, u: Unit, range: number): void {
  const a = sim.rng.range(0, Math.PI * 2), r = range * sim.rng.range(0.4, 0.9);
  u.turret = a > Math.PI ? a - Math.PI * 2 : a;
  sim.events.push({ e: 'misfire', id: u.id, x0: u.x + cos(a) * (u.r + 6), y0: u.y + sin(a) * (u.r + 6), x1: u.x + cos(a) * r, y1: u.y + sin(a) * r });
}

/** Knowledge distillation: hits pay back a little, at most once per cooldown and attacker. */
export function distill(sim: Sim, u: Unit, target: Entity): void {
  if (UNITS[u.type].faction !== 'agents' || u.distillCd > 0) return;
  u.distillCd = secs(DISTILL.cooldown);
  const res = target.kind === 'unit' ? 'data' : 'compute';
  gain(sim, u, res, DISTILL[res] * (u.squad ? SQUAD.distillFactor : 1), target);
  // Hits of a squad charge nothing, or one drop would pay for the next.
  const p = sim.players[u.owner];
  if (!u.squad) p.charge = Math.min(CHARGE.max, p.charge + CHARGE.perDistill * sim.rush.charge);
}

/** Workers near a finished enemy building take compute out of its owner's account, never more than is there. */
function siphon(sim: Sim, u: Unit, reach: number): void {
  if (u.distillCd > 0) return;
  for (const b of sim.buildings.values()) {
    if (sim.truce || !sim.foes(b.owner, u.owner) || !b.done || b.dead || sim.edgeDistance(u.x, u.y, b) > reach) continue;
    const victim = sim.players[b.owner];
    const amount = Math.min(DISTILL.compute, victim.compute - DISTILL.floor);
    if (amount <= 0) return;
    victim.compute -= amount;
    u.distillCd = secs(DISTILL.cooldown);
    gain(sim, u, 'compute', amount, b);
    return;
  }
}

function gain(sim: Sim, u: Unit, res: 'data' | 'compute', amount: number, from: Entity): void {
  const p = sim.players[u.owner];
  p[res] += amount;
  p.stats.distilled += amount;
  sim.events.push({ e: 'distill', owner: u.owner, id: u.id, x: u.x, y: u.y, fx: from.x, fy: from.y, res, amount });
}
