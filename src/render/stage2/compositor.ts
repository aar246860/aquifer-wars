import { FEW_LIGHTS, metalLevel, quality, type Metal } from '../quality';
import { CHANNELS, LIFT, PAGE, maskOf, type Atlas, type Part } from './atlas';
import { DECAL_FS, DECAL_VS, DOWN_FS, FINAL_FS, FULL_VS, GROUND_FS, LIGHT_FS, FLY_FS, MAX_LIGHTS, MAX_PITS, PUFF_FS, PUFF_VS, SHADOW_FS, SPRITE_FS, SPRITE_VS, TUFT_FS, TUFT_VS, UP_FS } from './shaders';
import { TILE } from '../../engine/constants';
import { QUILT, quilt, type Land } from './land';
import { LOW, paint, type Painting } from './painter';
import { SLICE } from './slice';
import { SitePainter, type Works } from '../construct/gpu';
import { Batch, PART } from '../construct/kit';
import { SITE_FS, SITE_SHADE_FS, SITE_VS } from '../construct/shaders';

type GL = WebGL2RenderingContext;
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture[]; w: number; h: number }
export interface Light { x: number; y: number; z: number; reach: number; color: readonly [number, number, number] }
export interface Frame {
  view: readonly [x: number, y: number, w: number, h: number];
  /** Sixteen numbers each: place and size; cut of the page; flash, gain of its lights, height above ground, opacity; page, edge, style, amount. */
  sprites: number[];
  /** Those of them that are in the air: drawn once more above the puffs. */
  flying: number[];
  /** Building sites. */
  works: Works;
  /** Twelve numbers each: middle and half axis, then half width, kind, age, seed, then colour. */
  puffs: number[];
  /** Four numbers each: middle, radius, depth in percent plus a seed. They stay. */
  decals: number[];
  lights: readonly Light[];
  wave: readonly [x: number, y: number, radius: number, strength: number];
  /** Bending of the picture along the wave; 0 for players who want less motion. */
  bend: number;
  /** Whether there is a river, how far its high water has come in tiles, which way, and how near the next is, 0-1. */
  river: readonly [on: number, crest: number, way: number, soon: number];
  /** Four numbers for each hole in the ground: middle, radius (below zero with a well in the middle), depth 0-1. */
  pits: number[];
  /** Four numbers for each place that is about to give way: middle, radius, share of the time that is over. */
  cracks: number[];
  /** Four numbers for each stretch of clay at a gate: middle and half axes. How dry it is comes first of the four in `dry`, 0-1. */
  lens: number[];
  dry: number[];
  sheet: HTMLCanvasElement;
  /** For every tile: fall of the ground water in m, how far the ground has given way 0-1, whether lines are wanted 0-1, nothing. Null when it is as it was. */
  water: Float32Array | null;
  /** What the viewer does not see, for every tile: 0 in sight, 128 remembered, 255 never seen. Null: everything is in sight. */
  veil: Uint8Array | null;
  /** Nothing moves by itself. */
  still: boolean;
  time: number;
}

const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;
/** Wider pictures are drawn at this width and stretched. */
const WIDEST = 2560;

const NONE: readonly number[] = [], HOLES = ['pits', 'cracks', 'lens', 'dry'] as const;

/** Draws ground, sprites and light with WebGL2, in this order: marks, shadows, ground, sprites, light, sparks, bloom, display. */
/** ms that the fifth pictures stay on the card of a light device after their last use. */
const SPARE_AFTER = 10_000;
export class Compositor {
  readonly canvas = document.createElement('canvas');
  private readonly gl: GL;
  private readonly programs: Record<'shadow' | 'decal' | 'ground' | 'sprite' | 'light' | 'fly' | 'tuft' | 'puff' | 'down' | 'up' | 'final' | 'site' | 'siteShade', { p: WebGLProgram; at: Map<string, WebGLUniformLocation | null> }>;
  private readonly atlas: WebGLTexture[] = [];
  /** Roughness and wear of everything in the atlas. Only while the full finish is wanted; without it the finish is guessed. */
  private mask: WebGLTexture | null = null;
  private asked = false;
  /** Time at which the fifth pictures were last of use, ms. */
  private used = 0;
  private gone = false;
  private readonly sets: readonly Pick<Part, 'set' | 'first' | 'height'>[];
  private readonly pages: number;
  private painting!: Painting;
  private readonly quilt: WebGLTexture;
  private readonly water: WebGLTexture;
  private readonly veil: WebGLTexture;
  private readonly scrub: WebGLVertexArrayObject;
  /** Colours of the evening that do not change during a match. */
  private readonly mood: Record<string, readonly number[]>;
  private readonly marks: Target;
  private readonly sheet: WebGLTexture;
  private readonly instances: WebGLBuffer;
  private readonly plain: WebGLVertexArrayObject;
  private readonly crowd: WebGLVertexArrayObject;
  private readonly army: WebGLVertexArrayObject;
  private readonly builder: SitePainter;
  /** Bytes on the card that do not depend on the size of the window, mip levels included. */
  bytes: number;
  private readonly tufts: number;
  /** Size of the map in tiles and in px. */
  private readonly size: { w: number; h: number; ww: number; wh: number };
  private targets: { shadow: Target; g: Target; lit: Target; bloom: Target[] } | null = null;

  /** Whether it is worth loading anything: false without WebGL2, or with one that computes on the processor (unless `force`). */
  static possible(force: boolean): boolean {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: !force }), info = gl?.getExtension('WEBGL_debug_renderer_info');
    const fit = !!gl && !!gl.getExtension('EXT_color_buffer_float') && (force || !info || !SOFTWARE.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return fit;
  }

  /** Null when the card cannot do it after all. */
  static async create(atlas: Atlas, land: Land, force = false, behind: () => boolean = () => false): Promise<Compositor | null> {
    try {
      const made = new Compositor(atlas, land, force);
      await made.fill(atlas, land, behind);
      return made;
    } catch { return null; }
  }

  private constructor(atlas: Atlas, land: Land, force: boolean) {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: !force, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no WebGL2');
    this.gl = gl;
    const { w: MAP_W, h: MAP_H } = land, WORLD_W = MAP_W * TILE, WORLD_H = MAP_H * TILE;
    this.size = { w: MAP_W, h: MAP_H, ww: WORLD_W, wh: WORLD_H }; this.world = [WORLD_W, WORLD_H];
    this.sets = atlas.parts.map(({ set, first, height }) => ({ set, first, height })); this.pages = atlas.pages;
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(PAGE.w, WORLD_W) || gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) < atlas.pages) throw new Error('small textures');
    const make = (vs: string, fs: string) => ({ p: this.link(vs, fs), at: new Map<string, WebGLUniformLocation | null>() });
    this.programs = { shadow: make(SPRITE_VS, SHADOW_FS), decal: make(DECAL_VS, DECAL_FS), ground: make(FULL_VS, GROUND_FS), sprite: make(SPRITE_VS, SPRITE_FS), light: make(FULL_VS, LIGHT_FS), fly: make(SPRITE_VS, FLY_FS), tuft: make(TUFT_VS, TUFT_FS), puff: make(PUFF_VS, PUFF_FS), down: make(FULL_VS, DOWN_FS), up: make(FULL_VS, UP_FS), final: make(FULL_VS, FINAL_FS), site: make(SITE_VS, SITE_FS), siteShade: make(SITE_VS, SITE_SHADE_FS) };

    const corner = gl.createBuffer(), at = (i: number, n: number, stride: number, offset: number, each: number): void => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, offset); gl.vertexAttribDivisor(i, each); };
    this.instances = gl.createBuffer();
    this.plain = gl.createVertexArray(); this.crowd = gl.createVertexArray(); this.army = gl.createVertexArray();
    for (const [vao, fields] of [[this.plain, 0], [this.crowd, 3], [this.army, 4]] as const) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, corner);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      at(0, 2, 0, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
      for (let i = 1; i <= fields; i++) at(i, 4, fields * 16, (i - 1) * 16, 1);
    }

    this.builder = new SitePainter(gl, corner);

    const tufts = gl.createBuffer();
    this.scrub = gl.createVertexArray();
    gl.bindVertexArray(this.scrub);
    gl.bindBuffer(gl.ARRAY_BUFFER, corner); at(0, 2, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, tufts); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(land.tufts), gl.STATIC_DRAW); at(1, 4, 16, 0, 1);
    this.tufts = land.tufts.length / 4;

    this.marks = this.target(WORLD_W, WORLD_H, gl.RGBA8);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.sheet = this.texture();
    this.quilt = this.texture(true);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT);
    gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA8, QUILT, QUILT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, QUILT, QUILT, gl.RGBA, gl.UNSIGNED_BYTE, quilt()); gl.generateMipmap(gl.TEXTURE_2D);
    this.water = this.texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, MAP_W, MAP_H);
    this.veil = this.texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, MAP_W, MAP_H);
    const { mood } = land, four = (c: readonly number[]): number[] => [c[0], c[1], c[2], 1], long = Math.hypot(...LOW);
    this.mood = { deepC: four(mood.deep), shallowC: four(mood.shallow), mirrorC: four(mood.mirror), glintC: four(mood.glint), scrubC: four(mood.scrub), sunC: four(mood.sun), skyC: four(mood.sky), bounceC: four(mood.bounce), darkC: four(mood.dark), brightC: four(mood.bright), low: [LOW[0] / long, LOW[1] / long, LOW[2] / long, 0] };
    this.bytes = Math.round(atlas.pages * PAGE.w * PAGE.h * (4 + 4 + 2 + 1) * (4 / 3) + WORLD_W * WORLD_H * 4);
  }

  /** Brings pictures and programs onto the card: behind the curtain, or in small steps while the match goes on in the drawn picture. */
  private async fill(atlas: Atlas, land: Land, behind: () => boolean): Promise<void> {
    const { gl } = this, step = (): Promise<void> => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); });
    let since = performance.now();
    const rest = async (): Promise<void> => { if (behind() && performance.now() - since < SLICE.behind) return; await step(); since = performance.now(); };
    for (const c of CHANNELS) {
      // Light of its own needs few shades, shadows few px.
      const t = this.texture(true, gl.TEXTURE_2D_ARRAY), few = c === 'emissive', k = c === 'shadow' ? 2 : 1;
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4 - (k - 1), few ? gl.RGB565 : c === 'diffuse' ? gl.SRGB8_ALPHA8 : gl.RGBA8, PAGE.w / k, PAGE.h / k, atlas.pages);
      for (const { first, height, images } of atlas.parts) for (let y = 0; y < height; y += PAGE.h) {
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y / k);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, first + y / PAGE.h, PAGE.w / k, Math.floor(Math.min(PAGE.h, height - y) / k), 1, few ? gl.RGB : gl.RGBA, few ? gl.UNSIGNED_SHORT_5_6_5 : gl.UNSIGNED_BYTE, images[c]);
        await rest();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      }
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      for (const { images } of atlas.parts) images[c].close();
      this.atlas.push(t);
    }
    // What went wrong before is the business of the whole stage, and what goes wrong with the fifth pictures only costs them.
    if (gl.getError() !== gl.NO_ERROR) throw new Error('atlas');
    if (atlas.parts.every((p) => p.mask)) { this.asked = true; await this.wear(atlas.parts.map((p) => p.mask!), rest); } else for (const { mask } of atlas.parts) mask?.close();
    // The painting is work for the card and not for the processor: one band at a time, so that the page goes on.
    this.painting = await paint(gl, land, this.plain, step);
    this.bytes += this.painting.bytes;
    gl.clearColor(0, 0, 0, 0);
    // Asking for a result makes the page wait for the card, so nothing is asked before it is done.
    const ready = gl.getExtension('KHR_parallel_shader_compile'), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; i < 600 && !(gl.getSyncParameter(fence!, gl.SYNC_STATUS) === gl.SIGNALED && (!ready || Object.values(this.programs).every(({ p }) => gl.getProgramParameter(p, ready.COMPLETION_STATUS_KHR)))); i++) await step();
    for (const { p } of Object.values(this.programs)) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
    // The card only finishes a program when it draws with it, which can take a second: a first picture that nobody sees, still behind the curtain.
    await step();
    this.render({ view: [0, 0, 64, 64], sprites: [], works: { floor: new Batch(), body: new Batch(), order: [], shades: [] }, flying: [], puffs: [], decals: [], lights: [], wave: [0, 0, 0, 0], bend: 0, river: [1, 1, 1, 0], pits: [32, 32, 20, 1], cracks: [32, 32, 20, 1], lens: [32, 32, 30, 30], dry: [1, 0, 0, 0], sheet: Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), water: new Float32Array(land.w * land.h * 4), veil: new Uint8Array(land.w * land.h), still: true, time: 0 }, 64, 64);
    this.finish();
    if (gl.getError() !== gl.NO_ERROR) throw new Error('setup');
  }

  /** Brings the fifth pictures onto the card, page by page. */
  private async wear(masks: readonly ImageBitmap[], rest: () => Promise<void>): Promise<void> {
    const { gl, pages } = this, kind = gl.TEXTURE_2D_ARRAY, w = PAGE.w / 2, h = PAGE.h / 2, t = this.texture(true, kind);
    gl.texStorage3D(kind, 3, gl.RGB565, w, h, pages);
    // A card without room for it refuses here. The match goes on with the guessed finish.
    if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(t); for (const m of masks) m.close(); return; }
    for (const [i, { first, height }] of this.sets.entries()) {
      for (let y = 0; y < height; y += PAGE.h) {
        // Pictures may have been drawn since the last page.
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(kind, t); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y / 2);
        gl.texSubImage3D(kind, 0, 0, 0, first + y / PAGE.h, w, Math.floor(Math.min(PAGE.h, height - y) / 2), 1, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, masks[i]);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        await rest();
        if (this.gone) { for (const m of masks) m.close(); return; }
      }
      masks[i].close();
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(kind, t); gl.generateMipmap(kind);
    if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(t); return; }
    this.mask = t; this.used = performance.now(); this.bytes += this.maskBytes;
  }
  private get maskBytes(): number { return Math.round(this.pages * PAGE.w * PAGE.h / 4 * 2 * (4 / 3)); }

  /** The finish that the next picture gets: the one that is wanted, as far as its pictures are there. They come when they are needed for the first time, and go when the device has to spare. */
  get level(): Metal { const want = metalLevel(); return want === 2 && !this.mask ? 1 : want; }
  private tend(): void {
    const want = metalLevel(), now = performance.now();
    if (want === 2) this.used = now;
    // A window that is low for a moment does not count: only a tired machine gives them back at once.
    if (want < 2 && this.mask && (quality.tired > 0 || (quality.light && now - this.used > SPARE_AFTER))) { this.gl.deleteTexture(this.mask); this.mask = null; this.asked = false; this.bytes -= this.maskBytes; }
    if (want !== 2 || this.asked) return;
    this.asked = true;
    void Promise.all(this.sets.map(({ set }) => maskOf(set))).then((masks) => {
      if (this.gone || metalLevel() !== 2 || !masks.every((m) => m !== null)) { for (const m of masks) m?.close(); if (metalLevel() !== 2) this.asked = false; return undefined; }
      return this.wear(masks, () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); }));
    }).catch(() => undefined);
  }

  private link(vs: string, fs: string): WebGLProgram {
    const { gl } = this, p = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, source); gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  }

  private texture(mips = false, kind: number = this.gl.TEXTURE_2D): WebGLTexture {
    const { gl } = this, t = gl.createTexture();
    gl.bindTexture(kind, t);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const [k, v] of [[gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(kind, k, v);
    return t;
  }

  private target(w: number, h: number, ...formats: number[]): Target {
    const { gl } = this, fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const tex = formats.map((f, i) => { const t = this.texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; });
    gl.drawBuffers(formats.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, tex, w, h };
  }

  /** The whole map in one small picture. */
  get plate(): HTMLCanvasElement { return this.painting.plate; }

  private free(t: Target): void { this.gl.deleteFramebuffer(t.fb); for (const x of t.tex) this.gl.deleteTexture(x); }

  private resize(width: number, height: number): NonNullable<Compositor['targets']> {
    const k = Math.min(1, WIDEST / width), w = Math.max(32, Math.round(width * k)), h = Math.max(32, Math.round(height * k)), { gl, canvas } = this;
    if (this.targets && canvas.width === w && canvas.height === h) return this.targets;
    if (this.targets) for (const t of [this.targets.shadow, this.targets.g, this.targets.lit, ...this.targets.bloom]) this.free(t);
    canvas.width = w; canvas.height = h;
    const hdr = gl.R11F_G11F_B10F;
    return (this.targets = { shadow: this.target(w, h, gl.R8), g: this.target(w, h, gl.SRGB8_ALPHA8, gl.RGBA8, gl.SRGB8_ALPHA8, gl.RGBA8), lit: this.target(w, h, hdr, hdr), bloom: [1, 2, 3, 4, 5].map((i) => this.target(Math.max(1, w >> i), Math.max(1, h >> i), hdr)) });
  }

  private place(name: keyof Compositor['programs'], n: string): WebGLUniformLocation | null { const { p, at } = this.programs[name]; let l = at.get(n); if (l === undefined) { l = this.gl.getUniformLocation(p, n); at.set(n, l); } return l; }
  private use(name: keyof Compositor['programs'], to: Target | null, textures: Record<string, WebGLTexture>, values: Record<string, number | readonly number[]> = {}): void {
    const { gl, canvas } = this, { p } = this.programs[name];
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fb ?? null);
    gl.viewport(0, 0, to?.w ?? canvas.width, to?.h ?? canvas.height);
    let i = 0;
    for (const n in textures) { const t = textures[n]; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(t === this.mask || this.atlas.includes(t) ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t); gl.uniform1i(this.place(name, n), i++); }
    for (const n in values) {
      const v = values[n], l = this.place(name, n);
      if (!l) continue;
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if (v.length === 2) gl.uniform2fv(l, v);
      else gl.uniform4fv(l, v);
    }
  }

  private warm = false;
  private world: readonly number[] = NONE;
  private full(): void { this.gl.bindVertexArray(this.plain); this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4); }
  /** On its way to the card. It grows with the largest crowd and is never made anew for a picture. */
  private staging = new Float32Array(1 << 14);
  private readonly lampP = new Float32Array(MAX_LIGHTS * 4);
  private readonly lampK = new Float32Array(MAX_LIGHTS * 3);
  private readonly holes = new Float32Array(MAX_PITS * 4);
  private room(n: number): Float32Array { if (n > this.staging.length) this.staging = new Float32Array(Math.max(n, this.staging.length * 2)); return this.staging; }
  private send(n: number): void { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.instances); if (n > 0) gl.bufferData(gl.ARRAY_BUFFER, this.staging, gl.DYNAMIC_DRAW, 0, n); }
  /** `more` comes after `data`. */
  private load(data: readonly number[], fields = 12, more: readonly number[] = NONE): number {
    const a = data.length, n = a + more.length, to = this.room(n);
    for (let i = 0; i < a; i++) to[i] = data[i];
    for (let i = a; i < n; i++) to[i] = more[i - a];
    this.send(n); return n / fields;
  }
  /** Sprites from one to another: what stands between them comes in between. */
  private march(from: number, to: number): void {
    if (to <= from) return;
    const { gl } = this; gl.bindVertexArray(this.army); gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    for (let i = 0; i < 4; i++) gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 64, from * 64 + i * 16);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
  }
  private many(n: number, vao = this.crowd): void { this.gl.bindVertexArray(vao); this.gl.drawArraysInstanced(this.gl.TRIANGLE_STRIP, 0, 4, n); }

  render(f: Frame, width: number, height: number): void {
    // The driver only finishes a program when something is drawn with it: once each in the first picture, far outside, or the first explosion would stutter.
    if (!this.warm) {
      this.warm = true;
      const away = -1e6, sprite = [away, away, 1, 1, 0, 0, 0.001, 0.001, 0, 1, 0, 1, 0, 1, 0, 0];
      const parts = new Batch(); for (const kind of Object.values(PART)) parts.add(kind, [away, away, 0], [1, 0, 0], [0, 1, 0], 1, 0, []);
      f = { ...f, works: { floor: parts, body: parts, order: [0, parts.n], shades: [] }, sprites: [...f.sprites, ...sprite], flying: [...f.flying, ...sprite], puffs: [...f.puffs, away, away, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], decals: [...f.decals, away, away, 1, 1] };
    }
    this.tend();
    const { gl, world, level: metalOn } = this, { shadow, g, lit, bloom } = this.resize(width, height), { view, wave } = f, albedo = this.atlas[0], normal = this.atlas[1], emissive = this.atlas[2], shade = this.atlas[3], R = this.mask ?? albedo;
    if (f.decals.length > 0) {
      const n = f.decals.length / 4, to = this.room(n * 12).fill(0, 0, n * 12);
      for (let i = 0; i < f.decals.length; i++) to[Math.floor(i / 4) * 12 + (i % 4)] = f.decals[i];
      this.send(n * 12);
      this.use('decal', this.marks, {}, { world });
      // Marks lie over each other without ever adding up to more than black.
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); this.many(n); gl.disable(gl.BLEND);
    }
    const { works } = f, n = this.load(f.sprites, 16, works.shades), figures = f.sprites.length / 16, busy = works.floor.n + works.body.n > 0;
    if (busy) this.builder.load(works);
    this.use('shadow', shadow, { S: shade }, { view, lift: LIFT, onGround: 1, time: f.time });
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); this.march(0, n);
    if (busy) { this.use('siteShade', shadow, { A: albedo }, { view, lift: LIFT, fall: 1 }); this.builder.draw('floor', 0, works.floor.n); this.builder.draw('body', 0, works.body.n); }
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sheet);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f.sheet); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const { mood } = this, { color, form } = this.painting;
    if (f.water) { gl.bindTexture(gl.TEXTURE_2D, this.water); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.size.w, this.size.h, gl.RGBA, gl.FLOAT, f.water); }
    if (f.veil) { gl.bindTexture(gl.TEXTURE_2D, this.veil); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.size.w, this.size.h, gl.RED, gl.UNSIGNED_BYTE, f.veil); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
    this.use('ground', g, { A: color, B: form, S: shadow.tex[0], D: this.marks.tex[0], F: this.sheet, G: this.water, Q: this.quilt }, { ...mood, view, world, wave, river: f.river, busy: f.pits.length + f.cracks.length + f.dry.length > 0 ? 1 : 0, time: f.time, metalOn });
    for (const k of HOLES) { const from = f[k], { holes } = this; for (let i = 0; i < holes.length; i++) holes[i] = from[i] ?? 0; gl.uniform4fv(this.place('ground', k), holes); }
    this.full();
    if (this.tufts > 0) {
      this.use('tuft', g, { A: color, B: form, Q: this.quilt }, { ...mood, view, world, river: f.river, time: f.time, still: f.still ? 1 : 0 });
      // They belong to the ground: its alpha stays as it is.
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); this.many(this.tufts, this.scrub); gl.disable(gl.BLEND);
    }
    const site = (which: 'floor' | 'body', from: number, to: number): void => { this.use('site', g, { A: albedo, Bn: normal, E: emissive, S: shade, R, D: shadow.tex[0] }, { view, lift: LIFT, fall: 0, time: f.time, metalOn }); this.builder.draw(which, from, to); };
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (works.floor.n > 0) site('floor', 0, works.floor.n);
    // What is being built stands among the others: whoever is nearer covers it.
    let figure = 0, part = 0;
    for (let i = 0; i <= works.order.length; i += 2) {
      const last = i === works.order.length, to = last ? figures : works.order[i];
      if (to > figure) { this.use('sprite', g, { A: albedo, B: normal, E: emissive, S: shade, R }, { view, lift: LIFT, onGround: 0, time: f.time, metalOn }); this.march(figure, to); figure = to; }
      if (!last && works.order[i + 1] > part) { site('body', part, works.order[i + 1]); part = works.order[i + 1]; }
    }
    gl.disable(gl.BLEND);

    const { lampP, lampK } = this, lamps = Math.min(f.lights.length, quality.light ? FEW_LIGHTS : MAX_LIGHTS);
    for (let i = 0; i < lamps; i++) { const l = f.lights[i], p = i * 4, k = i * 3; lampP[p] = l.x; lampP[p + 1] = l.y; lampP[p + 2] = l.z; lampP[p + 3] = l.reach; lampK[k] = l.color[0]; lampK[k + 1] = l.color[1]; lampK[k + 2] = l.color[2]; }
    this.use('light', lit, { A: g.tex[0], N: g.tex[1], E: g.tex[2], M: g.tex[3], Q: this.quilt }, { ...mood, view, wave, lift: LIFT, time: f.time, metalOn });
    gl.uniform1i(this.place('light', 'count'), lamps);
    if (lamps > 0) { gl.uniform4fv(this.place('light', 'P'), lampP); gl.uniform3fv(this.place('light', 'K'), lampK); }
    this.full();
    if (f.puffs.length > 0) {
      const m = this.load(f.puffs);
      this.use('puff', lit, {}, { view });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.many(m); gl.disable(gl.BLEND);
    }
    if (f.flying.length > 0) {
      const m = this.load(f.flying, 16);
      this.use('fly', lit, { A: albedo, B: normal, E: emissive, R }, { view, lift: LIFT, onGround: 0, metalOn });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.march(0, m); gl.disable(gl.BLEND);
    }
    let from = lit.tex[1], fw = lit.w, fh = lit.h;
    for (const b of bloom) { this.use('down', b, { T: from }, { px: [0.5 / fw, 0.5 / fh] }); this.full(); from = b.tex[0]; fw = b.w; fh = b.h; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = bloom.length - 1; i > 0; i--) { this.use('up', bloom[i - 1], { T: bloom[i].tex[0] }, { px: [1 / bloom[i].w, 1 / bloom[i].h] }); this.full(); }
    gl.disable(gl.BLEND);
    this.use('final', null, { T: lit.tex[0], G: bloom[0].tex[0], A: g.tex[0], E: g.tex[2], V: this.veil, Q: this.quilt }, { ...mood, view, world, wave, river: f.river, bend: f.bend, veil: f.veil ? 1 : 0, time: f.time });
    this.full();
  }

  /** Waits for the card. For measurements only. */
  finish(): void { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  /** Gives the memory of the card back. */
  close(): void { this.gone = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.canvas.remove(); }
}
