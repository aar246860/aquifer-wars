import { BUILDINGS, UNITS } from '../../data';
import type { PowerKind } from '../../data/branches';
import { applyDamage } from '../combat';
import { TILE, secs } from '../constants';
import { cos, sin } from '../exact';
import { clearRoute } from '../movement';
import { rooted, type Entity, type Unit } from '../types';
import type { Active, Power } from './hooks';
import type { Traits } from './index';

const numbers = (t: Traits, a: Active): Readonly<Record<string, number>> => t.spec(a).with;
const foes = (t: Traits, a: Active, visit: (u: Unit) => void): void => { for (const u of t.sim.units.values()) if (t.sim.foes(u.owner, a.owner) && !u.dead && t.inside(a, u.x, u.y)) visit(u); };
const friends = (t: Traits, a: Active, visit: (u: Unit) => void): void => { for (const u of t.sim.units.values()) if (u.owner === a.owner && !u.dead && t.inside(a, u.x, u.y)) visit(u); };
const thin = (e: Entity): number => (e.kind === 'unit' ? UNITS[e.type].splashTaken ?? 1 : 1);

export const POWERS: Record<PowerKind, Power> = {
  /** What the own units there have taken in the last seconds goes back, in equal parts. */
  inversion: {
    begin(t, a) {
      const n = numbers(t, a);
      let sum = 0, count = 0;
      friends(t, a, (u) => { const x = t.of(u); sum += t.remembered(x); x.owed = 0; });
      foes(t, a, () => { count++; });
      if (count === 0) return;
      const each = Math.min(n.each, (sum * n.share) / count);
      foes(t, a, (u) => { t.trails.add('recoil', a.owner, t.sim.tick, a.x, a.y, u.x, u.y); applyDamage(t.sim, u, each, 'normal', 0, a.owner, undefined, true); });
    },
  },

  refraction: {
    pace: (t, a, u) => (t.sim.foes(u.owner, a.owner) && t.inside(a, u.x, u.y) ? numbers(t, a).pace : 1),
    deflects(t, a, u, from) {
      if (u.owner !== a.owner || !t.inside(a, u.x, u.y) || (from && t.inside(a, from.x, from.y)) || t.rng.next() >= numbers(t, a).deflect) return false;
      if (from) t.trails.add('deflect', a.owner, t.sim.tick, from.x, from.y, u.x, u.y);
      return true;
    },
    bend(t, a, p, at) {
      if (p === a.owner || !t.inside(a, at.x, at.y)) return;
      const dx = at.x - a.x, dy = at.y - a.y, l = Math.sqrt(dx * dx + dy * dy), r = (t.spec(a).radius + 0.5) * TILE;
      // Straight at the middle: out on the side of whoever aimed.
      if (l < 1) { at.x = a.x + (p === 0 || p === 3 ? -r : r); return; }
      at.x = a.x + (dx / l) * r; at.y = a.y + (dy / l) * r;
    },
  },

  /** Shells on the nodes of a grid. The closer to the own buildings, the finer the grid. */
  gridfire: {
    begin(t, a) {
      const n = numbers(t, a);
      let near = Infinity;
      for (const b of t.sim.buildings.values()) if (b.owner === a.owner && b.done && !b.dead) near = Math.min(near, Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2) / TILE);
      a.todo = near <= n.near ? 21 : near <= n.middle ? 13 : 9;
    },
    tick(t, a) {
      const n = numbers(t, a), { sim } = t, due = Math.ceil((a.todo * (sim.tick - a.from + 1)) / Math.max(1, a.until - a.from));
      while (a.done < Math.min(due, a.todo)) {
        const at = gridPoint(a.done, a.todo), x = a.x + at[0] * TILE, y = a.y + at[1] * TILE;
        a.done++;
        t.trails.add('shell', a.owner, sim.tick, x, y, x, y);
        for (const u of sim.units.values()) if (sim.foes(u.owner, a.owner) && !u.dead && sim.edgeDistance(x, y, u) <= n.burst * TILE) applyDamage(sim, u, n.damage * thin(u), 'normal', 0, a.owner, undefined, true);
        for (const b of sim.buildings.values()) if (sim.foes(b.owner, a.owner) && !b.dead && sim.edgeDistance(x, y, b) <= n.burst * TILE * 0.5) applyDamage(sim, b, n.damage, 'normal', 0, a.owner, undefined, true);
      }
    },
  },

  /** Taken apart here, put together again further back. */
  reassembly: {
    begin(t, a) {
      const n = numbers(t, a), hall = t.hall(a.owner);
      friends(t, a, (u) => {
        if (UNITS[u.type].role === 'worker' || u.hp >= u.maxHp * n.below || u.modeTimer > 0) return;
        t.of(u).apart = a.until;
        u.push = null; u.air = 0; u.stun = 0; u.mark = null;
        u.target = 0;
        if (rooted(u) || !hall) return;
        const dx = hall.x - u.x, dy = hall.y - u.y, l = Math.sqrt(dx * dx + dy * dy) || 1, back = Math.min(l, n.back * TILE), x = u.x + (dx / l) * back, y = u.y + (dy / l) * back;
        const free = t.sim.nav.isBlockedAt(x, y) ? t.sim.nav.nearestFree(Math.floor(x / TILE), Math.floor(y / TILE)) : null;
        t.trails.add('split', a.owner, t.sim.tick, u.x, u.y, x, y);
        u.x = free ? (free.tx + 0.5) * TILE : x;
        u.y = free ? (free.ty + 0.5) * TILE : y;
        u.anchorX = u.x; u.anchorY = u.y;
        clearRoute(u);
      });
    },
    end(t, a) { for (const u of t.sim.units.values()) if (u.owner === a.owner && !u.dead && t.of(u).apart === a.until) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * numbers(t, a).heal); },
  },

  /** Everybody looks at one of them. */
  focus: {
    aims(t, p, x, y) {
      const { sim } = t;
      let found = 0, best = t.branch(p)!.power.radius * TILE;
      for (const e of [...sim.units.values(), ...sim.buildings.values()]) {
        if (!sim.foes(e.owner, p) || e.dead || !sim.canSee(p, e)) continue;
        const d = sim.edgeDistance(x, y, e);
        if (d < best) { best = d; found = e.id; }
      }
      return found;
    },
    begin(t, a) {
      const e = t.sim.entity(a.target);
      if (!e) return;
      for (const u of t.sim.units.values()) {
        if (u.owner !== a.owner || u.dead || UNITS[u.type].role === 'worker' || rooted(u) || u.runaway > 0 || (u.x - e.x) ** 2 + (u.y - e.y) ** 2 > (numbers(t, a).call * TILE) ** 2) continue;
        // Whatever it was about to do comes after.
        u.orders = [{ t: 'attack', target: e.id }, ...u.orders.filter((o) => o.t !== 'attack')];
        u.target = 0;
        clearRoute(u);
      }
    },
    tick(t, a) { const e = t.sim.entity(a.target); if (e) { a.x = e.x; a.y = e.y; } else a.until = t.sim.tick + 1; },
    strike: (t, a, _p, to, damage) => (to.id === a.target ? damage * (to.kind === 'unit' ? numbers(t, a).unit : numbers(t, a).building) : damage),
  },

  converge: {
    begin(t, a) {
      friends(t, a, (u) => {
        const x = t.of(u);
        x.owed = 0; x.lagUntil = 0;
        u.noisyUntil = 0; u.resetUntil = 0; u.ood = 0; u.runaway = 0; u.heat = 0; u.stun = 0; u.mark = null;
        u.hp += (u.maxHp - u.hp) * numbers(t, a).heal;
      });
      // A realisation that does not satisfy the equations does not exist.
      foes(t, a, (u) => { if (t.of(u).phantom) t.vanish(u); });
    },
    struck: (t, a, to, damage) => (t.inside(a, to.x, to.y) ? damage * numbers(t, a).taken : damage),
  },

  blockade: {
    begin(t, a) {
      const n = numbers(t, a);
      let nodes = 0;
      for (const b of t.sim.buildings.values()) if (b.owner === a.owner && b.done && BUILDINGS[b.type].role === 'supply' && (b.x - a.x) ** 2 + (b.y - a.y) ** 2 <= (n.reach * TILE) ** 2) nodes++;
      a.until += secs(Math.min(n.most, nodes) * n.perNode);
    },
    pace: (t, a, u) => (t.sim.foes(u.owner, a.owner) && t.inside(a, u.x, u.y) ? numbers(t, a).pace : 1),
    idles: (t, a, u) => t.sim.foes(u.owner, a.owner) && u.orders[0]?.t === 'gather' && t.inside(a, u.x, u.y),
    halts: (t, a, b) => t.sim.foes(b.owner, a.owner) && t.inside(a, b.x, b.y),
    reveals: (t, a, u) => t.sim.foes(u.owner, a.owner) && t.inside(a, u.x, u.y),
  },

  storm: {
    splits: (t, a, u) => (u.owner === a.owner && t.inside(a, u.x, u.y) ? (numbers(t, a) as { chance: number; more: number }) : null),
    deflects: (t, a, u) => u.owner === a.owner && t.inside(a, u.x, u.y) && t.rng.next() < numbers(t, a).miss,
    bend(t, a, p, at) {
      if (p === a.owner || !t.inside(a, at.x, at.y)) return;
      const turn = t.rng.range(0, Math.PI * 2), far = t.rng.range(0.4, 1) * numbers(t, a).shift * TILE;
      at.x += cos(turn) * far; at.y += sin(turn) * far;
    },
  },
};

/** Node `i` of a square grid with `count` nodes in the circle, from the outside in. */
const GRIDS = new Map<number, (readonly [number, number])[]>();
export function gridPoint(i: number, count: number): readonly [number, number] {
  let g = GRIDS.get(count);
  if (!g) {
    const step = count >= 21 ? 1.35 : count >= 13 ? 1.7 : 2.2, all: [number, number][] = [];
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) all.push([x, y]);
    const far = (p: readonly [number, number]): number => p[0] ** 2 + p[1] ** 2;
    g = all.map((p, k) => ({ p, k })).sort((a, b) => far(a.p) - far(b.p) || a.k - b.k).slice(0, count).reverse().map(({ p }) => [p[0] * step, p[1] * step] as const);
    GRIDS.set(count, g);
  }
  return g[i];
}
