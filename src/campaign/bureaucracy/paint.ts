import { TILE } from '../../engine/constants';
import type { Building } from '../../engine/types';
import { cased } from '../../render/groundFx';
import { NUMBERS, WORDS } from '../../render/lettering';
import type { Path, Point } from './optics';
import type { Stage } from './stage';
import { t } from './words';

/** What the arc draws over the battlefield. In world pixels; the shell has set the camera. */
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const RED = '#FF5A47', GREEN = '#8CF0B0', WHITE = '#FFFFFF', GOLD = '#FFE27A', CYAN = '#5BF0E2';

/** Words on a dark plate. */
export function plate(g: G, text: string, x: number, y: number, color: string, size = 13, font = WORDS): void {
  g.font = `700 ${size}px ${font}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + size, h = size * 1.6;
  g.globalAlpha = 0.88; g.fillStyle = '#0C1115'; g.fillRect(x - w / 2, y - h / 2, w, h);
  g.globalAlpha = 1; g.fillStyle = color; g.fillRect(x - w / 2, y - h / 2, 3, h); g.fillText(text, x + 1.5, y + 0.5);
}
/** A rubber stamp, a little askew. */
export function stamp(g: G, text: string, x: number, y: number, color: string, size = 18): void {
  g.save();
  g.translate(x, y); g.rotate(-0.14);
  g.font = `700 ${size}px ${WORDS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + size, h = size * 1.7;
  g.globalAlpha = 0.72; g.fillStyle = '#0C1115'; g.fillRect(-w / 2, -h / 2, w, h);
  g.globalAlpha = 1; g.strokeStyle = color; g.lineWidth = 2.5; g.strokeRect(-w / 2, -h / 2, w, h); g.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
  g.fillStyle = color; g.fillText(text, 0, 1);
  g.restore();
}
/** How far something is, as a ring that closes. */
export function dial(g: G, x: number, y: number, r: number, part: number, color: string): void {
  const track = new Path2D(), done = new Path2D();
  track.arc(x, y, r, 0, TAU);
  done.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.001, Math.min(1, part)));
  g.globalAlpha = 0.5; g.strokeStyle = '#0C1115'; g.lineWidth = 9; g.stroke(track);
  g.globalAlpha = 1; g.strokeStyle = color; g.lineWidth = 5; g.stroke(done);
}

/** The white shield of the station that takes no part. Nothing comes in, nothing goes out. */
export function dome(g: G, b: Building, now: number, calm: boolean, words: readonly string[], broken = false): void {
  const r = 2.5 * TILE, { x, y } = b, turn = calm ? 0 : now / 9000;
  if (!broken) {
    const glow = g.createRadialGradient(x, y, r * 0.35, x, y, r);
    glow.addColorStop(0, 'rgba(255,255,255,0.04)'); glow.addColorStop(0.75, 'rgba(255,255,255,0.16)'); glow.addColorStop(1, 'rgba(255,255,255,0.5)');
    g.globalAlpha = calm ? 0.95 : 0.88 + 0.1 * Math.sin(now / 700);
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    // Panes, as of a glass house.
    const panes = new Path2D();
    for (let i = 0; i < 6; i++) { const a = turn + (i * TAU) / 6, c = a + TAU / 6; panes.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); panes.lineTo(x + r * Math.cos(c), y + r * Math.sin(c)); panes.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); panes.lineTo(x + r * 0.5 * Math.cos(a), y + r * 0.5 * Math.sin(a)); panes.lineTo(x + r * 0.5 * Math.cos(c), y + r * 0.5 * Math.sin(c)); }
    g.globalAlpha = 0.6; g.strokeStyle = WHITE; g.lineWidth = 1.2; g.stroke(panes);
    const rim = new Path2D(); rim.arc(x, y, r, 0, TAU);
    cased(g, rim, WHITE, 3, 1, 0.5);
    g.globalAlpha = 0.9; g.strokeStyle = WHITE; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r - 6, -2.4, -1.5); g.stroke();
  }
  g.globalAlpha = 1;
  words.forEach((w, i) => plate(g, w, x, y - r - 14 - (words.length - 1 - i) * 24, broken ? RED : WHITE, i === 0 ? 15 : 13));
}
/** A battery that is never touched. */
export function battery(g: G, x: number, y: number, part: number): void {
  g.globalAlpha = 0.9; g.fillStyle = '#0C1115'; g.fillRect(x - 37, y - 9, 76, 18);
  g.globalAlpha = 1; g.strokeStyle = WHITE; g.lineWidth = 1.5; g.strokeRect(x - 34, y - 6, 66, 12); g.fillStyle = WHITE; g.fillRect(x + 33, y - 3, 3, 6);
  g.fillStyle = GREEN;
  for (let i = 0; i < Math.round(8 * part); i++) g.fillRect(x - 31.500 + i * 7.6, y - 3.500, 6, 7);
}

/** The light of the audit. While it looks for its target it is a dotted line; then it burns. */
export function light(g: G, path: Path, on: boolean, now: number, calm: boolean, free = false): void {
  const line = new Path2D(), color = free ? GOLD : RED;
  path.points.forEach((p, i) => (i ? line.lineTo(p.x, p.y) : line.moveTo(p.x, p.y)));
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (!on) { g.setLineDash([4, 12]); g.lineDashOffset = calm ? 0 : -now / 40; cased(g, line, color, 3, 0.9, 0.6); g.restore(); ending(g, path, color, false); return; }
  const bent = path.over.length;
  // Up to the first mirror it is theirs, behind it it is ours.
  const theirs = new Path2D(), ours = new Path2D(), n = bent > 0 ? 1 : path.points.length - 1;
  path.points.forEach((p, i) => { if (i <= n) { if (i) theirs.lineTo(p.x, p.y); else theirs.moveTo(p.x, p.y); } if (i >= n) { if (i > n) ours.lineTo(p.x, p.y); else ours.moveTo(p.x, p.y); } });
  const beam = (way: Path2D, c: string): void => {
    g.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[30, 0.14], [16, 0.3], [7, 0.85]] as const) { g.globalAlpha = a * (calm ? 1 : 0.88 + 0.12 * Math.sin(now / 60)); g.strokeStyle = c; g.lineWidth = w; g.stroke(way); }
    g.globalAlpha = 1; g.strokeStyle = WHITE; g.lineWidth = 2.5; g.stroke(way);
    g.globalCompositeOperation = 'source-over';
  };
  beam(theirs, '#FF4A38');
  if (bent > 0) {
    beam(ours, '#FFC93C');
    // Which way it runs now.
    for (let i = 1; i < path.points.length - 1; i++) arrows(g, path.points[i], path.points[i + 1], now, calm);
  }
  g.restore();
  ending(g, path, bent > 0 ? GOLD : RED, true);
}
function arrows(g: G, a: Point, b: Point, now: number, calm: boolean): void {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d, off = calm ? 0 : (now / 9) % 52, way = new Path2D();
  for (let s = 24 + off; s < d - 12; s += 52) { const x = a.x + ux * s, y = a.y + uy * s; way.moveTo(x - 9 * ux - 7 * uy, y - 9 * uy + 7 * ux); way.lineTo(x, y); way.lineTo(x - 9 * ux + 7 * uy, y - 9 * uy - 7 * ux); }
  g.globalAlpha = 1; g.strokeStyle = '#7A4A00'; g.lineWidth = 5; g.stroke(way); g.strokeStyle = WHITE; g.lineWidth = 2.5; g.stroke(way);
}
/** Faint lines on the ground along which light could be handed on. */
export function guide(g: G, ways: readonly (readonly [Point, Point])[]): void {
  const way = new Path2D();
  for (const [a, b] of ways) { const d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d; way.moveTo(a.x + 62 * ux, a.y + 62 * uy); way.lineTo(b.x - 40 * ux, b.y - 40 * uy); }
  g.save(); g.setLineDash([3, 13]); g.lineCap = 'round'; g.globalAlpha = 0.6; g.strokeStyle = GOLD; g.lineWidth = 3; g.stroke(way); g.restore();
}
/** Where it ends, and what that means. */
function ending(g: G, { points, end }: Path, color: string, on: boolean): void {
  const p = points[points.length - 1], ring = new Path2D();
  ring.arc(p.x, p.y, on ? 15 : 10, 0, TAU);
  cased(g, ring, end === 'rock' || end === 'wall' ? '#C9D2D8' : color, 3, 1);
  if (end === 'rock') plate(g, t('岩壁擋住'), p.x, p.y + 30, '#C9D2D8');
  else if (end === 'wall') plate(g, t('邊界牆擋住'), p.x, p.y + 30, CYAN);
  else if (end === 'seven') plate(g, on ? t('照進第七保留站') : t('會照進第七保留站'), p.x, p.y + 96, GOLD, 15);
}
/** The mast of the council: the eye it looks with. */
export function mast(g: G, p: Point, to: Point, state: 'dark' | 'look' | 'burn', now: number, calm: boolean): void {
  const a = Math.atan2(to.y - p.y, to.x - p.x), c = state === 'dark' ? '#6C7880' : RED;
  g.globalAlpha = 1;
  g.fillStyle = '#0C1115'; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(p.x + 27 * Math.cos((i * TAU) / 6), p.y + 27 * Math.sin((i * TAU) / 6)); g.closePath(); g.fill();
  g.strokeStyle = '#8C6A3F'; g.lineWidth = 4; g.stroke(); g.strokeStyle = c; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#E9E4D8'; g.beginPath(); g.ellipse(p.x, p.y, 17, 10, 0, 0, TAU); g.fill();
  g.fillStyle = c; g.beginPath(); g.arc(p.x + 5 * Math.cos(a), p.y + 3 * Math.sin(a), 6.5, 0, TAU); g.fill();
  g.fillStyle = '#0C1115'; g.beginPath(); g.arc(p.x + 6 * Math.cos(a), p.y + 4 * Math.sin(a), 2.6, 0, TAU); g.fill();
  if (state === 'burn' && !calm) { const k = (now / 500) % 1; g.globalAlpha = 1 - k; g.strokeStyle = RED; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, 28 + 22 * k, 0, TAU); g.stroke(); g.globalAlpha = 1; }
}
/** A mirror on its stand. `part`: how far it has been woken. */
export function mirror(g: G, p: Point, aim: Point | null, part: number, label: string): void {
  const a = aim ? Math.atan2(aim.y - p.y, aim.x - p.x) : Math.PI / 2, c = aim ? GOLD : '#9AA6AD';
  const ring = new Path2D(); ring.arc(p.x, p.y, 24, 0, TAU);
  cased(g, ring, c, 2.5, 1);
  if (aim) {
    const nose = new Path2D(), n = (k: number, s: number): [number, number] => [p.x + k * Math.cos(a) - s * Math.sin(a), p.y + k * Math.sin(a) + s * Math.cos(a)];
    nose.moveTo(...n(27, -7)); nose.lineTo(...n(58, 0)); nose.lineTo(...n(27, 7)); nose.closePath();
    g.globalAlpha = 1; g.fillStyle = c; g.fill(nose); g.strokeStyle = '#0C1115'; g.lineWidth = 1.5; g.stroke(nose);
  } else if (part > 0) dial(g, p.x, p.y, 30, part, GOLD);
  plate(g, label, p.x, p.y - 44, c);
}

/** Figures that rise where a load came in. */
export function floats(g: G, s: Stage): void {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const f of s.world.floats) {
    const k = (s.now - f.at) / 1.6;
    g.font = `700 17px ${NUMBERS}`;
    g.globalAlpha = Math.max(0, Math.min(1, 2 - 2 * k)); g.lineWidth = 4; g.strokeStyle = '#0C1115';
    g.strokeText(f.text, f.x, f.y - 22 - 34 * k); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y - 22 - 34 * k);
  }
  g.globalAlpha = 1;
}
/** A box of the council on its green parachute; `part`: how far down it has come. */
export function box(g: G, { x, y: ground }: Point, part: number): void {
  const y = ground - 260 * (1 - part);
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(x, ground + 14, 22, 7, 0, 0, TAU); g.fill();
  if (part < 1) {
    g.fillStyle = GREEN; g.beginPath(); g.arc(x, y - 44, 30, Math.PI, 0); g.fill();
    g.strokeStyle = '#F2EFE9'; g.lineWidth = 1.5;
    for (const o of [-28, 0, 28]) { g.beginPath(); g.moveTo(x + o, y - 44); g.lineTo(x, y - 12); g.stroke(); }
  }
  g.fillStyle = '#C9A66B'; g.fillRect(x - 15, y - 13, 30, 26); g.strokeStyle = '#5E4520'; g.lineWidth = 2; g.strokeRect(x - 15, y - 13, 30, 26);
  g.fillStyle = GREEN; g.fillRect(x - 15, y - 3, 30, 6);
}
/** Somebody sends to everybody. */
export function waves(g: G, p: Point, now: number, calm: boolean): void {
  g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = CYAN; g.lineWidth = 3;
  for (let i = 0; i < 3; i++) { const k = calm ? (i + 1) / 4 : (now / 1400 + i / 3) % 1; g.globalAlpha = 0.8 * (1 - k); g.beginPath(); g.arc(p.x, p.y, 20 + 120 * k, 0, TAU); g.stroke(); }
  g.restore();
}
/** Smoke and sparks of something that is broken and that nobody mentions. */
export function smoke(g: G, x: number, y: number, now: number, calm: boolean, color = '#1D2226'): void {
  for (let i = 0; i < 5; i++) {
    const k = calm ? i / 5 : (now / 2600 + i / 5) % 1;
    g.globalAlpha = 0.42 * (1 - k); g.fillStyle = color;
    g.beginPath(); g.arc(x + 10 * Math.sin(i * 2.1 + k * 3), y - 46 * k, 7 + 13 * k, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}
