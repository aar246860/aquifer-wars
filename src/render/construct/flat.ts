import type { Sim } from '../../engine/sim';
import type { BuildingType } from '../../data';
import type { Building, PlayerId } from '../../engine/types';
import type { Effects } from '../effects';
import type { Sprite } from '../mesh';
import { silhouette } from '../sprites';
import { PART, STRIDE, clamp, roll, type Batch, type Color, type Cut, type Host } from './kit';
import { Sites } from './sites';

/**
 * The same building sites for browsers without the lit picture. The choreographies write the same list of parts; here each of them is
 * painted with a plain brush, without lamps and shadows.
 */
const LIFT = 0.7, TAU = Math.PI * 2;
/** The card works with light, the brush with paint. */
const css = (r: number, g: number, b: number, k = 1): string => `rgb(${[r, g, b].map((v) => Math.round(255 * clamp((v * k) ** 0.4545)))})`;
const paint = (c: Color): string => css(...c);

/** The rim of a picture and hardly anything inside it: one realization of the building, not a second building. */
const rims = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function rim(image: HTMLCanvasElement): HTMLCanvasElement {
  let out = rims.get(image); if (out) return out;
  out = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }); const q = out.getContext('2d')!, full = silhouette(image, paint([0.55, 0.42, 0.95]));
  q.drawImage(full, 0, 0); q.globalCompositeOperation = 'destination-out';
  // What is left when the shape is taken away from itself, a step inwards from every side.
  const inner = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), i = inner.getContext('2d')!, d = Math.max(1, Math.round(image.width / 110));
  i.drawImage(full, 0, 0); i.globalCompositeOperation = 'destination-in'; for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d]] as const) i.drawImage(full, x, y);
  q.globalAlpha = 0.86; q.drawImage(inner, 0, 0); rims.set(image, out); return out;
}

export class FlatSites {
  private readonly sites: Sites;
  private time = 0;
  /** Pictures the cuts of the building at hand point to. */
  private images: HTMLCanvasElement[] = [];

  constructor(fx: Effects, calm: () => boolean) {
    const drop = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: string, gravity: number, drag: number): void => { fx.particle({ x, y, z, vx, vy, vz, life, max: life, size, color, gravity, drag }); };
    const host: Host = {
      lamp: () => undefined,
      flash: (x, y, _z, reach, color, power, life) => { if (power > 3) fx.halo(x, y, reach * 0.1, reach * 0.42, paint(color), life, 3); },
      spot: (x, y, size, color) => { drop(x, y, 0, 0, 0, 0, 0.03, Math.max(2, size * 0.4), paint(color), 0, 0); },
      sparks: (x, y, z, angle, cone, n, speed, color) => { for (let i = 0; i < n; i++) { const a = angle + (Math.random() - 0.5) * 2 * cone, v = speed * (0.3 + 0.7 * Math.random()); drop(x, y, z, Math.cos(a) * v, Math.sin(a) * v, 30 + 60 * Math.random(), 0.2 + 0.3 * Math.random(), 2, paint(color), 260, 1); } },
      dust: (x, y, z, n, size, vx, vy, tone) => { for (let i = 0; i < n; i++) drop(x, y, z, vx + (Math.random() - 0.5) * 20, vy + (Math.random() - 0.5) * 16, 10 + 20 * Math.random(), 0.4 + 0.5 * Math.random(), size * 0.6, css(tone * 1.15, tone, tone * 0.9), 0, 3); },
      mist: () => undefined,
      ring: (x, y, from, to, color, life) => { fx.halo(x, y, from, to, paint(color), life, 2); },
      splinter: (x, y, vx, vy, vz, color, size) => { drop(x, y, 8, vx, vy, vz, 0.4 + 0.5 * Math.random(), 2 + 2.5 * size, paint(color), 420, 0.4); },
      thud: (strength) => { fx.shake = Math.max(fx.shake, strength * 1.6); },
    };
    this.sites = new Sites(host, calm);
  }

  private cuts(parts: readonly Sprite[]): Cut[] { this.images = parts.map((p) => p.image); return parts.map((p, page) => ({ page, u0: 0, v0: 0, u1: 1, v1: 1, x: -p.half, y: -p.half, w: p.half * 2, h: p.half * 2 })); }

  draw(g: CanvasRenderingContext2D, b: Building, time: number, parts: readonly Sprite[], hand: readonly [number, number] | null): boolean {
    this.time = time;
    this.sites.begin();
    if (!this.sites.draw(b, time, this.cuts(parts), hand)) return false;
    this.lay(g);
    return true;
  }
  remains(g: CanvasRenderingContext2D, sim: Sim, viewer: PlayerId, all: boolean, parts: (type: BuildingType) => readonly Sprite[]): void {
    this.sites.begin();
    this.sites.remains(sim, viewer, all, this.time, (s) => this.cuts(parts(s.type)), () => { this.lay(g); this.sites.begin(); });
  }

  private lay(g: CanvasRenderingContext2D): void { g.save(); g.lineCap = 'butt'; g.lineJoin = 'round'; for (const b of [this.sites.scene.floor, this.sites.scene.body]) for (let i = 0; i < b.n; i++) this.part(g, b, i * STRIDE); g.restore(); }

  private part(g: CanvasRenderingContext2D, batch: Batch, at: number): void {
    const d = batch.data, n = (i: number): number => d[at + i], kind = n(3), alpha = n(7), seed = n(11), x = n(0), y = n(1) - n(2) * LIFT, ux = n(4), uy = n(5) - n(6) * LIFT, vx = n(8), vy = n(9) - n(10) * LIFT;
    const color = (k = 1): string => css(n(28), n(29), n(30), k), glow = (k = 1): string => css(n(32), n(33), n(34), k), quad = (): void => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + ux, y + uy); g.lineTo(x + ux + vx, y + uy + vy); g.lineTo(x + vx, y + vy); g.closePath(); };
    if (alpha < 0.02) return;
    g.globalAlpha = Math.min(1, alpha);
    switch (kind) {
      case PART.piece: case PART.ghost: {
        // From the picture to its place: whatever takes its two sides to the two sides out there.
        const ox = n(12), oy = n(13), [a, b, c, e] = [n(14), n(15), n(16), n(17)], det = a * e - b * c; if (Math.abs(det) < 1e-6) return;
        const xx = (ux * e - vx * b) / det, yx = (uy * e - vy * b) / det, xy = (vx * a - ux * c) / det, yy = (vy * a - uy * c) / det, image = this.images[n(18)]; if (!image) return;
        g.save(); g.transform(xx, yx, xy, yy, x - xx * ox - xy * oy, y - yx * ox - yy * oy);
        if (kind === PART.ghost) { g.globalAlpha = Math.min(1, alpha * 1.2); g.drawImage(rim(image), n(20), n(21), n(22), n(23)); g.restore(); return; }
        const path = new Path2D(), mask = n(19);
        if (mask < 0.5) path.rect(ox, oy, a, e); else if (mask < 1.5) { path.moveTo(ox, oy); path.lineTo(ox + a, oy + b); path.lineTo(ox + c, oy + e); path.closePath(); } else { const [r0, r1, mid, half] = [n(36), n(37), n(38), n(39)], cx = n(41), cy = n(42); path.arc(cx, cy, r1, mid - half, mid + half); path.arc(cx, cy, Math.max(0, r0), mid + half, mid - half, true); path.closePath(); }
        g.clip(path); g.drawImage(image, n(20), n(21), n(22), n(23));
        const crust = n(40), swept = mask === 1 && n(41) > -9e3, light = n(32) + n(33) + n(34);
        if (crust > 0.05 && !(swept && oy < n(41))) { g.globalAlpha = alpha * crust * 0.93; g.drawImage(silhouette(image, color(1.4)), n(20), n(21), n(22), n(23)); }
        // Raw plates and facets lie edge to edge: a dark joint keeps them apart, and no two have quite the same tone.
        if (crust > 0.5 && mask < 2 && !(swept && oy < n(41))) { g.globalAlpha = alpha * crust * 0.2 * roll(Math.round(ox * 3 + oy), 7); g.fillStyle = '#000000'; g.fill(path); g.globalAlpha = alpha * crust * 0.8; g.strokeStyle = '#0B0E12'; g.lineWidth = 2; g.stroke(path); }
        // Its outline only where there is something of the picture.
        if (light > 0.12 && mask < 2) { g.globalAlpha = alpha * clamp(light * 0.5); g.strokeStyle = glow(); g.lineWidth = 2; g.stroke(path); }
        g.restore(); return;
      }
      case PART.ring: {
        const cx = x + (ux + vx) / 2, cy = y + (uy + vy) / 2, steps = 56, from = n(13), arc = n(14), side = n(15), high = Math.max(n(20), n(21)), wide = Math.max(1, n(12) * high), inner = 1 - n(12) * 0.5, notches = n(16), on = Math.min(arc, n(22));
        const spot = (t: number, r: number): [number, number] => { const s = from + t * TAU, c = Math.cos(s) * r * 0.5, k = Math.sin(s) * r * 0.5; return [cx + ux * c + vx * k, cy + uy * c + vy * k]; }, near = (t: number): number => { const s = from + t * TAU; return n(5) * Math.cos(s) + n(9) * Math.sin(s); };
        const run = (to: number): void => { g.beginPath(); let pen = false; for (let i = 0; i <= steps; i++) { const t = (i / steps) * to; if (side !== 0 && near(t) * side < 0) { pen = false; continue; } const [px, py] = spot(t, inner); if (pen) g.lineTo(px, py); else g.moveTo(px, py); pen = true; } g.stroke(); };
        g.lineWidth = wide; g.strokeStyle = color(1.6); run(arc);
        if (n(19) > 0 && on > 0) { g.lineWidth = Math.max(1, wide * 0.35); g.strokeStyle = glow(); run(on); }
        if (notches > 0) { g.lineWidth = Math.max(1, n(18)); g.strokeStyle = color(1.6); g.beginPath(); for (let i = 0; i < notches * arc; i++) { const t = i / notches; if (side !== 0 && near(t) * side < 0) continue; g.moveTo(...spot(t, 1)); g.lineTo(...spot(t, 1 - n(17))); } g.stroke(); }
        return;
      }
      case PART.beam: {
        const style = n(14), wide = Math.max(1, n(13)), mx = x + vx / 2, my = y + vy / 2, line = (): void => { g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + ux, my + uy); g.stroke(); };
        g.lineWidth = wide; g.strokeStyle = color(1.3);
        if (style === 1) { g.lineWidth = wide * 0.7; g.setLineDash([3, 2]); }
        line(); g.setLineDash([]);
        if (style === 2) { g.strokeStyle = '#C98A2A'; g.setLineDash([6, 6]); line(); g.setLineDash([]); }
        if (style === 3) { g.lineWidth = 1.5; g.strokeStyle = glow(); line(); }
        if (n(15) > 0.05) { g.globalAlpha = alpha * Math.min(1, n(15)); g.strokeStyle = '#FFA544'; line(); }
        return;
      }
      case PART.plate: {
        const style = n(15); g.fillStyle = color(); quad(); g.fill(); if (style === 1 || style === 3) return;
        const W = n(12), H = n(13), cell = style === 0 ? 16 : 1e4; g.strokeStyle = style === 0 ? '#7A4A26' : glow(); g.lineWidth = 1; g.beginPath();
        for (let k = 5; k < W; k += cell) { g.moveTo(x + k, y); g.lineTo(x + k, y + vy); }
        for (let k = 5; k < H; k += cell) { g.moveTo(x, y + k); g.lineTo(x + ux, y + k); }
        if (style === 0) { g.stroke(); g.strokeStyle = '#C98A2A'; g.setLineDash([7, 7]); g.lineWidth = 4; g.strokeRect(x + 2, y + 2, W - 4, H - 4); g.setLineDash([]); return; }
        g.beginPath(); g.rect(x + 5, y + 5, W - 10, H - 10); g.stroke();
        for (let i = 0; i < 10; i++) { g.globalAlpha = alpha * (i < n(16) * 10 ? 1 : 0.2); g.fillStyle = glow(); g.fillRect(x + 16 + ((i + 0.16) * (W - 32)) / 10, y + H - 11, ((W - 32) / 10) * 0.68, 3); }
        return;
      }
      case PART.crystal: {
        const wide = n(12), lean = vx, high = vy, mx = x + wide / 2, tip: [number, number] = [mx + lean, y + high], at_ = (s: number, k: number): [number, number] => [mx + lean * k + (s * wide) / 2, y + high * k];
        const side = (from: number, to: number, fill: string): void => { g.fillStyle = fill; g.beginPath(); g.moveTo(...at_(from * 0.75, 0)); g.lineTo(...at_(from, 0.14)); g.lineTo(...at_(from * 0.75, 0.66)); g.lineTo(...tip); g.lineTo(...at_(to * 0.75, 0.66)); g.lineTo(...at_(to, 0.14)); g.lineTo(...at_(to * 0.75, 0)); g.fill(); };
        side(-1, 1, color(1.3)); side(0.1, 1, glow(0.16 + 0.12 * n(15))); side(-0.35, 0.1, glow(0.35 + 0.3 * n(15))); return;
      }
      case PART.voxel: { const s = Math.max(1.5, n(12)), lit = clamp(n(13)); g.fillStyle = lit > 0.4 ? glow(lit) : color(1.5); g.fillRect(x, y + vy * 0.35, s, s); return; }
      case PART.fissure: {
        const w = n(12), h = n(13), open = n(14), cx = x + ux / 2, cy = y + vy / 2; g.fillStyle = color(1.5); g.globalAlpha = alpha * 0.8;
        g.beginPath(); for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, r = open * (0.5 + 0.16 * roll(i, seed)); g.lineTo(cx + Math.cos(a) * w * r, cy + Math.sin(a) * h * r); } g.fill();
        for (const [wide, tone] of [[4, '#05030A'], [1.5, glow(clamp(n(15)))]] as const) { g.lineWidth = wide; g.strokeStyle = tone; g.beginPath(); for (let i = 0; i < 9; i++) { let a = (i / 9 + roll(i, seed) * 0.08) * TAU; g.moveTo(cx, cy); for (let k = 1; k < 5; k++) { a += (roll(i * 5 + k, seed) - 0.5) * 0.6; const r = (open * 0.62 * k) / 4; g.lineTo(cx + Math.cos(a) * w * r, cy + Math.sin(a) * h * r); } } g.stroke(); }
        return;
      }
      case PART.shock: { const r = ux / 2; g.strokeStyle = glow(); g.lineWidth = 4; g.beginPath(); g.arc(x + r, y + r, r * 0.92, 0, TAU); g.stroke(); return; }
      case PART.dial: { const r = (ux / 2) * n(13); g.fillStyle = color(2); g.beginPath(); g.arc(x + ux / 2, y + vy / 2, r, 0, TAU); g.fill(); g.globalAlpha = alpha * 0.14; g.fillStyle = glow(); g.fill(); return; }
      default:
    }
  }
}
