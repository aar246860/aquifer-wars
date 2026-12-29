import { SIDE } from './field';
import { HERO_IDS, ROSTER, WHO } from './roster';

/** Six different heroes, the player's side first. */
export type Six = readonly number[];
/** How often a hero may be drawn again. */
export const REDRAWS = 2;

/** These two are never on the field together. */
const APART: readonly (readonly [number, number])[] = [[WHO.mist, WHO.shen]];
export const clash = (a: number, b: number): boolean => a === b || APART.some(([p, q]) => (a === p && b === q) || (a === q && b === p));
const near = (h: number): boolean => ROSTER[h].reach < 100;

/** Whether `h` may stand in that place beside all the others. */
export const fits = (six: Six, place: number, h: number): boolean => six.every((o, i) => i === place || o < 0 || !clash(o, h));
const sound = (six: Six): boolean => [0, SIDE].every((from) => { const side = six.slice(from, from + SIDE); return side.some(near) && side.some((h) => !near(h)); });

/** Fills the empty places (-1) by lot. Both sides get somebody who fights close by and somebody who does not, as far as the chosen ones allow it. */
export function fillUp(six: Six, roll: () => number, shut: ReadonlySet<number>): number[] {
  let made: number[] = [];
  for (let n = 0; n < 60; n++) {
    made = [...six];
    for (let i = 0; i < made.length; i++) { if (made[i] >= 0) continue; const free = HERO_IDS.map((_, h) => h).filter((h) => !shut.has(h) && fits(made, i, h)); made[i] = free[Math.floor(roll() * free.length)]; }
    if (sound(made)) break;
  }
  return made;
}
/** Another hero for the player, never one that is in the match or was `gone` before. */
export function redraw(six: Six, roll: () => number, shut: ReadonlySet<number>, gone: ReadonlySet<number>): number[] {
  const free = HERO_IDS.map((_, h) => h).filter((h) => h !== six[0] && !shut.has(h) && fits(six, 0, h)), fresh = free.filter((h) => !gone.has(h)), from = fresh.length ? fresh : free, made = [...six];
  if (from.length) made[0] = from[Math.floor(roll() * from.length)];
  return made;
}
/** The player takes the hero of a friend and gives away the own one. */
export const swap = (six: Six, friend: number): number[] => { const made = [...six]; [made[0], made[friend]] = [made[friend], made[0]]; return made; };
/** Puts `h` into a place of the player's side; whoever has it there already changes places, and enemies who clash make way. */
export function put(six: Six, place: number, h: number): number[] {
  const made = [...six], had = made.slice(0, SIDE).indexOf(h);
  if (had >= 0) { [made[had], made[place]] = [made[place], made[had]]; return made; }
  made[place] = h; for (let i = 0; i < made.length; i++) if (i !== place && clash(made[i], h)) made[i] = -1;
  return made;
}
