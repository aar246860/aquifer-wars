import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { Actor, CYCLE, foot, GROWN, REACH, tread } from '../src/modes/corridor/gl/actor';
import { unroll } from '../src/modes/corridor/gl/pack';
import { BONE, BONES, FRAME } from '../src/modes/corridor/gl/rig';
import { HERO_IDS, ROSTER } from '../src/modes/corridor/sim/roster';
import { POSE, Unit } from '../src/modes/corridor/sim/units';

const DT = 1 / 60;
const unitOf = (who: number): Unit => { const u = new Unit(); u.live = true; u.who = who; u.shot = ROSTER[who].shot; return u; };

describe('figures of the corridor', () => {
  it('meshes hold together: whole triangles, known bones, unit weights', () => {
    for (const id of HERO_IDS) {
      const { points, order } = unroll(new Uint8Array(inflateRawSync(readFileSync(`assets/figures/${id}.mesh`)))), n = points.byteLength / 20, byte = new Uint8Array(points);
      expect(order.length % 3, id).toBe(0); expect(order.length / 3, id).toBeLessThan(28000); expect(n, id).toBeLessThan(65536);
      let top = 0; for (const i of order) top = Math.max(top, i); expect(top, id).toBe(n - 1);
      let bone = 0; for (let i = 0; i < n; i++) bone = Math.max(bone, byte[i * 20 + 8], byte[i * 20 + 9]); expect(bone, id).toBeLessThan(BONES);
    }
  });

  it('a foot that stands goes back exactly as fast as the body goes on', () => {
    for (let q = 0; q < 0.49; q += 0.01) { tread(q); const x = foot[0], high = foot[1]; tread(q + 0.01); expect(high).toBe(0); expect(x - foot[0]).toBeCloseTo(CYCLE * 0.01, 6); }
    tread(0); expect(foot[0]).toBeCloseTo(REACH, 9);
  });

  it('planted feet do not slide while a hero walks', () => {
    for (let who = 0; who < HERO_IDS.length; who++) {
      const u = unitOf(who), a = new Actor(); a.wear(who); u.pose = POSE.walk; u.gx = ROSTER[who].speed; let still = 0, moved = 0, x = 0; const was = [0, 0];
      for (let i = 0; i < 150; i++) {
        u.stride += u.gx * DT; x += u.gx * DT; u.x = x; a.step(u, DT); a.bend(0, 0, 1, 1, 0);
        for (let f = 0; f < 2; f++) { const at = x + a.feet[f * 2], q = ((a.phase + f / 2) % 1 + 1) % 1; if (i > 60 && q > 0.1 && q < 0.34) { still += Math.abs(at - was[f]); moved += u.gx * DT; } was[f] = at; }
      }
      expect(moved, HERO_IDS[who]).toBeGreaterThan(30); expect(still / moved, HERO_IDS[who]).toBeLessThan(0.12);
    }
  });

  it('whoever sets off or turns while walking keeps the standing foot in its place', () => {
    for (let who = 0; who < HERO_IDS.length; who++) {
      const u = unitOf(who), a = new Actor(), v = ROSTER[who].speed, k = FRAME[HERO_IDS[who]].size * GROWN; a.wear(who); const was = [0, 0, 9, 0, 0, 9]; let far = 0, turn = 0;
      for (let i = 0; i < 140; i++) {
        if (i === 40) { u.gx = v; u.pose = POSE.walk; } if (i === 90) { u.gx = 0; u.gy = -v; u.face = -Math.PI / 2; } u.x += u.gx * DT; u.y += u.gy * DT; u.stride += Math.hypot(u.gx, u.gy) * DT; a.step(u, DT); const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
        for (let f = 0; f < 2; f++) { const p = f ? 10 : 6, x = u.x + (c * a.pose[p] + s * (a.pose[p + 1] + (f ? -1 : 1) * FRAME[a.id].apart)) * k, y = u.y + (s * a.pose[p] - c * (a.pose[p + 1] + (f ? -1 : 1) * FRAME[a.id].apart)) * k, up = a.pose[p + 2], o = f * 3; if (i > 35 && up === 0 && was[o + 2] === 0) { const d = Math.hypot(x - was[o], y - was[o + 1]); if (i < 90) far += d; else turn += d; } was[o] = x; was[o + 1] = y; was[o + 2] = up; }
      }
      expect(far, `${HERO_IDS[who]} sets off`).toBeLessThan(2.5); expect(turn, `${HERO_IDS[who]} turns`).toBeLessThan(5);
    }
  });

  // The ankle is measured: a foot may turn on the spot.
  it('whoever stops, turns or is struck takes steps: a foot on the ground never slides', () => {
    for (let who = 0; who < HERO_IDS.length; who++) {
      const u = unitOf(who), a = new Actor(); a.wear(who); u.pose = POSE.walk; u.gx = ROSTER[who].speed; const was = [0, 0, 0, 0, 0, 0]; let steps = 0;
      for (let i = 0; i < 260; i++) {
        if (i < 57) { u.x += u.gx * DT; u.stride += u.gx * DT; } else if (i === 57) { u.gx = 0; u.pose = POSE.idle; } if (i === 120) u.face = Math.PI; if (i === 190) a.struck(0.4, 1);
        a.step(u, DT); a.bend(0, 0, 1, 1, 0);
        for (let f = 0; f < 2; f++) { const o = (BONE.foot + f) * 12, k = FRAME[HERO_IDS[who]].size * GROWN, c = Math.cos(a.yaw), s = Math.sin(a.yaw), x = u.x + (c * a.bones[o + 3] + s * a.bones[o + 7]) * k, y = u.y + (s * a.bones[o + 3] - c * a.bones[o + 7]) * k, up = a.pose[(f ? 10 : 6) + 2]; if (i > 58 && up === 0 && was[f * 3 + 2] === 0) expect(Math.hypot(x - was[f * 3], y - was[f * 3 + 1]), `${HERO_IDS[who]} ${i}`).toBeLessThan(0.35); if (i > 120 && up > 0 && was[f * 3 + 2] === 0) steps++; was[f * 3] = x; was[f * 3 + 1] = y; was[f * 3 + 2] = up; }
      }
      expect(steps, HERO_IDS[who]).toBeGreaterThan(2);
    }
  });

  it('every pose has finite numbers, and limbs keep their length', () => {
    for (let who = 0; who < HERO_IDS.length; who++) {
      const u = unitOf(who), a = new Actor(); a.wear(who); const far = (i: number, j: number): number => Math.hypot(...[3, 7, 11].map((k) => a.bones[i * 12 + k] - a.bones[j * 12 + k])); let thigh = 0;
      const acts: (() => void)[] = [() => undefined, () => { u.pose = POSE.strike; u.swing = 0.12; }, () => { u.swing = 0; u.poseT = 0; }, () => { u.pose = POSE.cast; u.slot = 3; u.wind = 0.3; }, () => { u.slot = -1; u.poseT = 0; }, () => { u.air = 0.6; }, () => { u.air = 0; u.stun = 1; a.struck(1, 1); }, () => { u.dash = true; u.push = 0.2; u.vx = 700; }, () => { u.push = 0; u.live = false; }];
      for (const act of acts) { act(); for (let i = 0; i < 24; i++) { u.poseT += DT; u.face += 0.09; a.step(u, i % 7 === 0 ? 0 : DT); a.bend(0.1, -0.1, 0.9, 1.1, 0); expect(a.skin.every(Number.isFinite), HERO_IDS[who]).toBe(true); const l = far(BONE.thigh, BONE.shin); if (thigh === 0) thigh = l; expect(l).toBeCloseTo(thigh, 1); } }
    }
  });

  it('the arm is at the end of the blow in the very picture in which it counts', () => {
    const u = unitOf(HERO_IDS.indexOf('zhou')), a = new Actor(); a.wear(u.who); u.pose = POSE.strike; u.swing = 0.13; for (let i = 0; i < 8; i++) { u.poseT += DT; a.step(u, DT); }
    const before = [...a.pose]; u.swing = 0; u.poseT = 0; u.hold = 0.05; a.step(u, 0); const at = [...a.pose]; expect(Math.max(...at.map((v, i) => Math.abs(v - before[i])))).toBeGreaterThan(4); a.step(u, 0); expect([...a.pose]).toEqual(at);
  });
});
