type G = CanvasRenderingContext2D;

/** Share of a ground projection that survives underneath a unit. Lines there end up at 0.45-0.60 opacity. */
export const OVERLAP_KEEP = 0.6;
/** Full fade up to this far outside a unit's radius, none beyond the second value, px. */
const INNER = 12, OUTER = 30;

export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface Occupant { x: number; y: number; r: number }

const surface = (): G => document.createElement('canvas').getContext('2d')!;

/** Soft white disc: solid up to INNER, gone at OUTER, for a 12 px unit; scaled for the others. */
let discCache: HTMLCanvasElement | null = null;
function disc(): HTMLCanvasElement {
  if (discCache) return discCache;
  const g = surface(), n = 64;
  g.canvas.width = g.canvas.height = n * 2;
  const grad = g.createRadialGradient(n, n, 0, n, n, n);
  grad.addColorStop((12 + INNER) / (12 + OUTER), 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, n * 2, n * 2);
  return discCache = g.canvas;
}

/**
 * Flow nets and siege meshes are painted on a sheet of their own, thinned out around every unit, and
 * only then laid on the ground. However many nets overlap, a unit never stands in more than 60 %.
 */
export class FieldLayer {
  readonly sheet = surface();
  private readonly mask = surface();

  /** The sheet has the pixels of the screen, `scale` for each px of the world. `areas` are all places `paint` may touch; nothing outside them is cleared, thinned or copied. */
  draw(g: G, camX: number, camY: number, w: number, h: number, scale: number, areas: readonly Box[], occupants: readonly Occupant[], paint: (g: G) => void): void {
    const W = Math.round(w * scale), H = Math.round(h * scale);
    const x = Math.max(0, Math.floor((Math.min(...areas.map((a) => a.x0)) - camX) * scale)), y = Math.max(0, Math.floor((Math.min(...areas.map((a) => a.y0)) - camY) * scale));
    const bw = Math.min(W, Math.ceil((Math.max(...areas.map((a) => a.x1)) - camX) * scale)) - x, bh = Math.min(H, Math.ceil((Math.max(...areas.map((a) => a.y1)) - camY) * scale)) - y;
    if (areas.length === 0 || bw <= 0 || bh <= 0) return;
    const { sheet, mask } = this;
    for (const c of [sheet, mask]) {
      if (c.canvas.width !== W || c.canvas.height !== H) { c.canvas.width = W; c.canvas.height = H; }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, W, H);
      c.save();
      c.beginPath();
      c.rect(x, y, bw, bh);
      c.clip();
      c.setTransform(scale, 0, 0, scale, -camX * scale, -camY * scale);
    }
    paint(sheet);
    // Overlapping discs saturate at 1, so a dense squad does not erase the field.
    for (const o of occupants) {
      const r = o.r + OUTER, ox = o.x - camX, oy = o.y - 6 - camY, k = scale;
      if ((ox + r) * k > x && (ox - r) * k < x + bw && (oy + r) * k > y && (oy - r) * k < y + bh) mask.drawImage(disc(), o.x - r, o.y - 6 - r, r * 2, r * 2);
    }
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.globalCompositeOperation = 'destination-out';
    sheet.globalAlpha = 1 - OVERLAP_KEEP;
    sheet.drawImage(mask.canvas, x, y, bw, bh, x, y, bw, bh);
    sheet.restore();
    mask.restore();
    g.drawImage(sheet.canvas, x, y, bw, bh, camX + x / scale, camY + y / scale, bw / scale, bh / scale);
  }
}
