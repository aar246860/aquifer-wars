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

/** The well warden waits with the weight on the staff. Called, the shield comes up before the chest, the staff is set down and the rings run. */
const analyticals: Act = (t, on, age, [gx, gy]) => {
  const up = ease(on), kick = up * Math.exp(-Math.max(0, age - 0.3) * 3) * Math.min(1, age * 4);
  return {
    spin: 0.16 + up * (0.5 + 3.2 * Math.exp(-Math.max(0, age - 0.8) * 0.9)),
    pose: {
      hips: [0, 0.02 * wave(t, 0.31) + 0.05 * up * gx, 0.006 * wave(t, 0.45)],
      chest: [0.05 - 0.09 * up + 0.014 * wave(t, 0.8, 0.5), 0.04 * up * gx + 0.015 * wave(t, 0.37, 1), 0.01 * wave(t, 0.4, 2)],
      head: [0.14 - 0.13 * up - 0.1 * up * gy + 0.015 * wave(t, 0.62), 0.2 * wave(t, 0.21) * (1 - up) + 0.3 * up * gx, 0.015 * wave(t, 0.5)],
      armL: [-0.04 - 0.26 * up + 0.012 * wave(t, 0.8, 1), -0.16 * up, 0.05 + 0.04 * up], foreL: [0.04 - 0.2 * up - 0.1 * kick, -0.12 * up, 0],
      armR: [-0.03 - 0.18 * up + 0.01 * wave(t, 0.8, 2), 0, -0.05 - 0.12 * up], foreR: [0.02 - 0.12 * up, 0, 0], staff: [0.02 + 0.3 * up, 0, 0.05 + 0.12 * up],
      orb: [0.02 * wave(t, 0.5), 0, 0.03 * wave(t, 0.23)],
    },
  };
};

/** The black box stands without a breath, only the network behind it turns. Called, it lifts the hand with the cube and lowers its head at whoever called. */
const agents: Act = (t, on, age, [gx, gy]) => {
  const up = ease(on), snap = up * Math.exp(-Math.max(0, age - 0.2) * 4) * Math.min(1, age * 6), step = Math.round(wave(t, 0.5) * 2) / 2;
  return {
    spin: 0.12 + up * (0.22 + 2.4 * Math.exp(-Math.max(0, age - 0.6) * 1.1)),
    pose: {
      hips: [0, 0.02 * step + 0.05 * up * gx, 0],
      chest: [0.06 - 0.08 * up, 0.05 * up * gx, 0], head: [0.2 - 0.28 * up - 0.12 * up * gy + 0.1 * snap, 0.12 * step * (1 - up) + 0.36 * up * gx, 0.05 * step * (1 - up)],
      armL: [-0.02 - 0.06 * up, 0, 0.04 + 0.16 * up + 0.05 * snap], foreL: [-0.02 - 0.22 * up, 0, 0.1 * up], handL: [0.1 * wave(t, 0.7) - 0.2 * up, 0, 0],
      armR: [-0.02 - 0.3 * up, 0, -0.04 - 0.3 * up], foreR: [0.1 - 0.32 * up - 0.1 * snap, -0.12 * up, 0.12 * up], handR: [-0.1 + 0.42 * up, 0, 0.03 * wave(t, 0.8)],
      back: [0.02 * wave(t, 0.4), 0, 0],
    },
  };
};

/** The nest lord is never still: the feelers wander, the small arms knead. Called, it rears up, spreads both great arms and opens its jaws. */
const stochastics: Act = (t, on, age, [gx, gy]) => {
  const up = ease(on), cry = up * Math.exp(-Math.max(0, age - 0.35) * 1.9) * Math.min(1, age * 4), shake = cry * 0.014 * Math.sin(t * 47), feel = (i: number): readonly [number, number, number] => [0.1 * wave(t, 0.6 + 0.07 * i, i * 1.7), 0.09 * wave(t, 0.5, i * 2.3), (i % 2 ? -1 : 1) * (0.1 * wave(t, 0.43 + 0.05 * i, i) + 0.12 * up)];
  return {
    spin: 0.14 + up * (0.2 + 2 * Math.exp(-Math.max(0, age - 0.7))),
    pose: {
      hips: [0.02 * wave(t, 0.7), 0.05 * wave(t, 0.33) + 0.05 * up * gx, 0.02 * wave(t, 0.47)],
      chest: [0.12 - 0.16 * up - 0.06 * cry + 0.025 * wave(t, 1.1, 0.6), 0.04 * wave(t, 0.4, 1) + 0.05 * up * gx, 0.02 * wave(t, 0.5, 2)],
      neck: [0.1 - 0.12 * up - 0.1 * cry, 0.1 * wave(t, 0.29) * (1 - up) + 0.12 * up * gx, 0], head: [0.06 - 0.08 * up * gy - 0.05 * cry + shake, 0.16 * wave(t, 0.37, 1) * (1 - up) + 0.22 * up * gx, 0.05 * wave(t, 0.31, 2)],
      maw: [0.08 + 0.03 * wave(t, 1.1) + 0.42 * cry + 0.08 * up, 0, 0],
      armL: [-0.04 - 0.16 * up + 0.02 * wave(t, 1.1, 1), 0, 0.04 - 0.02 * up], foreL: [-0.05 - 0.34 * up + 0.03 * wave(t, 0.8), 0, -0.3 * up], scythe: [0.1 - 0.12 * up + 0.05 * wave(t, 0.6, 2), 0, -0.34 * up],
      armR: [-0.04 - 0.16 * up + 0.02 * wave(t, 1.1, 2), 0, -0.06 - 0.22 * up], foreR: [-0.05 - 0.42 * up + 0.03 * wave(t, 0.7, 1), 0, -0.12 * up], handR: [0.05 - 0.4 * up + 0.08 * wave(t, 0.9), 0, 0],
      smallL: [0.1 * wave(t, 1.7), 0.08 * wave(t, 1.3, 1), 0], smallR: [0.1 * wave(t, 1.7, 1.6), 0.08 * wave(t, 1.3, 2.4), 0], fan: [0.02 * wave(t, 1.1, 1) - 0.05 * up, 0, 0],
      feeler0: feel(0), feeler1: feel(1), feeler2: feel(2), feeler3: feel(3), tip0: feel(4), tip1: feel(5), tip2: feel(6), tip3: feel(7),
    },
  };
};

/** Those who still stand there with the bust of the comms portraits only turn their heads. */
const lent: Act = (t, on, _age, [gx, gy]) => ({ spin: 0, pose: { body: [0, 0.03 * wave(t, 0.4), 0], neck: [0.03 * wave(t, 0.7), 0.1 * wave(t, 0.3) * (1 - on) + 0.12 * on * gx, 0], head: [0.03 * wave(t, 0.6, 1) - 0.06 * on * gy, 0.14 * wave(t, 0.26) * (1 - on) + 0.18 * on * gx, 0], jaw: [-0.058, 0, 0], maw: [-0.05, 0, 0] } });

/** Bones that run on and on: where they begin and how fast they turn about x, y and z for a `spin` of one. */
export const SPINS: Record<string, { from: readonly [number, number, number]; by: readonly [number, number, number] }> = {
  drill: { from: [0, 0, 0], by: [0, -1, 0] }, ringA: { from: [0, 0.62, 0], by: [0, 1, 0] }, ringB: { from: [0, -1.35, 0], by: [0, -2.3, 0] },
  cube: { from: [0.5, 0.6, 0], by: [0, 1.6, 0] }, net: { from: [0, 0, 0], by: [0, 0, 0.5] }, arcs: { from: [0, 0, 0.3], by: [0, 0, -0.9] }, orbit: { from: [0, 0, 0], by: [0, 0, 0.6] },
};

export const ACTS: Record<FactionId, Act> = { analyticals, numerics, agents, stochastics };
export const actOf = (faction: FactionId, hero: boolean): Act => (hero ? ACTS[faction] : lent);
