import { BRANCHES, type BranchId } from '../../data/branches';
import type { FactionId, UnitType } from '../../data';

/**
 * What a second stage adds to the unit it changes and to the hall, baked from the models by scripts/stage2/kits.js.
 * All names are written out once, so that nothing is put together while a picture is drawn.
 */
const TURNS = 32;
const turns = (name: string): string[] => Array.from({ length: TURNS }, (_, i) => `${name}/${i}`);

interface UnitKit { type: UnitType; /** In place of the upper part, and not on top of it. */ instead: boolean; /** Turns with the hull and not with the gun: the plates of finite differences stand where the armour counts. */ hull: boolean; /** How high it stands, px: the bar hangs above that. */ top: number; /** By pose, then by heading. */ frames: string[][] }
const unitKit = (id: BranchId, poses: number, top: number, instead = false): UnitKit => {
  const type = BRANCHES[id].morph.unit, name = `${type}+${id}`;
  return { type, instead, hull: id === 'fdm', top, frames: poses > 1 ? Array.from({ length: poses }, (_, i) => turns(`${name}/${i}`)) : [turns(name)] };
};
export const UNIT_KITS: Readonly<Record<BranchId, UnitKit>> = {
  lagging: unitKit('lagging', 1, 60), metamaterial: unitKit('metamaterial', 1, 64), fdm: unitKit('fdm', 1, 53), meshless: unitKit('meshless', 2, 40, true),
  attention: unitKit('attention', 1, 66), pinn: unitKit('pinn', 2, 64), kriging: unitKit('kriging', 2, 62), ensemble: unitKit('ensemble', 1, 42),
};

/** What the second stage of a side has made of this kind of unit, once it stands. */
export const kitOf = (stage: { ready: boolean; branch: BranchId | null } | undefined, type: UnitType): UnitKit | null => {
  const made = stage?.ready && stage.branch ? UNIT_KITS[stage.branch] : null;
  return made?.type === type ? made : null;
};

/** A piece on or round a hall. `y` to the south and `z` up, px; `back`: it stands behind the hall. `beat` shifts its light against the others, 0-1. */
export interface Piece { key: string; turn?: string[]; x: number; y: number; z: number; back: boolean; beat: number; bob: number }
const still = (key: string, beat = 0, bob = 0): Piece => ({ key, x: 0, y: 0, z: 0, back: false, beat, bob });
/** x, y to the north, height, size: the same list as FIELD in scripts/stage2/kit-numerics.js. */
const FIELD = [[-78, 44, 44, 1], [-30, 62, 74, 2], [34, 60, 62, 0], [80, 38, 70, 2], [-88, -4, 62, 0], [88, -8, 40, 1], [-66, -50, 40, 2], [-6, -62, 30, 1], [60, -52, 48, 2], [2, 10, 104, 1]] as const;
const DISHES = [[-74, 40, 54], [74, 40, 54], [-74, -48, 40], [74, -48, 40]] as const;
export const HALL_KITS: Readonly<Record<BranchId, readonly Piece[]>> = {
  // The second ring answers a third of a beat after the first.
  lagging: [still('axiom+lagging/0', 0, 1.6), still('axiom+lagging/1', 0.33, 1.6)],
  metamaterial: [still('axiom+metamaterial')],
  fdm: [still('command+fdm')],
  meshless: FIELD.map(([x, y, z, i], n) => ({ key: `node/${i}`, x, y: -y, z, back: y > 20 && z < 100, beat: (n * 0.37) % 1, bob: 5 })),
  attention: [still('datalake+attention'), ...[0, 1, 2].map((i) => still(`datalake+attention/head/${i}`, i / 3))],
  pinn: [still('datalake+pinn')],
  kriging: [still('prior+kriging'), ...DISHES.map(([x, y, z], i) => ({ key: '', turn: Array.from({ length: 16 }, (_, k) => `dish/${k}`), x, y: -y, z, back: y > 0, beat: i / 4, bob: 0 }))],
  ensemble: [0, 1, 2].map((i) => still(`prior+ensemble/${i}`, i / 3, 3)),
};
/** How fast the light of each branch swells, and how deep. Finite differences switch, the others breathe. */
export const PULSE: Readonly<Record<BranchId, readonly [speed: number, depth: number]>> = {
  lagging: [0.34, 0.5], metamaterial: [0.2, 0.25], fdm: [0.9, 0.2], meshless: [0.4, 0.3], attention: [0.45, 0.6], pinn: [0.16, 0.12], kriging: [0.3, 0.2], ensemble: [0.55, 0.4],
};
/** The sets of pictures a match with second stages needs on top. */
export const kitSets = (factions: Iterable<FactionId>): string[] => Array.from(new Set(factions), (f) => `kit-${f}`);
