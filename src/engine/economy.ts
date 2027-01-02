import { BUILDINGS, ECONOMY, REPAIR, UNITS, yieldAt, type UnitType } from '../data';
import { DT, TILE, secs } from './constants';
import { nextOrder } from './behavior';
import { clearRoute, steer, turnTo } from './movement';
import { Sim } from './sim';
import type { Building, Order, Resource, Unit } from './types';
import { atan2, cos, sin } from './exact';

type OrderOf<T extends Order['t']> = Extract<Order, { t: T }>;

// ---- buildings ---------------------------------------------------------------------------------

export function updateBuilding(sim: Sim, b: Building): void {
  if (!b.done) {
    if (BUILDINGS[b.type].selfBuild) advance(sim, b);
    return;
  }
  const q = b.queue[0];
  if (q && sim.traits) q.left -= sim.traits.output(b);
  if (!q || --q.left > 0) return;
  b.queue.shift();
  const count = q.terms?.count ?? UNITS[q.type].batch ?? 1;
  for (let i = 0; i < count; i++) release(sim, b, q.type);
}

function release(sim: Sim, b: Building, type: UnitType): void {
  const [x, y] = exitPoint(sim, b);
  const u = sim.spawnUnit(b.owner, type, x, y);
  sim.players[b.owner].stats.trained++;
  sim.events.push({ e: 'trained', id: u.id, owner: b.owner, x, y, unit: type });
  if (!b.rally) return;
  if (b.rally.resource && UNITS[u.type].role === 'worker' && sim.resources.has(b.rally.resource)) {
    u.orders.push({ t: 'gather', target: b.rally.resource, phase: 'go', timer: 0 });
  } else {
    u.orders.push({ t: 'move', x: b.rally.x, y: b.rally.y });
  }
}

function advance(sim: Sim, b: Building): void {
  const step = sim.rush.build / secs(BUILDINGS[b.type].buildTime);
  b.progress = Math.min(1, b.progress + step);
  b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * step);
  b.shield = Math.min(b.maxShield, b.shield + b.maxShield * 0.9 * step);
  b.workedAt = sim.tick;
  if (b.progress < 1 - 1e-9) return;
  b.done = true;
  b.progress = 1;
  sim.players[b.owner].stats.built++;
  sim.events.push({ e: 'complete', id: b.id, owner: b.owner, x: b.x, y: b.y });
}

/** Free tile beside the building, on the side of the rally point. */
function exitPoint(sim: Sim, b: Building): [number, number] {
  const gx = b.rally?.x ?? b.x, gy = b.rally?.y ?? b.y + 1000;
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let ty = b.ty - 1; ty <= b.ty + b.h; ty++) {
    for (let tx = b.tx - 1; tx <= b.tx + b.w; tx++) {
      if (sim.nav.isBlocked(tx, ty)) continue;
      const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE;
      const d = (x - gx) ** 2 + (y - gy) ** 2;
      if (d < bestD) { bestD = d; best = [x, y]; }
    }
  }
  if (best) return best;
  const free = sim.nav.nearestFree(b.tx, b.ty)!;
  return [(free.tx + 0.5) * TILE, (free.ty + 0.5) * TILE];
}

// ---- gathering ---------------------------------------------------------------------------------

const face = (u: Unit, x: number, y: number): void => {
  const a = atan2(y - u.y, x - u.x);
  u.facing = turnTo(u.facing, a, 0.3);
  u.turret = turnTo(u.turret, a, 0.4);
};

function busy(sim: Sim, r: Resource, self: Unit): boolean {
  if (!r.user || r.user === self.id) return false;
  const o = sim.units.get(r.user)?.orders[0];
  return o?.t === 'gather' && o.phase === 'mine' && o.target === r.id;
}

function usable(sim: Sim, r: Resource, u: Unit): boolean {
  if (r.amount <= 0) return false;
  if (r.res === 'data') return true;
  const ex = sim.buildings.get(r.extractor);
  return !!ex && ex.done && ex.owner === u.owner;
}

/** Another source of the same kind near `from`, preferring free ones. */
function alternative(sim: Sim, u: Unit, from: { x: number; y: number }, res: Resource['res'], freeOnly: boolean): Resource | undefined {
  let best: Resource | undefined;
  let bestD = (9 * TILE) ** 2;
  for (const r of sim.resources.values()) {
    if (r.res !== res || !usable(sim, r, u) || (freeOnly && busy(sim, r, u))) continue;
    const d = (r.x - from.x) ** 2 + (r.y - from.y) ** 2;
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

export function nearestHall(sim: Sim, u: Unit): Building | undefined {
  let best: Building | undefined;
  let bestD = Infinity;
  for (const b of sim.buildings.values()) {
    if (b.owner !== u.owner || !b.done || BUILDINGS[b.type].role !== 'hall') continue;
    const d = (b.x - u.x) ** 2 + (b.y - u.y) ** 2;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

const CONTACT = 7;

export function doGather(sim: Sim, u: Unit, o: OrderOf<'gather'>): void {
  if (o.phase === 'return') {
    const hall = nearestHall(sim, u);
    if (!hall || !u.cargo) {
      if (!u.cargo && sim.resources.has(o.target)) { o.phase = 'go'; return; }
      nextOrder(u);
      return;
    }
    if (sim.gap(u, hall) > CONTACT) { steer(sim, u, hall.x, hall.y, Sim.rectOf(hall, 1)); approach(u, hall); return; }
    const p = sim.players[u.owner];
    p[u.cargo.res] += u.cargo.amount;
    p.stats.mined += u.cargo.amount;
    sim.events.push({ e: 'deposit', owner: u.owner, x: u.x, y: u.y, res: u.cargo.res, amount: u.cargo.amount });
    u.cargo = null;
    clearRoute(u);
    // An order queued with Shift takes over once the load is home.
    if (u.orders.length > 1 || o.target === 0) nextOrder(u);
    else o.phase = 'go';
    return;
  }

  let r = sim.resources.get(o.target);
  if (!r || !usable(sim, r, u)) {
    const near = r ?? { x: u.x, y: u.y };
    r = alternative(sim, u, near, r?.res ?? 'data', false);
    if (!r) { nextOrder(u); return; }
    o.target = r.id;
    o.phase = 'go';
    clearRoute(u);
  }
  u.lastResource = r.id;

  if (o.phase === 'go') {
    if (sim.gap(u, r) > CONTACT) { steer(sim, u, r.x, r.y, Sim.rectOf(r, 1)); approach(u, r); return; }
    face(u, r.x, r.y);
    if (busy(sim, r, u)) {
      const other = r.res === 'data' ? alternative(sim, u, r, 'data', true) : undefined;
      if (other) { o.target = other.id; clearRoute(u); }
      return;
    }
    r.user = u.id;
    o.phase = 'mine';
    o.timer = secs((r.res === 'data' ? ECONOMY.mineTime : ECONOMY.computeTime) / sim.rush.mine);
    clearRoute(u);
    return;
  }

  face(u, r.x, r.y);
  if (r.res === 'data' && o.timer % 12 === 0) sim.events.push({ e: 'mine', owner: u.owner, x: r.x, y: r.y });
  if (--o.timer > 0) return;
  const load = r.rich ? ECONOMY.richCarry : ECONOMY.carry;
  const amount = Math.min(r.res === 'data' ? Math.round(load * yieldAt(r.head)) : load, r.amount);
  r.amount -= amount;
  r.user = 0;
  u.cargo = { res: r.res, amount };
  o.phase = 'return';
  if (r.amount <= 0 && r.res === 'data') sim.removeResource(r);
}

/** The route ends on a tile next to the footprint; cover the last few pixels in a straight line. */
function approach(u: Unit, e: { tx: number; ty: number; w: number; h: number }): void {
  const r = u.route;
  if (!r) return;
  const last = r.pts.length / 2 - 1;
  const ex = r.pts[last * 2], ey = r.pts[last * 2 + 1];
  if (!r.reached || r.i < last || (ex - u.x) ** 2 + (ey - u.y) ** 2 > 12 * 12) return;
  const cx = Math.max(e.tx * TILE, Math.min(u.x, (e.tx + e.w) * TILE));
  const cy = Math.max(e.ty * TILE, Math.min(u.y, (e.ty + e.h) * TILE));
  r.pts[last * 2] = cx;
  r.pts[last * 2 + 1] = cy;
}

// ---- building ----------------------------------------------------------------------------------

export function doBuild(sim: Sim, u: Unit, o: OrderOf<'build'>): void {
  const d = BUILDINGS[o.type];
  const site = { tx: o.tx, ty: o.ty, w: d.w, h: d.h };
  const cx = (o.tx + d.w / 2) * TILE, cy = (o.ty + d.h / 2) * TILE;
  const dx = Math.max(o.tx * TILE - u.x, 0, u.x - (o.tx + d.w) * TILE);
  const dy = Math.max(o.ty * TILE - u.y, 0, u.y - (o.ty + d.h) * TILE);
  if (Math.sqrt(dx * dx + dy * dy) - u.r > 14) {
    if (u.arrived) { sim.notice(u.owner, 'badSite'); finishBuild(sim, u); return; }
    steer(sim, u, cx, cy, Sim.rectOf(site, 1));
    return;
  }
  const problem = sim.siteProblem(u.owner, o.type, o.tx, o.ty);
  if (problem) { sim.notice(u.owner, problem); finishBuild(sim, u); return; }

  // Friendly units on the site are ushered out for up to half a second instead of refusing the order.
  let crowded = false;
  const x0 = o.tx * TILE, y0 = o.ty * TILE, x1 = x0 + d.w * TILE, y1 = y0 + d.h * TILE;
  for (const v of sim.units.values()) {
    if (v.dead || v.x + v.r <= x0 || v.x - v.r >= x1 || v.y + v.r <= y0 || v.y - v.r >= y1) continue;
    if (sim.foes(v.owner, u.owner)) { sim.notice(u.owner, 'enemyOnSite'); finishBuild(sim, u); return; }
    crowded = true;
    const out = [v.x + v.r - x0, x1 - v.x + v.r, v.y + v.r - y0, y1 - v.y + v.r];
    const side = out.indexOf(Math.min(...out));
    const step = Math.min(8, out[side] + 0.5);
    if (side === 0) v.x -= step; else if (side === 1) v.x += step; else if (side === 2) v.y -= step; else v.y += step;
  }
  if (crowded && ++o.grace < secs(ECONOMY.placementGrace)) return;

  if (!sim.spend(u.owner, d.data, d.compute)) { finishBuild(sim, u); return; }
  const b = sim.spawnBuilding(u.owner, o.type, o.tx, o.ty, false);
  sim.events.push({ e: 'placed', id: b.id, owner: u.owner });
  if (d.mutation) {
    // The worker becomes the building: nobody lost it, and nothing it carried or planned is left.
    u.dead = true;
    sim.events.push({ e: 'mutate', owner: u.owner, x: u.x, y: u.y });
  } else if (d.selfBuild) finishBuild(sim, u);
  else { u.orders[0] = { t: 'construct', target: b.id }; clearRoute(u); }
}

/** Back to the previous job when nothing else is queued. */
function finishBuild(sim: Sim, u: Unit): void {
  nextOrder(u);
  if (u.orders.length > 0) return;
  if (u.cargo) u.orders.push({ t: 'gather', target: u.lastResource, phase: 'return', timer: 0 });
  else if (sim.resources.has(u.lastResource)) u.orders.push({ t: 'gather', target: u.lastResource, phase: 'go', timer: 0 });
}

export function doConstruct(sim: Sim, u: Unit, o: OrderOf<'construct'>): void {
  const b = sim.buildings.get(o.target);
  if (!b || b.dead || b.done) { finishBuild(sim, u); return; }
  if (sim.gap(u, b) > 10) { steer(sim, u, b.x, b.y, Sim.rectOf(b, 1)); approach(u, b); return; }
  face(u, b.x, b.y);
  if (b.workedAt !== sim.tick) advance(sim, b);
}

export function doRepair(sim: Sim, u: Unit, o: OrderOf<'repair'>): void {
  const t = sim.entity(o.target);
  if (!t || t.hp >= t.maxHp) { finishBuild(sim, u); return; }
  if (t.kind === 'building') {
    if (sim.gap(u, t) > 10) { steer(sim, u, t.x, t.y, Sim.rectOf(t, 1)); approach(u, t); return; }
  } else if (sim.gap(u, t) > 12) { steer(sim, u, t.x, t.y); return; }
  face(u, t.x, t.y);
  const heal = Math.min(REPAIR.hpPerSecond * DT, t.maxHp - t.hp);
  o.owed += heal / REPAIR.hpPerData;
  if (o.owed >= 1) {
    if (!sim.spend(u.owner, 1, 0)) { finishBuild(sim, u); return; }
    o.owed -= 1;
  }
  t.hp += heal;
  if ((sim.tick + u.id) % 5 === 0) {
    const reach = u.r + 8;
    sim.events.push({ e: 'weld', x: u.x + cos(u.turret) * reach, y: u.y + sin(u.turret) * reach });
  }
}
