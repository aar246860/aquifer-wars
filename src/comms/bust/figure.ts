import { BufferAttribute, BufferGeometry, GLSL3, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, Object3D, ShaderMaterial, Texture, Vector2, Vector3, type IUniform } from 'three';
import type { BustData } from './assets';
import type { Role } from './cast';
import type { BustHeader } from './file';
import { FRAGMENT, VERTEX } from './shaders';

export type Uniforms = Record<string, IUniform>;
export const uniforms = (values: Record<string, unknown>): Uniforms => Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]));

/** A part that turns about a point: `turn` is what one turns, `rest` takes places of the figure at rest to where they are now. */
interface Part { turn: Object3D; rest: Object3D }
/** The head tilts in the plane of the picture (`tilt`), where no paint is stretched, before it turns. */
interface Head extends Part { tilt: Object3D }
/** A painted figure on the card. */
export interface Figure { mesh: Mesh; head: Head; jaw: Part; body: Object3D; look: Uniforms; paint: Texture; header: BustHeader; bytes: number }

function part(parent: Object3D, [x, y, z]: readonly [number, number, number]): Part {
  const turn = new Object3D(), rest = new Object3D();
  turn.position.set(x, y, z);
  rest.position.set(-x, -y, -z);
  turn.add(rest);
  parent.add(turn);
  return { turn, rest };
}

export function build({ mesh: m, paint: picture }: BustData, role: Role): Figure {
  const g = new BufferGeometry(), index = m.corners < 65536 ? new Uint16Array(m.index) : m.index;
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setAttribute('facing', new BufferAttribute(m.normal, 4, true));
  g.setAttribute('share', new BufferAttribute(m.share, 2, true));
  g.setIndex(new BufferAttribute(index, 1));
  const paint = new Texture(picture);
  paint.flipY = paint.premultiplyAlpha = false;
  paint.minFilter = LinearMipmapLinearFilter; paint.magFilter = LinearFilter; paint.anisotropy = 4;
  paint.needsUpdate = true;
  const look = uniforms({
    paint, view: new Vector3(...m.view), rows: new Vector2(...m.rows), bodyAt: new Matrix4(), headAt: new Matrix4(), jawAt: new Matrix4(),
    key: new Vector3(...role.key), shade: new Vector3(...role.shade), bounce: new Vector3(...role.bounce), glowColor: new Vector3(...role.glow), alarm: new Vector3(),
    keyLevel: 1, time: 0, glow: 1, flash: 0, joined: 0, bars: new Float32Array(16), launch: 0, pattern: 0,
  });
  const mesh = new Mesh(g, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: look, side: 2, alphaToCoverage: true }));
  mesh.frustumCulled = false;
  const body = new Object3D(), tilt = part(body, m.neck), head = { ...part(tilt.rest, m.neck), tilt: tilt.turn }, jaw = part(head.rest, m.jaw ?? m.neck);
  const { position, normal, share, index: _, ...header } = m;
  return { mesh, head, jaw, body, look, paint, header, bytes: position.byteLength + normal.byteLength + share.byteLength + index.byteLength + picture.width * picture.height * 4 * 1.33 };
}
export function scrap(f: Figure): void { f.mesh.geometry.dispose(); f.mesh.material.dispose(); f.paint.dispose(); }
