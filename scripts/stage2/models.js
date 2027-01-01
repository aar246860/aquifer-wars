// Everything that is baked, one table for each atlas. An entry is
// { half: half its size in px of the world, build, turns: headings out of 32 (one for what looks the same from everywhere),
//   shade: what stands over it and shades it, hold: what stands in front of it, still: throws no shadow of its own on the ground }.
import agents from './agents.js';
import analyticals from './analyticals.js';
import common from './common.js';
import { KITS, STUDIES } from './kits.js';
import numerics from './numerics.js';
import stochastics from './stochastics.js';

export const SPRITES = { common, analyticals, numerics, agents, stochastics, ...KITS };
export { STUDIES };
