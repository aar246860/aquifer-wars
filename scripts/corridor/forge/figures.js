// The ten figures, put together from parts that each belong to one bone. What a part looks like stands in cast-a.js, cast-b.js and cast-c.js.
import { THREE } from '/forge/sculpt.js';
import { BONE, FRAME, LEG } from '/forge/rig.js';
import { eos, lin, mist, nul, zhou } from '/forge/cast-a.js';
import { mesh, pinn, shen } from '/forge/cast-b.js';
import { lurker, tide } from '/forge/cast-c.js';

/** Limbs are drawn along z, from the joint that is nearer to the body; there y points to the right, so `side` is the way in. */
const figure = (id, d) => ({ build() {
  const out = [], part = (bone, make, dense, ...more) => { if (!make) return; const group = new THREE.Group(); make(group, ...more); out.push({ bone, group, dense }); };
  for (const i of [0, 1]) {
    const side = i ? -1 : 1; part(BONE.thigh + i, d.thigh, 0.8, side, LEG); part(BONE.shin + i, d.shin, 0.85, side, LEG); part(BONE.foot + i, d.foot, 0.8, side);
    part(BONE.arm + i, d.arm, 0.9, side, FRAME[id].upper); part(BONE.fore + i, d.fore, 1, side, FRAME[id].lower); part(BONE.shoulder + i, d.shoulder, 1.1, side); part(BONE.weapon + i, d.weapons?.[i], 1);
  }
  part(BONE.hips, d.hips, 0.9); part(BONE.torso, d.torso, 1); part(BONE.head, d.head, 1.6); (d.own ?? []).forEach((make, i) => part(BONE.more + i, make, 1)); return out;
} });
export const FIGURES = Object.fromEntries(Object.entries({ eos, zhou, null: nul, mist, lin, shen, mesh, pinn, lurker, tide }).filter(([, d]) => d).map(([id, d]) => [id, figure(id, d)]));
