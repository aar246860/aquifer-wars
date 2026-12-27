/**
 * What the instruments beside the figures show. Nothing is made up. Rig walker: a mesh is refined around a well that moves, and the
 * time step is halved until the Courant number of the finest cell stays below one. The other three are in telemetry.models.ts.
 */
import type { FactionId } from '../../data';
import { NUMBERS, WORDS } from '../../render/lettering';
import { LAYERS, RANGE, WELL, equipotential, kriging, network, streamline, theis, variogram, where } from './telemetry.models';
import { t as say } from '../../i18n';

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

function paintMesh(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const at = well(t), cells = refine(at.x, at.y), { cfl, halvings } = courant(at.v), a = h - 2, open = Math.min(1, t * 1.6);
  g.save(); g.translate(1, 1);
  for (const c of cells) {
    if (c.level > open * FINEST + 1) continue;
    g.fillStyle = `rgba(255,140,40,${(c.level / FINEST) ** 3 * 0.42})`; g.fillRect(c.x * a, c.y * a, c.s * a, c.s * a);
    g.strokeStyle = c.level === FINEST ? INK : FAINT; g.lineWidth = 0.75; g.strokeRect(c.x * a + 0.5, c.y * a + 0.5, c.s * a, c.s * a);
  }
  g.fillStyle = '#FFF1D6'; g.beginPath(); g.arc(at.x * a, at.y * a, 2.2, 0, 7); g.fill();
  g.restore();
  const x = h + 14, wide = w - x - 2, tone = cfl > 0.85 ? AMBER : GREEN, rows: [string, string][] = [[say('格數'), String(cells.length)], [say('最細格'), `1/${2 ** FINEST}`], [say('時間步長'), halvings ? say('1/{0} 秒', 2 ** halvings) : say('1 秒')], ['CFL', cfl.toFixed(2)]];
  g.textBaseline = 'middle';
  rows.forEach(([name, value], i) => {
    const y = 9 + i * 19;
    g.font = `12px ${WORDS}`; g.textAlign = 'left'; g.fillStyle = '#C9B79E'; g.fillText(name, x, y);
    g.font = `700 13px ${NUMBERS}`; g.textAlign = 'right'; g.fillStyle = i === 3 ? tone : '#FFE3BE'; g.fillText(value, x + wide, y);
  });
  // The gauge ends at the limit: beyond it an explicit scheme blows up.
  const y = 9 + 4 * 19, n = 16;
  for (let i = 0; i < n; i++) { g.fillStyle = i / n < cfl * open ? (i / n > 0.85 ? AMBER : GREEN) : 'rgba(255,255,255,.12)'; g.fillRect(x + (i * wide) / n, y - 4, wide / n - 2, 10); }
  g.fillStyle = '#FF6A4D'; g.fillRect(x + wide - 1, y - 7, 2, 16);
}

type Row = readonly [name: string, value: string, tone?: string];
/** Names on the left, numbers on the right, one under the other. */
function table(g: CanvasRenderingContext2D, x: number, wide: number, rows: readonly Row[], name: string, value: string): void {
  g.textBaseline = 'middle';
  rows.forEach(([a, b, tone], i) => {
    const y = 9 + i * 19;
    g.font = `12px ${WORDS}`; g.textAlign = 'left'; g.fillStyle = name; g.fillText(a, x, y);
    g.font = `700 13px ${NUMBERS}`; g.textAlign = 'right'; g.fillStyle = tone ?? value; g.fillText(b, x + wide, y);
  });
}
function framed(g: CanvasRenderingContext2D, a: number, edge: string, inside: () => void): void {
  g.save(); g.translate(1, 1); g.beginPath(); g.rect(0, 0, a, a); g.clip(); inside(); g.restore();
  g.strokeStyle = edge; g.lineWidth = 1; g.strokeRect(1.5, 1.5, a - 1, a - 1);
}

/** Flow net of a well beside a river on the left, and the type curve of the well function on which the test moves along. */
function paintTheis(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const a = h - 2, half = a / 2, k = a / 1.5, n = 16, open = Math.min(1, t * 1.3), X = (x: number): number => x * k, Y = (y: number): number => half + y * k;
  framed(g, a, '#2C6F78', () => {
    g.lineWidth = 0.9;
    for (let j = 1; j < 9 * open; j++) { const c = equipotential(j, n); g.strokeStyle = `rgba(91,240,226,${0.28 + 0.06 * j})`; g.beginPath(); g.arc(X(c.x), Y(0), c.r * k, 0, 7); g.stroke(); }
    // The water runs along the stream lines towards the well.
    g.strokeStyle = 'rgba(224,170,92,.9)'; g.setLineDash([5, 3]); g.lineDashOffset = -t * 9;
    for (let j = 0; j < n; j++) { const line = streamline(j, n, 24); g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); }
    g.setLineDash([]);
    g.fillStyle = '#2E7FD0'; g.fillRect(0, 0, 3, a); g.fillStyle = '#EFFFFD'; g.beginPath(); g.arc(X(WELL), Y(0), 2.4, 0, 7); g.fill();
  });
  // 1/u from 0.1 to 10 000 and W from 0.01 to 10, both logarithmic.
  const x = h + 14, wide = w - x - 2, top = 40, tall = h - top - 3, U = (p: number): number => x + ((p + 1) / 5) * wide, V = (v: number): number => top + tall - ((Math.log10(Math.max(v, 0.01)) + 2) / 3) * tall;
  const p = -0.6 + 4.2 * (0.5 - 0.5 * Math.cos(t * 0.45)), W = theis(10 ** -p);
  g.strokeStyle = 'rgba(120,200,205,.22)'; g.lineWidth = 1; g.beginPath();
  for (let i = 0; i <= 5; i++) { g.moveTo(U(i - 1), top); g.lineTo(U(i - 1), top + tall); }
  for (let i = 0; i <= 3; i++) { g.moveTo(x, top + (i * tall) / 3); g.lineTo(x + wide, top + (i * tall) / 3); }
  g.stroke();
  g.strokeStyle = '#5BF0E2'; g.lineWidth = 1.8; g.beginPath();
  for (let i = 7; i <= 60 * open; i++) { const q = -1 + i / 12; if (i > 7) g.lineTo(U(q), V(theis(10 ** -q))); else g.moveTo(U(q), V(theis(10 ** -q))); }
  g.stroke();
  g.strokeStyle = 'rgba(224,170,92,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(U(p), top + tall); g.lineTo(U(p), V(W)); g.lineTo(x, V(W)); g.stroke();
  g.fillStyle = '#FFD08A'; g.beginPath(); g.arc(U(p), V(W), 3, 0, 7); g.fill();
  table(g, x, wide, [['1/u', p >= 3 ? `${(10 ** (p - 3)).toFixed(1)}×10³` : (10 ** p).toFixed(p < 1 ? 2 : 0)], ['W(u)', W.toFixed(3), '#FFD08A']], '#9CC9CC', '#DDFBF8');
}

/** The surrogate at work: how strongly every weight carries what goes in, what it says, and whether it has ever seen the like. */
function paintNetwork(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const a = h - 2, at = where(t), { values, weights, says, truth, trust } = network(at.r, at.t), open = Math.min(1, t * 1.3);
  const spot = (l: number, i: number): [number, number] => [11 + (l * (a - 22)) / 2, (a * (i + 0.5)) / LAYERS[l]];
  framed(g, a, '#1F6B3A', () => {
    weights.forEach((from, l) => from.forEach((row, i) => row.forEach((v, j) => {
      const carried = v * values[l][i], k = Math.min(1, Math.abs(carried) * (l ? 0.5 : 0.6)), [x0, y0] = spot(l, i), [x1, y1] = spot(l + 1, j);
      if (l > open * 2) return;
      g.strokeStyle = carried > 0 ? `rgba(110,240,130,${0.12 + 0.8 * k})` : `rgba(120,170,255,${0.12 + 0.8 * k})`; g.lineWidth = 0.6 + 1.6 * k;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    })));
    values.forEach((layer, l) => layer.forEach((v, i) => { const [x, y] = spot(l, i), k = Math.min(1, Math.abs(v)); g.fillStyle = '#0A1810'; g.strokeStyle = '#6CF07C'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 4.4, 0, 7); g.fill(); g.stroke(); g.fillStyle = v > 0 ? `rgba(130,250,150,${k})` : `rgba(130,175,255,${k})`; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }));
  });
  const x = h + 14, wide = w - x - 2, tone = trust < 0.5 ? '#FF7A5C' : trust < 0.8 ? AMBER : '#8CF59A';
  table(g, x, wide, [[say('網路預測'), says.toFixed(2)], [say('解析解'), truth.toFixed(2)], [say('誤差'), Math.abs(says - truth).toFixed(2), tone], [trust < 0.5 ? say('校正區外') : say('校正區內'), `${Math.round(trust * 100)}%`, tone]], '#9CC4A6', '#DCFBE2');
  // Confidence, with the mark below which the answer is not to be trusted.
  const y = 9 + 4 * 19, n = 16;
  for (let i = 0; i < n; i++) { g.fillStyle = i / n < trust * open ? tone : 'rgba(255,255,255,.12)'; g.fillRect(x + (i * wide) / n, y - 4, wide / n - 2, 10); }
  g.fillStyle = '#FF6A4D'; g.fillRect(x + wide / 2 - 2, y - 7, 2, 16);
}

/** Kriging variance between the boreholes. The swarm goes where it is largest, a hole is drilled there, and the next one is sought. */
function paintKriging(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const a = h - 2, step = Math.floor(t / 2.4), age = t / 2.4 - step, { holes, variance, n, peak, mean, largest } = kriging(step), s = a / n;
  const wave = (d: number): number => Math.sin(d * 34 - age * 26) * Math.exp(-(((d - age * 1.1) / 0.16) ** 2));
  framed(g, a, '#4A3478', () => {
    variance.forEach((v, i) => {
      const x = i % n, y = Math.floor(i / n), d = Math.hypot((x + 0.5) / n - peak[0], (y + 0.5) / n - peak[1]), q = Math.min(1, v / 1.1), up = Math.max(0, wave(d)) * 0.8, band = Math.abs(((v * 8) % 1) - 0.5) > 0.4 ? 0.22 : 0;
      g.fillStyle = `rgb(${Math.round(22 + 150 * q + 60 * band * q)},${Math.round(16 + 50 * q * q + 200 * band * q + 190 * up)},${Math.round(44 + 190 * q + 90 * up)})`;
      g.fillRect(x * s, y * s, s + 0.6, s + 0.6);
    });
    g.fillStyle = '#EFE6FF'; for (const [x, y] of holes) { g.beginPath(); g.arc(x * a, y * a, 1.9, 0, 7); g.fill(); }
    g.strokeStyle = '#3DDC9C'; g.lineWidth = 1.4; g.beginPath(); g.arc(peak[0] * a, peak[1] * a, 3 + 3 * (1 - age), 0, 7); g.stroke();
  });
  const x = h + 14, wide = w - x - 2;
  table(g, x, wide, [[say('鑽孔'), String(holes.length)], [say('最大變異數'), largest.toFixed(2), '#3DDC9C'], [say('平均變異數'), mean.toFixed(2)]], '#B3A4CF', '#EFE6FF');
  // The variogram with its range, and the swarm's wave on the way out from where it began.
  const top = 58, tall = h - top - 3;
  g.strokeStyle = 'rgba(180,150,240,.25)'; g.lineWidth = 1; g.strokeRect(x + 0.5, top + 0.5, wide - 1, tall - 1);
  g.beginPath(); g.moveTo(x + RANGE * wide, top); g.lineTo(x + RANGE * wide, top + tall); g.stroke();
  g.strokeStyle = '#B98CFF'; g.lineWidth = 1.6; g.beginPath();
  for (let i = 0; i <= 40; i++) { const d = i / 40, y = top + tall - 3 - variogram(d) * (tall - 8); if (i) g.lineTo(x + d * wide, y); else g.moveTo(x, y); }
  g.stroke();
  g.strokeStyle = '#3DDC9C'; g.lineWidth = 1.3; g.beginPath();
  for (let i = 0; i <= 80; i++) { const d = i / 80, y = top + tall / 2 - wave(d) * tall * 0.4; if (i) g.lineTo(x + d * wide, y); else g.moveTo(x, y); }
  g.stroke();
}

export const INSTRUMENT: Record<FactionId, (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void> = { analyticals: paintTheis, numerics: paintMesh, agents: paintNetwork, stochastics: paintKriging };
