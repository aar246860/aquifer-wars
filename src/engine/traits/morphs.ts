import { UNITS, type WeaponDef } from '../../data';
import type { MorphSpec } from '../../data/branches';
import { DT, TILE, secs } from '../constants';
import { wrapAngle } from '../movement';
import { atan2 } from '../exact';
import type { Unit } from '../types';
import type { Extra, Trait } from './hooks';
import type { Traits } from './index';

type Numbers = MorphSpec['with'];

/** From one stance to the other, at most once in a second. False when it was too soon. */
function turn(t: Traits, u: Unit, x: Extra): boolean {
  if (t.sim.tick - x.turnedAt < secs(1)) return false;
  x.alt = !x.alt;
  x.turnedAt = t.sim.tick;
  t.sim.events.push({ e: 'mode', id: u.id, x: u.x, y: u.y, mode: u.mode });
  return true;
}

/** What makes the kind of unit different from before, apart from its weapon and its body. */
const MORPHS: Record<MorphSpec['trait'], (unit: MorphSpec['unit'], n: Numbers) => Trait> = {
  /** Gathers while it stands still, and fires once it is full. Somebody close who hits it scatters all of it. In its other stance it does not wait. */
  ChargedCannon: (unit, n) => ({
    toggle(t, u, x) { if (u.type === unit) turn(t, u, x); return u.type === unit; },
    tick(t, p) {
      for (const u of t.sim.units.values()) {
        if (u.owner !== p || u.type !== unit || u.dead) continue;
        const x = t.of(u);
        x.charge = x.alt || u.moving || u.air > 0 || u.push ? 0 : Math.min(secs(n.seconds), x.charge + 1);
        x.waits = !x.alt && x.charge < secs(n.seconds);
      }
    },
    fires(t, u, x) {
      if (u.type !== unit) return 1;
      x.shot = 1 + n.gain * (x.charge / secs(n.seconds));
      if (x.shot > 2) t.trails.add('charge', u.owner, t.sim.tick, u.x, u.y, u.x, u.y);
      x.charge = 0;
      return 1;
    },
    strike(t, _p, from, _to, damage, area) { return from?.type === unit && !area ? damage * t.of(from).shot : damage; },
    felt(_t, to, x, from) { if (to.type === unit && from && (from.x - to.x) ** 2 + (from.y - to.y) ** 2 <= (n.breaks * TILE) ** 2) x.charge = 0; },
  }),

  PrismModes: (unit, n) => ({
    betrayed: n.found,
    toggle(t, u, x) {
      if (u.type !== unit) return false;
      if (!x.hidden && t.sim.tick - u.lastCombat < secs(n.calm)) { t.sim.notice(u.owner, 'busy'); return true; }
      if (!x.hidden && u.energy < n.least) { t.sim.notice(u.owner, 'noEnergy'); return true; }
      if (!turn(t, u, x)) return true;
      x.hidden = x.alt;
      x.stack = 0;
      x.found = false;
      if (x.hidden) u.target = 0;
      return true;
    },
    // The cloak lives on what the walls are made of.
    tick(t, p) {
      for (const u of t.sim.units.values()) {
        if (u.owner !== p || u.type !== unit || u.dead || !t.of(u).hidden) continue;
        u.energy = Math.max(0, u.energy - n.drain * DT);
        if (u.energy === 0) t.unveil(u);
      }
    },
    pace: (_t, u, x) => (u.type === unit && x.hidden ? n.pace : 1),
    strike(t, _p, from, to, damage, area) {
      if (from?.type !== unit || area) return damage;
      const x = t.of(from);
      x.stack = x.stackOn === to.id ? Math.min(n.stacks, x.stack + 1) : 0;
      x.stackOn = to.id;
      return damage * (1 + n.gain * x.stack);
    },
    struck(t, to, _from, damage, area) { return to.kind === 'unit' && to.type === unit && area && t.of(to).hidden ? damage * n.area : damage; },
  }),

  FrontalArmour: (unit, n) => ({
    turnRate: (u) => (u.type === unit ? n.turn : 1),
    struck(_t, to, from, damage) {
      if (to.kind !== 'unit' || to.type !== unit || !from) return damage;
      const off = Math.abs(wrapAngle(atan2(from.y - to.y, from.x - to.x) - to.facing));
      return damage * (off <= n.half ? n.front : off >= Math.PI - n.half ? n.rear : 1);
    },
  }),

  MeshlessSkirmisher: (unit, n) => ({
    pace: (_t, u) => (u.type === unit ? n.pace : 1),
    struck(_t, to, _from, damage, area) { return area && to.kind === 'unit' && to.type === unit ? damage * n.area : damage; },
  }),

  /** All of it is in the two weapons. */
  MultiHeadSniper: (unit) => ({ toggle(t, u, x) { if (u.type === unit) turn(t, u, x); return u.type === unit; } }),

  ConservingGuard: (unit, n) => ({
    toggle(t, u, x) { if (u.type === unit && turn(t, u, x)) x.waits = x.alt; return u.type === unit; },
    refresh(t, p) {
      for (const u of t.sim.units.values()) if (u.owner === p) t.of(u).guard = 0;
      for (const g of t.sim.units.values()) {
        if (g.owner !== p || g.type !== unit || g.dead) continue;
        t.sim.hash.forEachNear(g.x, g.y, n.reach * TILE, (o) => {
          if (o.owner !== p || o.type === unit) return;
          // A raised shield comes before one that also fires.
          const x = t.of(o), had = x.guard ? t.sim.units.get(x.guard) : undefined;
          if (!had || (t.of(g).alt && !t.of(had).alt)) x.guard = g.id;
        });
      }
    },
    struck(t, to, _from, damage) {
      if (to.kind !== 'unit') return damage;
      const { guard } = t.of(to), g = guard ? t.sim.units.get(guard) : undefined;
      const share = g && t.of(g).alt ? n.raised : n.share;
      if (!t.carry(g, damage * share * n.passed * t.worth(to))) return damage;
      t.trails.add('ward', to.owner, t.sim.tick, to.x, to.y, g!.x, g!.y);
      return damage * (1 - share);
    },
  }),

  ConditionalAmbush: (unit, n) => ({
    haste: (u) => (u.type === unit ? 0.5 : 1),
    fires(t, u, x) {
      if (u.type === unit) x.shot = t.sim.tick - u.lastShot >= secs(n.rest) ? n.first : n.heavy;
      return 1;
    },
    strike(t, p, from, to, damage) {
      if (from?.type !== unit || to.kind !== 'unit' || !(t.of(to).zones & (p === 0 ? 1 : 2))) return damage;
      return Math.min(Math.max(damage, n.top), damage * t.of(from).shot);
    },
  }),

  EnsembleSwarm: (unit, n) => ({
    /** Pays with its body for one more of itself. */
    toggle(t, u, x) {
      if (u.type !== unit) return false;
      if (x.phantom || t.sim.tick - x.turnedAt < secs(n.wait) || !t.split(u)) return true;
      x.turnedAt = t.sim.tick;
      u.hp *= 1 - n.paid;
      return true;
    },
    brood: (type) => (type === unit ? n.more : 0),
    strike: (_t, _p, from, _to, damage) => (from?.type === unit ? damage * n.fire : damage),
    deflects(t, u, _x, from) {
      if (u.type !== unit || !from || t.rng.next() >= n.dodge) return false;
      return true;
    },
  }),
};

/** Body and weapon are the same for all of them; the rest is the trait. */
export function morphTrait(m: MorphSpec): Trait {
  const own = UNITS[m.unit].weapon, weapon: WeaponDef | null = m.weapon ? { ...own, ...m.weapon } : null, second = m.stance?.weapon ? { ...own, ...m.weapon, ...m.stance.weapon } : weapon, extra = MORPHS[m.trait](m.unit, m.with);
  return {
    ...extra,
    weapon: (t, u) => (u.type === m.unit && u.mode !== 'siege' ? (t.second(u) ? second : weapon) : null),
    born(_t, u) {
      if (u.type !== m.unit || m.hp === 1) return;
      const share = u.hp / u.maxHp;
      u.maxHp = Math.round(u.maxHp * m.hp);
      u.hp = u.maxHp * share;
    },
  };
}
