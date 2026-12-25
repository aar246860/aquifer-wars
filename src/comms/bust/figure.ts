import { Bone, BufferAttribute, BufferGeometry, GLSL3, Matrix4, ShaderMaterial, Skeleton, SkinnedMesh, Vector3, type IUniform, type Texture } from 'three';
import type { Role } from './cast';
import type { BustData } from './file';
import { DEPTH, FRAGMENT, VERTEX } from './shaders';

export type Uniforms = Record<string, IUniform>;
export const uniforms = (values: Record<string, unknown>): Uniforms => Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]));

/** A baked figure on the card: its skin, its bones by name with where they rest, and what it is lit by. */
export interface Figure { mesh: SkinnedMesh; bones: Map<string, { bone: Bone; at: Vector3 }>; look: Uniforms; paint: ShaderMaterial; depth: ShaderMaterial; triangles: number }

/** `more` are uniforms on top of the usual ones, for a `fragment` that is not the usual one. */
export function build(data: BustData, role: Role, grain: Texture, lampDepth: Texture | null, fragment = FRAGMENT, more: Record<string, unknown> = {}): Figure {
  const g = new BufferGeometry(), set = (name: string, array: Int8Array | Uint8Array, normalized: boolean): void => { g.setAttribute(name, new BufferAttribute(array, 4, normalized)); };
  g.setAttribute('position', new BufferAttribute(data.position, 3));
  set('normal', data.normal, true); set('tint', data.color, true); set('stuff', data.surface, true); set('matter', data.kind, true);
  set('skinIndex', data.bone, false); set('skinWeight', data.share, true);
  g.setIndex(new BufferAttribute(data.corners < 65536 ? new Uint16Array(data.index) : data.index, 1));
  const bones: Figure['bones'] = new Map();
  let root: Bone | null = null;
  for (const [name, parent, at] of data.bones) {
    const bone = new Bone(), up = parent ? data.bones.find((b) => b[0] === parent)! : null, p = new Vector3(...at);
    if (up) p.sub(new Vector3(...up[2]));
    bone.position.copy(p);
    if (parent) bones.get(parent)!.bone.add(bone); else root = bone;
    bones.set(name, { bone, at: p });
  }
  const look = uniforms({
    grain, lampDepth, lampMatrix: new Matrix4(), eye: new Vector3(), keyDir: new Vector3(...role.key), keyColor: new Vector3(),
    rimDirA: new Vector3(...role.rimA), rimColorA: new Vector3(), rimDirB: new Vector3(...role.rimB), rimColorB: new Vector3(), fillDir: new Vector3(-0.45, 0.1, 0.88).normalize(), fillColor: new Vector3(...role.fillColor),
    sky: new Vector3(...role.sky), ground: new Vector3(...role.ground), glowColor: new Vector3(...role.glow), iris: new Vector3(...role.iris), hairColor: new Vector3(...role.hair), alarm: new Vector3(),
    time: 0, glow: 1, flash: 0, wound: 0, gemHue: role.gem ?? 0.25, bars: new Float32Array(16), pattern: 0, ...more,
  });
  const paint = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: fragment, uniforms: look, side: 2 });
  const depth = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: DEPTH, uniforms: { lampMatrix: look.lampMatrix }, side: 2 });
  const mesh = new SkinnedMesh(g, paint);
  mesh.frustumCulled = false;
  mesh.add(root!);
  root!.updateMatrixWorld(true);
  mesh.bind(new Skeleton([...bones.values()].map((b) => b.bone)), new Matrix4());
  return { mesh, bones, look, paint, depth, triangles: data.triangles };
}

/** Bytes of its corners and triangles. */
export function weigh({ mesh: { geometry } }: Figure): number {
  let sum = geometry.index!.array.byteLength;
  for (const a of Object.values(geometry.attributes)) sum += a.array.byteLength;
  return sum;
}
export function scrap(f: Figure): void { f.mesh.geometry.dispose(); f.mesh.skeleton.dispose(); f.paint.dispose(); f.depth.dispose(); }
