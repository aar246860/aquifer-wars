/** Curves of the weapons: wind up, strike, swing back. All of them are pure functions of seconds. */

/** Winding up begins this long before the shot. */
export const WIND_UP = 0.28;
const STRIKE = 0.035, SWING = 26, DAMP = 9;

/** 0 to 1 while the weapon loads, from the seconds left until it may fire; quiet for most of it, then quickly up. */
export const charge = (left: number): number => { const k = 1 - Math.max(0, Math.min(1, left / WIND_UP)); return k * k * k; };

/** Recoil from 0 to 1, `t` seconds after the shot: there within two frames, back like a damped spring that overshoots once. */
export function recoil(t: number): number {
  if (t < 0) return 0;
  if (t < STRIKE) return 1 - (1 - t / STRIKE) ** 3;
  const s = t - STRIKE;
  return Math.exp(-DAMP * s) * Math.cos(SWING * s);
}

/** Seconds of white light on a unit that was hit: two frames at 60 per second. */
export const FLASH = 0.03;

/** Offset of the camera after a heavy blow: starts at full strength in the direction of the blow and rings out. */
export function tremor(t: number, strength: number, angle: number): [number, number] {
  if (t < 0 || t > 0.6) return [0, 0];
  const k = strength * Math.exp(-8 * t) * Math.cos(t * 62);
  return [Math.cos(angle) * k, Math.sin(angle) * k * 0.8];
}
