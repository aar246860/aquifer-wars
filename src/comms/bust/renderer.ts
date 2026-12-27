import {
  BufferAttribute, BufferGeometry, GLSL3, HalfFloatType, LinearSRGBColorSpace, Matrix4, Mesh, NoToneMapping, OrthographicCamera, PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { BustData } from './assets';
import { CAST, FACTION_INDEX, LARGEST, type BustId, type Role } from './cast';
import { build, scrap, uniforms, type Figure } from './figure';
import type { Act } from './performer';
import { BLUR, BRIGHT, COMPOSE, HALL, SCREEN } from './shaders';

/** A long lens: the figure is seen almost the way it was painted. */
const FOV = 12, HALL_SIZE = 384;
/** Milliseconds after which a size of picture that nobody asks for is given up. */
const STALE = 1500;
/** Where the main light comes from when it has sunk. */
const BELOW = [0.55, -0.5, 0.66] as const;

interface Bust extends Figure { role: Role; scene: Scene; hall: WebGLRenderTarget }
interface Plates { w: number; h: number; used: number; shot: WebGLRenderTarget; soft: [WebGLRenderTarget, WebGLRenderTarget] }
interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

/** Slows down before the end of its way instead of running into it. */
const within = (x: number, a: number): number => a * Math.tanh(x / a);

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
  private readonly camera = new PerspectiveCamera(FOV, LARGEST.w / LARGEST.h, 80, 320);
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: Mesh;
  private readonly below = new Vector3(...BELOW);
  private readonly sheetScene = new Scene();
  private readonly passes: Record<'hall' | 'bright' | 'blur' | 'compose', ShaderMaterial>;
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
      hall: pass(HALL, { deep: new Vector3(), haze: new Vector3(), light: new Vector3(), seed: 0, faction: 0 }),
      bright: pass(BRIGHT, { src: null }),
      blur: pass(BLUR, { src: null, way: new Vector2() }),
      compose: pass(COMPOSE, {
        src: null, bloom: null, hall: null, size: new Vector2(), sway: new Vector2(), tone: new Vector3(), ink: new Vector3(), rim: new Vector3(), time: 0, tear: 0, fringe: 0, snow: 0, red: 0, vignette: 0.55, contrast: 0,
        heat: 0, crack: 0, ring: 0, weak: 0, bars: new Float32Array(16), voice: 0, launch: 0, pace: 0, halo: 0, dusk: 0, lines: 0.1, faction: 0, focus: 0,
      }),
    };
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    this.sheet = new Mesh(g, this.passes.hall);
    this.sheet.frustumCulled = false;
    this.sheetScene.add(this.sheet);
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; if (this.timer) this.timer.open.length = 0; });
    // three has put its own things back by the time this one is called; what was drawn only once has to be drawn again.
    this.canvas.addEventListener('webglcontextrestored', () => { for (const b of this.busts.values()) this.paintHall(b); this.lost = false; });
    const ext = measured ? (context.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) : null;
    if (ext) this.timer = { ext, open: [] };
  }

  has(unit: BustId): boolean { return this.busts.has(unit); }
  trianglesOf(unit: BustId): number { return this.busts.get(unit)?.header.triangles ?? 0; }
  /** Bytes that the card holds for the busts, as far as they can be counted from here. */
  get memory(): number {
    let sum = this.canvas.width * this.canvas.height * 8;
    for (const p of this.plates.values()) sum += p.shot.width * p.shot.height * (8 + 4 * (8 + 4)) + 2 * p.soft[0].width * p.soft[0].height * 8;
    for (const b of this.busts.values()) sum += HALL_SIZE * HALL_SIZE * 8 + b.bytes;
    return sum;
  }

  /** Builds a figure and has its programs compiled in the background. */
  async add(unit: BustId, data: BustData): Promise<void> {
    const role = CAST[unit];
    if (this.busts.has(unit)) return;
    const figure = build(data, role), scene = new Scene();
    scene.add(figure.mesh);
    const bust: Bust = { ...figure, role, scene, hall: new WebGLRenderTarget(HALL_SIZE, HALL_SIZE, { type: HalfFloatType, depthBuffer: false }) };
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
    for (const k of ['time', 'tear', 'fringe', 'snow', 'red', 'contrast', 'heat', 'crack', 'ring', 'weak', 'voice', 'launch', 'pace', 'halo', 'dusk'] as const) u[k].value = act[k];
    u.src.value = plates.shot.texture; u.bloom.value = a.texture; u.hall.value = b.hall.texture; u.bars.value = act.bars; u.faction.value = FACTION_INDEX[b.role.faction]; u.focus.value = act.joined;
    (u.size.value as Vector2).set(w, h);
    (u.sway.value as Vector2).set(-act.head.yaw * 0.03 + act.shake[0] * 0.01, act.shake[1] * 0.01);
    (u.tone.value as Vector3).set(...b.role.glow);
    (u.ink.value as Vector3).set(...b.role.ink);
    const { rim } = b.role;
    (u.rim.value as Vector3).set(rim[0] * act.rim, rim[1] * act.rim, rim[2] * act.rim);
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
    this.gl.dispose();
    this.gl.forceContextLoss();
  }

  // ---- inside -------------------------------------------------------------------------------

  private free(b: Bust): void { scrap(b); b.hall.dispose(); }

  private paintHall({ role: { hall, faction }, hall: target }: Bust): void {
    const u = this.passes.hall.uniforms;
    for (const [name, value] of [['deep', hall.deep], ['haze', hall.haze], ['light', hall.light]] as const) (u[name].value as Vector3).set(...value);
    u.seed.value = hall.seed; u.faction.value = FACTION_INDEX[faction];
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
      // Small pictures are drawn at twice their size: the strokes stay crisp.
      const fine = w <= LARGEST.w / 2 ? 2 : 1, soft = (): WebGLRenderTarget => new WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), { type: HalfFloatType, depthBuffer: false });
      p = { w, h, used: now, shot: new WebGLRenderTarget(w * fine, h * fine, { type: HalfFloatType, samples: 4 }), soft: [soft(), soft()] };
      this.plates.set(key, p);
      changed = true;
    }
    p.used = now;
    for (const [other, q] of this.plates) if (now - q.used > STALE) { this.scrap(other, q); changed = true; }
    if (changed) this.gl.setSize(Math.max(...[...this.plates.values()].map((q) => q.w)), Math.max(...[...this.plates.values()].map((q) => q.h)), false);
    return p;
  }
  private scrap(key: string, p: Plates): void { p.shot.dispose(); p.soft.forEach((s) => s.dispose()); this.plates.delete(key); }

  private pose({ header, body, head, jaw, look }: Bust, act: Act): void {
    const yaw = header.turn + act.body.yaw;
    body.position.set(Math.sin(yaw) * act.body.z, act.body.y, Math.cos(yaw) * act.body.z);
    body.rotation.set(act.body.pitch, yaw, act.body.roll, 'YXZ');
    const { ease } = header;
    head.turn.rotation.set(within(act.head.pitch, header.reach[2]) * ease, within(act.head.yaw, act.head.yaw < 0 ? -header.reach[0] : header.reach[1]) * ease + header.turn, 0, 'YXZ');
    head.tilt.rotation.set(0, -header.turn, act.head.roll * ease, 'YXZ');
    jaw.turn.rotation.set(act.jaw * 0.15, 0, 0);
    body.updateMatrixWorld(true);
    for (const [name, o] of [['bodyAt', body], ['headAt', head.rest], ['jawAt', jaw.rest]] as const) (look[name].value as Matrix4).copy(o.matrixWorld);
  }

  private light({ look, header, role }: Bust, act: Act, aspect: number): void {
    const { camera } = this, away = header.tall / act.zoom / 2 / Math.tan((FOV * Math.PI) / 360);
    // Coming closer the camera rises to the eyes.
    const x = header.look[0] + act.side * header.ease + act.shake[0] * 0.5, y = header.look[1] + act.shake[1] * 0.5 + 9 * (act.zoom - 1);
    camera.aspect = aspect;
    camera.position.set(x, y, away);
    // What a stiff neck does not do, the whole figure does.
    const stiff = 1 - header.ease, lean = act.lean * (1 + 0.8 * stiff) + act.head.roll * 0.5 * stiff;
    camera.up.set(Math.sin(lean), Math.cos(lean), 0);
    camera.lookAt(x, y, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const tone = (name: string, c: readonly number[], k: number): void => { (look[name].value as Vector3).set(c[0] * k, c[1] * k, c[2] * k); };
    tone('alarm', [1.2, 0.1, 0.04], act.alarm);
    (look.key.value as Vector3).set(...role.key).lerp(this.below, act.low).normalize();
    look.keyLevel.value = act.key; look.time.value = act.time; look.glow.value = act.glow * (1 - 0.75 * act.lids); look.flash.value = act.flash; look.joined.value = act.joined; look.launch.value = act.launch; look.pattern.value = act.pattern; look.bars.value = act.bars;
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
