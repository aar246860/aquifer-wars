import { BUILDINGS, CORRELATION, DETECTION, ENKF, NOISE, UNITS, VARIANCE } from '../data';
import { TILE, secs } from './constants';
import type { Sim } from './sim';
import type { Entity, PlayerId, Unit } from './types';

const isStochastic = (u: Unit): boolean => UNITS[u.type].faction === 'stochastics';
const WIDEST_DETECTOR = Math.max(...Object.values(UNITS).map((d) => (d.detect ?? 0) * TILE + d.radius));

/** Is the ensemble of this player collapsed onto the posterior right now? */
export const assimilating = (sim: Sim, p: PlayerId): boolean => sim.ultimates.some((f) => f.k === 'enkf' && f.owner === p);

/** Stands in a correlation field of its own side. */
export const correlated = (sim: Sim, u: Unit): boolean => isStochastic(u) && sim.inFieldAt(u.owner, u.x, u.y);

/** What field, assimilation and the reset after it make of a unit's speed. */
export function swiftness(sim: Sim, u: Unit): number {
  if (!isStochastic(u)) return 1;
  return (correlated(sim, u) ? CORRELATION.speed : 1) * (assimilating(sim, u.owner) ? ENKF.speed : 1) * (sim.tick < u.resetUntil ? ENKF.resetSpeed : 1);
}

/** Factor on the damage of one attack. Draws a number only when the attack really varies. */
export function attackFactor(sim: Sim, u: Unit): number {
  if (!isStochastic(u)) return 1;
  if (assimilating(sim, u.owner)) return ENKF.damage;
  return UNITS[u.type].variance ? sim.rng.range(VARIANCE.min, VARIANCE.max) : 1;
}

/** Whether a ranged shot at a single target goes astray in the field. */
export function dodges(sim: Sim, t: Entity): boolean {
  if (t.kind !== 'unit' || t.dead || !correlated(sim, t) || sim.rng.next() >= CORRELATION.dodge) return false;
  sim.events.push({ e: 'miss', id: t.id, x: t.x, y: t.y });
  return true;
}

export function addNoise(sim: Sim, u: Unit, target: Entity): void {
  if (UNITS[u.type].noise && target.kind === 'unit' && !target.dead) target.noisyUntil = sim.tick + secs(NOISE.duration);
}

/** Works out once per tick which burrowed units their enemy has found. */
export function stepDetection(sim: Sim): void {
  for (const u of sim.units.values()) u.exposed = u.mode === 'burrowed' && detected(sim, u);
}

function detected(sim: Sim, u: Unit): boolean {
  let found = false;
  sim.hash.forEachNear(u.x, u.y, WIDEST_DETECTOR + u.r, (o) => {
    const reach = UNITS[o.type].detect;
    if (reach && sim.foes(o.owner, u.owner) && !o.dead && sim.gap(u, o) <= reach * TILE) found = true;
  });
  if (found) return true;
  for (const b of sim.buildings.values()) {
    if (!sim.foes(b.owner, u.owner) || !b.done || b.dead) continue;
    if (sim.gap(u, b) <= DETECTION[BUILDINGS[b.type].role === 'hall' ? 'hall' : 'building'] * TILE) return true;
  }
  return false;
}

/**
 * Tiles where kriging puts an enemy unit: beyond the sight of a sensing unit by up to `kriging` tiles and out of
 * everybody's view. A hint for the eye only: it names no type, and nothing can be aimed at it.
 */
export function hotspots(sim: Sim, p: PlayerId): { tx: number; ty: number }[] {
  const spots = new Map<string, { tx: number; ty: number }>();
  const sensors = [...sim.units.values()].filter((u) => u.owner === p && UNITS[u.type].kriging);
  if (sensors.length === 0) return [];
  for (const e of sim.units.values()) {
    if (!sim.foes(e.owner, p) || sim.fog[p].visibleAt(e.x, e.y)) continue;
    if (!sensors.some((s) => { const d = UNITS[s.type]; return (s.x - e.x) ** 2 + (s.y - e.y) ** 2 <= ((d.sight + d.kriging!) * TILE) ** 2; })) continue;
    const tx = Math.floor(e.x / TILE), ty = Math.floor(e.y / TILE);
    spots.set(`${tx},${ty}`, { tx, ty });
  }
  return [...spots.values()];
}
