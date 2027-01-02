import { AIRBORNE, ARMOR_MATRIX, BUILDINGS, CFL, ENKF, GRAPH, NOISE, REFLECT, SHIELD, THM, UNITS, type DamageType, type WeaponDef } from '../data';
import { distill, startRunaway } from './agents';
import { DT, TILE, secs } from './constants';
import { steer, turnTo, wrapAngle } from './movement';
import { Sim } from './sim';
import { addNoise, assimilating, attackFactor, dodges } from './stochastics';
import { bufferDamage, solverRuns } from './ultimates';
import { rooted, type Entity, type PlayerId, type Projectile, type Unit, type Wall } from './types';
import { atan2, cos, sin } from './exact';

const PROJECTILE_SPEED = { bullet: 16, shell: 13, arty: 15 } as const;

/** Shield first at 100%, then the rest on the hull scaled by the armour matrix. Returns points removed. */
export function applyDamage(sim: Sim, target: Entity, raw: number, type: DamageType, source: number, by: PlayerId, shieldBonus?: WeaponDef['shieldBonus'], area = false): number {
  if (target.dead || sim.truce) return 0;
  let dmg = sim.traits ? sim.traits.damage(target, raw, source, by, area, ARMOR_MATRIX[type][target.kind === 'unit' ? UNITS[target.type].armor : 'building']) : raw;
  let armor: keyof (typeof ARMOR_MATRIX)['normal'] = 'building';
  if (target.kind === 'unit') {
    const d = UNITS[target.type];
    armor = d.armor;
    if (target.air > 0) dmg *= AIRBORNE.bonus;
    if (target.mode === 'implicit' && d.implicit) dmg *= d.implicit.damageFactor;
  }
  if (target.kind === 'unit') dmg -= bufferDamage(sim, target, dmg, ARMOR_MATRIX[type][armor]);
  const faction = (target.kind === 'unit' ? UNITS[target.type] : BUILDINGS[target.type]).faction;
  const pierce = SHIELD.damageFactor * (shieldBonus?.faction === faction ? shieldBonus.factor : 1);
  const absorbed = Math.min(target.shield, dmg * pierce);
  target.shield -= absorbed;
  const hull = Math.min(target.hp, (dmg - absorbed / pierce) * ARMOR_MATRIX[type][armor]);
  target.hp -= hull;
  target.lastCombat = sim.tick;
  if (by !== target.owner || sim.players.length === 2) sim.players[by].stats.damage += absorbed + hull;
  sim.events.push({ e: 'hit', x: target.x, y: target.y, id: target.id, shield: hull === 0, amount: absorbed + hull, ...(target.kind === 'unit' && target.air > 0 ? { air: true } : {}) });
  sim.traits?.after(target, source, by, absorbed + hull, area);
  if (target.kind === 'building' || UNITS[target.type].role === 'worker') {
    sim.events.push({ e: 'attacked', owner: target.owner, x: target.x, y: target.y, building: target.kind === 'building' });
  }
  if (target.hp <= 0) { kill(sim, target, by); return absorbed + hull; }

  provoke(sim, target, source);
  return absorbed + hull;
}

/** Idle soldiers answer fire from outside their own acquisition range. */
function provoke(sim: Sim, target: Entity, source: number): void {
  if (target.kind !== 'unit' || target.orders.length > 0 || target.target || UNITS[target.type].role === 'worker') return;
  const attacker = sim.units.get(source);
  if (attacker && sim.foes(attacker.owner, target.owner) && sim.canSee(target.owner, attacker)) target.target = attacker.id;
}

/** A shot at a single target that goes astray: no damage, but the target knows it is under fire. */
function astray(sim: Sim, t: Entity, source: number): boolean {
  if (sim.traits?.misses(t, source)) sim.events.push({ e: 'miss', id: t.id, x: t.x, y: t.y });
  else if (!dodges(sim, t)) return false;
  t.lastCombat = sim.tick;
  provoke(sim, t, source);
  return true;
}

/** Damage without armour or attacker: shield first, then hull. `floor` is what it has to leave standing. */
export function drain(sim: Sim, e: Entity, amount: number, by: PlayerId, floor = 0): void {
  if (sim.truce) return;
  const absorbed = Math.min(e.shield, amount), hull = Math.min(Math.max(0, e.hp - floor), amount - absorbed);
  e.shield -= absorbed;
  e.hp -= hull;
  e.lastCombat = sim.tick;
  if (by !== e.owner || sim.players.length === 2) sim.players[by].stats.damage += absorbed + hull;
  if (e.hp <= 0) kill(sim, e, by);
}

export function kill(sim: Sim, e: Entity, by: PlayerId): void {
  e.dead = true;
  // Without its core the rest of an airdropped squad loses its head on the spot.
  if (e.kind === 'unit' && e.squad?.core === e.id) {
    for (const u of sim.units.values()) if (u.squad?.core === e.id && !u.dead && UNITS[u.type].ood) startRunaway(sim, u);
  }
  // A mark outlives its bearer for a moment and then discharges into whoever stands near.
  if (e.kind === 'unit' && e.mark && sim.tick < e.mark.until) {
    const { owner, by: source, gen } = e.mark;
    sim.strikes.push({ k: 'graph', gen, id: sim.newId(), owner, by: source, x0: e.x, y0: e.y, x: e.x, y: e.y, at: sim.tick, due: sim.tick + secs(GRAPH.delay) });
  }
  const mine = sim.players[e.owner].stats, theirs = sim.players[by].stats;
  if (e.kind === 'unit') {
    // A phantom was nobody.
    if (!sim.traits?.isPhantom(e)) {
      mine.unitsLost++;
      if (by !== e.owner) theirs.unitsKilled++;
    }
    sim.events.push({ e: 'death', x: e.x, y: e.y, id: e.id, unit: e.type, owner: e.owner });
  } else {
    mine.buildingsLost++;
    if (by !== e.owner) theirs.buildingsRazed++;
    sim.destroyBuilding(e);
    sim.events.push({ e: 'death', x: e.x, y: e.y, id: e.id, building: e.type, owner: e.owner });
  }
}

// ---- walls -------------------------------------------------------------------------------------

/** First enemy wall crossed by a segment, with the crossing point. */
function wallOnSegment(sim: Sim, shooter: PlayerId, x0: number, y0: number, x1: number, y1: number): { wall: Wall; x: number; y: number } | null {
  if (sim.walls.length === 0) return null;
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 6));
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (dx * i) / steps, y = y0 + (dy * i) / steps;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    for (const wall of sim.walls) {
      if (sim.foes(wall.owner, shooter) && wall.hp > 0 && wall.tiles.some((t) => t.tx === tx && t.ty === ty)) return { wall, x, y };
    }
  }
  return null;
}

/** Where an enemy wall stops something that runs along the ground. */
export const blockedAt = wallOnSegment;

/** The wall takes it, and part of it comes back out of the mirror image. Whoever is under the ground has no image. */
function hitWall(sim: Sim, hit: { wall: Wall; x: number; y: number }, damage: number, source: number): void {
  const u = sim.units.get(source);
  hit.wall.hp -= u && sim.traits ? damage * sim.traits.walls(u.owner) : damage;
  sim.events.push({ e: 'wallHit', x: hit.x, y: hit.y });
  if (!u || u.dead || !sim.foes(u.owner, hit.wall.owner) || u.mode === 'burrowed' || sim.traits?.unbent(u.owner)) return;
  sim.events.push({ e: 'reflect', x: hit.x, y: hit.y, tx: u.x, ty: u.y, id: u.id });
  applyDamage(sim, u, damage * REFLECT, 'normal', 0, hit.wall.owner);
}

// ---- weapons -----------------------------------------------------------------------------------

export function inRange(sim: Sim, u: Unit, t: Entity): boolean {
  return sim.gap(u, t) <= sim.weapon(u).range * TILE;
}

/**
 * Aim at a target, close in if allowed, and fire when ready.
 * Returns false when the target is out of reach and chasing is off.
 */
export function engage(sim: Sim, u: Unit, t: Entity, chase: boolean): boolean {
  const aim = atan2(t.y - u.y, t.x - u.x);
  u.turret = turnTo(u.turret, aim, UNITS[u.type].turretRate);
  if (inRange(sim, u, t)) {
    if (u.cooldown === 0 && !u.holdFire && u.recompile === 0 && !sim.traits?.quiet(u) && Math.abs(wrapAngle(aim - u.turret)) < 0.3) fire(sim, u, t);
    return true;
  }
  if (!chase || rooted(u)) return false;
  if (t.kind === 'building') steer(sim, u, t.x, t.y, Sim.rectOf(t, 1));
  else steer(sim, u, t.x, t.y);
  return true;
}

function fire(sim: Sim, u: Unit, t: Entity): void {
  const w = sim.weapon(u);
  const solving = !!UNITS[u.type].siege && solverRuns(sim, u.owner);
  const noise = sim.tick < u.noisyUntil ? NOISE.rate : 1;
  u.cooldown = secs((solving ? w.cooldown / THM.rate : w.cooldown) / (sim.traits ? sim.traits.fires(u, noise) : noise));
  u.solving ||= solving;
  u.lastCombat = sim.tick;
  u.lastShot = sim.tick;
  const reach = u.r + 6;
  const mx = u.x + cos(u.turret) * reach, my = u.y + sin(u.turret) * reach;

  if (w.delivery === 'beam') {
    const hit = wallOnSegment(sim, u.owner, u.x, u.y, t.x, t.y);
    sim.events.push({ e: 'beam', x0: mx, y0: my, x1: hit ? hit.x : t.x, y1: hit ? hit.y : t.y, unit: u.type, blocked: hit !== null });
    if (hit) hitWall(sim, hit, w.damage, u.id);
    else if (!astray(sim, t, u.id) && applyDamage(sim, t, w.damage, w.type, u.id, u.owner, w.shieldBonus) > 0) distill(sim, u, t);
  } else if (w.delivery === 'spike') {
    spike(sim, u, t, w);
  } else if (w.delivery === 'arc') {
    arc(sim, u, t, w);
  } else {
    sim.events.push({ e: 'shot', x: mx, y: my, angle: u.turret, kind: w.delivery, id: u.id });
    if (w.delivery === 'tool') {
      if (applyDamage(sim, t, w.damage * attackFactor(sim, u), w.type, u.id, u.owner, w.shieldBonus) > 0) { distill(sim, u, t); addNoise(sim, u, t); }
    } else {
      const dist = Math.sqrt((t.x - mx) ** 2 + (t.y - my) ** 2), to = (w.delivery === 'arty' && sim.traits?.bend(u.owner, t.x, t.y)) || t;
      sim.projectiles.push({
        id: sim.newId(), owner: u.owner, kind: w.delivery, source: u.id, target: t.id,
        x: mx, y: my, px: mx, py: my, sx: mx, sy: my, tx: to.x, ty: to.y,
        age: 0, life: Math.max(1, Math.ceil(dist / PROJECTILE_SPEED[w.delivery])),
      });
    }
  }
  if (w.heat) addHeat(sim, u, w.heat);
}

/** From the target to the closest one that it has not been through yet, weaker every time. Nobody near, no jump. */
function arc(sim: Sim, u: Unit, t: Entity, w: WeaponDef): void {
  const wall = wallOnSegment(sim, u.owner, u.x, u.y, t.x, t.y);
  if (wall) {
    sim.events.push({ e: 'arc', x: u.x, y: u.y, id: u.id, owner: u.owner, to: [{ id: wall.wall.id, x: wall.x, y: wall.y }], blocked: true });
    hitWall(sim, wall, w.damage, u.id);
    return;
  }
  const { reach, shares } = w.chain!, way: Entity[] = [t];
  while (way.length < shares.length) {
    const from = way[way.length - 1];
    let next: Unit | undefined, best = reach * TILE;
    for (const o of sim.units.values()) {
      if (!sim.foes(o.owner, u.owner) || o.dead || way.includes(o) || !sim.canSee(u.owner, o)) continue;
      const d = sim.edgeDistance(from.x, from.y, o);
      if (d < best) { best = d; next = o; }
    }
    if (!next) break;
    way.push(next);
  }
  sim.events.push({ e: 'arc', x: u.x, y: u.y, id: u.id, owner: u.owner, to: way.map((e) => ({ id: e.id, x: e.x, y: e.y })), blocked: false });
  way.forEach((e, i) => { const thin = i > 0 && e.kind === 'unit' ? UNITS[e.type].splashTaken ?? 1 : 1; if (!astray(sim, e, u.id) && applyDamage(sim, e, w.damage * shares[i] * thin, w.type, u.id, u.owner) > 0 && i === 0) distill(sim, u, e); });
}

/** Half the width of a spike, px. */
const SPIKE = 4;

/** Runs through the ground until a wall stops it. From the surface it takes the target alone; from below, everything on its way. */
function spike(sim: Sim, u: Unit, t: Entity, w: WeaponDef): void {
  const deep = u.mode === 'burrowed', damage = w.damage * attackFactor(sim, u);
  // Towards the closest point of a building, which is the one its distance was measured to.
  const near = t.kind === 'unit' ? t : { x: Math.max(t.tx * TILE, Math.min(u.x, (t.tx + t.w) * TILE)), y: Math.max(t.ty * TILE, Math.min(u.y, (t.ty + t.h) * TILE)) };
  const dx = near.x - u.x, dy = near.y - u.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
  const reach = deep ? u.r + w.range * TILE + SPIKE : l;
  let x1 = u.x + (dx / l) * reach, y1 = u.y + (dy / l) * reach;
  const wall = wallOnSegment(sim, u.owner, u.x, u.y, x1, y1);
  if (wall) { x1 = wall.x; y1 = wall.y; hitWall(sim, wall, damage, u.id); }
  const victims: Entity[] = [];
  if (!deep) { if (!wall) victims.push(t); } else {
    const length = Math.sqrt((x1 - u.x) ** 2 + (y1 - u.y) ** 2), steps = Math.max(1, Math.ceil(length / 6));
    const struck = (e: Entity): boolean => {
      if (!sim.foes(e.owner, u.owner) || e.dead || sim.edgeDistance(u.x, u.y, e) > length + SPIKE) return false;
      for (let i = 0; i <= steps; i++) if (sim.edgeDistance(u.x + ((x1 - u.x) * i) / steps, u.y + ((y1 - u.y) * i) / steps, e) <= SPIKE) return true;
      return false;
    };
    for (const e of sim.units.values()) if (struck(e)) victims.push(e);
    for (const b of sim.buildings.values()) if (struck(b)) victims.push(b);
  }
  sim.events.push({ e: 'spike', owner: u.owner, id: u.id, x0: u.x, y0: u.y, x1, y1, hits: victims.map((e) => e.id), deep });
  for (const e of victims) applyDamage(sim, e, damage, w.type, u.id, u.owner);
}

export function addHeat(sim: Sim, u: Unit, amount: number): void {
  // An implicit step is stable at any size.
  if (solverRuns(sim, u.owner)) return;
  u.heat = Math.min(CFL.max, u.heat + amount);
  if (u.heat >= CFL.max && u.stun === 0) {
    u.stun = secs(CFL.overheatStun);
    sim.events.push({ e: 'overheat', id: u.id, x: u.x, y: u.y });
  }
}

/** Overheating and cooling. A ceasefire cools at once, a mere pause in firing only after a delay. Returns true while the unit is paralysed. */
export function stepHeat(sim: Sim, u: Unit): boolean {
  if (u.stun > 0) {
    u.stun--;
    if (u.stun === 0) u.heat = CFL.afterStun;
    return true;
  }
  if (u.heat > 0 && (u.holdFire || sim.tick - u.lastShot > secs(CFL.coolDelay))) u.heat = Math.max(0, u.heat - CFL.coolRate * DT);
  return false;
}

// ---- projectiles -------------------------------------------------------------------------------

function weaponFor(kind: Projectile['kind']): WeaponDef {
  if (kind === 'bullet') return UNITS.upwind.weapon;
  return kind === 'shell' ? UNITS.mesh.weapon : UNITS.mesh.siege!.weapon;
}

export function stepProjectiles(sim: Sim): void {
  const keep: Projectile[] = [];
  for (const p of sim.projectiles) {
    p.px = p.x;
    p.py = p.y;
    p.age++;
    const w = weaponFor(p.kind);
    if (p.kind !== 'arty') {
      // Direct fire follows its target; artillery lands where the target stood, so it can be dodged.
      const t = sim.entity(p.target);
      if (t) { p.tx = t.x; p.ty = t.y; }
    }
    const left = p.life - p.age;
    if (left <= 0) { p.x = p.tx; p.y = p.ty; } else {
      p.x += (p.tx - p.x) / (left + 1);
      p.y += (p.ty - p.y) / (left + 1);
    }
    const wall = wallOnSegment(sim, p.owner, p.px, p.py, p.x, p.y);
    if (wall) {
      hitWall(sim, wall, w.damage, p.source);
      continue;
    }
    if (left > 0) { keep.push(p); continue; }
    if (p.kind === 'arty') splash(sim, p, w);
    else {
      const t = sim.entity(p.target);
      if (t && !astray(sim, t, p.source)) applyDamage(sim, t, w.damage, w.type, p.source, p.owner);
    }
  }
  sim.projectiles = keep;
}

function splash(sim: Sim, p: Projectile, w: WeaponDef): void {
  const rings = w.splash!;
  const outer = rings[rings.length - 1].radius * TILE;
  const victims: Entity[] = [];
  for (const u of sim.units.values()) if (sim.foes(u.owner, p.owner) && !u.dead) victims.push(u);
  for (const b of sim.buildings.values()) if (sim.foes(b.owner, p.owner) && !b.dead) victims.push(b);
  const hits: number[] = [];
  for (const v of victims) {
    const d = Math.max(0, sim.edgeDistance(p.x, p.y, v));
    if (d > outer) continue;
    const ring = rings.find((r) => d <= r.radius * TILE)!;
    hits.push(v.id);
    // Units that all think alike stand in each other's way.
    const crowded = v.kind === 'unit' && assimilating(sim, v.owner) ? ENKF.splash : 1;
    const taken = (v.kind === 'unit' ? UNITS[v.type].splashTaken : undefined) ?? 1;
    applyDamage(sim, v, w.damage * ring.share * crowded * taken, w.type, p.source, p.owner, undefined, true);
  }
  sim.events.push({ e: 'splash', x: p.x, y: p.y, hits });
}

// ---- target choice -----------------------------------------------------------------------------

/** Closest visible enemy within a radius; soldiers before workers before buildings. */
export function acquire(sim: Sim, u: Unit, radius: number): Entity | undefined {
  if (sim.truce) return undefined;
  let best: Entity | undefined;
  let bestClass = 9, bestD = Infinity;
  const consider = (e: Entity, cls: number, d: number): void => {
    if (cls > bestClass || (cls === bestClass && (d > bestD || (d === bestD && e.id > best!.id)))) return;
    best = e; bestClass = cls; bestD = d;
  };
  sim.hash.forEachNear(u.x, u.y, radius + u.r + 16, (o) => {
    if (!sim.foes(o.owner, u.owner) || o.dead || !sim.canSee(u.owner, o)) return;
    const d = sim.gap(u, o);
    if (d <= radius) consider(o, UNITS[o.type].role === 'worker' ? 1 : 0, d);
  });
  if (!best) {
    for (const b of sim.buildings.values()) {
      if (!sim.foes(b.owner, u.owner) || b.dead) continue;
      const d = sim.gap(u, b);
      if (d <= radius && sim.canSee(u.owner, b)) consider(b, BUILDINGS[b.type].role === 'barracks' ? 2 : 3, d);
    }
  }
  return best;
}
