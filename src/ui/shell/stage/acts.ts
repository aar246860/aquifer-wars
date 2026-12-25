import type { FactionId } from '../../../data';

/** Turns of the bones of a hero, in radians about x, y and z. What is not named stays at rest. */
export type Pose = Record<string, readonly [number, number, number]>;

const ease = (x: number): number => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
const wave = (t: number, speed: number, phase = 0): number => Math.sin(t * speed + phase);

/** `on` is how far somebody has been called, 0 to 1; `age` the seconds since then; `gaze` where the pointer is, -1 to 1. */
export type Act = (t: number, on: number, age: number, gaze: readonly [number, number]) => { pose: Pose; spin: number };

/** The rig walker breathes with its booms. Called, it straightens up, lifts drill and claw, and the drill runs up. */
const numerics: Act = (t, on, age, [gx, gy]) => {
  const up = ease(on), kick = up * Math.exp(-Math.max(0, age - 0.25) * 2.6) * Math.min(1, age * 5), shake = kick * 0.012 * Math.sin(t * 61);
  return {
    spin: up * (2 + 11 * Math.exp(-Math.max(0, age - 1.2) * 0.9)),
    pose: {
      hips: [0.008 * wave(t, 0.9), 0.03 * wave(t, 0.35) + 0.06 * up * gx, 0.01 * wave(t, 0.55)],
      chest: [0.07 - 0.1 * up + 0.016 * wave(t, 0.9, 0.6) + shake, 0.05 * up * gx + 0.02 * wave(t, 0.41, 1), 0.012 * wave(t, 0.5, 2)],
      head: [0.16 - 0.15 * up - 0.1 * up * gy + 0.02 * wave(t, 0.7), 0.24 * wave(t, 0.23) * (1 - up) + 0.34 * up * gx, 0.02 * wave(t, 0.6)],
      armL: [-0.06 - 0.12 * up + 0.02 * wave(t, 0.9, 1), 0, 0.12 + 0.2 * up + 0.012 * wave(t, 0.7)],
      foreL: [-0.12 - 0.5 * up + 0.03 * wave(t, 0.8), 0, 0.5 * up],
      clawA: [0, 0, 0.06 + 0.34 * up + 0.08 * wave(t, 1.1) * up], clawB: [0, 0, -0.06 - 0.34 * up - 0.08 * wave(t, 1.1) * up],
      armR: [-0.05 - 0.12 * up + 0.015 * wave(t, 0.9, 2) + shake, 0, -0.1 - 0.22 * up],
      foreR: [-0.1 - 0.5 * up + 0.02 * wave(t, 0.75, 1) + shake * 2, 0, -0.62 * up],
      boomL: [0.03 * wave(t, 0.5) - 0.1 * up, 0.05 * wave(t, 0.31), -0.06 * up], jibL: [0.05 * wave(t, 0.43, 1) + 0.16 * up, 0.08 * wave(t, 0.27, 2), 0],
      bank: [0.05 * wave(t, 0.6, 3), 0.3 * wave(t, 0.33) * (1 - up) + 0.25 * up * gx, 0],
      boomR: [0.03 * wave(t, 0.46, 2) - 0.08 * up, -0.05 * wave(t, 0.29, 1), 0.07 * up], jibR: [0.06 * wave(t, 0.4, 3) + 0.1 * up, -0.1 * wave(t, 0.25), 0], jaw: [0.12 * wave(t, 0.52, 1), 0, 0],
    },
  };
};

/** Those who still stand there with the bust of the comms portraits only turn their heads. */
const lent: Act = (t, on, _age, [gx, gy]) => ({ spin: 0, pose: { body: [0, 0.03 * wave(t, 0.4), 0], neck: [0.03 * wave(t, 0.7), 0.1 * wave(t, 0.3) * (1 - on) + 0.12 * on * gx, 0], head: [0.03 * wave(t, 0.6, 1) - 0.06 * on * gy, 0.14 * wave(t, 0.26) * (1 - on) + 0.18 * on * gx, 0], jaw: [-0.058, 0, 0], maw: [-0.05, 0, 0] } });

export const ACTS: Partial<Record<FactionId, Act>> = { numerics };
export const actOf = (faction: FactionId, hero: boolean): Act => (hero ? ACTS[faction] : undefined) ?? lent;
