import { CHANNELS, LIFT, PAGE, type Atlas } from './atlas';
import { DECAL_FS, DECAL_VS, DOWN_FS, FINAL_FS, FULL_VS, GROUND_FS, LIGHT_FS, FLY_FS, MAX_LIGHTS, MAX_PITS, PUFF_FS, PUFF_VS, SHADOW_FS, SPRITE_FS, SPRITE_VS, UP_FS } from './shaders';
import { SLICE, type TerrainMaps } from './terrainMaps';

type GL = WebGL2RenderingContext;
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture[]; w: number; h: number }
export interface Light { x: number; y: number; z: number; reach: number; color: readonly [number, number, number] }
export interface Frame {
  view: readonly [x: number, y: number, w: number, h: number];
  /** Sixteen numbers each: place and size; cut of the page; flash, gain of its lights, height above ground, opacity; page, edge, style, amount. */
  sprites: number[];
  /** Those of them that are in the air: drawn once more above the puffs. */
  flying: number[];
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
  time: number;
}

const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;
/** Wider pictures are drawn at this width and stretched. */
const WIDEST = 2560;

/** Draws ground, sprites and light with WebGL2, in this order: marks, shadows, ground, sprites, light, sparks, bloom, display. */
export class Compositor {
  readonly canvas = document.createElement('canvas');
  private readonly gl: GL;
  private readonly programs: Record<'shadow' | 'decal' | 'ground' | 'sprite' | 'light' | 'fly' | 'puff' | 'down' | 'up' | 'final', { p: WebGLProgram; at: Map<string, WebGLUniformLocation | null> }>;
  private readonly atlas: WebGLTexture[] = [];
  private readonly ground: WebGLTexture[] = [];
  private readonly marks: Target;
  private readonly sheet: WebGLTexture;
  private readonly instances: WebGLBuffer;
  private readonly plain: WebGLVertexArrayObject;
  private readonly crowd: WebGLVertexArrayObject;
  private readonly army: WebGLVertexArrayObject;
  /** Bytes on the card that do not depend on the size of the window, mip levels included. */
  readonly bytes: number;
  private targets: { shadow: Target; g: Target; lit: Target; bloom: Target[] } | null = null;

  /** Whether it is worth loading anything: false without WebGL2, or with one that computes on the processor (unless `force`). */
  static possible(force: boolean): boolean {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: !force }), info = gl?.getExtension('WEBGL_debug_renderer_info');
    const fit = !!gl && !!gl.getExtension('EXT_color_buffer_float') && (force || !info || !SOFTWARE.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return fit;
  }

  /** Null when the card cannot do it after all. */
  static async create(atlas: Atlas, terrain: TerrainMaps, force = false, behind: () => boolean = () => false): Promise<Compositor | null> {
    try {
      const made = new Compositor(atlas, terrain, force);
      await made.fill(atlas, terrain, behind);
      return made;
    } catch { return null; }
  }

  private constructor(atlas: Atlas, terrain: TerrainMaps, force: boolean) {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: !force, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no WebGL2');
    this.gl = gl;
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(PAGE.w, terrain.width) || gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) < atlas.pages) throw new Error('small textures');
    const make = (vs: string, fs: string) => ({ p: this.link(vs, fs), at: new Map<string, WebGLUniformLocation | null>() });
    this.programs = { shadow: make(SPRITE_VS, SHADOW_FS), decal: make(DECAL_VS, DECAL_FS), ground: make(FULL_VS, GROUND_FS), sprite: make(SPRITE_VS, SPRITE_FS), light: make(FULL_VS, LIGHT_FS), fly: make(SPRITE_VS, FLY_FS), puff: make(PUFF_VS, PUFF_FS), down: make(FULL_VS, DOWN_FS), up: make(FULL_VS, UP_FS), final: make(FULL_VS, FINAL_FS) };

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

    this.marks = this.target(terrain.width, terrain.height, gl.RGBA8);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.sheet = this.texture();
    this.bytes = Math.round((atlas.pages * PAGE.w * PAGE.h * (4 + 4 + 2 + 1) + terrain.width * terrain.height * (4 + 4 + 3)) * (4 / 3));
  }

  /** Brings pictures and programs onto the card: behind the curtain, or in small steps while the match goes on in the drawn picture. */
  private async fill(atlas: Atlas, terrain: TerrainMaps, behind: () => boolean): Promise<void> {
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
    for (const [i, data] of [terrain.color, terrain.normal].entries()) {
      const t = this.texture(true);
      gl.texStorage2D(gl.TEXTURE_2D, 3, i ? gl.RGBA8 : gl.SRGB8_ALPHA8, terrain.width, terrain.height);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, terrain.width, terrain.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.ground.push(t);
      await rest();
    }
    // Asking for a result makes the page wait for the card, so nothing is asked before it is done.
    const ready = gl.getExtension('KHR_parallel_shader_compile'), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; i < 600 && !(gl.getSyncParameter(fence!, gl.SYNC_STATUS) === gl.SIGNALED && (!ready || Object.values(this.programs).every(({ p }) => gl.getProgramParameter(p, ready.COMPLETION_STATUS_KHR)))); i++) await step();
    for (const { p } of Object.values(this.programs)) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
    // The card only finishes a program when it draws with it, which can take a second: a first picture that nobody sees, still behind the curtain.
    await step();
    this.render({ view: [0, 0, 64, 64], sprites: [], flying: [], puffs: [], decals: [], lights: [], wave: [0, 0, 0, 0], bend: 0, river: [1, 1, 1, 0], pits: [32, 32, 20, 1], cracks: [32, 32, 20, 1], lens: [32, 32, 30, 30], dry: [1, 0, 0, 0], sheet: Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), time: 0 }, 64, 64);
    this.finish();
    if (gl.getError() !== gl.NO_ERROR) throw new Error('setup');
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

  private free(t: Target): void { this.gl.deleteFramebuffer(t.fb); for (const x of t.tex) this.gl.deleteTexture(x); }

  private resize(width: number, height: number): NonNullable<Compositor['targets']> {
    const k = Math.min(1, WIDEST / width), w = Math.max(32, Math.round(width * k)), h = Math.max(32, Math.round(height * k)), { gl, canvas } = this;
    if (this.targets && canvas.width === w && canvas.height === h) return this.targets;
    if (this.targets) for (const t of [this.targets.shadow, this.targets.g, this.targets.lit, ...this.targets.bloom]) this.free(t);
    canvas.width = w; canvas.height = h;
    const hdr = gl.R11F_G11F_B10F;
    return (this.targets = { shadow: this.target(w, h, gl.R8), g: this.target(w, h, gl.SRGB8_ALPHA8, gl.RGBA8, gl.SRGB8_ALPHA8, gl.RGBA8), lit: this.target(w, h, hdr, hdr), bloom: [1, 2, 3, 4, 5].map((i) => this.target(Math.max(1, w >> i), Math.max(1, h >> i), hdr)) });
  }

  private use(name: keyof Compositor['programs'], to: Target | null, textures: Record<string, WebGLTexture>, values: Record<string, number | readonly number[]> = {}): void {
    const { gl, canvas } = this, { p, at } = this.programs[name];
    const place = (n: string): WebGLUniformLocation | null => { let l = at.get(n); if (l === undefined) { l = gl.getUniformLocation(p, n); at.set(n, l); } return l; };
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fb ?? null);
    gl.viewport(0, 0, to?.w ?? canvas.width, to?.h ?? canvas.height);
    Object.entries(textures).forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(this.atlas.includes(t) ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t); gl.uniform1i(place(n), i); });
    for (const [n, v] of Object.entries(values)) {
      if (typeof v === 'number') gl.uniform1f(place(n), v);
      else if (v.length === 2) gl.uniform2fv(place(n), v);
      else gl.uniform4fv(place(n), v);
    }
  }

  private warm = false;
  private full(): void { this.gl.bindVertexArray(this.plain); this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4); }
  private load(data: number[], fields = 12): number { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.instances); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); return data.length / fields; }
  private many(n: number, vao = this.crowd): void { this.gl.bindVertexArray(vao); this.gl.drawArraysInstanced(this.gl.TRIANGLE_STRIP, 0, 4, n); }

  render(f: Frame, width: number, height: number): void {
    // The driver only finishes a program when something is drawn with it: once each in the first picture, far outside, or the first explosion would stutter.
    if (!this.warm) {
      this.warm = true;
      const away = -1e6, sprite = [away, away, 1, 1, 0, 0, 0.001, 0.001, 0, 1, 0, 1, 0, 1, 0, 0];
      f = { ...f, sprites: [...f.sprites, ...sprite], flying: [...f.flying, ...sprite], puffs: [...f.puffs, away, away, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], decals: [...f.decals, away, away, 1, 1] };
    }
    const { gl } = this, { shadow, g, lit, bloom } = this.resize(width, height), { view, wave } = f, world = [this.marks.w, this.marks.h], [albedo, normal, emissive, shade] = this.atlas;
    if (f.decals.length > 0) {
      const n = this.load(Array.from({ length: (f.decals.length / 4) * 12 }, (_, i) => (i % 12 < 4 ? f.decals[Math.floor(i / 12) * 4 + (i % 12)] : 0)));
      this.use('decal', this.marks, {}, { world });
      // Marks lie over each other without ever adding up to more than black.
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); this.many(n); gl.disable(gl.BLEND);
    }
    const n = this.load(f.sprites, 16);
    this.use('shadow', shadow, { S: shade }, { view, lift: LIFT, onGround: 1, time: f.time });
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); this.many(n, this.army); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sheet);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f.sheet); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.use('ground', g, { A: this.ground[0], B: this.ground[1], S: shadow.tex[0], D: this.marks.tex[0], F: this.sheet }, { view, world, wave, river: f.river, busy: f.pits.length + f.cracks.length + f.dry.length > 0 ? 1 : 0, time: f.time });
    for (const k of ['pits', 'cracks', 'lens', 'dry'] as const) gl.uniform4fv(gl.getUniformLocation(this.programs.ground.p, k), Array.from({ length: MAX_PITS * 4 }, (_, i) => f[k][i] ?? 0));
    this.full();
    this.use('sprite', g, { A: albedo, B: normal, E: emissive, S: shade }, { view, lift: LIFT, onGround: 0, time: f.time });
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.many(n, this.army); gl.disable(gl.BLEND);

    const lights = f.lights.slice(0, MAX_LIGHTS), { p } = this.programs.light;
    this.use('light', lit, { A: g.tex[0], N: g.tex[1], E: g.tex[2], M: g.tex[3] }, { view, wave, lift: LIFT });
    gl.uniform1i(gl.getUniformLocation(p, 'count'), lights.length);
    if (lights.length > 0) { gl.uniform4fv(gl.getUniformLocation(p, 'P'), lights.flatMap((l) => [l.x, l.y, l.z, l.reach])); gl.uniform3fv(gl.getUniformLocation(p, 'K'), lights.flatMap((l) => [...l.color])); }
    this.full();
    if (f.puffs.length > 0) {
      const m = this.load(f.puffs);
      this.use('puff', lit, {}, { view });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.many(m); gl.disable(gl.BLEND);
    }
    if (f.flying.length > 0) {
      const m = this.load(f.flying, 16);
      this.use('fly', lit, { A: albedo, B: normal, E: emissive }, { view, lift: LIFT, onGround: 0 });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.many(m, this.army); gl.disable(gl.BLEND);
    }
    let from = lit.tex[1], fw = lit.w, fh = lit.h;
    for (const b of bloom) { this.use('down', b, { T: from }, { px: [0.5 / fw, 0.5 / fh] }); this.full(); from = b.tex[0]; fw = b.w; fh = b.h; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = bloom.length - 1; i > 0; i--) { this.use('up', bloom[i - 1], { T: bloom[i].tex[0] }, { px: [1 / bloom[i].w, 1 / bloom[i].h] }); this.full(); }
    gl.disable(gl.BLEND);
    this.use('final', null, { T: lit.tex[0], G: bloom[0].tex[0] }, { view, wave, bend: f.bend });
    this.full();
  }

  /** Waits for the card. For measurements only. */
  finish(): void { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  /** Gives the memory of the card back. */
  close(): void { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.canvas.remove(); }
}
