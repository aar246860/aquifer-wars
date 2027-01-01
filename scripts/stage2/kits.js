// What a second stage adds to the unit it changes and to the hall. Every kit is built round the model it sits on, which cuts out what it hides:
// `hold` in the bake. So the game lays one more picture over the old ones and leaves their frames and headings alone.
import { kits as analyticals, studies as a } from './kit-analyticals.js';
import { kits as numerics, studies as b } from './kit-numerics.js';
import { kits as agents, studies as c } from './kit-agents.js';
import { kits as stochastics, studies as d } from './kit-stochastics.js';

export const KITS = { 'kit-analyticals': analyticals, 'kit-numerics': numerics, 'kit-agents': agents, 'kit-stochastics': stochastics };
/** Whole things, before and after, for the sheets and the badges. */
export const STUDIES = { ...a, ...b, ...c, ...d };
