// How the parts of a thing become entries of an atlas.
import { group } from './kit.js';

/** `n` pictures of one part. */
export const frames = (name, n, make) => Object.fromEntries(Array.from({ length: n }, (_, f) => [`${name}/${f}`, make(f)]));
/** The still part of a building, and what moves on it. Each shades the other, and what moves is cut out where the still part stands in front of it. */
export function building(name, half, still, n = 0, moving = null) {
  const base = () => group(still);
  return {
    [name]: { half, build: base, ...(moving ? { shade: () => group((g) => moving(g, 0)) } : {}) },
    ...(moving ? frames(`${name}/moving`, n, (f) => ({ half, still: true, build: () => group((g) => moving(g, f)), hold: base })) : {}),
  };
}
