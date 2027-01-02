import { HYDRO } from '../data/hydrogeology';
import { MAP_H, MAP_W, TILE, Terrain } from '../engine/constants';
import type { AquiferField } from '../engine/physics';
import { Prng } from '../engine/prng';
import type { Sim } from '../engine/sim';
import type { PlayerId } from '../engine/types';
import { Fog, type FogMap } from '../map/fog';

type G = CanvasRenderingContext2D;
/** A line of equal drawdown, in tiles; the middle of a tile lies at .5. */
export interface Contour { level: number; pts: number[]; closed: boolean }

/** m between two lines, and which of them are drawn heavier and carry a figure. */
export const INTERVAL = 1, INDEX = 5;
/** Ticks between two looks at the field: the water moves slowly. */
const EVERY = 6;
/** Pixels of the sheet with the sunken ground per tile. */
const RES = 16;

/**
 * Marching squares between the middles of the tiles. Tiles that are not known (NaN) end a line. The pieces are joined into lines, so
 * that they can be drawn rounded and carry one figure each.
 */
export function contours(f: ArrayLike<number>, w: number, h: number, level: number): Contour[] {
  // Every crossing lies on an edge of the grid of middles: even numbers go right from a node, odd ones down.
  const next = new Map<number, number[]>(), at = new Map<number, [number, number]>();
  const cross = (k: number, down: boolean): number => {
    const id = k * 2 + (down ? 1 : 0);
    if (!at.has(id)) {
      const a = f[k], s = (level - a) / (f[k + (down ? w : 1)] - a), x = (k % w) + 0.5, y = Math.floor(k / w) + 0.5;
      at.set(id, down ? [x, y + s] : [x + s, y]);
    }
    return id;
  };
  const join = (a: number, b: number): void => { for (const [p, q] of [[a, b], [b, a]]) { const l = next.get(p); if (l) l.push(q); else next.set(p, [q]); } };
  for (let y = 0; y + 1 < h; y++) for (let x = 0; x + 1 < w; x++) {
    const k = y * w + x, a = f[k], b = f[k + 1], c = f[k + w + 1], d = f[k + w];
    if (Number.isNaN(a + b + c + d)) continue;
    const code = (a >= level ? 1 : 0) | (b >= level ? 2 : 0) | (c >= level ? 4 : 0) | (d >= level ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const top = (): number => cross(k, false), right = (): number => cross(k + 1, true), bottom = (): number => cross(k + w, false), left = (): number => cross(k, true);
    if (code === 5 || code === 10) {
      // A saddle: the middle decides which two corners belong together.
      const high = (a + b + c + d) / 4 >= level;
      if ((code === 5) === high) { join(top(), right()); join(bottom(), left()); } else { join(top(), left()); join(bottom(), right()); }
    } else if (code === 1 || code === 14) join(top(), left());
    else if (code === 2 || code === 13) join(top(), right());
    else if (code === 4 || code === 11) join(right(), bottom());
    else if (code === 8 || code === 7) join(bottom(), left());
    else if (code === 3 || code === 12) join(left(), right());
    else join(top(), bottom());
  }
  const out: Contour[] = [], used = new Set<number>();
  const walk = (from: number): number[] => {
    const ids = [from];
    used.add(from);
    for (let id: number | undefined = from; id !== undefined;) {
      const n: number | undefined = next.get(id)!.find((q) => !used.has(q));
      if (n !== undefined) { used.add(n); ids.push(n); }
      id = n;
    }
    return ids;
  };
  const put = (ids: number[], closed: boolean): void => { if (ids.length > 1) out.push({ level, closed, pts: ids.flatMap((id) => at.get(id)!) }); };
  // Open lines first, from an end; what is left are rings.
  for (const [id, n] of next) if (n.length === 1 && !used.has(id)) put(walk(id), false);
  for (const id of next.keys()) if (!used.has(id)) put(walk(id), true);
  return out;
}

/** Through the middles of the pieces, with their ends as handles: round, and never far from the crossings. */
function trace(p: Path2D, { pts, closed }: Contour): void {
  const n = pts.length / 2, x = (i: number): number => pts[(i % n) * 2] * TILE, y = (i: number): number => pts[(i % n) * 2 + 1] * TILE;
  if (closed) {
    p.moveTo((x(0) + x(1)) / 2, (y(0) + y(1)) / 2);
    for (let i = 1; i <= n; i++) p.quadraticCurveTo(x(i), y(i), (x(i) + x(i + 1)) / 2, (y(i) + y(i + 1)) / 2);
    p.closePath();
    return;
  }
  p.moveTo(x(0), y(0));
  for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(x(i), y(i), (x(i) + x(i + 1)) / 2, (y(i) + y(i + 1)) / 2);
  p.lineTo(x(n - 1), y(n - 1));
}

const sheet = (w: number, h: number): G => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')!;

/**
 * The computed water below the ground: a dark blue stain where the head has fallen, lines of equal head, and the ground that has
 * given way. As with the wells, a player knows a place the way it was when it was last in sight, and nothing of what was never seen.
 */
export class HeadLayer {
  /** Drawdown as far as it is known, m. */
  private readonly known: Float32Array;
  private readonly gone: Uint8Array;
  private stain: G | null = null;
  private scars: G | null = null;
  private lines: { thin: Path2D; heavy: Path2D; figures: { x: number; y: number; text: string }[] } | null = null;
  private at = -1;
  private terrain: Uint8Array | null = null;

  constructor(private readonly w: number = MAP_W, private readonly h: number = MAP_H) { this.known = new Float32Array(w * h).fill(NaN); this.gone = new Uint8Array(w * h); }

  private look(field: AquiferField, fog: FogMap | null): void {
    const { known, gone } = this;
    let more = false;
    for (let k = 0; k < known.length; k++) {
      if (fog && fog.state[k] !== Fog.VISIBLE) continue;
      known[k] = field.drawdown(k);
      if (field.sunk[k] && !gone[k]) { gone[k] = 1; more = true; }
    }
    this.paintStain();
    this.drawLines();
    if (more) this.paintScars();
  }

  private paintStain(): void {
    const g = this.stain ??= sheet(this.w, this.h), img = g.createImageData(this.w, this.h), { data } = img;
    for (let k = 0; k < this.known.length; k++) {
      const s = Math.max(0, Math.min(1, (this.known[k] || 0) / 12)), o = k * 4;
      // Well towards green: the light of the lit picture is warm, and a plain dark blue would turn violet in it.
      data[o] = 0; data[o + 1] = 88 - 50 * s; data[o + 2] = 176 - 70 * s;
      data[o + 3] = 230 * s ** 0.55;
    }
    g.putImageData(img, 0, 0);
  }

  private drawLines(): void {
    const { known } = this, thin = new Path2D(), heavy = new Path2D(), figures: { x: number; y: number; text: string }[] = [];
    // No figure on a rock: it would seem to float in front of the face.
    const rock = (x: number, y: number): boolean => [-1, 0, 1].some((dx) => [0, 1].some((dy) => this.terrain?.[Math.floor(y + dy) * this.w + Math.floor(x + dx)] === Terrain.ROCK));
    let deepest = 0;
    for (const v of known) if (v > deepest) deepest = v;
    for (let level = INTERVAL; level < deepest; level += INTERVAL) {
      const index = level % INDEX === 0;
      for (const c of contours(known, this.w, this.h, level)) {
        if (c.pts.length < 8) continue;
        trace(index ? heavy : thin, c);
        if (c.pts.length < (index ? 20 : level === INTERVAL ? 40 : Infinity)) continue;
        // The figure stands where its line comes furthest north, but neither on the edge of the map nor on a rock.
        let i = -1;
        for (let j = 0; j < c.pts.length; j += 2) if (c.pts[j] > 2 && c.pts[j] < this.w - 2 && c.pts[j + 1] > 1.5 && !rock(c.pts[j], c.pts[j + 1]) && (i < 0 || c.pts[j + 1] < c.pts[i + 1])) i = j;
        if (i >= 0) figures.push({ x: c.pts[i] * TILE, y: c.pts[i + 1] * TILE, text: `${HYDRO.rest - level} m` });
      }
    }
    this.lines = { thin, heavy, figures };
  }

  /** Cracked, darker ground. Every tile draws its own pattern from its number, so a scar never moves. */
  private paintScars(): void {
    const g = this.scars ??= sheet(this.w * RES, this.h * RES), { gone } = this, cracks = new Path2D();
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    for (let k = 0; k < gone.length; k++) {
      if (!gone[k]) continue;
      const x = ((k % this.w) + 0.5) * RES, y = (Math.floor(k / this.w) + 0.5) * RES, bowl = g.createRadialGradient(x, y, 0, x, y, RES);
      bowl.addColorStop(0, 'rgba(24,14,8,0.95)'); bowl.addColorStop(0.6, 'rgba(34,20,12,0.75)'); bowl.addColorStop(1, 'rgba(46,30,18,0)');
      g.fillStyle = bowl;
      g.fillRect(x - RES, y - RES, RES * 2, RES * 2);
      const rng = new Prng(k * 7919 + 13);
      for (let i = 0; i < 3; i++) {
        let a = rng.next() * Math.PI * 2, px = x + (rng.next() - 0.5) * RES * 0.6, py = y + (rng.next() - 0.5) * RES * 0.6;
        cracks.moveTo(px, py);
        for (let j = 0; j < 4; j++) { a += (rng.next() - 0.5) * 1.3; px += Math.cos(a) * 4.5; py += Math.sin(a) * 4.5; cracks.lineTo(px, py); }
      }
    }
    g.lineJoin = 'round'; g.lineWidth = 1.5;
    g.translate(0.6, 0.8); g.strokeStyle = 'rgba(232,188,130,0.85)'; g.stroke(cracks);
    g.translate(-0.6, -0.8); g.strokeStyle = 'rgba(14,8,5,0.95)'; g.stroke(cracks);
  }

  /** The same for the lit picture, which stains and cuts the ground itself: `fall` in m, `broken` 0-1 for every tile. False where nothing is computed. */
  read(sim: Sim, player: PlayerId, all: boolean, fall: Float32Array, broken: Float32Array): boolean {
    const { field } = sim.physics;
    if (!field) return false;
    this.terrain = sim.layout.terrain;
    if (this.at < 0 || sim.tick >= this.at + EVERY) { this.at = sim.tick; this.look(field, all ? null : sim.fog[player]); }
    for (let k = 0; k < fall.length; k++) { fall[k] = Math.max(0, this.known[k]); broken[k] = this.gone[k]; }
    // Two tiles further than what is known, so that the stain fades below the veil and is not cut off beside it.
    for (let pass = 0; pass < 2; pass++) {
      const found: [number, number][] = [];
      for (let k = 0; k < fall.length; k++) if (Number.isNaN(fall[k])) {
        let sum = 0, n = 0;
        for (const q of [k - 1, k + 1, k - this.w, k + this.w]) if (fall[q] >= 0) { sum += fall[q]; n++; }
        if (n) found.push([k, sum / n * 0.8]);
      }
      for (const [k, v] of found) fall[k] = v;
    }
    for (let k = 0; k < fall.length; k++) if (Number.isNaN(fall[k])) fall[k] = 0;
    return true;
  }

  /** `lit`: only the figures; the ground below them has the rest. `shown`: with stain and lines. The sunken ground is always there: it slows people down. */
  draw(g: G, sim: Sim, player: PlayerId, scale: number, shown: boolean, all = false, lit = false): void {
    const { field } = sim.physics;
    if (!field) return;
    if (!lit && (this.at < 0 || sim.tick >= this.at + EVERY)) { this.at = sim.tick; this.look(field, all ? null : sim.fog[player]); }
    g.save();
    g.imageSmoothingEnabled = true;
    if (!lit && shown && this.stain) g.drawImage(this.stain.canvas, 0, 0, this.w * TILE, this.h * TILE);
    if (!lit && this.scars) g.drawImage(this.scars.canvas, 0, 0, this.w * TILE, this.h * TILE);
    if (shown && this.lines) {
      const { thin, heavy, figures } = this.lines, px = 1 / scale;
      g.lineJoin = 'round';
      if (!lit) {
        g.strokeStyle = 'rgba(4,14,26,0.35)'; g.lineWidth = 2.6 * px; g.stroke(thin); g.lineWidth = 4 * px; g.stroke(heavy);
        g.strokeStyle = 'rgba(126,205,255,0.75)'; g.lineWidth = 1.2 * px; g.stroke(thin);
        g.strokeStyle = 'rgba(190,234,255,0.95)'; g.lineWidth = 2 * px; g.stroke(heavy);
      }
      g.font = `700 ${12 * px}px "Aquifer Digits", "Aquifer Sans", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 4 * px; g.strokeStyle = 'rgba(4,14,26,0.9)'; g.fillStyle = '#CDEBFF';
      for (const f of figures) { g.strokeText(f.text, f.x, f.y); g.fillText(f.text, f.x, f.y); }
    }
    g.restore();
  }
}
