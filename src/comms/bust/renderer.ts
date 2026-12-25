import {
  BufferAttribute, BufferGeometry, DepthTexture, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix4, Mesh, NearestFilter, NoToneMapping,
  OrthographicCamera, PerspectiveCamera, RedFormat, RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType, UnsignedShortType, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { CAST, FACTION_INDEX, LARGEST, type BustId, type Role } from './cast';
import { build, scrap, uniforms, weigh, type Figure } from './figure';
import type { BustData } from './file';
import type { Act } from './performer';
import { BLUR, BRIGHT, COMPOSE, GRAIN, HALL, SCREEN } from './shaders';

const FOV = 19, SHADOW = 1024;
/** Milliseconds after which a size of picture that nobody asks for is given up. */
const STALE = 1500;
/** The mouth is sculpted a little open; this much shuts it. */
const SHUT = -0.058;

interface Bust extends Figure { role: Role; scene: Scene; hall: WebGLRenderTarget }
interface Plates { w: number; h: number; used: number; shot: WebGLRenderTarget; soft: [WebGLRenderTarget, WebGLRenderTarget] }
interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

const within = (x: number, a: number): number => Math.max(-a, Math.min(a, x));

/**
 * Draws the busts. It owns a canvas of its own that nobody sees, and the picture is copied from there: whoever shows it
 * can go back to the drawn portrait at any moment. Independent of the battlefield, which has a context of its own.
 */
export class BustRenderer {
  readonly canvas = document.createElement('canvas');
  /** Milliseconds of the last picture on the processor, and on the card when `measured`. */
  cost = 0; gpu = 0;
  /** The card has taken the context away. Pictures come again once it gives it back. */
  lost = false;
  private readonly gl: WebGLRenderer;
  private readonly busts = new Map<BustId, Bust>();
  private readonly plates = new Map<string, Plates>();
  private readonly camera = new PerspectiveCamera(FOV, LARGEST.w / LARGEST.h, 40, 220);
  private readonly lampCamera = new OrthographicCamera(-29, 29, 29, -29, 1, 120);
  private readonly lamp: WebGLRenderTarget;
  private readonly grain: WebGLRenderTarget;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: Mesh;
  private readonly sheetScene = new Scene();
  private readonly passes: Record<'grain' | 'hall' | 'bright' | 'blur' | 'compose', ShaderMaterial>;
  private timer: { ext: TimerExt; open: WebGLQuery[] } | null = null;

  /** Throws when the card cannot do it. */
  constructor(measured = false) {
    this.canvas.width = this.canvas.height = 1;
    const context = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!context || (!context.getExtension('EXT_color_buffer_float') && !context.getExtension('EXT_color_buffer_half_float'))) throw new Error('bust: no WebGL2 with half floats');
    this.gl = new WebGLRenderer({ canvas: this.canvas, context });
    this.gl.toneMapping = NoToneMapping;
    this.gl.outputColorSpace = LinearSRGBColorSpace;
    this.gl.autoClear = false;
    this.gl.setPixelRatio(1);
    this.gl.debug.checkShaderErrors = import.meta.env.DEV;
    const pass = (fragmentShader: string, values: Record<string, unknown> = {}): ShaderMaterial => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SCREEN, fragmentShader, uniforms: uniforms(values), depthTest: false, depthWrite: false });
    this.passes = {
      grain: pass(GRAIN),
      hall: pass(HALL, { deep: new Vector3(), haze: new Vector3(), lightA: new Vector3(), lightB: new Vector3(), seed: 0 }),
      bright: pass(BRIGHT, { src: null }),
      blur: pass(BLUR, { src: null, way: new Vector2() }),
      compose: pass(COMPOSE, {
        src: null, bloom: null, hall: null, size: new Vector2(), sway: new Vector2(), tone: new Vector3(), ink: new Vector3(), time: 0, tear: 0, fringe: 0, snow: 0, red: 0, vignette: 0.55, contrast: 0,
        heat: 0, crack: 0, ring: 0, weak: 0, bars: new Float32Array(16), voice: 0, launch: 0, seed: 0, lines: 0.1, faction: 0, focus: 0,
      }),
    };
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    this.sheet = new Mesh(g, this.passes.grain);
    this.sheet.frustumCulled = false;
    this.sheetScene.add(this.sheet);
    this.lamp = new WebGLRenderTarget(SHADOW, SHADOW, { format: RedFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(SHADOW, SHADOW, UnsignedShortType) });
    this.grain = new WebGLRenderTarget(512, 512, { type: UnsignedByteType, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4 });
    this.once();
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; if (this.timer) this.timer.open.length = 0; });
    // three has put its own things back by the time this one is called; what was drawn only once has to be drawn again.
    this.canvas.addEventListener('webglcontextrestored', () => { this.once(); for (const b of this.busts.values()) this.paintHall(b); this.lost = false; });
    const ext = measured ? (context.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) : null;
    if (ext) this.timer = { ext, open: [] };
  }

  has(unit: BustId): boolean { return this.busts.has(unit); }
  trianglesOf(unit: BustId): number { return this.busts.get(unit)?.triangles ?? 0; }
  /** Bytes that the card holds for the busts, as far as they can be counted from here. */
  get memory(): number {
    let sum = SHADOW * SHADOW * 3 + 512 * 512 * 4 * 1.33 + this.canvas.width * this.canvas.height * 8;
    for (const p of this.plates.values()) sum += p.w * p.h * (8 + 4 * (8 + 4)) + 2 * p.soft[0].width * p.soft[0].height * 8;
    for (const b of this.busts.values()) sum += 256 * 256 * 8 + weigh(b);
    return sum;
  }

  /** Builds a figure and has its programs compiled in the background. */
  async add(unit: BustId, data: BustData): Promise<void> {
    const role = CAST[unit];
    if (this.busts.has(unit)) return;
    const figure = build(data, role, this.grain.texture, this.lamp.depthTexture), scene = new Scene();
    scene.add(figure.mesh);
    const bust: Bust = { ...figure, role, scene, hall: new WebGLRenderTarget(256, 256, { type: HalfFloatType, depthBuffer: false }) };
    await this.gl.compileAsync(scene, this.camera);
    if (this.lost || this.busts.has(unit)) { this.free(bust); return; }
    this.paintHall(bust);
    this.busts.set(unit, bust);
  }

  /** Gives back what the card holds for a figure. */
  drop(unit: BustId): void {
    const b = this.busts.get(unit);
    if (b) { this.busts.delete(unit); this.free(b); }
  }

  /** Draws the figure at this size and copies it to where it is shown. False when there is nothing to show. */
  draw(g: CanvasRenderingContext2D, unit: BustId, act: Act, w: number, h: number): boolean {
    const b = this.busts.get(unit);
    if (!b || this.lost) return false;
    const t0 = performance.now(), query = this.clock(), { gl } = this, plates = this.plate(w, h);
    this.pose(b, act);
    this.light(b, act, w / h);
    b.mesh.material = b.depth;
    gl.setRenderTarget(this.lamp);
    gl.clear(true, true, false);
    gl.render(b.scene, this.lampCamera);
    b.mesh.material = b.paint;
    gl.setRenderTarget(plates.shot);
    gl.setClearColor(0, 0);
    gl.clear(true, true, false);
    gl.render(b.scene, this.camera);
    const { bright, blur, compose } = this.passes, [a, c] = plates.soft, way = blur.uniforms.way.value as Vector2;
    bright.uniforms.src.value = plates.shot.texture;
    this.screen(bright, a);
    for (const reach of [1, 2.2]) {
      blur.uniforms.src.value = a.texture; way.set(reach, 0); this.screen(blur, c);
      blur.uniforms.src.value = c.texture; way.set(0, reach); this.screen(blur, a);
    }
    const u = compose.uniforms;
    for (const k of ['time', 'tear', 'fringe', 'snow', 'red', 'contrast', 'heat', 'crack', 'ring', 'weak', 'voice', 'launch'] as const) u[k].value = act[k];
    u.src.value = plates.shot.texture; u.bloom.value = a.texture; u.hall.value = b.hall.texture; u.bars.value = act.bars; u.faction.value = FACTION_INDEX[b.role.faction]; u.focus.value = act.joined;
    (u.size.value as Vector2).set(w, h);
    (u.sway.value as Vector2).set(-act.head.yaw * 0.03 + act.shake[0] * 0.01, act.shake[1] * 0.01);
    (u.tone.value as Vector3).set(...b.role.glow);
    (u.ink.value as Vector3).set(...b.role.ink);
    gl.setViewport(0, 0, w, h);
    this.screen(compose, null);
    if (query) (gl.getContext() as WebGL2RenderingContext).endQuery(this.timer!.ext.TIME_ELAPSED_EXT);
    g.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, g.canvas.width, g.canvas.height);
    this.cost = performance.now() - t0;
    return true;
  }

  dispose(): void {
    for (const b of this.busts.values()) this.free(b);
    for (const [key, p] of this.plates) this.scrap(key, p);
    this.busts.clear();
    this.lamp.dispose();
    this.grain.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }

  // ---- inside -------------------------------------------------------------------------------

  private free(b: Bust): void { scrap(b); b.hall.dispose(); }
  private once(): void { this.screen(this.passes.grain, this.grain); }

  private paintHall({ role: { hall }, hall: target }: Bust): void {
    const u = this.passes.hall.uniforms;
    for (const [name, value] of [['deep', hall.deep], ['haze', hall.haze], ['lightA', hall.a], ['lightB', hall.b]] as const) (u[name].value as Vector3).set(...value);
    u.seed.value = hall.seed;
    this.screen(this.passes.hall, target);
  }

  private screen(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.sheet.material = material;
    this.gl.setRenderTarget(target);
    this.gl.render(this.sheetScene, this.flat);
  }

  /** The sheets for pictures of this size. Sizes that are no longer in use go, and the hidden canvas is as large as the largest left. */
  private plate(w: number, h: number): Plates {
    const key = `${w}x${h}`, now = performance.now();
    let p = this.plates.get(key), changed = false;
    if (!p) {
      const soft = (): WebGLRenderTarget => new WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), { type: HalfFloatType, depthBuffer: false });
      p = { w, h, used: now, shot: new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 4 }), soft: [soft(), soft()] };
      this.plates.set(key, p);
      changed = true;
    }
    p.used = now;
    for (const [other, q] of this.plates) if (now - q.used > STALE) { this.scrap(other, q); changed = true; }
    if (changed) this.gl.setSize(Math.max(...[...this.plates.values()].map((q) => q.w)), Math.max(...[...this.plates.values()].map((q) => q.h)), false);
    return p;
  }
  private scrap(key: string, p: Plates): void { p.shot.dispose(); p.soft.forEach((s) => s.dispose()); this.plates.delete(key); }

  private pose({ role, bones }: Bust, act: Act): void {
    const turn = (name: string, x: number, y: number, z: number): void => { bones.get(name)?.bone.rotation.set(x, y, z, 'YXZ'); };
    const shift = (name: string, x: number, y: number, z: number): void => { const b = bones.get(name); if (b) b.bone.position.set(b.at.x + x, b.at.y + y, b.at.z + z); };
    const [ry, rp, rr] = role.head, yaw = ry + act.head.yaw, pitch = rp + act.head.pitch, roll = rr + act.head.roll, open = act.jaw;
    turn('body', act.body.pitch, role.yaw + act.body.yaw, act.body.roll);
    shift('body', Math.sin(role.yaw) * act.body.z, act.body.y, Math.cos(role.yaw) * act.body.z);
    turn('neck', pitch * 0.35, yaw * 0.35, roll * 0.4);
    turn('head', pitch * 0.65, yaw * 0.65, roll * 0.6);
    turn('jaw', SHUT + open * 0.21, 0, 0);
    // Lips: rounded they come forward, spread they show the teeth.
    const round = Math.max(0, -act.wide), spread = Math.max(0, act.wide);
    shift('lipU', 0, 0.1 * open + 0.3 * act.snarl + 0.06 * spread, 0.28 * round);
    shift('lipD', 0, 0.06 - 0.12 * open - 0.05 * spread, 0.28 * round);
    for (const s of [1, -1]) {
      const side = s > 0 ? 'L' : 'R';
      shift(`corner${side}`, s * (0.3 * spread - 0.42 * round), 0.16 * act.snarl - 0.16 * Math.max(0, act.brow) - 0.35 * open, -0.18 * spread + 0.3 * round);
      shift(`brow${side}`, -s * 0.24 * Math.max(0, act.brow), -0.44 * act.brow, 0.1 * act.brow);
      turn(`brow${side}`, 0, 0, s * 0.13 * act.brow);
      turn(`lidU${side}`, act.lids * 0.72, 0, 0);
      turn(`lidL${side}`, -act.lids * 0.13 - 0.06 * act.snarl, 0, 0);
      turn(`eye${side}`, -act.gaze[1] + act.lids * 0.1, within(act.gaze[0], 0.5), 0);
      // Those who have no lips: mandibles.
      turn(`mandible${side}`, -0.1 * open + 0.12 * Math.sin(act.time * 1.3 + s) * (0.35 + open), s * (0.05 + 0.3 * open + 0.22 * act.snarl), s * 0.08 * Math.sin(act.time * 1.7));
    }
    turn('maw', -0.05 + open * 0.42 + act.snarl * 0.1, 0, 0);
    turn('tongue', -0.1 + 0.16 * Math.sin(act.time * 2.1) - open * 0.15, 0.12 * Math.sin(act.time * 1.3), 0);
    for (let i = 0; i < 14; i++) turn(`feeler${i}`, 0.12 * Math.sin(act.time * 1.4 + i * 1.7) - 0.12 * open, 0.12 * Math.sin(act.time * 1.1 + i * 2.3), 0.1 * Math.sin(act.time * 1.6 + i));
  }

  private light({ role, look, mesh }: Bust, act: Act, aspect: number): void {
    const { camera, lampCamera } = this, away = role.tall / act.zoom / 2 / Math.tan((FOV * Math.PI) / 360);
    // Coming closer the camera rises to the eyes.
    const x = role.look[0] + act.shake[0] * 0.5, y = role.look[1] + act.shake[1] * 0.5 + 9 * (act.zoom - 1);
    camera.aspect = aspect;
    camera.position.set(x, y, away);
    camera.lookAt(x, y, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    lampCamera.position.set(role.key[0] * 60, role.key[1] * 60 - 6, role.key[2] * 60);
    lampCamera.lookAt(0, -6, 0);
    lampCamera.updateMatrixWorld();
    (look.lampMatrix.value as Matrix4).multiplyMatrices(lampCamera.projectionMatrix, lampCamera.matrixWorldInverse);
    mesh.updateMatrixWorld(true);
    const tone = (name: string, c: readonly number[], k: number): void => { (look[name].value as Vector3).set(c[0] * k, c[1] * k, c[2] * k); };
    tone('keyColor', role.keyColor, act.key); tone('rimColorA', role.rimAColor, act.rim); tone('rimColorB', role.rimBColor, act.rim); tone('alarm', [2.4, 0.16, 0.06], act.alarm);
    (look.eye.value as Vector3).copy(camera.position);
    look.time.value = act.time; look.glow.value = act.glow; look.flash.value = act.flash; look.wound.value = act.joined; look.pattern.value = act.pattern; look.bars.value = act.bars;
  }

  /** Asks the card how long the pictures take; answers come some pictures later. */
  private clock(): WebGLQuery | null {
    if (!this.timer) return null;
    const gl = this.gl.getContext() as WebGL2RenderingContext, { ext, open } = this.timer;
    while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = open.shift()!;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.gpu = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
      gl.deleteQuery(q);
    }
    if (open.length > 8) return null;
    const q = gl.createQuery();
    if (!q) return null;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    open.push(q);
    return q;
  }
}
