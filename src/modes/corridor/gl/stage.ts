import { CHANNELS, LIFT, PAGE } from '../../../render/stage2/atlas';
import { QUILT, quilt, type Land } from '../../../render/stage2/land';
import { LOW, paint, type Painting } from '../../../render/stage2/painter';
import { DECAL_FS, DECAL_VS, DOWN_FS, FULL_VS, LIGHT_FS, MAX_LIGHTS, MAX_PITS, PUFF_VS, SHADOW_FS, TUFT_FS, TUFT_VS, UP_FS } from '../../../render/stage2/shaders';
import { MAP_H, MAP_W, WORLD_H, WORLD_W } from '../../../engine/constants';
import { quality, type Metal } from '../../../render/quality';
import { Figures } from './figures';
import { CUT, picture, type Pack } from './pack';
import { CORNER, KNOTS, RIBBONS } from './ribbons';
import { BAND_FS, BAND_VS, DUSK_FS, LEANING_VS, MARK_FS, MARK_VS, STRUCK_FS, TAG_FS, TAG_VS, TINTED_FS, SPARED_FS } from './shaders';

type GL = WebGL2RenderingContext;
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture[]; w: number; h: number }
interface Program { p: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }

/** Most of each kind in one picture. Whatever comes after is left out: nothing here ever grows. */
export const MOST = { sprites: 420, puffs: 1500, marks: 160, tags: 520, decals: 24 } as const;

/** One list of instances: a fixed piece of memory here and one of the same size on the card. */
export class List {
  n = 0;
  readonly data: Float32Array;
  buffer!: WebGLBuffer; vao!: WebGLVertexArrayObject;
  constructor(readonly fields: number, readonly most: number) { this.data = new Float32Array(fields * 4 * most); }
}

const SOURCES = { shadow: [LEANING_VS, SHADOW_FS], decal: [DECAL_VS, DECAL_FS], ground: [FULL_VS, TINTED_FS], mark: [MARK_VS, MARK_FS], sprite: [LEANING_VS, STRUCK_FS], light: [FULL_VS, LIGHT_FS], tuft: [TUFT_VS, TUFT_FS], puff: [PUFF_VS, SPARED_FS], down: [FULL_VS, DOWN_FS], up: [FULL_VS, UP_FS], final: [FULL_VS, DUSK_FS], band: [BAND_VS, BAND_FS], tag: [TAG_VS, TAG_FS] } as const;
type Pass = keyof typeof SOURCES;
function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p); return p;
}
/**
 * Draws a match of the corridor. The programs for ground, bodies and light are those of the big maps, read and never changed;
 * what surrounds them is made for one thing: after `ready` not a single object is created for a picture.
 */
export class Stage {
  readonly gl: GL;
  private readonly programs: Record<Pass, Program>;
  private readonly atlas: WebGLTexture[] = [];
  /** Roughness and wear of the field, or null: then the finish is guessed. */
  private mask: WebGLTexture | null = null;
  private asked = false; private sets: { set: string; first: number; height: number }[] = []; private pages = 0;
  /** Most that the sharpness of the match allows for metal and stone. */
  finest: Metal = 2;
  get level(): Metal { const want = quality.fixed ?? (quality.metal ? this.finest : 0); return want === 2 && !this.mask ? 1 : want; }
  private painting!: Painting;
  private readonly quilt: WebGLTexture; private readonly water: WebGLTexture; private readonly none: WebGLTexture; private readonly glyphs: WebGLTexture;
  private readonly marksOn: Target;
  private readonly plain: WebGLVertexArrayObject; private readonly scrub: WebGLVertexArrayObject;
  private readonly tufts: number;
  private shadow!: Target; private g!: Target; private lit!: Target; private readonly bloom: Target[] = [];
  /** The same place without the parts that marks must not write. */
  private gMark!: WebGLFramebuffer;
  private width = 0; private height = 0;

  readonly sprites = new List(5, MOST.sprites); readonly puffs = new List(3, MOST.puffs); readonly marks = new List(4, MOST.marks); readonly tags = new List(4, MOST.tags); readonly decals = new List(1, MOST.decals);
  /** Sprites drawn from first to last: `order` puts those further north first. */
  private readonly depth = new Float32Array(MOST.sprites); private readonly order = new Int16Array(MOST.sprites); private readonly sorted = new Float32Array(MOST.sprites * 20);
  /** Ribbons of light, whole strips after each other, and how many there are. */
  readonly bands = new Float32Array(RIBBONS * KNOTS * 2 * CORNER); ribbons = 0; private readonly bandOn: WebGLVertexArrayObject; private readonly bandBuffer: WebGLBuffer;
  /** The dark around a great blow: place, radius, strength. */
  readonly dusk = new Float32Array(4);
  lights = 0; private readonly lightP = new Float32Array(MAX_LIGHTS * 4); private readonly lightK = new Float32Array(MAX_LIGHTS * 3);
  /** Place and size of the view, px of the world. */
  readonly view = new Float32Array(4);
  readonly wave = new Float32Array(4); readonly tint = new Float32Array(3); bend = 1;
  /** The front only bends the picture and leaves ground and light as they are. */
  clearWave = false; private readonly noWave = new Float32Array(4);
  readonly pits = new Float32Array(MAX_PITS * 4); readonly cracks = new Float32Array(MAX_PITS * 4); private readonly lens = new Float32Array(MAX_PITS * 4); private readonly dry = new Float32Array(MAX_PITS * 4);
  readonly table = new Float32Array(MAP_W * MAP_H * 4); tableNew = true;
  draws = 0;
  /** The heroes, drawn anew for every picture. Corner of each one's cell in px of the picture. */
  readonly figures: Figures; private readonly corners = new Int32Array(12);
  private cuts = new Float32Array(0);

  constructor(readonly canvas: HTMLCanvasElement, private readonly land: Land, glyphs: HTMLCanvasElement, force = false) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: false, powerPreference: 'high-performance', desynchronized: false });
    if (!gl || (!gl.getExtension('EXT_color_buffer_float') && !force)) throw new Error('webgl2');
    this.gl = gl;
    this.programs = Object.fromEntries(Object.entries(SOURCES).map(([name, [vs, fs]]) => [name, { p: link(gl, vs, fs), at: {} }])) as Record<Pass, Program>;
    this.figures = new Figures(gl);
    const corner = gl.createBuffer(), corners = (): void => { gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
    gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.plain = gl.createVertexArray(); gl.bindVertexArray(this.plain); corners();
    for (const l of [this.sprites, this.puffs, this.marks, this.tags, this.decals]) {
      l.vao = gl.createVertexArray(); l.buffer = gl.createBuffer(); gl.bindVertexArray(l.vao); corners();
      gl.bindBuffer(gl.ARRAY_BUFFER, l.buffer); gl.bufferData(gl.ARRAY_BUFFER, l.data.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 1; i <= l.fields; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, l.fields * 16, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
    }
    this.bandOn = gl.createVertexArray(); this.bandBuffer = gl.createBuffer(); gl.bindVertexArray(this.bandOn); gl.bindBuffer(gl.ARRAY_BUFFER, this.bandBuffer); gl.bufferData(gl.ARRAY_BUFFER, this.bands.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, n, from] of [[0, 4, 0], [1, 4, 4], [2, 2, 8]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, CORNER * 4, from * 4); }
    const strip = new Uint16Array(RIBBONS * (KNOTS - 1) * 6); for (let r = 0, i = 0; r < RIBBONS; r++) for (let k = 0; k < KNOTS - 1; k++) { const v = (r * KNOTS + k) * 2; for (const c of [0, 1, 2, 2, 1, 3]) strip[i++] = v + c; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, strip, gl.STATIC_DRAW);
    this.scrub = gl.createVertexArray(); gl.bindVertexArray(this.scrub); corners();
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(land.tufts), gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(1, 1);
    this.tufts = land.tufts.length / 4;
    this.marksOn = this.target(WORLD_W, WORLD_H, [gl.RGBA8]); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    this.quilt = this.texture(true); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT);
    gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA8, QUILT, QUILT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, QUILT, QUILT, gl.RGBA, gl.UNSIGNED_BYTE, quilt()); gl.generateMipmap(gl.TEXTURE_2D);
    this.water = this.texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, MAP_W, MAP_H);
    this.none = this.texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    this.glyphs = this.texture(true); gl.texStorage2D(gl.TEXTURE_2D, 4, gl.RGBA8, glyphs.width, glyphs.height); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, glyphs.width, glyphs.height, gl.RGBA, gl.UNSIGNED_BYTE, glyphs); gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** The ground and the programs: the same for every match. Ends with a small picture that nobody sees, for which the card finishes its programs. */
  async ground(tell: (share: number) => void): Promise<void> {
    const { gl } = this, step = (): Promise<void> => new Promise((done) => { setTimeout(done); });
    this.painting = await paint(gl, this.land, this.plain, step); tell(0.6);
    const parallel = gl.getExtension('KHR_parallel_shader_compile'), all = Object.values(this.programs);
    for (let i = 0; parallel && i < 1200 && ![...all.map((q) => q.p), ...this.figures.programs].every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)); i++) await new Promise((done) => { setTimeout(done, 8); });
    for (const q of all) {
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(q.p) || 'program');
      const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(q.p, i)!.name.replace('[0]', ''); q.at[name] = gl.getUniformLocation(q.p, name); }
    }
    this.settle(); this.figures.settle(); tell(0.8); await step();
    this.resize(64, 40); this.begin(); this.view.set([0, 0, 640, 400]); this.wave[3] = 0.5; this.cracks[2] = 20; this.decal(-900, -900, 10, 0.1);
    this.puff(9, 9, 5, 0, 5, 0, 0, 0, 1, 1, 1, 1); this.mark(0, 0, 9, 9, 5, 0, 0, 1, 1, 1, 1, 1); for (const l of [this.sprites, this.tags]) { l.data.fill(0, 0, 20); l.n = 1; } this.ribbons = 1;
    this.render(0); this.finish(); this.wipe(); tell(1); await step();
  }
  /** As new, for the next match. */
  wipe(): void { const { gl } = this; this.begin(); this.decals.n = 0; this.wave.fill(0); this.dusk.fill(0); this.table.fill(0); this.tableNew = true; gl.bindFramebuffer(gl.FRAMEBUFFER, this.marksOn.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

  /** Brings the pictures onto the card, paints the ground, and has every program draw once, far outside: behind the curtain, so that the first great blow of a match costs nothing. */
  async cast(pack: Pack, who: readonly number[], tell: (share: number) => void): Promise<void> {
    const { gl } = this, step = (): Promise<void> => new Promise((done) => { setTimeout(done); });
    this.wipe(); for (const t of this.atlas) gl.deleteTexture(t); this.atlas.length = 0; if (this.mask) { gl.deleteTexture(this.mask); this.mask = null; }
    for (let c = 0; c < CHANNELS.length; c++) {
      const name = CHANNELS[c], t = this.texture(true, gl.TEXTURE_2D_ARRAY), few = name === 'emissive', k = name === 'shadow' ? 2 : 1;
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4 - (k - 1), few ? gl.RGB565 : name === 'diffuse' ? gl.SRGB8_ALPHA8 : gl.RGBA8, PAGE.w / k, PAGE.h / k, pack.pages);
      for (const { first, height, images } of pack.parts) {
        for (let y = 0; y < height; y += PAGE.h) {
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y / k);
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, first + y / PAGE.h, PAGE.w / k, Math.floor(Math.min(PAGE.h, height - y) / k), 1, few ? gl.RGB : gl.RGBA, few ? gl.UNSIGNED_SHORT_5_6_5 : gl.UNSIGNED_BYTE, images[name]);
          await step();
        }
        images[name].close();
      }
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      this.atlas.push(t); tell((c + 1) / 4);
    }
    this.sets = pack.parts.map(({ set, first, height }) => ({ set, first, height })); this.pages = pack.pages; this.asked = false;
    if (gl.getError() !== gl.NO_ERROR) throw new Error('atlas');
    if (pack.parts.every((p) => p.mask)) { this.asked = true; this.wear(pack.parts.map((p) => p.mask!)); }
    this.cuts = new Float32Array(pack.cuts); await step(); this.figures.dress(pack.suits, who);
  }

  /** Brings the pictures of roughness and wear onto the card. Without room for them the finish is guessed. */
  private wear(masks: readonly ImageBitmap[]): void {
    const { gl } = this, kind = gl.TEXTURE_2D_ARRAY, t = this.texture(true, kind); gl.texStorage3D(kind, 3, gl.RGB565, PAGE.w / 2, PAGE.h / 2, this.pages);
    for (const [i, { first, height }] of this.sets.entries()) {
      for (let y = 0; y < height; y += PAGE.h) { gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y / 2); gl.texSubImage3D(kind, 0, 0, 0, first + y / PAGE.h, PAGE.w / 2, Math.floor(Math.min(PAGE.h, height - y) / 2), 1, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, masks[i]); }
      masks[i].close();
    }
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.generateMipmap(kind); if (gl.getError() !== gl.NO_ERROR) gl.deleteTexture(t); else this.mask = t;
  }
  /** They come when they are wanted for the first time, and go when the match gets less sharp. */
  tend(): void {
    const want = quality.fixed ?? (quality.metal ? this.finest : 0);
    if (this.finest < 2 && quality.fixed === null && this.mask) { this.gl.deleteTexture(this.mask); this.mask = null; this.asked = false; }
    if (want !== 2 || this.asked || this.sets.length === 0) return; // The rehearsal before the first match has nothing to dress.
    this.asked = true;
    void Promise.all(this.sets.map(({ set }) => picture(set, 'mask'))).then((masks) => { if ((quality.fixed ?? this.finest) === 2 && !this.mask) this.wear(masks); else for (const m of masks) m.close(); }).catch(() => undefined);
  }

  /** What never changes is told to the programs once. */
  private settle(): void {
    const { gl, land: { mood } } = this, long = Math.hypot(...LOW), four: Record<string, readonly number[]> = { deepC: mood.deep, shallowC: mood.shallow, mirrorC: mood.mirror, glintC: mood.glint, scrubC: mood.scrub, sunC: mood.sun, skyC: mood.sky, bounceC: mood.bounce, darkC: mood.dark, brightC: mood.bright };
    const units: Record<string, Record<string, number>> = { shadow: { S: 0 }, ground: { A: 0, B: 1, S: 2, D: 3, F: 4, G: 5, Q: 6 }, tuft: { A: 0, B: 1, Q: 2 }, sprite: { A: 0, B: 1, E: 2, S: 3, FA: 4, FN: 5, FE: 6, FM: 7, R: 8 }, light: { A: 0, N: 1, E: 2, M: 3, Q: 4 }, puff: { M: 0 }, band: { M: 0 }, down: { T: 0 }, up: { T: 0 }, final: { T: 0, G: 1, A: 2, E: 3, V: 4, Q: 5, B: 6 }, tag: { T: 0 } };
    for (const [name, { p, at }] of Object.entries(this.programs)) {
      gl.useProgram(p);
      for (const [n, v] of Object.entries(four)) if (at[n]) gl.uniform4f(at[n], v[0], v[1], v[2], 1);
      if (at.low) gl.uniform4f(at.low, LOW[0] / long, LOW[1] / long, LOW[2] / long, 0);
      if (at.world) gl.uniform2f(at.world, WORLD_W, WORLD_H);
      if (at.lift) gl.uniform1f(at.lift, LIFT);
      // The water runs, but no high water ever comes.
      if (at.river) gl.uniform4f(at.river, 1, -9, 1, 0);
      if (at.onGround) gl.uniform1f(at.onGround, name === 'shadow' ? 1 : 0);
      for (const [n, u] of Object.entries(units[name] ?? {})) if (at[n]) gl.uniform1i(at[n], u);
    }
  }

  private texture(mips = false, kind: number = this.gl.TEXTURE_2D): WebGLTexture {
    const { gl } = this, t = gl.createTexture();
    gl.bindTexture(kind, t); gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const [k, v] of [[gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(kind, k, v);
    return t;
  }
  private target(w: number, h: number, formats: readonly number[]): Target {
    const { gl } = this, fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const tex = formats.map((f, i) => { const t = this.texture(); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; });
    gl.drawBuffers(formats.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, tex, w, h };
  }

  /** Px of the picture. Only when the window or the quality changes. True when it has others now: the card has thrown the picture away, and whoever asked draws it again. */
  resize(w: number, h: number): boolean {
    if (this.width === w && this.height === h) return false;
    const { gl, canvas } = this, hdr = gl.R11F_G11F_B10F;
    if (this.width) { for (const t of [this.shadow, this.g, this.lit, ...this.bloom]) { gl.deleteFramebuffer(t.fb); for (const x of t.tex) gl.deleteTexture(x); } gl.deleteFramebuffer(this.gMark); this.bloom.length = 0; }
    if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h; this.width = w; this.height = h;
    this.shadow = this.target(w, h, [gl.R8]); this.g = this.target(w, h, [gl.SRGB8_ALPHA8, gl.RGBA8, gl.SRGB8_ALPHA8, gl.RGBA8]); this.lit = this.target(w, h, [hdr, hdr]);
    for (let i = 1; i <= 5; i++) this.bloom.push(this.target(Math.max(1, w >> i), Math.max(1, h >> i), [hdr]));
    this.gMark = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.gMark);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.g.tex[0], 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, this.g.tex[2], 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE, gl.COLOR_ATTACHMENT2]);
    return true;
  }

  // ---- what a picture is made of -----------------------------------------------------------

  begin(): void { this.sprites.n = this.puffs.n = this.marks.n = this.tags.n = this.lights = this.ribbons = 0; this.pits.fill(0); this.cracks.fill(0); this.figures.begin(); }

  /** A sprite of the pack by its number, at a place of the ground; those with a greater `depth` cover the others. `sx`, `sy`: larger or smaller around that place; `lx`, `ly`: px aside for each px above it. */
  sprite(cut: number, x: number, y: number, depth: number, flash = 0, glow = 1, high = 0, opacity = 1, edge = 1, style = 0, amount = 0, sx = 1, sy = 1, lx = 0, ly = 0): void {
    const l = this.sprites; if (l.n >= l.most || cut < 0) return;
    const c = cut * CUT, d = l.data, q = this.cuts, i = l.n * 20;
    d[i] = x + q[c] * sx; d[i + 1] = y + q[c + 1] * sy; d[i + 2] = q[c + 2] * sx; d[i + 3] = q[c + 3] * sy; d[i + 16] = lx; d[i + 17] = ly; d[i + 18] = y; d[i + 19] = 0; d[i + 4] = q[c + 4]; d[i + 5] = q[c + 5]; d[i + 6] = q[c + 6]; d[i + 7] = q[c + 7];
    d[i + 8] = flash; d[i + 9] = glow; d[i + 10] = high; d[i + 11] = opacity; d[i + 12] = q[c + 8]; d[i + 13] = edge; d[i + 14] = style; d[i + 15] = amount;
    this.depth[l.n++] = depth;
  }
  /** Hero number `i` at a place of the ground, `high` px above it, bent by its skin; `seen` is also the strength of its shadow. The colour is that of the light on its edges. */
  figure(i: number, skin: Float32Array, feet: Float32Array, drift: Float32Array, x: number, y: number, high: number, seen: number, r: number, g: number, b: number, time: number): void {
    const { figures: f, view, corners } = this, { s, ground, feet: at, lifted } = f, o = i * 4; f.put(i, skin, (x - view[0]) * s, (y - view[1]) * s, high, r, g, b, drift, time); corners[i * 2] = f.corner[0]; corners[i * 2 + 1] = f.corner[1];
    ground[o] = x; ground[o + 1] = y; ground[o + 3] = seen; at[o] = feet[0]; at[o + 1] = feet[1]; at[o + 2] = feet[2]; at[o + 3] = feet[3]; lifted[o] = feet[4]; lifted[o + 1] = feet[5];
  }
  /** The picture of that hero, so many px of the world aside from where it stands: once as itself, and again for whatever follows it. `line`: px of the window that its outline is wide. */
  copy(i: number, dx: number, dy: number, depth: number, flash: number, glow: number, opacity: number, edge: number, style: number, amount: number, hue: number, line: number): void {
    const l = this.sprites; if (l.n >= l.most) return; const { cw, ch, s } = this.figures, d = l.data, o = l.n * 20, x = this.corners[i * 2] + Math.round(dx * s), y = this.corners[i * 2 + 1] + Math.round(dy * s);
    d[o] = this.view[0] + x / s; d[o + 1] = this.view[1] + y / s; d[o + 2] = cw / s; d[o + 3] = ch / s; d[o + 4] = (i % 3) * cw - x; d[o + 5] = Math.floor(i / 3) * ch - (this.height - y - ch); d[o + 6] = line; d[o + 7] = hue;
    d[o + 8] = flash; d[o + 9] = glow; d[o + 10] = 0; d[o + 11] = opacity; d[o + 12] = -1 - i; d[o + 13] = edge; d[o + 14] = style; d[o + 15] = amount; d[o + 16] = d[o + 17] = d[o + 18] = d[o + 19] = 0; this.depth[l.n++] = depth;
  }
  puff(x: number, y: number, ax: number, ay: number, wide: number, kind: number, age: number, seed: number, r: number, g: number, b: number, a: number): void {
    const l = this.puffs; if (l.n >= l.most) return;
    const d = l.data, i = l.n++ * 12; d[i] = x; d[i + 1] = y; d[i + 2] = ax; d[i + 3] = ay; d[i + 4] = wide; d[i + 5] = kind; d[i + 6] = age; d[i + 7] = seed; d[i + 8] = r; d[i + 9] = g; d[i + 10] = b; d[i + 11] = a;
  }
  /** `r2`: inner radius, half width of a bar, or half the angle of a fan. */
  mark(kind: number, form: number, x: number, y: number, r: number, r2: number, turn: number, progress: number, cr: number, cg: number, cb: number, a: number, own = 0, more = 0, spare = 0): void {
    const l = this.marks; if (l.n >= l.most) return;
    const d = l.data, i = l.n++ * 16; d[i] = x; d[i + 1] = y; d[i + 2] = r; d[i + 3] = r2; d[i + 4] = turn; d[i + 5] = form; d[i + 6] = progress; d[i + 7] = kind; d[i + 8] = cr; d[i + 9] = cg; d[i + 10] = cb; d[i + 11] = a; d[i + 12] = own; d[i + 13] = more; d[i + 14] = spare; d[i + 15] = 0;
  }
  /** Middle and half size in px of the picture. */
  tag(kind: number, x: number, y: number, w: number, h: number, a0: number, a1: number, a2: number, a3: number, r: number, g: number, b: number, a: number, turn = 0, more = 0): void {
    const l = this.tags; if (l.n >= l.most) return;
    const d = l.data, i = l.n++ * 16; d[i] = x; d[i + 1] = y; d[i + 2] = w; d[i + 3] = h; d[i + 4] = a0; d[i + 5] = a1; d[i + 6] = a2; d[i + 7] = a3; d[i + 8] = r; d[i + 9] = g; d[i + 10] = b; d[i + 11] = a; d[i + 12] = turn; d[i + 13] = kind; d[i + 14] = more; d[i + 15] = 0;
  }
  light(x: number, y: number, z: number, reach: number, r: number, g: number, b: number): void {
    if (this.lights >= MAX_LIGHTS) return;
    const i = this.lights++; this.lightP[i * 4] = x; this.lightP[i * 4 + 1] = y; this.lightP[i * 4 + 2] = z; this.lightP[i * 4 + 3] = reach; this.lightK[i * 3] = r; this.lightK[i * 3 + 1] = g; this.lightK[i * 3 + 2] = b;
  }
  /** A burn that stays: radius, depth of the hole 0-1. */
  decal(x: number, y: number, r: number, deep: number): void { const l = this.decals; if (l.n >= l.most) return; const d = l.data, i = l.n++ * 4; d[i] = x; d[i + 1] = y; d[i + 2] = r; d[i + 3] = Math.floor(deep * 100) + Math.random() * 0.99; }

  // ---- drawing -----------------------------------------------------------------------------

  private on(name: keyof Stage['programs'], fb: WebGLFramebuffer | null, w: number, h: number): Program['at'] { const { gl } = this, q = this.programs[name]; gl.useProgram(q.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); return q.at; }
  private bind(unit: number, t: WebGLTexture, array = false): void { const { gl } = this; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t); }
  private full(): void { const { gl } = this; gl.bindVertexArray(this.plain); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); this.draws++; }
  private many(l: List): void { const { gl } = this; if (l.n === 0) return; gl.bindVertexArray(l.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.n); this.draws++; }
  private load(l: List, data = l.data): void { const { gl } = this; if (l.n === 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, l.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, l.n * l.fields * 4); }

  private sort(): void {
    const { order, depth, sorted } = this, { n, data } = this.sprites;
    for (let i = 0; i < n; i++) { let j = i - 1; const d = depth[i]; while (j >= 0 && depth[order[j]] > d) { order[j + 1] = order[j]; j--; } order[j + 1] = i; }
    for (let i = 0; i < n; i++) { const from = order[i] * 20, to = i * 20; for (let k = 0; k < 20; k++) sorted[to + k] = data[from + k]; }
  }

  render(time: number): void {
    const { gl, view, wave, width: w, height: h, shadow, g, lit, bloom } = this; let at: Program['at'];
    this.tend(); this.draws = 0; const metal = this.level;
    if (this.decals.n > 0) { this.load(this.decals); this.on('decal', this.marksOn.fb, WORLD_W, WORLD_H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); this.many(this.decals); gl.disable(gl.BLEND); this.decals.n = 0; }
    this.sort(); this.load(this.sprites, this.sorted); this.load(this.marks); this.load(this.puffs); this.load(this.tags);

    this.figures.draw(); const drawn = this.figures.draws; this.draws += drawn;
    at = this.on('shadow', shadow.fb, w, h); gl.uniform4fv(at.view, view); this.bind(0, this.atlas[3], true);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); this.many(this.sprites); if (drawn > 0) { this.figures.shadows(view, this.plain); this.draws++; } gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);

    if (this.tableNew) { this.tableNew = false; this.bind(5, this.water); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAP_W, MAP_H, gl.RGBA, gl.FLOAT, this.table); }
    at = this.on('ground', g.fb, w, h); gl.uniform4fv(at.view, view); gl.uniform4fv(at.wave, this.clearWave ? this.noWave : wave); gl.uniform3fv(at.tint, this.tint); gl.uniform1f(at.time, time); gl.uniform1f(at.metalOn, metal);
    let busy = 0; for (let i = 2; i < MAX_PITS * 4; i += 4) if (this.pits[i] !== 0 || this.cracks[i] !== 0) busy = 1;
    gl.uniform1f(at.busy, busy); if (busy) { gl.uniform4fv(at.pits, this.pits); gl.uniform4fv(at.cracks, this.cracks); gl.uniform4fv(at.lens, this.lens); gl.uniform4fv(at.dry, this.dry); }
    this.bind(0, this.painting.color); this.bind(1, this.painting.form); this.bind(2, shadow.tex[0]); this.bind(3, this.marksOn.tex[0]); this.bind(4, this.none); this.bind(5, this.water); this.bind(6, this.quilt);
    this.full();
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    if (this.tufts > 0) { at = this.on('tuft', g.fb, w, h); gl.uniform4fv(at.view, view); gl.uniform1f(at.time, time); this.bind(2, this.quilt); gl.bindVertexArray(this.scrub); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.tufts); this.draws++; }
    if (this.marks.n > 0) { at = this.on('mark', this.gMark, w, h); gl.uniform4fv(at.view, view); gl.uniform1f(at.time, time); this.many(this.marks); }
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    at = this.on('sprite', g.fb, w, h); gl.uniform4fv(at.view, view); gl.uniform1f(at.time, time); for (let i = 0; i < 4; i++) this.bind(i, this.atlas[i], true); this.figures.bind(4); this.bind(8, this.mask ?? this.atlas[0], true); gl.uniform1f(at.metalOn, metal); gl.uniform2f(at.cell, this.figures.cw, this.figures.ch); this.many(this.sprites);
    gl.disable(gl.BLEND);

    at = this.on('light', lit.fb, w, h); gl.uniform4fv(at.view, view); gl.uniform4fv(at.wave, this.clearWave ? this.noWave : wave); gl.uniform1f(at.time, time); gl.uniform1i(at.count, this.lights); gl.uniform1f(at.metalOn, metal);
    if (this.lights > 0) { gl.uniform4fv(at.P, this.lightP); gl.uniform3fv(at.K, this.lightK); }
    for (let i = 0; i < 4; i++) this.bind(i, g.tex[i]); this.bind(4, this.quilt); this.full();
    if (this.puffs.n > 0) { at = this.on('puff', lit.fb, w, h); gl.uniform4fv(at.view, view); this.bind(0, g.tex[3]); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.many(this.puffs); gl.disable(gl.BLEND); }
    if (this.ribbons > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bandBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bands, 0, this.ribbons * KNOTS * 2 * CORNER); at = this.on('band', lit.fb, w, h); gl.uniform4fv(at.view, view); gl.uniform1f(at.time, time); this.bind(0, g.tex[3]);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.bandOn); gl.drawElements(gl.TRIANGLES, this.ribbons * (KNOTS - 1) * 6, gl.UNSIGNED_SHORT, 0); this.draws++; gl.disable(gl.BLEND);
    }

    let from = lit.tex[1], fw = lit.w, fh = lit.h;
    for (let i = 0; i < bloom.length; i++) { const b = bloom[i]; at = this.on('down', b.fb, b.w, b.h); gl.uniform2f(at.px, 0.5 / fw, 0.5 / fh); this.bind(0, from); this.full(); from = b.tex[0]; fw = b.w; fh = b.h; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = bloom.length - 1; i > 0; i--) { const b = bloom[i], to = bloom[i - 1]; at = this.on('up', to.fb, to.w, to.h); gl.uniform2f(at.px, 1 / b.w, 1 / b.h); this.bind(0, b.tex[0]); this.full(); }
    gl.disable(gl.BLEND);
    at = this.on('final', null, w, h); gl.uniform4fv(at.view, view); gl.uniform4fv(at.wave, wave); gl.uniform1f(at.time, time); gl.uniform1f(at.bend, this.bend); gl.uniform4fv(at.dusk, this.dusk);
    this.bind(0, lit.tex[0]); this.bind(1, bloom[0].tex[0]); this.bind(2, g.tex[0]); this.bind(3, g.tex[2]); this.bind(4, this.none); this.bind(5, this.quilt); this.bind(6, g.tex[3]); this.full();
    if (this.tags.n > 0) { at = this.on('tag', null, w, h); gl.uniform2f(at.size, w, h); gl.uniform1f(at.time, time); this.bind(0, this.glyphs); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.many(this.tags); gl.disable(gl.BLEND); }
  }

  /** Waits for the card. While loading and for measurements only. */
  finish(): void { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  get error(): number { return this.gl.getError(); }
}
