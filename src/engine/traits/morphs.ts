import { UNITS, type WeaponDef } from '../../data';
import type { MorphSpec } from '../../data/branches';
import { TILE, secs } from '../constants';
import { wrapAngle } from '../movement';
import { atan2 } from '../exact';
import type { Trait } from './hooks';

type Numbers = MorphSpec['with'];

/** What makes the kind of unit different from before, apart from its weapon and its body. */
const MORPHS: Record<MorphSpec['trait'], (unit: MorphSpec['unit'], n: Numbers) => Trait> = {
  /** Gathers while it stands still. Somebody close who hits it scatters all of it. */
  ChargedCannon: (unit, n) => ({
    tick(t, p) {
      for (const u of t.sim.units.values()) {
        if (u.owner !== p || u.type !== unit || u.dead) continue;
        const x = t.of(u);
        x.charge = u.moving || u.air > 0 || u.push ? 0 : Math.min(secs(n.seconds), x.charge + 1);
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
      if (u.type !== unit || t.sim.tick - x.turnedAt < secs(1)) return u.type === unit;
      x.hidden = !x.hidden;
      x.turnedAt = t.sim.tick;
      x.stack = 0;
      x.found = false;
      if (x.hidden) u.target = 0;
      t.sim.events.push({ e: 'mode', id: u.id, x: u.x, y: u.y, mode: u.mode });
      return true;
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

  /** All of it is in the weapon. */
  MultiHeadSniper: () => ({}),

  ConservingGuard: (unit, n) => ({
    refresh(t, p) {
      for (const u of t.sim.units.values()) if (u.owner === p) t.of(u).guard = 0;
      for (const g of t.sim.units.values()) {
        if (g.owner !== p || g.type !== unit || g.dead) continue;
        t.sim.hash.forEachNear(g.x, g.y, n.reach * TILE, (o) => { if (o.owner === p && o.type !== unit) t.of(o).guard = g.id; });
      }
    },
    struck(t, to, _from, damage) {
      if (to.kind !== 'unit') return damage;
      const { guard } = t.of(to), g = guard ? t.sim.units.get(guard) : undefined;
      if (!t.carry(g, damage * n.share * n.passed)) return damage;
      t.trails.add('ward', to.owner, t.sim.tick, to.x, to.y, g!.x, g!.y);
      return damage * (1 - n.share);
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
      return damage * t.of(from).shot;
    },
  }),

  EnsembleSwarm: (unit, n) => ({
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
  const weapon: WeaponDef | null = m.weapon ? { ...UNITS[m.unit].weapon, ...m.weapon } : null, extra = MORPHS[m.trait](m.unit, m.with);
  return {
    ...extra,
    weapon: (u) => (weapon && u.type === m.unit && u.mode !== 'siege' ? weapon : null),
    born(_t, u) {
      if (u.type !== m.unit || m.hp === 1) return;
      const share = u.hp / u.maxHp;
      u.maxHp = Math.round(u.maxHp * m.hp);
      u.hp = u.maxHp * share;
    },
  };
}
