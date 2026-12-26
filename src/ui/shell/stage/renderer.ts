import {
  BufferAttribute, BufferGeometry, DepthTexture, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix4, Mesh, NearestFilter, NoToneMapping, OrthographicCamera,
  PerspectiveCamera, RedFormat, RepeatWrapping, RGBFormat, Scene, ShaderMaterial, UnsignedByteType, UnsignedInt101111Type, UnsignedShortType, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { build, scrap, uniforms, weigh, type Figure } from '../../../comms/bust/figure';
import { BLUR, BRIGHT, GRAIN, SCREEN } from '../../../comms/bust/shaders';
import type { FactionId } from '../../../data';
import { FACTION_NAME } from '../../../i18n/names';
import { actOf, SPINS, type Act, type Pose } from './acts';
import { loadActor, type Actor } from './assets';
import { COMPOSE, HALL, HERO } from './shaders';

const FACTIONS = Object.keys(FACTION_NAME) as FactionId[];
/** Height of the picture in units of the figures (2.5 cm) where they stand, and how far away the camera is. */
const TALL = 92, AWAY = 250, FOV = (2 * Math.atan(TALL / 2 / AWAY) * 180) / Math.PI, EYE = 41, LOOK = 33;
const SHADOW = 1024;
/** Where everybody stands: the two in the middle a little back. Whoever is chosen comes forward. */
const DEPTH = [-6, -30, -30, -6] as const, FORWARD = 26;
/** A picture that takes longer than this, again and again, is too large for this card. */
const SLOW = 20, PATIENCE = 30;

/** Somebody posed for a picture (scripts/shell.mjs) instead of standing on the ring. */
export interface Still { pose: Pose; at: V3; yaw: number; eye: V3; look: V3; key: V3; keyColor: V3; rimA: V3; rimAColor: V3; rimB: V3; rimBColor: V3; fillColor: V3; sky: V3; ground: V3; glow: number }
type V3 = readonly [number, number, number];
interface Guest extends Figure { faction: FactionId; whole: boolean; act: Act; scene: Scene; camera: OrthographicCamera; lamp: WebGLRenderTarget; role: Actor['role']; on: number; seen: number; spun: number; foot: number }

/** The stage on which a side is chosen. It has a context of its own, and gives everything back when it closes. */
export class StageRenderer {
  readonly canvas = document.createElement('canvas');
  chosen: FactionId = 'analyticals';
  hovered: FactionId | null = null;
  /** The pointer, -1 to 1 from the middle. */
  gaze: [number, number] = [0, 0];
  /** Whoever asked for less motion sees them stand. */
  calm = false;
  /** More pixels than this are not drawn, however large the window: the card has to keep room for the battle. */
  pixels = 1.2e6;
  still: Still | null = null;
  lost = false;
  /** Milliseconds the last picture took on the processor. */
  cost = 0;
  private readonly gl: WebGLRenderer;
  private readonly guests = new Map<FactionId, Guest>();
  private readonly camera = new PerspectiveCamera(FOV, 2.3, 60, 620);
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: Mesh;
  private readonly sheetScene = new Scene();
  private readonly passes: Record<'grain' | 'hall' | 'front' | 'bright' | 'blur' | 'compose', ShaderMaterial>;
  private readonly grain: WebGLRenderTarget;
  private shot: WebGLRenderTarget | null = null;
  private soft: WebGLRenderTarget[] = [];
  private w = 1280; private h = 540; private ratio = 1; private share = 1;
  private readonly places = FACTIONS.map((_, i) => ({ x: 0, z: DEPTH[i] as number }));
  private since = 0; private began = 0; private last = 0; private slow = 0; private closed = false;

  /** `cut` draws the figures alone, on nothing, for the still pictures. Throws when the card cannot do it. */
  constructor(private readonly cut = false) {
    const context = this.canvas.getContext('webgl2', { alpha: cut, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: cut });
    if (!context?.getExtension('EXT_color_buffer_float')) throw new Error('stage: no WebGL2 with floats');
    this.gl = new WebGLRenderer({ canvas: this.canvas, context });
    this.gl.toneMapping = NoToneMapping;
    this.gl.outputColorSpace = LinearSRGBColorSpace;
    this.gl.autoClear = false;
    this.gl.setPixelRatio(1);
    this.gl.debug.checkShaderErrors = import.meta.env.DEV;
    const pass = (fragmentShader: string, values: Record<string, unknown> = {}, over = false): ShaderMaterial => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SCREEN, fragmentShader, uniforms: uniforms(values), depthTest: false, depthWrite: false, ...(over ? { transparent: true, blending: 2 } : {}) });
    const hall = (front: number): Record<string, unknown> => ({ unproject: new Matrix4(), eye: new Vector3(), spot: FACTIONS.map(() => new Vector3()), tint: FACTIONS.map(() => new Vector3()), level: [0, 0, 0, 0], time: 0, front, fade: 0 });
    this.passes = { grain: pass(GRAIN), hall: pass(HALL, hall(0)), front: pass(HALL, hall(1), true), bright: pass(BRIGHT, { src: null }), blur: pass(BLUR, { src: null, way: new Vector2() }), compose: pass(COMPOSE, { src: null, bloom: null, time: 0, cut: cut ? 1 : 0 }) };
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    this.sheet = new Mesh(g, this.passes.grain);
    this.sheet.frustumCulled = false;
    this.sheetScene.add(this.sheet);
    this.grain = new WebGLRenderTarget(512, 512, { type: UnsignedByteType, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4 });
    this.screen(this.passes.grain, this.grain);
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
  }

  /** Bytes on the card, as far as they can be counted from here. */
  get memory(): number {
    let sum = 512 * 512 * 4 * 1.33 + this.canvas.width * this.canvas.height * 8;
    if (this.shot) sum += this.shot.width * this.shot.height * (4 * 4 + 4 * 4 + 4);
    for (const s of this.soft) sum += s.width * s.height * 8;
    for (const g of this.guests.values()) sum += weigh(g) + SHADOW * SHADOW * 3;
    return sum;
  }
  get triangles(): number { return [...this.guests.values()].reduce((n, g) => n + g.triangles, 0); }
  has(f: FactionId): boolean { return this.guests.has(f); }

  /** Fetches somebody and has the programs compiled in the background. */
  async add(faction: FactionId): Promise<void> {
    const actor = await loadActor(faction);
    if (this.closed || this.guests.has(faction)) return;
    const { data, role, hero } = actor, scene = new Scene(), c = 36;
    const lamp = new WebGLRenderTarget(SHADOW, SHADOW, { format: RedFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(SHADOW, SHADOW, UnsignedShortType) });
    const figure = build(data, role, this.grain.texture, lamp.depthTexture, HERO, { cutY: 0, reach: 9, beam: new Vector3() });
    scene.add(figure.mesh);
    // Heroes end above the knee, busts below the chest; both hang in the beam at the height where that is not missed.
    const guest: Guest = { ...figure, faction, whole: hero, act: actOf(faction, hero), scene, camera: new OrthographicCamera(-c, c, c, -c, 1, 170), lamp, role, on: 0, seen: 0, spun: 0, foot: hero ? 47.5 : 33 };
    guest.camera.position.set(role.key[0] * 85, role.key[1] * 85 + 32, role.key[2] * 85);
    guest.camera.lookAt(0, 32, 0);
    guest.camera.updateMatrixWorld();
    await this.gl.compileAsync(scene, this.camera);
    if (this.closed) { scrap(guest); lamp.dispose(); return; }
    this.guests.set(faction, guest);
  }

  choose(f: FactionId): void { if (f !== this.chosen) { this.chosen = f; this.since = performance.now(); } }

  /** Size of the place on the page, in its own pixels. */
  resize(w: number, h: number, ratio: number): void {
    this.w = Math.max(1, w); this.h = Math.max(1, h); this.ratio = Math.min(2, ratio);
    const share = Math.min(1, Math.sqrt(this.pixels / (this.w * this.h * this.ratio ** 2))) * this.share, W = Math.round(this.w * this.ratio * share), H = Math.round(this.h * this.ratio * share);
    if (this.shot?.width === W && this.shot.height === H) return;
    this.shot?.dispose(); this.soft.forEach((s) => s.dispose());
    this.shot = this.cut ? new WebGLRenderTarget(W, H, { type: HalfFloatType, samples: 4 }) : new WebGLRenderTarget(W, H, { format: RGBFormat, type: UnsignedInt101111Type, samples: 4 });
    this.soft = [0, 1].map(() => new WebGLRenderTarget(Math.ceil(W / 4), Math.ceil(H / 4), { type: HalfFloatType, depthBuffer: false }));
    this.gl.setSize(W, H, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  /** Where on the page somebody stands: the middle of the ring, its half width, and the crown of the head; shares of the picture. */
  place(f: FactionId): { x: number; y: number; r: number; top: number } {
    const { x, z } = this.places[FACTIONS.indexOf(f)], k = AWAY / (AWAY - z) / TALL, a = this.w / this.h, guest = this.guests.get(f), tall = guest && !guest.whole ? 42 : 66;
    // The camera looks down so little that the height can be taken as it is.
    const down = (y: number): number => 0.5 + (LOOK - y + (EYE - LOOK) * (-z / AWAY)) * k;
    return { x: 0.5 + (x * k) / a, y: down(0), r: (25 * k) / a, top: down(tall) };
  }

  /** One picture. */
  frame(now: number): void {
    if (this.lost || !this.shot) return;
    const t0 = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000), time = this.calm ? 0.6 : now / 1000, { gl, camera } = this;
    this.watch(now - this.last);
    this.last = now;
    if (!this.began) this.began = now;
    // Spread over the width there is, but never so far apart that nobody stands together.
    const wide = Math.min(72, (TALL * this.w) / this.h / 4.12), k = this.calm ? 1 : 1 - Math.exp(-dt * 6);
    this.places.forEach((p, i) => { const on = FACTIONS[i] === this.chosen, back = DEPTH[i] + (on ? FORWARD : 0), spread = (AWAY - back) / AWAY; p.x += ((i - 1.5) * wide * spread - p.x) * (this.began === now ? 1 : k); p.z += (back - p.z) * (this.began === now ? 1 : k); });
    camera.position.set(...(this.still?.eye ?? [0, EYE, AWAY]) as [number, number, number]);
    camera.lookAt(...(this.still?.look ?? [0, LOOK, 0]) as [number, number, number]);
    camera.updateMatrixWorld();

    const levels = FACTIONS.map((f) => (f === this.chosen ? 1 : f === this.hovered ? 0.42 : 0));
    FACTIONS.forEach((f, i) => { const g = this.guests.get(f); if (g) { g.on += (levels[i] - g.on) * k; g.seen = Math.min(1, g.seen + dt * 1.4); this.stand(g, i, time, dt); } });
    const { hall, front, bright, blur, compose } = this.passes, unproject = new Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    for (const { uniforms: u } of [hall, front]) {
      (u.unproject.value as Matrix4).copy(unproject);
      (u.eye.value as Vector3).copy(camera.position);
      FACTIONS.forEach((f, i) => { const g = this.guests.get(f), { x, z } = this.places[i]; (u.spot.value as Vector3[])[i].set(x, 0, z); if (g) (u.tint.value as Vector3[])[i].set(...g.role.glow); (u.level.value as number[])[i] = g ? g.on : 0; });
      u.time.value = time; u.fade.value = Math.min(1, (now - this.began) / 700 + (this.calm ? 1 : 0));
    }
    gl.setRenderTarget(this.shot);
    gl.setClearColor(0, 0);
    gl.clear(true, true, false);
    if (!this.cut) this.screen(hall, this.shot);
    for (const g of this.order()) { g.mesh.material = g.paint; gl.setRenderTarget(this.shot); gl.render(g.scene, camera); }
    if (!this.cut) this.screen(front, this.shot);
    const [a, b] = this.soft, way = blur.uniforms.way.value as Vector2;
    bright.uniforms.src.value = this.shot.texture;
    this.screen(bright, a);
    for (const reach of [1, 2.2]) {
      blur.uniforms.src.value = a.texture; way.set(reach, 0); this.screen(blur, b);
      blur.uniforms.src.value = b.texture; way.set(0, reach); this.screen(blur, a);
    }
    compose.uniforms.src.value = this.shot.texture; compose.uniforms.bloom.value = a.texture; compose.uniforms.time.value = this.calm ? 0 : time;
    this.screen(compose, null);
    this.cost = performance.now() - t0;
  }

  close(): void {
    this.closed = true;
    for (const g of this.guests.values()) { scrap(g); g.lamp.dispose(); }
    this.guests.clear();
    this.shot?.dispose(); this.soft.forEach((s) => s.dispose()); this.grain.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
    this.canvas.remove();
  }

  /** Farthest first. */
  private order(): Guest[] { const z = (g: Guest): number => this.places[FACTIONS.indexOf(g.faction)].z; return [...this.guests.values()].filter((g) => !this.cut || g.faction === this.chosen).sort((p, q) => z(p) - z(q)); }

  /** Puts somebody in place, moves the limbs, turns up the lamps and draws the shadow. */
  private stand(g: Guest, i: number, time: number, dt: number): void {
    // At either end, whoever comes forward steps a little inwards, so that staff and scythe stay in the picture.
    const { z } = this.places[i], x = this.places[i].x - (g.whole && Math.abs(i - 1.5) > 1 ? Math.sign(i - 1.5) * 4.5 * g.on : 0), { role, look, mesh, on } = g, age = g.faction === this.chosen ? (this.last - this.since) / 1000 : 9, { pose, spin } = g.act(time, this.calm ? (on > 0.9 ? 1 : 0) : on, age, this.gaze);
    for (const [name, [a, b, c]] of Object.entries(pose)) g.bones.get(name)?.bone.rotation.set(a, b, c, 'YXZ');
    if (!this.calm) g.spun += spin * dt;
    for (const [name, { from, by }] of Object.entries(SPINS)) g.bones.get(name)?.bone.rotation.set(from[0] + by[0] * g.spun, from[1] + by[1] * g.spun, from[2] + by[2] * g.spun);
    // They look towards the middle, and out of the picture once they are called.
    const turn = (i - 1.5) * -0.2 * (1 - on) + (i - 1.5) * -0.07 * on + (g.whole ? 0.2 : 0.1);
    mesh.rotation.set(0, turn, 0);
    // The shadow is drawn as if everybody stood in the middle: only the lamp moves along.
    const matrix = (into: Matrix4, dx: number, dz: number): void => { g.camera.position.set(dx + role.key[0] * 85, role.key[1] * 85 + 32, dz + role.key[2] * 85); g.camera.lookAt(dx, 32, dz); g.camera.updateMatrixWorld(); into.multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse); };
    mesh.position.set(x, g.foot + (this.calm ? 0 : 0.35 * Math.sin(time * 1.1 + i)), z);
    mesh.updateMatrixWorld(true);
    matrix(look.lampMatrix.value as Matrix4, x, z);
    const power = g.seen * g.seen, tone = (name: string, c: readonly number[], q: number): void => { (look[name].value as Vector3).set(c[0] * q * power, c[1] * q * power, c[2] * q * power); };
    tone('keyColor', role.keyColor, 0.05 + 1.0 * on); tone('rimColorA', role.rimAColor, 0.2 + 1.05 * on); tone('rimColorB', role.rimBColor, 0.2 + 1.05 * on);
    tone('fillColor', role.fillColor, 0.1 + 0.8 * on); tone('sky', role.sky, 0.12 + 0.8 * on); tone('ground', role.ground, 0.3 + 0.8 * on); tone('beam', role.glow, 0.2 + 0.8 * on);
    if (this.still) this.pose(g, this.still);
    (look.eye.value as Vector3).copy(this.camera.position);
    look.time.value = time; if (!this.still) look.glow.value = (0.13 + 0.95 * on) * power; if (!this.still) look.cutY.value = 2.2;
    this.gl.setRenderTarget(g.lamp);
    this.gl.clear(true, true, false);
    mesh.material = g.depth;
    this.gl.render(g.scene, g.camera);
  }

  private pose(g: Guest, s: Still): void {
    const { look, mesh, camera } = g, set = (name: string, c: V3): void => { (look[name].value as Vector3).set(...c); }, unit = (name: string, c: V3): void => { set(name, c); (look[name].value as Vector3).normalize(); };
    for (const [name, [a, b, c]] of Object.entries(s.pose)) g.bones.get(name)?.bone.rotation.set(a, b, c, 'YXZ');
    mesh.position.set(...s.at); mesh.rotation.set(0, s.yaw, 0); mesh.updateMatrixWorld(true);
    unit('keyDir', s.key); unit('rimDirA', s.rimA); unit('rimDirB', s.rimB);
    for (const k of ['keyColor', 'fillColor', 'sky', 'ground'] as const) set(k, s[k]);
    set('rimColorA', s.rimAColor); set('rimColorB', s.rimBColor); set('beam', [0, 0, 0]);
    look.glow.value = s.glow; look.cutY.value = -900;
    const l = look.keyDir.value as Vector3, [x, y, z] = s.at;
    camera.position.set(x + l.x * 85, y - 14 + l.y * 85, z + l.z * 85); camera.lookAt(x, y - 14, z); camera.updateMatrixWorld();
    (look.lampMatrix.value as Matrix4).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  private screen(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.sheet.material = material;
    this.gl.setRenderTarget(target);
    this.gl.render(this.sheetScene, this.flat);
  }

  /** Too slow for half a second: a quarter fewer lines, twice at most. */
  private watch(ms: number): void {
    if (this.cut) return;
    this.slow = ms > SLOW && ms < 200 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow < PATIENCE || this.share < 0.6) return;
    this.slow = 0;
    this.share *= 0.75;
    this.resize(this.w, this.h, this.ratio);
  }
}
