import { AIRBORNE, BRAID, GRAPH, KARST, NOISE, TIDE, UNITS } from '../data';
import { applyDamage, blockedAt } from './combat';
import { DT, TILE, secs } from './constants';
import { clearRoute } from './movement';
import type { Sim } from './sim';
import { rooted, type Arm, type Entity, type PlayerId, type Strike, type Unit } from './types';
import { atan2, cos, sin } from './exact';

/** Aims a skill. What it does is announced first, so that whoever sees it coming can walk away. False if there is nobody to aim at. */
export function castSkill(sim: Sim, u: Unit, x: number, y: number): boolean {
  const s = UNITS[u.type].skill!, chosen = s.kind === 'graph' ? markable(sim, u.owner, x, y) : null;
  if (s.kind === 'graph' && !chosen) return false;
  const bent = s.kind === 'graph' ? null : sim.traits?.bend(u.owner, x, y);
  if (bent) { x = bent.x; y = bent.y; }
  u.abilityCd = secs(s.cooldown);
  u.turret = u.facing = atan2(y - u.y, x - u.x);
  u.lastCombat = sim.tick;
  const base = { id: sim.newId(), owner: u.owner, by: u.id, x0: u.x, y0: u.y, at: sim.tick, gen: 0 };
  if (s.kind === 'karst') {
    // A boundary wall holds the conduit up: the water comes out in front of it.
    const wall = blockedAt(sim, u.owner, u.x, u.y, x, y), ex = wall?.x ?? x, ey = wall?.y ?? y;
    const way = Math.sqrt((ex - u.x) ** 2 + (ey - u.y) ** 2) / TILE;
    sim.strikes.push({ ...base, k: 'karst', x: ex, y: ey, due: sim.tick + secs(KARST.swell + way / KARST.speed) });
  }
  if (s.kind === 'tide') sim.strikes.push({ ...base, k: 'tide', x, y, due: sim.tick + secs(TIDE.warn) });
  if (s.kind === 'braid') sim.strikes.push({ ...base, k: 'braid', x, y, due: sim.tick + secs(BRAID.warn + BRAID.step), way: branches(sim, u, atan2(y - u.y, x - u.x)), hit: [] });
  if (chosen) { x = chosen.x; y = chosen.y; setMark(sim, chosen, u.owner, u.id, 0); }
  sim.events.push({ e: 'skill', owner: u.owner, id: u.id, kind: s.kind, x: u.x, y: u.y, tx: x, ty: y });
  return true;
}

/** The closest visible enemy around a place that carries no mark yet. */
export function markable(sim: Sim, owner: PlayerId, x: number, y: number): Unit | null {
  let found: Unit | null = null, best = GRAPH.grab * TILE;
  for (const o of sim.units.values()) {
    if (!sim.foes(o.owner, owner) || o.dead || o.mark || !sim.canSee(owner, o)) continue;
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
    if (!sim.foes(u.owner, owner) || u.dead || u.id === self) continue;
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
  for (const u of hit) hurt(sim, s, u, UNITS.graph.skill!.damage);
}

export function stepStrikes(sim: Sim): void {
  if (sim.strikes.length === 0) return;
  const due = sim.strikes.filter((s) => s.due <= sim.tick);
  if (due.length === 0) return;
  sim.strikes = sim.strikes.filter((s) => s.due > sim.tick);
  for (const s of due) STEP[s.k](sim, s);
}
const STEP: Record<Strike['k'], (sim: Sim, s: Strike) => void> = { graph: discharge, karst: erupt, tide: swing, braid: flow };

/** Rise, ebb and clash. Whoever is anchored in the ground stays where it is, but the clash still reaches it. */
function swing(sim: Sim, s: Strike): void {
  const { radius, damage } = UNITS.tide.skill!, phase = (['rise', 'ebb', 'clash'] as const)[s.gen];
  const reach = phase === 'rise' ? radius : phase === 'ebb' ? radius + TIDE.grab : TIDE.clash, met = within(sim, s, reach * TILE), here = met.filter((e): e is Unit => e.kind === 'unit');
  sim.events.push({ e: 'tide', owner: s.owner, x: s.x, y: s.y, phase, ids: here.map((u) => u.id) });
  if (phase === 'clash') {
    const force = damage + TIDE.perHead * Math.min(TIDE.most, Math.max(0, here.length - 1));
    for (const e of met) hurt(sim, s, e, force);
    return;
  }
  const ticks = secs(phase === 'rise' ? TIDE.pushTime : TIDE.pull);
  here.forEach((u, i) => {
    if (rooted(u) || u.modeTimer > 0 || u.air > 0) return;
    let dx = u.x - s.x, dy = u.y - s.y;
    const l = Math.sqrt(dx * dx + dy * dy);
    if (l < 3) { dx = cos(u.id * 2.4); dy = sin(u.id * 2.4); } else { dx /= l; dy /= l; }
    if (phase === 'rise') { dx *= TIDE.push * TILE; dy *= TIDE.push * TILE; }
    else {
      // Everybody gets a place of its own around the middle, or they would stand inside each other.
      const r = TILE * 0.36 * Math.sqrt(i);
      dx = s.x + cos(i * 2.4) * r - u.x; dy = s.y + sin(i * 2.4) * r - u.y;
    }
    u.push = { x: dx / ticks, y: dy / ticks, left: ticks, swept: true };
  });
  sim.strikes.push({ ...s, gen: s.gen + 1, at: sim.tick, due: sim.tick + secs(phase === 'rise' ? TIDE.lag : TIDE.pull) + (phase === 'ebb' ? 1 : 0) });
}

/** Draws the way of a stream: it forks at the end of every stretch, never twice the same. A boundary wall stops an arm. */
function branches(sim: Sim, u: Unit, angle: number): Arm[] {
  const { rng } = sim, levels = rng.next() < BRAID.rare ? 4 : 3, out: Arm[] = [];
  let heads = [{ x: u.x, y: u.y, a: angle }];
  for (let level = 0; level < levels; level++) {
    const next: typeof heads = [];
    for (const { x, y, a } of heads) {
      const l = BRAID.reach[level] * TILE, ex = x + cos(a) * l, ey = y + sin(a) * l, wall = blockedAt(sim, u.owner, x, y, ex, ey);
      out.push({ x0: x, y0: y, x1: wall?.x ?? ex, y1: wall?.y ?? ey, level, tip: !!wall || level === levels - 1 });
      if (!wall && level < levels - 1) for (const side of [-1, 1]) next.push({ x: ex, y: ey, a: a + side * rng.range(BRAID.turn[level][0], BRAID.turn[level][1]) });
    }
    heads = next;
  }
  return out;
}

/** Distance from a point to a stretch, px. */
function off(a: Arm, x: number, y: number): number {
  const dx = a.x1 - a.x0, dy = a.y1 - a.y0, k = Math.max(0, Math.min(1, ((x - a.x0) * dx + (y - a.y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.sqrt((a.x0 + dx * k - x) ** 2 + (a.y0 + dy * k - y) ** 2);
}

/** The water has run through one more level: whoever stood in it is hit once, and it bursts out wherever an arm ends. */
function flow(sim: Sim, s: Strike): void {
  const arms = s.way!.filter((a) => a.level === s.gen), { damage } = UNITS.braid.skill!;
  if (arms.length === 0) return;
  const foes: Entity[] = [...sim.units.values(), ...sim.buildings.values()].filter((e) => sim.foes(e.owner, s.owner) && !e.dead), ids: number[] = [];
  for (const e of foes) {
    const r = e.kind === 'unit' ? UNITS[e.type].radius : (Math.min(e.w, e.h) * TILE) / 2;
    const inside = !s.hit!.includes(e.id) && arms.some((a) => off(a, e.x, e.y) <= BRAID.width * TILE + r), burst = arms.some((a) => a.tip && sim.edgeDistance(a.x1, a.y1, e) <= BRAID.tip * TILE);
    if (!inside && !burst) continue;
    ids.push(e.id);
    if (inside) s.hit!.push(e.id);
    if (burst && e.kind === 'unit') e.noisyUntil = sim.tick + secs(NOISE.duration);
    hurt(sim, s, e, damage * ((inside ? 1 : 0) + (burst ? BRAID.share : 0)));
  }
  sim.events.push({ e: 'stream', owner: s.owner, level: s.gen, rare: s.way!.some((a) => a.level === 3), arms, ids });
  const more = s.way!.some((a) => a.level > s.gen);
  // At the end it does nothing more but lie there and dry.
  sim.strikes.push({ ...s, gen: s.gen + 1, due: sim.tick + secs(more ? BRAID.step : BRAID.dry) });
}

/** Skills hit whole groups, so whoever is hard to catch with splash is hard to catch with them. */
function hurt(sim: Sim, s: Strike, e: Entity, damage: number): void {
  applyDamage(sim, e, damage * ((e.kind === 'unit' ? UNITS[e.type].splashTaken : undefined) ?? 1), 'normal', s.by, s.owner, undefined, true);
}

/** Enemies whose body reaches into a circle. */
function within(sim: Sim, s: Strike, radius: number): Entity[] {
  const out: Entity[] = [];
  for (const u of sim.units.values()) if (sim.foes(u.owner, s.owner) && !u.dead && sim.edgeDistance(s.x, s.y, u) <= radius) out.push(u);
  for (const b of sim.buildings.values()) if (sim.foes(b.owner, s.owner) && !b.dead && sim.edgeDistance(s.x, s.y, b) <= radius) out.push(b);
  return out;
}

/** The pressurised conduit breaks through and throws everybody up. Whoever hid in the ground is thrown out of it. */
function erupt(sim: Sim, s: Strike): void {
  const { damage, radius } = UNITS.karst.skill!, victims = within(sim, s, radius * TILE), up: number[] = [];
  for (const e of victims) {
    hurt(sim, s, e, damage);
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
  u.pit = 0;
  u.want = false;
  // Whoever stands right on top flies off somewhere, but always the same way.
  const d = Math.sqrt((u.x - x) ** 2 + (u.y - y) ** 2), a = d > 3 ? atan2(u.y - y, u.x - x) : u.id * 2.4, step = (AIRBORNE.reach[UNITS[u.type].armor === 'heavy' ? 1 : 0] * TILE) / u.air;
  u.push = { x: cos(a) * step, y: sin(a) * step, left: u.air };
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
export const skillReady = (u: Unit): boolean => !!UNITS[u.type].skill && u.abilityCd === 0 && u.air === 0 && u.pit === 0 && u.stun === 0;
/** Share of the way that the crack has come, 0-1. */
export const crackAt = (s: Strike, tick: number): number => Math.max(0, Math.min(1, (tick - s.at) * DT / Math.max(DT, (s.due - s.at) * DT - KARST.swell)));
