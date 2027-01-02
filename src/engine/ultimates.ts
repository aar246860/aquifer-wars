import { DARCY, ENKF, SQUAD, THM, ULTIMATES, UNITS } from '../data';
import { drain } from './combat';
import { DT, TILE, Terrain, secs } from './constants';
import { beyond } from './ruleset';
import type { Sim } from './sim';
import { rooted, type PlayerId, type Ultimate, type Unit } from './types';
import { cos, sin } from './exact';

type Of<K extends Ultimate['k']> = Extract<Ultimate, { k: K }>;

const inside = (f: { x: number; y: number }, x: number, y: number, tiles: number): boolean =>
  (f.x - x) ** 2 + (f.y - y) ** 2 <= (tiles * TILE) ** 2;

/** Why the ultimate cannot be cast right now, or null when it can. */
export function ultimateProblem(sim: Sim, p: PlayerId): 'needUltimate' | 'onCooldown' | 'noCharge' | 'noCompute' | null {
  const me = sim.players[p], d = ULTIMATES[me.faction];
  if (!sim.has(p, d.building)) return 'needUltimate';
  if (sim.tick < me.ultimateAt) return 'onCooldown';
  if (me.charge < d.charge) return 'noCharge';
  return me.compute < d.compute ? 'noCompute' : null;
}

export function castUltimate(sim: Sim, p: PlayerId, x: number, y: number): void {
  const me = sim.players[p], d = ULTIMATES[me.faction];
  const everywhere = d.radius === 0;
  const problem = ultimateProblem(sim, p) ?? (!everywhere && sim.fog[p].at(Math.floor(x / TILE), Math.floor(y / TILE)) === 0 ? 'unexplored' : null);
  if (problem) { sim.notice(p, problem); return; }
  if (!everywhere && beyond(sim, p, x, y)) { sim.notice(p, 'ceasefire'); return; }
  // Without a place of its own it starts from the building.
  if (everywhere) for (const b of sim.buildings.values()) if (b.owner === p && b.type === d.building && b.done) { x = b.x; y = b.y; }
  const bent = everywhere ? null : sim.traits?.bend(p, x, y);
  if (bent) { x = bent.x; y = bent.y; }
  me.compute -= d.compute;
  if (d.charge > 0) me.charge = 0;
  me.ultimateAt = sim.tick + secs(d.cooldown / sim.rush.cooldown);
  me.stats.ultimates++;

  const base = { id: sim.newId(), owner: p, x, y, at: sim.tick };
  if (me.faction === 'analyticals') {
    sim.ultimates.push({ ...base, k: 'darcy', until: sim.tick + secs(DARCY.duration), pool: 0 });
  } else if (me.faction === 'numerics') {
    sim.ultimates.push({ ...base, k: 'thm', until: sim.tick + secs(THM.duration) });
    for (const u of sim.units.values()) if (u.owner === p) { u.heat = 0; u.stun = 0; }
  } else if (me.faction === 'stochastics') {
    const wells = sim.wells.filter((w) => w.amount > 0 && sim.fog[p].heads.has(w.id)).map((w) => w.id);
    sim.ultimates.push({ ...base, k: 'enkf', until: sim.tick + secs(ENKF.duration), wells });
  } else {
    sim.ultimates.push({ ...base, k: 'drop', until: sim.tick + secs(SQUAD.telegraph) });
  }
  sim.events.push({ e: 'ultimate', owner: p, faction: me.faction, x, y });
}

/** Runs before the units act, so an effect of n seconds covers exactly n seconds of fighting. */
export function stepUltimates(sim: Sim): void {
  for (const u of sim.units.values()) if (u.squad && !u.dead && sim.tick >= u.squad.until) collapse(sim, u);
  if (sim.ultimates.length === 0) return;
  const running = sim.ultimates;
  sim.ultimates = [];
  for (const f of running) {
    const next = f.k === 'darcy' ? stepDarcy(sim, f) : f.k === 'wave' ? stepWave(sim, f) : f.k === 'thm' ? stepThm(sim, f) : f.k === 'enkf' ? stepEnkf(sim, f) : stepDrop(sim, f);
    if (next) sim.ultimates.push(next);
  }
}

// ---- lagging Darcy -------------------------------------------------------------------------------

/** Takes the share of a hit that a Darcy field puts off. Returns the raw damage withheld; the buffer counts it after armour. */
export function bufferDamage(sim: Sim, u: Unit, raw: number, armor: number): number {
  for (const f of sim.ultimates) {
    if (f.k !== 'darcy' || f.owner !== u.owner || !inside(f, u.x, u.y, ULTIMATES.analyticals.radius)) continue;
    const held = raw * (sim.nav.terrainAt(u.x, u.y) === Terrain.FAULT ? DARCY.storedOnFault : DARCY.stored), amount = held * armor;
    u.delayed += amount;
    f.pool += amount;
    sim.events.push({ e: 'delayed', id: u.id, x: u.x, y: u.y, amount });
    return held;
  }
  return 0;
}

function stepDarcy(sim: Sim, f: Of<'darcy'>): Ultimate | null {
  const lost = !sim.has(f.owner, ULTIMATES.analyticals.building);
  if (!lost && sim.tick < f.until) return f;
  const foe = sim.rival(f.owner);
  for (const u of sim.units.values()) {
    if (u.owner !== f.owner || u.dead || u.delayed === 0) continue;
    const amount = u.delayed * (lost ? 1 : DARCY.settled);
    u.delayed = 0;
    sim.events.push({ e: 'settled', id: u.id, x: u.x, y: u.y, amount, full: lost });
    drain(sim, u, amount, foe, lost ? 0 : DARCY.floor);
  }
  if (lost) return null;
  const damage = Math.min(DARCY.waveCap, f.pool * DARCY.released);
  sim.events.push({ e: 'wave', owner: f.owner, x: f.x, y: f.y, damage });
  return { id: f.id, owner: f.owner, x: f.x, y: f.y, at: sim.tick, k: 'wave', damage, hit: [] };
}

const PUSH_TICKS = 4;

/** The front runs outwards and meets every enemy unit once. */
function stepWave(sim: Sim, f: Of<'wave'>): Ultimate | null {
  const k = Math.min(1, (sim.tick - f.at) / secs(DARCY.waveTime)), front = DARCY.waveRadius * k;
  if (f.damage > 0) {
    for (const u of sim.units.values()) {
      if (u.dead || !sim.foes(u.owner, f.owner) || f.hit.includes(u.id) || !inside(f, u.x, u.y, front)) continue;
      f.hit.push(u.id);
      sim.events.push({ e: 'waveHit', id: u.id, x: u.x, y: u.y });
      drain(sim, u, f.damage, f.owner);
      if (u.dead || rooted(u) || u.modeTimer > 0) continue;
      const dx = u.x - f.x, dy = u.y - f.y, l = Math.sqrt(dx * dx + dy * dy) || 1, step = (DARCY.knockback * TILE) / PUSH_TICKS;
      u.push = { x: (dx / l) * step, y: (dy / l) * step, left: PUSH_TICKS };
    }
  }
  return k < 1 ? f : null;
}

/** Carries a unit back a little; anything solid stops it. */
export function stepPush(sim: Sim, u: Unit): void {
  const p = u.push!;
  const x = u.x + p.x, y = u.y + p.y;
  if (!sim.nav.clearLine(u.x, u.y, x, y, u.r)) { u.push = null; return; }
  u.x = x;
  u.y = y;
  if (--p.left === 0) u.push = null;
}

// ---- implicit coupled solver ---------------------------------------------------------------------

export const solverRuns = (sim: Sim, p: PlayerId): boolean => sim.ultimates.some((f) => f.k === 'thm' && f.owner === p);

/** Does this unit stand on ground its enemy is compacting? */
export const compacted = (sim: Sim, u: Unit): boolean =>
  sim.ultimates.some((f) => f.k === 'thm' && sim.foes(f.owner, u.owner) && inside(f, u.x, u.y, ULTIMATES.numerics.radius));

function stepThm(sim: Sim, f: Of<'thm'>): Ultimate | null {
  if (sim.tick >= f.until) {
    for (const u of sim.units.values()) {
      if (u.owner !== f.owner || !u.solving) continue;
      u.solving = false;
      u.recompile = secs(THM.recompile);
      sim.events.push({ e: 'recompile', id: u.id, x: u.x, y: u.y });
    }
    return null;
  }
  for (const b of sim.buildings.values()) {
    if (b.dead || !sim.foes(b.owner, f.owner) || sim.edgeDistance(f.x, f.y, b) > ULTIMATES.numerics.radius * TILE) continue;
    drain(sim, b, THM.damage * DT, f.owner);
    if ((sim.tick - f.at) % secs(0.5) !== 0) continue;
    sim.events.push({ e: 'compact', x: b.x, y: b.y, owner: b.owner }, { e: 'attacked', owner: b.owner, x: b.x, y: b.y, building: true });
  }
  return f;
}

// ---- ensemble Kalman filter ----------------------------------------------------------------------

/** Damage, speed and sight look the effect up while it lasts. What is left to do is the end: the swarm falls back on its prior. */
function stepEnkf(sim: Sim, f: Of<'enkf'>): Ultimate | null {
  if (sim.tick < f.until) return f;
  for (const u of sim.units.values()) if (u.owner === f.owner && UNITS[u.type].role === 'line') u.resetUntil = sim.tick + secs(ENKF.reset);
  return null;
}

// ---- neural operator -----------------------------------------------------------------------------

function stepDrop(sim: Sim, f: Of<'drop'>): Ultimate | null {
  if (sim.tick < f.until) return f;
  const until = sim.tick + secs(SQUAD.lifetime), ids: number[] = [];
  let core = 0;
  // The core in the middle, the distillates around it; whatever is blocked moves to the nearest open tile.
  for (let i = 0; i <= SQUAD.boxes; i++) {
    const a = ((i - 1) / SQUAD.boxes) * Math.PI * 2 - Math.PI / 2, r = i === 0 ? 0 : 1.2 * TILE;
    let x = f.x + cos(a) * r, y = f.y + sin(a) * r;
    if (sim.nav.isBlockedAt(x, y)) {
      const free = sim.nav.nearestFree(Math.floor(x / TILE), Math.floor(y / TILE));
      if (free) { x = (free.tx + 0.5) * TILE; y = (free.ty + 0.5) * TILE; }
    }
    const u = sim.spawnUnit(f.owner, i === 0 ? 'pinn' : 'blackbox', x, y);
    if (i === 0) core = u.id;
    u.hp = u.maxHp = Math.round(UNITS[u.type].hp * SQUAD.hpFactor);
    u.squad = { until, core };
    ids.push(u.id);
  }
  sim.events.push({ e: 'landed', owner: f.owner, x: f.x, y: f.y, ids });
  return null;
}

/** Model collapse: the time is up. Nobody lost this unit and nobody killed it. */
function collapse(sim: Sim, u: Unit): void {
  u.dead = true;
  sim.events.push({ e: 'collapse', owner: u.owner, id: u.id, x: u.x, y: u.y });
}
