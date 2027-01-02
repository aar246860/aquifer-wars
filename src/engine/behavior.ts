import { UNITS } from '../data';
import { stepAgent } from './agents';
import { acquire, engage, stepHeat } from './combat';
import { DT, TILE } from './constants';
import { doBuild, doConstruct, doGather, doRepair } from './economy';
import { stepAside, stepPit } from './ground';
import { clearRoute, hasArrived, steer, turnTo } from './movement';
import type { Sim } from './sim';
import { castSkill, stepAir } from './skills';
import { rooted, type Entity, type Unit, type UnitMode } from './types';
import { atan2 } from './exact';

/** Tiles within which every free soldier takes up a fight, however short its weapon. */
const NOTICE = 6;
/** What a change of mode ends in. */
const SETTLED: Partial<Record<UnitMode, UnitMode>> = { deploying: 'siege', burrowing: 'burrowed' };

/** Drop the current order and start the next one in the queue. */
export function nextOrder(u: Unit): void {
  u.orders.shift();
  clearRoute(u);
  u.target = 0;
  u.anchorX = u.x;
  u.anchorY = u.y;
}

export function updateUnit(sim: Sim, u: Unit): void {
  const d = UNITS[u.type];
  u.want = false;
  if (sim.traits?.idles(u)) return;
  if (u.cooldown > 0) u.cooldown--;
  if (u.abilityCd > 0) u.abilityCd--;
  if (u.recompile > 0) u.recompile--;
  if (u.mark && sim.tick >= u.mark.until) u.mark = null;
  if (d.wall) u.energy = Math.min(d.wall.maxEnergy, u.energy + d.wall.regen * DT);
  if (stepAir(sim, u) || stepPit(sim, u) || stepHeat(sim, u)) return;
  if (d.faction === 'agents' && stepAgent(sim, u)) return;
  if (u.modeTimer > 0) {
    u.modeTimer--;
    if (u.modeTimer === 0) {
      u.mode = SETTLED[u.mode] ?? 'normal';
      sim.events.push({ e: 'mode', id: u.id, x: u.x, y: u.y, mode: u.mode });
    }
    return;
  }

  const o = u.orders[0];
  if (!o) { idle(sim, u); return; }
  switch (o.t) {
    case 'move':
      if (rooted(u) || hasArrived(u, o.x, o.y)) { nextOrder(u); break; }
      steer(sim, u, o.x, o.y, undefined, o.group);
      restTurret(u);
      break;
    case 'amove':
      if (fight(sim, u, !rooted(u))) break;
      if (rooted(u)) { restTurret(u); break; }
      if (hasArrived(u, o.x, o.y)) { nextOrder(u); break; }
      steer(sim, u, o.x, o.y, undefined, o.group);
      restTurret(u);
      break;
    case 'patrol': {
      if (fight(sim, u, true)) break;
      const p = o.pts[o.i];
      if (hasArrived(u, p.x, p.y)) { o.i = (o.i + 1) % o.pts.length; clearRoute(u); break; }
      steer(sim, u, p.x, p.y);
      restTurret(u);
      break;
    }
    case 'attack': {
      const t = sim.entity(o.target);
      if (!t || !sim.canSee(u.owner, t)) { nextOrder(u); break; }
      u.target = t.id;
      if (!engage(sim, u, t, true)) nextOrder(u);
      break;
    }
    case 'hold':
      fight(sim, u, false);
      break;
    case 'gather': doGather(sim, u, o); break;
    case 'build': doBuild(sim, u, o); break;
    case 'construct': doConstruct(sim, u, o); break;
    case 'repair': doRepair(sim, u, o); break;
    case 'cast': doCast(sim, u, o.x, o.y); break;
    case 'skill': doSkill(sim, u, o.x, o.y); break;
  }
}

const restTurret = (u: Unit): void => {
  if (!u.target) u.turret = turnTo(u.turret, u.facing, UNITS[u.type].turretRate * 0.5);
};

/** Pick a target if needed and engage it. Returns false when there is nothing to shoot at. */
function fight(sim: Sim, u: Unit, chase: boolean): boolean {
  if (UNITS[u.type].role === 'worker') return false;
  if (sim.traits?.lurks(u)) { u.target = 0; return false; }
  const range = sim.weapon(u).range * TILE;
  // Whoever fights hand to hand must notice the guns that already reach it.
  const reach = chase ? Math.max(range + 2.5 * TILE, NOTICE * TILE) : range;
  let t = validTarget(sim, u, reach + 2 * TILE);
  // Look again regularly, so a unit shooting at a building switches to soldiers that turn up.
  if (!t || (sim.tick + u.id) % 8 === 0) {
    const better = acquire(sim, u, reach);
    if (better && (!t || t.kind === 'building' || sim.gap(u, t) > range)) t = better;
  }
  if (!t) { u.target = 0; return false; }
  u.target = t.id;
  if (engage(sim, u, t, chase)) return true;
  u.target = 0;
  return false;
}

function validTarget(sim: Sim, u: Unit, limit: number): Entity | undefined {
  if (!u.target) return undefined;
  const t = sim.entity(u.target);
  return t && !sim.truce && sim.foes(t.owner, u.owner) && sim.canSee(u.owner, t) && sim.gap(u, t) <= limit ? t : undefined;
}

function idle(sim: Sim, u: Unit): void {
  if (UNITS[u.type].role === 'worker') return;
  const mobile = !rooted(u);
  // Nobody without orders waits until the ground gives way. Whoever follows an order does not look down.
  const off = mobile ? stepAside(sim, u) : null;
  if (off) {
    u.anchorX = off.x; u.anchorY = off.y;
    steer(sim, u, off.x, off.y);
    fight(sim, u, false);
    u.want = true;
    return;
  }
  const strayed = (u.x - u.anchorX) ** 2 + (u.y - u.anchorY) ** 2;
  const leashed = strayed < (8 * TILE) ** 2;
  if (fight(sim, u, mobile && leashed)) return;
  if (mobile && u.moving && strayed > (2 * TILE) ** 2) {
    u.orders.push({ t: 'move', x: u.anchorX, y: u.anchorY });
    clearRoute(u);
    return;
  }
  if (!u.moving) {
    // Being nudged by passing friends is not straying.
    if (strayed < (3 * TILE) ** 2) { u.anchorX = u.x; u.anchorY = u.y; }
  }
  restTurret(u);
}

function doSkill(sim: Sim, u: Unit, x: number, y: number): void {
  const s = UNITS[u.type].skill;
  if (!s) { nextOrder(u); return; }
  if (u.abilityCd > 0) { sim.notice(u.owner, 'onCooldown'); nextOrder(u); return; }
  if ((x - u.x) ** 2 + (y - u.y) ** 2 > (s.range * TILE) ** 2) { steer(sim, u, x, y); if (u.arrived) nextOrder(u); return; }
  if (!castSkill(sim, u, x, y)) sim.notice(u.owner, 'noTarget');
  nextOrder(u);
}

function doCast(sim: Sim, u: Unit, x: number, y: number): void {
  const w = UNITS[u.type].wall;
  if (!w) { nextOrder(u); return; }
  if (u.energy < w.energy) { sim.notice(u.owner, 'noEnergy'); nextOrder(u); return; }
  if (u.abilityCd > 0) { sim.notice(u.owner, 'onCooldown'); nextOrder(u); return; }
  const dx = x - u.x, dy = y - u.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist > w.castRange * TILE) { steer(sim, u, x, y); if (u.arrived) nextOrder(u); return; }
  const tiles = wallTiles(u.x, u.y, x, y, w.tiles).filter((t) => !sim.nav.isBlocked(t.tx, t.ty));
  if (tiles.length === 0) { sim.notice(u.owner, 'badSite'); nextOrder(u); return; }
  sim.traits?.unveil(u);
  u.energy -= w.energy;
  u.abilityCd = Math.round(w.cooldown / DT);
  u.turret = atan2(dy, dx);
  for (const t of tiles) sim.nav.block(t.tx, t.ty, 1, 1, 1);
  const id = sim.newId();
  sim.walls.push({ id, owner: u.owner, x, y, tiles, hp: w.hp, maxHp: w.hp, until: sim.tick + Math.round(w.duration / DT) });
  sim.events.push({ e: 'wall', x, y, id });
  nextOrder(u);
}

/** The wall stands across the line from caster to target, in one of four orientations. */
export function wallTiles(ux: number, uy: number, x: number, y: number, count: number): { tx: number; ty: number }[] {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  const oct = ((Math.round(atan2(y - uy, x - ux) / (Math.PI / 4)) % 4) + 4) % 4;
  const [sx, sy] = ([[0, 1], [1, -1], [1, 0], [1, 1]] as const)[oct];
  return Array.from({ length: count }, (_, i) => {
    const k = i - (count - 1) / 2;
    return { tx: tx + sx * k, ty: ty + sy * k };
  });
}
