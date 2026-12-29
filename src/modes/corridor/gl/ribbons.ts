import { FEEL } from '../feel';
import { HUES } from './sparks';
import type { Stage } from './stage';

/** Bands of light behind whatever flies: so many at a time, each with so many places it has been at. */
export const RIBBONS = 72, KNOTS = 16;
/** Numbers for each corner: place, across, along; colour and strength; manner of the faction, seed. */
export const CORNER = 10;

/** Every ribbon is a row in a few arrays. The newest place comes first; places grow old and thin, and with the last of them the ribbon is free again. */
export class Ribbons {
  private readonly x = new Float32Array(RIBBONS * KNOTS); private readonly y = new Float32Array(RIBBONS * KNOTS); private readonly age = new Float32Array(RIBBONS * KNOTS);
  private readonly n = new Uint8Array(RIBBONS); private readonly held = new Uint8Array(RIBBONS); private readonly hue = new Uint8Array(RIBBONS);
  private readonly wide = new Float32Array(RIBBONS); private readonly life = new Float32Array(RIBBONS); private readonly power = new Float32Array(RIBBONS); private next = 0;

  /** A new one, or -1 when all are in use. */
  begin(hue: number, wide: number, life: number, power: number): number {
    if (!FEEL.trails || FEEL.density <= 0) return -1;
    for (let k = 0; k < RIBBONS; k++) { const i = (this.next + k) % RIBBONS; if (this.n[i] > 0 || this.held[i]) continue; this.next = (i + 1) % RIBBONS; this.held[i] = 1; this.hue[i] = hue; this.wide[i] = wide; this.life[i] = life * Math.min(1.8, FEEL.density); this.power[i] = power; return i; }
    return -1;
  }
  /** Where its head is now. */
  push(i: number, x: number, y: number): void {
    if (i < 0) return; const o = i * KNOTS, n = this.n[i];
    // The head slides along until it is far enough from the last place to leave one behind.
    if (n > 1) { const dx = x - this.x[o + 1], dy = y - this.y[o + 1]; if (dx * dx + dy * dy < 36) { this.x[o] = x; this.y[o] = y; this.age[o] = 0; return; } }
    this.x.copyWithin(o + 1, o, o + KNOTS - 1); this.y.copyWithin(o + 1, o, o + KNOTS - 1); this.age.copyWithin(o + 1, o, o + KNOTS - 1);
    this.x[o] = x; this.y[o] = y; this.age[o] = 0; if (n < KNOTS) this.n[i] = n + 1;
  }
  /** Nothing leads it any more. */
  end(i: number): void { if (i >= 0) this.held[i] = 0; }
  clear(): void { this.n.fill(0); this.held.fill(0); }

  draw(stage: Stage, dt: number): void {
    const d = stage.bands; let at = 0, used = 0;
    for (let i = 0; i < RIBBONS; i++) {
      let n = this.n[i]; if (n === 0) continue; const o = i * KNOTS, life = this.life[i];
      for (let k = 0; k < n; k++) this.age[o + k] += dt;
      while (n > 0 && this.age[o + n - 1] >= life) n--; this.n[i] = n; if (n < 2) { if (!this.held[i]) this.n[i] = 0; continue; }
      const h = this.hue[i], q = h * 3, r = HUES[q], g = HUES[q + 1], b = HUES[q + 2], all = this.power[i], style = h >> 1;
      for (let k = 0; k < KNOTS; k++) {
        const j = Math.min(k, n - 1), a = o + Math.max(0, j - 1), c = o + Math.min(n - 1, j + 1), dx = this.x[a] - this.x[c], dy = this.y[a] - this.y[c], l = Math.sqrt(dx * dx + dy * dy) || 1, t = Math.min(1, Math.max(this.age[o + j] / life, j / KNOTS)), w = j === n - 1 ? 0 : this.wide[i] * (1 - t) ** 0.8 * (j === 0 ? 0.55 : 1), nx = (-dy / l) * w, ny = (dx / l) * w, px = this.x[o + j], py = this.y[o + j], s = all * (1 - t);
        for (let e = -1; e < 2; e += 2) { d[at++] = px + nx * e; d[at++] = py + ny * e; d[at++] = e; d[at++] = t; d[at++] = r; d[at++] = g; d[at++] = b; d[at++] = s; d[at++] = style; d[at++] = i; }
      }
      used++;
    }
    stage.ribbons = used;
  }
}
