/**
 * What the instruments beside the rig walker show. Nothing is made up: a mesh is refined around a well that moves, and the time
 * step is halved until the Courant number of the finest cell stays below one.
 */
export interface Cell { x: number; y: number; s: number; level: number }
export const FINEST = 5;

/** Quadtree on the unit square: a cell is split while the well is nearer than its own size. */
export function refine(wx: number, wy: number, x = 0, y = 0, s = 1, level = 0): Cell[] {
  const dx = Math.max(x - wx, 0, wx - x - s), dy = Math.max(y - wy, 0, wy - y - s);
  if (level >= FINEST || (level > 1 && Math.hypot(dx, dy) >= s)) return [{ x, y, s, level }];
  const h = s / 2;
  return [refine(wx, wy, x, y, h, level + 1), refine(wx, wy, x + h, y, h, level + 1), refine(wx, wy, x, y + h, h, level + 1), refine(wx, wy, x + h, y + h, h, level + 1)].flat();
}

/** Where the well is after `t` seconds, and how fast it goes, in widths of the square. */
export const well = (t: number): { x: number; y: number; v: number } => ({
  x: 0.5 + 0.3 * Math.sin(t * 0.5), y: 0.5 + 0.28 * Math.sin(t * 0.73 + 1), v: Math.hypot(0.15 * Math.cos(t * 0.5), 0.2044 * Math.cos(t * 0.73 + 1)),
});

/** Largest step of a second halved again and again with which the finest cell is not overrun. */
export function courant(v: number, dx = 2 ** -FINEST): { cfl: number; halvings: number } {
  let halvings = 0;
  while ((v * 2 ** -halvings) / dx > 1 && halvings < 12) halvings++;
  return { cfl: (v * 2 ** -halvings) / dx, halvings };
}

const INK = '#FFB15E', FAINT = 'rgba(255,177,94,.42)', GREEN = '#8FE08A', AMBER = '#FFC247';

export function paintMesh(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const at = well(t), cells = refine(at.x, at.y), { cfl, halvings } = courant(at.v), a = h - 2, open = Math.min(1, t * 1.6);
  g.save(); g.translate(1, 1);
  for (const c of cells) {
    if (c.level > open * FINEST + 1) continue;
    g.fillStyle = `rgba(255,140,40,${(c.level / FINEST) ** 3 * 0.42})`; g.fillRect(c.x * a, c.y * a, c.s * a, c.s * a);
    g.strokeStyle = c.level === FINEST ? INK : FAINT; g.lineWidth = 0.75; g.strokeRect(c.x * a + 0.5, c.y * a + 0.5, c.s * a, c.s * a);
  }
  g.fillStyle = '#FFF1D6'; g.beginPath(); g.arc(at.x * a, at.y * a, 2.2, 0, 7); g.fill();
  g.restore();
  const x = h + 14, wide = w - x - 2, tone = cfl > 0.85 ? AMBER : GREEN, rows: [string, string][] = [['格數', String(cells.length)], ['最細格', `1/${2 ** FINEST}`], ['時間步', halvings ? `1/${2 ** halvings} 秒` : '1 秒'], ['CFL', cfl.toFixed(2)]];
  g.textBaseline = 'middle';
  rows.forEach(([name, value], i) => {
    const y = 9 + i * 19;
    g.font = '12px Bahnschrift, "Microsoft JhengHei UI", sans-serif'; g.textAlign = 'left'; g.fillStyle = '#C9B79E'; g.fillText(name, x, y);
    g.font = '700 13px Consolas, monospace'; g.textAlign = 'right'; g.fillStyle = i === 3 ? tone : '#FFE3BE'; g.fillText(value, x + wide, y);
  });
  // The gauge ends at the limit: beyond it an explicit scheme blows up.
  const y = 9 + 4 * 19, n = 16;
  for (let i = 0; i < n; i++) { g.fillStyle = i / n < cfl * open ? (i / n > 0.85 ? AMBER : GREEN) : 'rgba(255,255,255,.12)'; g.fillRect(x + (i * wide) / n, y - 4, wide / n - 2, 10); }
  g.fillStyle = '#FF6A4D'; g.fillRect(x + wide - 1, y - 7, 2, 16);
}
