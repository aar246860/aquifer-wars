import { BUILDINGS, OOD, UNITS } from '../../data';
import type { RuleSpec } from '../../data/branches';
import { TILE, Terrain, secs } from '../constants';
import type { Building, Entity, PlayerId, Unit } from '../types';
import { PARTNERS, type Extra, type Trait } from './hooks';
import type { Traits } from './index';

type Spec<K extends RuleSpec['trait']> = Extract<RuleSpec, { trait: K }>;
const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);
const soldier = (u: Unit): boolean => UNITS[u.type].role !== 'worker';
/** What is left of a factor once only `keep` of its loss counts. */
export const eased = (factor: number, keep: number): number => 1 - (1 - factor) * keep;

/** Do two buildings lie in one line of the grid, with at most `gap` tiles between them? */
export function aligned(a: { tx: number; ty: number; w: number; h: number }, b: { tx: number; ty: number; w: number; h: number }, gap: number): boolean {
  const beside = Math.max(b.tx - (a.tx + a.w), a.tx - (b.tx + b.w)), below = Math.max(b.ty - (a.ty + a.h), a.ty - (b.ty + b.h));
  return (beside >= 0 && beside <= gap && (a.ty === b.ty || a.ty + a.h === b.ty + b.h)) || (below >= 0 && below <= gap && (a.tx === b.tx || a.tx + a.w === b.tx + b.w));
}

/** One factory for every rule. It closes over the numbers of the declaration and knows nothing of the branch. */
const RULES: { [K in RuleSpec['trait']]: (s: Spec<K>) => Trait } = {
  PhaseLagDamageBuffer: (s) => ({
    struck(t, to, _from, damage) {
      if (to.kind !== 'unit' || damage <= s.over) return damage;
      const x = t.of(to), held = damage * s.held;
      x.owed += held * s.settled * t.worth(to);
      x.owedUntil = t.sim.tick + secs(s.seconds);
      return damage - held;
    },
    dealt(t, from, to) {
      if (to.kind !== 'unit') return;
      const x = t.of(to), { tick } = t.sim;
      // A phantom lives by staying in step.
      if (x.phantom) { t.vanish(to); return; }
      if (x.lagUntil <= tick) t.trails.add('lag', from.owner, tick, to.x, to.y, to.x, to.y);
      x.lagUntil = tick + secs(s.lag);
      x.lagRate = s.rate;
    },
  }),

  HydraulicCloakDeflect: (s) => ({
    masks: s.masks,
    refresh(t, p) {
      for (const u of t.sim.units.values()) if (u.owner === p) t.of(u).cloaked = soldier(u) && t.sim.inFieldAt(p, u.x, u.y);
      for (const m of t.sim.units.values()) {
        // Whoever hides itself has nothing left for the others.
        if (m.owner !== p || m.type !== s.by || m.dead || t.of(m).hidden) continue;
        t.sim.hash.forEachNear(m.x, m.y, s.escort * TILE, (o) => { if (o.owner === p && soldier(o)) t.of(o).cloaked = true; });
      }
    },
    deflects(t, u, x, from) {
      if (!x.cloaked || !from) return false;
      const far = Math.sqrt((from.x - u.x) ** 2 + (from.y - u.y) ** 2) / TILE;
      if (t.rng.next() >= Math.min(s.most, far * s.perTile)) return false;
      t.trails.add('deflect', u.owner, t.sim.tick, from.x, from.y, u.x, u.y);
      return true;
    },
  }),

  OrthogonalGridCFLBonus: (s) => {
    let seen = -1;
    const own: Building[] = [];
    const linked = (t: Traits, b: Building): number => Math.min(s.most, t.links.get(b.id) ?? 0);
    return {
      refresh(t, p) {
        const { sim } = t, version = sim.nav.version * 4096 + sim.buildings.size;
        if (version !== seen || sim.tick % secs(1) === 0) {
          seen = version;
          own.length = 0;
          for (const b of sim.buildings.values()) if (b.owner === p && b.done && !b.dead) own.push(b);
          for (const id of t.links.keys()) if (sim.buildings.get(id)?.owner !== other(p)) t.links.delete(id);
          for (const a of own) { let n = 0; for (const b of own) if (b !== a && aligned(a, b, s.gap)) n++; if (n > 0) t.links.set(a.id, n); }
        }
        for (const u of sim.units.values()) {
          if (u.owner !== p || u.dead) continue;
          const x = t.of(u), ground = sim.nav.terrainAt(u.x, u.y);
          x.covered = false;
          // An uneven ground has no regular grid.
          if (ground === Terrain.CLAY || ground === Terrain.FAULT) continue;
          for (const b of sim.buildings.values()) if (b.owner === p && linked(t, b) > 0 && (b.x - u.x) ** 2 + (b.y - u.y) ** 2 <= (s.cover * TILE) ** 2) { x.covered = true; break; }
        }
        for (const m of sim.units.values()) {
          if (m.owner !== p || m.type !== s.by || m.dead) continue;
          sim.hash.forEachNear(m.x, m.y, s.patch * TILE, (o) => {
            const ground = sim.nav.terrainAt(o.x, o.y);
            // It carries the grid for the others and stands before it, not on it.
            if (o !== m && o.owner === p && ground !== Terrain.CLAY && ground !== Terrain.FAULT) t.of(o).covered = true;
          });
        }
      },
      struck(t, to, _from, damage) { return damage * (to.kind === 'building' ? s.armour[linked(t, to)] : t.of(to).covered ? s.shelter : 1); },
      output(t, b) { return t.sim.tick % s.output === 0 ? linked(t, b) : 0; },
    };
  },

  IgnoreSubsidencePenalty: (s) => ({ price: s.price, footloose: () => true }),

  KernelSupportShare: (s) => {
    // One look for all of them, so that none has to be made for every unit.
    let me: Unit, x: Extra, n = 0, crowd = 0, weight = 0;
    const look = (o: Unit, d: number): void => {
      if (o === me || o.owner !== me.owner || o.dead || !soldier(o)) return;
      // Two nodes in the same place make the matrix singular.
      if (d < (s.near * TILE) ** 2) crowd++;
      else if (n < Math.min(PARTNERS, s.most)) { x.partners[n++] = o.id; weight += o.mode === 'implicit' ? s.anchor : 1; }
    };
    return {
    spacing: s.spacing,
    // Only the distance between two nodes counts, whatever lies between them.
    unbent: true,
    walls: s.walls,
    refresh(t, p) {
      for (const u of t.sim.units.values()) {
        if (u.owner !== p || u.dead) continue;
        me = u; x = t.of(u); n = crowd = weight = 0;
        x.partners.fill(0);
        if (soldier(u)) t.sim.hash.forEachNear(u.x, u.y, s.far * TILE, look);
        x.mates = Math.max(0, n - crowd);
        x.support = x.mates === 0 ? 0 : weight - crowd;
      }
    },
    strike(t, _p, from, _to, damage) { return from ? damage * (1 + s.fire * t.of(from).support) : damage; },
    struck(t, to, _from, damage) {
      if (to.kind !== 'unit') return damage;
      const x = t.of(to);
      if (x.mates === 0) return damage;
      const part = (damage * s.shared) / x.mates;
      let taken = 0;
      for (let i = 0; i < x.mates; i++) {
        const o = t.sim.units.get(x.partners[i]);
        if (!t.carry(o, part * s.passed * t.worth(to))) continue;
        taken += part;
        if (i === 0) t.trails.add('share', to.owner, t.sim.tick, to.x, to.y, o!.x, o!.y);
      }
      return damage - taken;
    },
    };
  },

  AttentionFocusStack: (s) => {
    let me: Unit, traits: Traits, n = 0, unreal = 0;
    // One of a swarm weighs less than a whole unit. A phantom is no measurement: it adds nothing, and enough of them mislead.
    const look = (o: Unit): void => {
      if (o.owner === me.owner || o.dead || !traits.sim.canSee(me.owner, o)) return;
      if (traits.of(o).phantom) unreal++; else n = Math.min(s.most, n + Math.min(1, UNITS[o.type].bandwidth));
    };
    return {
    refresh(t, p) {
      const { sim } = t;
      traits = t;
      for (const u of sim.units.values()) {
        if (u.owner !== p || u.dead || !soldier(u)) continue;
        const x = t.of(u);
        me = u; n = 0; unreal = 0;
        sim.hash.forEachNear(u.x, u.y, s.reach * TILE, look);
        const jammed = t.jammed(u, x);
        x.seen = jammed ? 0 : n;
        x.unsure = jammed || unreal >= s.phantoms || sim.tick - sim.fog[p].discovered(u.x, u.y) < secs(OOD.freshFor) || sim.wells.some((w) => w.head < s.dry && (w.x - u.x) ** 2 + (w.y - u.y) ** 2 <= (s.wells * TILE) ** 2);
      }
    },
    strike(t, _p, from, _to, damage) { return from ? damage * (1 + s.fire * t.of(from).seen) : damage; },
    fires: (_t, _u, x) => 1 + s.tempo * x.seen,
    misses: (t, u, x) => x.unsure && t.rng.next() < (t.jammed(u, x) ? s.jam : s.miss),
    drift: () => s.drift,
    };
  },

  PinnResidualImmunity: (s) => ({
    relief: (factor) => eased(factor, s.keep),
    drift: () => s.drift,
    fires: () => s.tempo,
    struck(_t, to, _from, damage) {
      if (to.kind !== 'unit') return damage;
      const d = damage * s.taken;
      return d <= s.cap ? d : s.cap + (d - s.cap) * s.beyond;
    },
  }),

  KrigingVarianceReveal: (s, nodes: Entity[] = []) => ({
    first: true,
    jams: true,
    siteFree: (type) => BUILDINGS[type].role === 'supply',
    lookout: (type) => (BUILDINGS[type].role === 'supply' ? s.sight : 0),
    refresh(t, p) {
      const bit = p === 0 ? 1 : 2, reach = (s.radius * TILE) ** 2, close = (s.own * TILE) ** 2;
      nodes.length = 0;
      for (const b of t.sim.buildings.values()) if (b.owner === p && b.done && !b.dead && BUILDINGS[b.type].role === 'supply') nodes.push(b);
      // A lurker in the ground measures too: a small zone that comes along with the army.
      for (const u of t.sim.units.values()) if (u.owner === p && !u.dead && u.mode === 'burrowed') nodes.push(u);
      for (const u of t.sim.units.values()) {
        const x = t.of(u);
        let inside = false;
        for (const b of nodes) if ((b.x - u.x) ** 2 + (b.y - u.y) ** 2 <= (b.kind === 'unit' ? close : reach)) { inside = true; break; }
        x.zones = inside ? x.zones | bit : x.zones & ~bit;
      }
    },
    strike(t, p, _from, to, damage) { return to.kind === 'unit' && t.of(to).zones & (p === 0 ? 1 : 2) ? damage * s.pierce : damage; },
    pace: (_t, u, x) => (x.zones & (u.owner === 0 ? 1 : 2) ? s.pace : 1),
  }),

  StochasticEnsembleSplit: (s) => {
    const split = (t: Traits, u: Unit): void => {
      if (!soldier(u) || u.dead || t.of(u).phantom) return;
      const now = t.splits(u);
      if (t.stages[u.owner].phantoms >= s.cap + now.more || t.rng.next() >= s.chance * now.chance) return;
      t.phantom(u, s.seconds, s.body);
    };
    return {
      phantoms: s,
      strike(t, _p, from, _to, damage) { return from && t.of(from).phantom ? damage * s.fire : damage; },
      dealt(t, from, to) {
        split(t, from);
        if (to.kind !== 'unit' || t.sim.tick >= to.noisyUntil) return;
        t.sim.hash.forEachNear(to.x, to.y, s.spread * TILE, (o) => { if (o.owner === to.owner && !o.dead) o.noisyUntil = Math.max(o.noisyUntil, to.noisyUntil); });
      },
      felt(t, to) { if (to.hp > 0) split(t, to); },
    };
  },
};

export function ruleTrait(s: RuleSpec): Trait { return (RULES[s.trait] as (spec: RuleSpec) => Trait)(s); }
