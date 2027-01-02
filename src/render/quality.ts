/** What the picture may cost. `light` is for phones and tablets: fewer sparks and lamps, and a ground painted in the pixels that such a display can show. */
const KEY = 'aquifer_wars_metal_v1';
const kept = (): boolean => { try { return localStorage.getItem(KEY) !== 'plain'; } catch { return true; } };
export const quality = {
  light: false,
  /** Held in the hands: the metal never gets its own pictures there, whatever else the player turns up. They cost the longest pictures their evenness, and memory. */
  hand: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
  /** What the player wants: worn metal, or the picture as it was before. */
  metal: kept(),
  /** Steps that the machine had to take down in this match. */
  tired: 0,
  /** Fixed by the address, for comparisons. */
  fixed: null as Metal | null,
};
/** Finish of metal and stone: 0 as before, 1 worked out from what is there, 2 with a picture of its own. */
export type Metal = 0 | 1 | 2;
export const metalLevel = (): Metal => quality.fixed ?? (!quality.metal ? 0 : Math.max(0, 2 - (quality.light || quality.hand ? 1 : 0) - quality.tired) as Metal);
/** What the player is told about it: whole, made simpler for a light device, taken down by the machine itself, or not wanted. */
export type Worn = 'whole' | 'light' | 'eased' | 'plain';
export const worn = (): Worn => !quality.metal ? 'plain' : quality.tired > 0 ? 'eased' : quality.light || quality.hand ? 'light' : 'whole';
/** The other finish from the next picture on; the choice is kept. */
export function toggleMetal(): void {
  quality.metal = !quality.metal; quality.tired = 0;
  try { localStorage.setItem(KEY, quality.metal ? 'worn' : 'plain'); } catch { /* refused */ }
}
/** `&metal=` in the address: for comparisons side by side. */
export function fixMetal(word: string | null): void { const i = ['off', 'lite', 'full'].indexOf(word ?? ''); quality.fixed = i < 0 ? null : (i as Metal); }
/** Of the drawn picture: the oldest give way. */
export const FEW_PARTICLES = 140;
/** Lamps that the lit picture works out at once in the light version. */
export const FEW_LIGHTS = 14;
/** Share of the sparks and of the smoke that stays in the light version. */
export const FEW = 0.35;
