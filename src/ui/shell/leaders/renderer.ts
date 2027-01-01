import type { FactionId } from '../../../data';
import { LOOK } from './look';
import { FRAGMENT, VERTEX } from './shaders';

export interface Plates { plate: string; back: string; maps: string }
export interface Box { x: number; y: number; w: number; h: number }
interface Leader { textures: WebGLTexture[]; on: number; hover: number; flash: number; shown: number; box: Box }

/** Width of a plate over its height. */
const SHAPE = 1500 / 1320;

/** How a plate lies in a panel: it covers it, with the face where it can be seen, and air above the crown as long as the face stays above the middle or little below. x, y, width and height in the pixels of the panel. */
export function lay(face: [number, number], w: number, h: number, zoom = 1, crown?: number): Box {
  const W = Math.max(w, h * SHAPE) * zoom, H = W / SHAPE, hold = (v: number, least: number): number => Math.min(0, Math.max(least, v));
  const eyes = h * 0.31 - face[1] * H, y = crown === undefined ? eyes : Math.max(eyes, Math.min(h * 0.05 - crown * H, h * 0.54 - face[1] * H));
  return { x: hold(w * 0.5 - face[0] * W, w - W), y: hold(y, h - H), w: W, h: H };
}

/** Where a figure with tall headgear stands in a panel that is wide for its height: smaller than the ground behind it, whole from the crown to the mouth, above the lettering. */
export function stand(ground: Box, face: [number, number], w: number, h: number, zoom: number, crown: number): Box {
  const H = Math.min(ground.h, h * 1.06 * zoom), W = H * SHAPE;
  if (H === ground.h) return ground;
  return { x: Math.min(Math.max(0, w - W), Math.max(Math.min(0, w - W), w * 0.5 - face[0] * W)), y: h * 0.05 - crown * H, w: W, h: H };
}

/** Whether the browser draws on a real card: on a processor the plates would only stutter. */
export function onCard(): boolean {
  const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!g) return false;
  const info = g.getExtension('WEBGL_debug_renderer_info'), name = info ? String(g.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  g.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(name);
}

/** Draws the leaders into the panels of the page: one canvas over all of them, one call for each. */
export class LeaderStage {
  readonly canvas = document.createElement('canvas');
  chosen: FactionId = 'analyticals';
  hovered: FactionId | null = null;
  gaze: [number, number] = [0, 0];
  calm = false;
  lost = false;
  /** Bytes on the card, and milliseconds the last picture took to hand over. */
  memory = 0;
  cost = 0;
  private readonly g: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly at: Record<string, WebGLUniformLocation | null> = {};
  private readonly leaders = new Map<FactionId, Leader>();
  private eyes: [number, number] = [0, 0];
  private last = 0;
  private scale = 1;

  constructor() {
    const g = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!g) throw new Error('leaders: no card');
    this.g = g;
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
    const part = (kind: number, text: string): WebGLShader => { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); return s; };
    const p = this.program = g.createProgram();
    g.attachShader(p, part(g.VERTEX_SHADER, VERTEX)); g.attachShader(p, part(g.FRAGMENT_SHADER, FRAGMENT)); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`leaders: ${g.getProgramInfoLog(p)}`);
    g.useProgram(p);
    for (let i = 0; i < (g.getProgramParameter(p, g.ACTIVE_UNIFORMS) as number); i++) { const { name } = g.getActiveUniform(p, i)!; this.at[name] = g.getUniformLocation(p, name); }
    ['plate', 'back', 'maps'].forEach((name, i) => g.uniform1i(this.at[name], i));
  }

  async add(faction: FactionId, plates: Plates): Promise<void> {
    const g = this.g, pictures = await Promise.all([plates.plate, plates.back, plates.maps].map(async (url) => {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(`leaders: ${faction}`);
      return createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none' });
    }));
    if (this.lost) return;
    const textures = pictures.map((picture, i) => {
      const t = g.createTexture()!;
      g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, picture);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      // Smaller copies for small panels; the maps are read between their rows and do without.
      if (i < 2) { g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); } else g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      this.memory += picture.width * picture.height * 4 * (i < 2 ? 4 / 3 : 1);
      picture.close();
      return t;
    });
    this.leaders.set(faction, { textures, on: 0, hover: 0, flash: 1, shown: 0, box: { x: 0, y: 0, w: 0, h: 0 } });
  }

  /** Pixels of the display for each px of the page, as last measured. */
  density = 1;
  /** True when the canvas has another size now. That has emptied it, so whoever asked draws again at once: `frame()` with the same time moves nothing on. */
  resize(w: number, h: number, density: number): boolean {
    this.density = density; this.scale = Math.min(2, density);
    const { canvas } = this, W = Math.max(1, Math.round(w * this.scale)), H = Math.max(1, Math.round(h * this.scale));
    if (canvas.width === W && canvas.height === H) return false;
    if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
    return true;
  }

  choose(f: FactionId): void {
    if (f === this.chosen) return;
    this.chosen = f;
    const leader = this.leaders.get(f);
    if (leader && !this.calm) leader.flash = 0;
  }

  /** Where the panel of a side is now, in the pixels of the page and measured from the canvas. */
  place(f: FactionId, box: Box): void { const leader = this.leaders.get(f); if (leader) leader.box = box; }

  frame(now: number, slant: number): void {
    const g = this.g, began = performance.now(), dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0.016), ease = (rate: number): number => (this.calm ? 1 : 1 - Math.exp(-dt * rate));
    this.last = now;
    if (this.lost) return;
    this.eyes = this.eyes.map((v, i) => v + ((this.calm ? 0 : this.gaze[i]) - v) * ease(4)) as [number, number];
    g.viewport(0, 0, this.canvas.width, this.canvas.height);
    g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
    g.uniform2f(this.at.view, this.canvas.width / this.scale, this.canvas.height / this.scale);
    g.uniform1f(this.at.slant, slant); g.uniform1f(this.at.time, (this.calm ? 0 : now / 1000) % 3600); g.uniform1f(this.at.drift, this.calm ? 0 : 1);
    // The chosen one is drawn last and lies over the edges of the others.
    const order = [...this.leaders].sort((a, b) => a[1].on - b[1].on);
    order.forEach(([f, l]) => {
      const { face, crown, tone, rise } = LOOK[f], { x, y, w, h } = l.box, near = this.chosen === f ? 1 : 0;
      l.on += (near - l.on) * ease(7); l.hover += ((this.hovered === f ? 1 : 0) - l.hover) * ease(9); l.shown += (1 - l.shown) * ease(3.5); l.flash = Math.min(1, l.flash + dt / 0.9);
      if (w < 2 || h < 2) return;
      // A leaning panel needs a little more of the plate on both sides.
      const wide = w + slant, zoom = 1.045 + 0.02 * l.hover + 0.015 * l.on, fit = lay(face, wide, h, zoom, crown), own = crown === undefined ? fit : stand(fit, face, wide, h, zoom, crown);
      l.textures.forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
      g.uniform4f(this.at.box, x, y, w, h); g.uniform4f(this.at.fit, fit.x - slant / 2, fit.y, fit.w, fit.h); g.uniform4f(this.at.own, own.x - slant / 2, own.y, own.w, own.h);
      g.uniform2f(this.at.gaze, -this.eyes[0], -this.eyes[1]); g.uniform3f(this.at.tone, ...tone); g.uniform2f(this.at.rise, ...rise);
      g.uniform1f(this.at.on, l.on); g.uniform1f(this.at.hover, l.hover); g.uniform1f(this.at.flash, l.flash); g.uniform1f(this.at.shown, l.shown); g.uniform1f(this.at.seed, tone[1] * 7);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    });
    this.cost = performance.now() - began;
  }

  /** Nothing of it stays on the card. */
  close(): void {
    for (const { textures } of this.leaders.values()) textures.forEach((t) => this.g.deleteTexture(t));
    this.leaders.clear(); this.g.deleteProgram(this.program); this.memory = 0; this.lost = true;
    this.g.getExtension('WEBGL_lose_context')?.loseContext();
    this.canvas.remove();
  }
}
