import { TILE } from './constants';
import { findPath, smoothPath } from '../map/pathfinding';
import type { TileRect } from '../map/navGrid';
import { UNITS } from '../data';
import { beyond, confine, within } from './ruleset';
import type { Sim } from './sim';
import { stepPush } from './ultimates';
import { rooted, type Unit } from './types';
import { atan2, cos, sin } from './exact';

const tileOf = (v: number): number => Math.floor(v / TILE);

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function turnTo(from: number, to: number, rate: number): number {
  const d = wrapAngle(to - from);
  return Math.abs(d) <= rate ? to : wrapAngle(from + Math.sign(d) * rate);
}

/** Workers on a mining trip pass through other units, so a mineral line never jams. Over a burrowed unit everybody walks. */
const passesThrough = (u: Unit): boolean => u.mode === 'burrowed' || u.air > 0 || u.orders[0]?.t === 'gather';

export function clearRoute(u: Unit): void {
  u.route = null;
  u.stuck = 0;
  u.arrived = false;
}

/**
 * Head for a point this tick. With `rect` the destination is "beside this footprint"; with `group`
 * the long haul follows a flow field shared by everyone in the group.
 */
export function steer(sim: Sim, u: Unit, x: number, y: number, rect?: TileRect, group?: { x: number; y: number }): void {
  const r = u.route;
  const age = r ? sim.tick - r.madeAt : Infinity;
  const goalMoved = !r || (r.gx - x) ** 2 + (r.gy - y) ** 2 > 20 * 20;
  const mapChanged = r !== null && r.version !== sim.nav.version && age > u.id % 6;
  if (!r || (goalMoved && age >= 6) || mapChanged || u.stuck === 2) {
    if (goalMoved && r) u.arrived = false;
    if (u.stuck === 2) u.stuck = 3;
    plan(sim, u, x, y, rect, u.stuck >= 2 ? undefined : group);
  }
  u.want = true;
}

function plan(sim: Sim, u: Unit, x: number, y: number, rect?: TileRect, group?: { x: number; y: number }): void {
  const { nav } = sim;
  const route = (pts: number[], reached: boolean): void => {
    u.route = { gx: x, gy: y, pts, i: 0, reached, version: nav.version, madeAt: sim.tick };
  };
  if (!rect && nav.clearLine(u.x, u.y, x, y, u.r)) { route([x, y], true); return; }

  const from = nav.nearestFree(tileOf(u.x), tileOf(u.y));
  if (!from) { route([u.x, u.y], false); return; }

  if (group && !rect) {
    const goal = nav.nearestFree(tileOf(group.x), tileOf(group.y));
    const tiles = goal && sim.field(goal.tx, goal.ty).trace(nav, from.tx, from.ty);
    if (goal && tiles) {
      const ends = nav.clearLine((goal.tx + 0.5) * TILE, (goal.ty + 0.5) * TILE, x, y, u.r);
      if (ends) {
        route(smoothPath(nav, u.x, u.y, tiles, u.r, [x, y]), true);
        return;
      }
    }
  }
  const goalRect = rect ?? { x0: tileOf(x), y0: tileOf(y), x1: tileOf(x), y1: tileOf(y) };
  const p = findPath(nav, from.tx, from.ty, goalRect, UNITS[u.type].armor === 'heavy');
  route(smoothPath(nav, u.x, u.y, p.tiles, u.r, p.reached && !rect ? [x, y] : undefined), p.reached);
}

/** True once a plain move is over: on the spot, or as close as the crowd allows. */
export function hasArrived(u: Unit, x: number, y: number): boolean {
  if (u.arrived) return true;
  if ((u.x - x) ** 2 + (u.y - y) ** 2 < 5 * 5) return true;
  const r = u.route;
  if (!r || r.reached || r.i < r.pts.length / 2 - 1) return false;
  return (u.x - r.pts[r.pts.length - 2]) ** 2 + (u.y - r.pts[r.pts.length - 1]) ** 2 < 8 * 8;
}

/** How readily a unit is shoved aside; 0 stands like a rock. */
function give(u: Unit): number {
  if (rooted(u) || u.modeTimer > 0) return 0;
  if (u.orders[0]?.t === 'hold') return 0.05;
  if (u.orders.length === 0) return u.target ? 0.3 : 1;
  return u.moving ? 0.6 : 0.3;
}

export function stepMovement(sim: Sim): void {
  const { hash } = sim;
  const list: Unit[] = [];
  for (const u of sim.units.values()) if (!u.dead) list.push(u);
  hash.rebuild(list);

  // 1. steering
  const vel = new Float64Array(list.length * 2);
  list.forEach((u, k) => {
    const speed = u.want ? sim.speed(u) : 0;
    u.moving = false;
    const r = u.route;
    if (speed === 0 || !r) return;
    const last = r.pts.length / 2 - 1;
    while (r.i < last && (r.pts[r.i * 2] - u.x) ** 2 + (r.pts[r.i * 2 + 1] - u.y) ** 2 < 10 * 10) r.i++;
    const dx = r.pts[r.i * 2] - u.x, dy = r.pts[r.i * 2 + 1] - u.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.01) return;
    const ux = dx / dist, uy = dy / dist;
    let vx = ux * speed, vy = uy * speed;
    if (dist > speed && !passesThrough(u)) {
      hash.forEachNear(u.x, u.y, 48, (o) => {
        if (o === u || passesThrough(o)) return;
        // Held up behind idle friends, as in a gap one tile wide: stop giving way and push them along instead.
        if (u.stuck >= 2 && o.owner === u.owner && !o.want) return;
        const ox = o.x - u.x, oy = o.y - u.y;
        const d = Math.sqrt(ox * ox + oy * oy) || 0.01;
        const space = d - u.r - o.r;
        if (space > 10) return;
        const near = 1 - Math.max(0, space) / 10;
        // separation
        vx -= (ox / d) * near * speed * 0.35;
        vy -= (oy / d) * near * speed * 0.35;
        // slide around someone standing in the way, on the side that is already freer
        const ahead = (ox * ux + oy * uy) / d;
        if (ahead > 0.35 && !o.moving) {
          const side = ux * oy - uy * ox || (u.id % 2 ? 1 : -1);
          const s = Math.sign(side) * near * ahead * speed * 0.9;
          vx += uy * s;
          vy -= ux * s;
        }
      });
    }
    const v = Math.sqrt(vx * vx + vy * vy);
    const cap = Math.min(speed, dist);
    if (v > cap) { vx = (vx / v) * cap; vy = (vy / v) * cap; }
    vel[k * 2] = vx;
    vel[k * 2 + 1] = vy;
  });

  list.forEach((u, k) => {
    const vx = vel[k * 2], vy = vel[k * 2 + 1];
    if (vx !== 0 || vy !== 0) {
      u.moving = true;
      u.x += vx;
      u.y += vy;
      u.facing = turnTo(u.facing, atan2(vy, vx), sim.traits ? sim.traits.turnRate(u, 0.28) : 0.28);
    }
  });

  for (const u of list) if (u.push) stepPush(sim, u);

  // 2. nobody overlaps: positions are corrected directly, not nudged by a force
  hash.rebuild(list);
  for (let pass = 0; pass < 3; pass++) {
    for (const u of list) {
      if (passesThrough(u)) continue;
      hash.forEachNear(u.x, u.y, 48, (o) => {
        if (o.id <= u.id || passesThrough(o)) return;
        const dx = o.x - u.x, dy = o.y - u.y;
        const min = u.r + o.r;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d >= min) return;
        let nx: number, ny: number;
        if (d < 0.01) { nx = cos(u.id * 2.4); ny = sin(u.id * 2.4); d = 0; } else { nx = dx / d; ny = dy / d; }
        const gu = give(u), go = give(o);
        if (gu + go === 0) return;
        const push = min - d;
        u.x -= nx * push * (gu / (gu + go));
        u.y -= ny * push * (gu / (gu + go));
        o.x += nx * push * (go / (gu + go));
        o.y += ny * push * (go / (gu + go));
      });
    }
    for (const u of list) collideTiles(sim, u);
  }
  if (sim.truce) for (const u of list) confine(sim, u);
  hash.rebuild(list);

  // 3. progress check, twice a second
  for (const u of list) {
    if ((sim.tick + u.id) % 12 !== 0) continue;
    const moved = Math.sqrt((u.x - u.sampleX) ** 2 + (u.y - u.sampleY) ** 2);
    u.sampleX = u.x;
    u.sampleY = u.y;
    const speed = sim.speed(u);
    if (!u.want || speed === 0) { u.stuck = 0; continue; }
    if (moved > speed * 12 * 0.25) { u.stuck = 0; continue; }
    u.stuck++;
    const r = u.route;
    if (r && !passesThrough(u)) {
      const left = Math.sqrt((r.gx - u.x) ** 2 + (r.gy - u.y) ** 2);
      if ((left < 80 && u.stuck >= 2) || u.stuck >= 10) u.arrived = true;
    }
  }
}

/** Keep a circle out of blocked tiles. A unit caught inside one is walked to the nearest open tile. */
function collideTiles(sim: Sim, u: Unit): void {
  const { nav } = sim;
  const tx = tileOf(u.x), ty = tileOf(u.y);
  if (nav.isBlocked(tx, ty)) {
    const free = nav.nearestFree(tx, ty);
    if (!free) return;
    const gx = (free.tx + 0.5) * TILE - u.x, gy = (free.ty + 0.5) * TILE - u.y;
    const d = Math.sqrt(gx * gx + gy * gy);
    const k = Math.min(1, 3 / d);
    u.x += gx * k;
    u.y += gy * k;
    return;
  }
  for (let y = ty - 1; y <= ty + 1; y++) {
    for (let x = tx - 1; x <= tx + 1; x++) {
      if (!nav.isBlocked(x, y)) continue;
      const cx = Math.max(x * TILE, Math.min(u.x, (x + 1) * TILE));
      const cy = Math.max(y * TILE, Math.min(u.y, (y + 1) * TILE));
      const dx = u.x - cx, dy = u.y - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= u.r || d === 0) continue;
      u.x += (dx / d) * (u.r - d);
      u.y += (dy / d) * (u.r - d);
    }
  }
  u.x = Math.max(u.r, Math.min(nav.w * TILE - u.r, u.x));
  u.y = Math.max(u.r, Math.min(nav.h * TILE - u.r, u.y));
}

/** Slots around a destination, matched so that units keep their relative order and paths do not cross. */
export function formation(sim: Sim, units: Unit[], x: number, y: number): { x: number; y: number }[] {
  if (units.length === 1) return [{ x, y }];
  let cx = 0, cy = 0, maxR = 0;
  for (const u of units) { cx += u.x; cy += u.y; maxR = Math.max(maxR, u.r); }
  cx /= units.length;
  cy /= units.length;
  let fx = x - cx, fy = y - cy;
  const len = Math.sqrt(fx * fx + fy * fy);
  if (len < 1) { fx = 1; fy = 0; } else { fx /= len; fy /= len; }
  const gap = Math.max(maxR * 2 + 7, sim.traits?.spacing(units[0].owner) ?? 0);
  const cols = Math.ceil(Math.sqrt(units.length * 1.5));
  const rows = Math.ceil(units.length / cols);
  const along = (u: Unit) => u.x * fx + u.y * fy;
  const across = (u: Unit) => -u.x * fy + u.y * fx;
  const order = units.map((_, i) => i).sort((a, b) => along(units[b]) - along(units[a]) || a - b);
  const out: { x: number; y: number }[] = new Array(units.length);
  for (let row = 0; row < rows; row++) {
    const members = order.slice(row * cols, (row + 1) * cols).sort((a, b) => across(units[a]) - across(units[b]) || a - b);
    members.forEach((idx, col) => {
      const f = ((rows - 1) / 2 - row) * gap, s = (col - (members.length - 1) / 2) * gap;
      let sx = x + fx * f - fy * s, sy = y + fy * f + fx * s;
      const own = units[0].owner;
      if (sim.truce) ({ x: sx, y: sy } = within(sim, own, sx, sy));
      if (sim.nav.isBlockedAt(sx, sy)) {
        const free = sim.nav.nearestFree(tileOf(sx), tileOf(sy), sim.truce ? (tx, ty) => !beyond(sim, own, (tx + 0.5) * TILE, (ty + 0.5) * TILE) : undefined);
        if (free) { sx = (free.tx + 0.5) * TILE; sy = (free.ty + 0.5) * TILE; }
      }
      out[idx] = { x: sx, y: sy };
    });
  }
  return out;
}
