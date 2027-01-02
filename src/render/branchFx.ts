import { BUILDINGS } from '../data';
import { BRANCHES, type BranchId } from '../data/branches';
import { TICK_RATE, TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import { TRAILS, type Active, type TrailKind } from '../engine/traits/hooks';
import { gridPoint } from '../engine/traits/powers';
import type { Building, PlayerId, Unit } from '../engine/types';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2, INK = '#070B0E', HOT = '#FFF0D2';
/** Two colours of each branch: its own, and the one that answers it. */
export const HUE: Readonly<Record<BranchId, readonly [string, string]>> = {
  lagging: ['#4FF0DE', '#FFC95C'], metamaterial: ['#FFD37A', '#7FF5EA'], fdm: ['#FF9340', '#FFD9A8'], meshless: ['#FFE3B0', '#FF9A4C'],
  attention: ['#C6F26A', '#F4FFD0'], pinn: ['#58E09A', '#D8FFE8'], kriging: ['#5CF0B4', '#B98BF2'], ensemble: ['#C79BFF', '#6EE7B7'],
};
/** The same light for the lit picture. */
export const GLOW: Readonly<Record<BranchId, readonly [number, number, number]>> = {
  lagging: [0.1, 1, 0.88], metamaterial: [1, 0.7, 0.2], fdm: [1, 0.36, 0.07], meshless: [1, 0.66, 0.34], attention: [0.5, 1, 0.1], pinn: [0.1, 0.9, 0.42], kriging: [0.08, 1, 0.55], ensemble: [0.55, 0.25, 1],
};
const TRAIL: Readonly<Record<TrailKind, { color: string; life: number; width: number }>> = {
  deflect: { color: '#FFD37A', life: 0.45, width: 2.5 }, share: { color: '#FFE3B0', life: 0.3, width: 1.6 }, lag: { color: '#4FF0DE', life: 0.5, width: 2 }, split: { color: '#C79BFF', life: 0.6, width: 2 },
  ward: { color: '#58E09A', life: 0.35, width: 2.4 }, recoil: { color: '#4FF0DE', life: 0.55, width: 3 }, shell: { color: '#FFF0D2', life: 0.55, width: 4 }, charge: { color: '#FFC95C', life: 0.4, width: 4 },
};

/** Strokes the path that is open, on a dark bed so that it can be read over any ground. */
function ink(g: G, color: string, width: number, alpha: number): void {
  g.globalAlpha = alpha * 0.5; g.strokeStyle = INK; g.lineWidth = width + 2; g.stroke();
  g.globalAlpha = alpha * 0.2; g.strokeStyle = color; g.lineWidth = width * 2 + 5; g.stroke();
  g.globalAlpha = alpha; g.lineWidth = width; g.stroke();
}
function dot(g: G, x: number, y: number, r: number, color: string, alpha: number): void {
  g.globalAlpha = alpha * 0.6; g.fillStyle = INK; g.beginPath(); g.arc(x, y, r + 1.4, 0, TAU); g.fill();
  g.globalAlpha = alpha * 0.28; g.fillStyle = color; g.beginPath(); g.arc(x, y, r * 2.1, 0, TAU); g.fill();
  g.globalAlpha = alpha; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
const line = (g: G, x0: number, y0: number, x1: number, y1: number): void => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); };
const roll = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Where the nodes of the meshless hall float, in half widths of the hall, and how big they are. */
const NODES = [-1.5, -0.5, 4, -1.05, -1.45, 3, -0.2, -1.95, 4.4, 0.85, -1.55, 3.2, 1.55, -0.7, 4, 1.3, 0.55, 3, 0.35, 1.15, 4.2, -0.75, 0.95, 3.2, -1.45, 0.4, 3.6] as const;

/**
 * What a hall wears once its side has chosen. `front` false: the half that lies behind the building, painted on the ground.
 * `k` is how far the second stage has come: what is not done yet is thin.
 */
function crest(g: G, id: BranchId, x: number, y: number, s: number, time: number, front: boolean, k: number): void {
  const [a, b] = HUE[id], f = k < 1 ? 0.25 + 0.45 * k : 1;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (k < 1) g.setLineDash(DASH);
  switch (id) {
    case 'lagging':
      // Two rings of the same motion; the second comes a phase later.
      for (let i = 0; i < 2; i++) {
        const tilt = i ? 0.3 : -0.3, at = time * 0.9 - i * 1.1, c = Math.cos(tilt), n = Math.sin(tilt), rx = s * 1.55, ry = s * 0.62, cy = y - s * 0.25;
        g.beginPath(); g.ellipse(x, cy, rx, ry, tilt, front ? 0 : Math.PI, front ? Math.PI : TAU); ink(g, i ? b : a, 3.4, 0.95 * f);
        for (let j = 0; j < 3; j++) { const q = at + (j * TAU) / 3, u = Math.cos(q) * rx, v = Math.sin(q) * ry; if (v > 0 === front) dot(g, x + u * c - v * n, cy + u * n + v * c, 4.6 - i, i ? b : a, f); }
      }
      break;
    case 'metamaterial':
      // Streamlines that part around the hall and close again behind it, as if it were not there.
      for (let i = 0; i < 3; i++) {
        const bow = s * (1.05 + i * 0.32) * (front ? 1 : -1), wide = s * (2 + i * 0.2);
        g.beginPath(); g.moveTo(x - wide, y); g.bezierCurveTo(x - s * 1.1, y, x - s * 1.1, y + bow, x, y + bow); g.bezierCurveTo(x + s * 1.1, y + bow, x + s * 1.1, y, x + wide, y);
        if (k >= 1) { g.setLineDash(FLOW); g.lineDashOffset = -time * 34; }
        ink(g, i === 1 ? b : a, 2.8 - i * 0.5, (0.95 - i * 0.2) * f);
      }
      if (k >= 1) g.setLineDash(NONE);
      if (front) {
        // A lens above it: light goes in on one side and comes out bent.
        const cy = y - s * 1.75 + Math.sin(time * 1.4) * 2, r = s * 0.42;
        g.beginPath(); for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU + Math.PI / 6, px = x + Math.cos(q) * r, py = cy + Math.sin(q) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath();
        g.globalAlpha = 0.34 * f; g.fillStyle = a; g.fill(); ink(g, a, 2.6, f);
        line(g, x - r * 2.2, cy - r * 0.7, x - r * 0.5, cy); g.lineTo(x + r * 0.5, cy + r * 0.1); g.lineTo(x + r * 2.2, cy + r * 1.1); ink(g, b, 2, 0.9 * f);
      }
      break;
    case 'fdm': {
      const r = s * 1.5, step = r / 2;
      if (!front) for (let i = -2; i <= 2; i++) { line(g, x + i * step, y - r, x + i * step, y + r); g.moveTo(x - r, y + i * step); g.lineTo(x + r, y + i * step); ink(g, a, i % 2 ? 2 : 3, 0.9 * f); }
      // Posts on the corners of the cell, and beams between them: everything at right angles.
      const h = s * 0.95;
      if (!front) { line(g, x - r, y - r, x - r, y - r - h); g.lineTo(x + r, y - r - h); g.lineTo(x + r, y - r); ink(g, b, 3.4, 0.95 * f); break; }
      line(g, x - r, y + r, x - r, y + r - h); g.moveTo(x + r, y + r); g.lineTo(x + r, y + r - h); ink(g, b, 4.4, f);
      line(g, x - r, y + r - h, x - r, y - r - h); g.moveTo(x + r, y + r - h); g.lineTo(x + r, y - r - h); ink(g, a, 2.4, 0.9 * f);
      for (let i = 0; i < 4; i++) { const px = x + (i % 2 ? r : -r), py = y + (i > 1 ? r : -r) - h, on = Math.floor(time * 2) % 4 === i ? 1 : 0.6; g.globalAlpha = f; g.fillStyle = INK; g.fillRect(px - 6, py - 6, 12, 12); g.globalAlpha = on * f; g.fillStyle = b; g.fillRect(px - 4, py - 4, 8, 8); }
      break;
    }
    case 'meshless':
      // No frame at all: nodes that hang in the air, each with the reach of its kernel.
      for (let i = 0; i < NODES.length; i += 3) {
        const px = x + NODES[i] * s, gy = y + NODES[i + 1] * s, lift = 10 + Math.sin(time * 1.5 + i) * 5, py = gy - lift;
        if (!front) { g.globalAlpha = 0.3 * f; g.fillStyle = INK; g.beginPath(); g.ellipse(px, gy + 5, 8, 3.5, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(px, gy, s * 0.62, s * 0.46, 0, 0, TAU); ink(g, b, 1.2, 0.5 * f); continue; }
        const j = (i + 3) % NODES.length;
        line(g, px, py, x + NODES[j] * s, y + NODES[j + 1] * s - 10 - Math.sin(time * 1.5 + j) * 5); ink(g, b, 1.3, 0.75 * f);
        dot(g, px, py, NODES[i + 2] * 1.25, a, f);
      }
      break;
    case 'attention':
      // Three heads look at one point. They take turns.
      if (!front) { for (let i = 1; i <= 2; i++) { g.beginPath(); g.ellipse(x, y + s * 0.2, s * (0.75 + i * 0.45), s * (0.45 + i * 0.3), 0, 0, TAU); ink(g, a, 1.6, 0.5 * f); } break; }
      for (let i = 0; i < 3; i++) {
        const px = x + (i - 1) * s * 1.25, py = y - s * (i === 1 ? 2.25 : 1.75), on = 0.4 + 0.6 * Math.max(0, Math.sin(time * 2.4 - i * 2.1)), r = i === 1 ? 12 : 10;
        line(g, px, py, x, y - s * 0.35); ink(g, a, 1.6 + 2.6 * on, (0.35 + 0.6 * on) * f);
        g.beginPath(); g.moveTo(px, py - r); g.lineTo(px + r * 1.5, py); g.lineTo(px, py + r); g.lineTo(px - r * 1.5, py); g.closePath();
        g.globalAlpha = f; g.fillStyle = '#16240A'; g.fill(); ink(g, a, 3.2, f); dot(g, px, py, 4, b, on * f);
      }
      dot(g, x, y - s * 0.35, 5, b, f);
      break;
    case 'pinn':
      // Plates that close a balance around it, and above it a residual that has become flat.
      for (let i = 0; i < 3; i++) { const from = (front ? 0.12 : Math.PI + 0.12) + (i * Math.PI) / 3; g.beginPath(); g.ellipse(x, y, s * 1.6, s * 1.12, 0, from, from + Math.PI / 3 - 0.24); ink(g, a, 7, 0.9 * f); g.globalAlpha = 0.9 * f; g.strokeStyle = b; g.lineWidth = 1.6; g.stroke(); }
      if (front) for (let i = 0; i < 2; i++) {
        const cy = y - s * (2.05 - i * 0.34), n = 14, amp = 7 * Math.max(0, Math.sin(time * 0.8)) ** 3;
        g.beginPath(); for (let j = 0; j <= n; j++) { const px = x + (j / n - 0.5) * s * 1.7, py = cy + Math.sin(j * 1.9 + time * 5 + i) * amp * (1 - j / n); if (j) g.lineTo(px, py); else g.moveTo(px, py); }
        ink(g, i ? a : b, 4, f);
      }
      break;
    case 'kriging': {
      const turn = time * 0.8;
      if (!front) {
        for (let i = 1; i <= 3; i++) { g.beginPath(); g.ellipse(x, y, s * (0.7 + i * 0.42), s * (0.5 + i * 0.33), 0, 0, TAU); ink(g, i === 2 ? b : a, 1.8, (0.85 - i * 0.15) * f); }
        g.beginPath(); g.moveTo(x, y); g.ellipse(x, y, s * 1.96, s * 1.49, 0, turn, turn + 0.7); g.closePath(); g.globalAlpha = 0.3 * f; g.fillStyle = a; g.fill();
        break;
      }
      // An array of dishes, all turned to the same side.
      for (let i = 0; i < 4; i++) {
        const px = x + (i % 2 ? 1 : -1) * s * (i > 1 ? 1.5 : 1.05), foot = y + (i > 1 ? s * 0.85 : -s * 0.95), py = foot - s * 0.95, dx = Math.cos(turn), r = s * 0.34;
        line(g, px, foot, px, py); ink(g, b, 3, f);
        g.beginPath(); g.ellipse(px, py, Math.max(7, r * Math.abs(dx)), r, 0, 0, TAU); g.globalAlpha = f; g.fillStyle = '#12332A'; g.fill(); ink(g, a, 2.6, f);
        dot(g, px + dx * r * 0.9, py - 3, 2.6, b, f);
      }
      break;
    }
    case 'ensemble':
      // The same outline several times over, never quite in one place, and the fan of what may come of it.
      if (!front) { for (let i = 0; i < 4; i++) { const q = time * (0.7 + i * 0.13) + i * 1.7, px = x + Math.cos(q) * (7 + i * 4), py = y + Math.sin(q * 1.3) * (5 + i * 3), r = s * (1.25 + i * 0.09); g.beginPath(); g.moveTo(px - r, py - r * 0.5); g.lineTo(px - r * 0.5, py - r); g.lineTo(px + r * 0.5, py - r); g.lineTo(px + r, py - r * 0.5); g.lineTo(px + r, py + r * 0.5); g.lineTo(px + r * 0.5, py + r); g.lineTo(px - r * 0.5, py + r); g.lineTo(px - r, py + r * 0.5); g.closePath(); ink(g, i % 2 ? b : a, 2.4, (0.9 - i * 0.17) * f); } break; }
      for (let i = 0; i < 6; i++) {
        const top = y - s * 0.8, reach = s * 2.1, end = (i - 2.5) * s * 0.5;
        g.beginPath(); for (let j = 0; j <= 12; j++) { const t = j / 12, px = x - s * 0.9 + t * reach, py = top - s * 0.8 * t + end * t * t + Math.sin(j * 1.3 + i * 2.2 + time * 2.2) * 4 * t; if (j) g.lineTo(px, py); else g.moveTo(px, py); }
        ink(g, i % 2 ? b : a, 2.8, f);
      }
      dot(g, x - s * 0.9, y - s * 0.8, 6, b, f);
      break;
  }
  g.setLineDash(NONE); g.lineDashOffset = 0; g.globalAlpha = 1;
}
const NONE: number[] = [], DASH = [5, 6], FLOW = [16, 7], FINE = [3, 7];

/** A power at work, on the ground. `t`: 0-1 of its time, `warn`: 0-1 until it begins. */
function power(g: G, a: Active, id: BranchId, r: number, now: number, time: number, ours: boolean): void {
  const [c, d] = HUE[id], { x, y } = a, warn = Math.max(0, Math.min(1, (now - a.at) / Math.max(1, a.from - a.at))), t = Math.max(0, Math.min(1, (now - a.from) / Math.max(1, a.until - a.from))), end = Math.min(1, (a.until - now) / 10), on = warn >= 1;
  g.lineCap = 'round';
  g.globalAlpha = 0.1 * end; g.fillStyle = c; g.beginPath(); g.arc(x, y, r * (on ? 1 : 0.3 + 0.7 * warn), 0, TAU); g.fill();
  // Whose it is stands on the rim; how long it lasts, too.
  g.beginPath(); g.arc(x, y, r + 5, 0, TAU); ink(g, ours ? '#8DFFB8' : '#FF5A47', 1.8, 0.65 * end);
  g.beginPath(); g.arc(x, y, r, -TAU / 4, -TAU / 4 + TAU * (on ? 1 - t : warn)); ink(g, c, 4, 0.95 * end);
  switch (a.kind) {
    case 'inversion':
      // What came in goes out again: rings close in, turn, and run outwards.
      for (let i = 0; i < 4; i++) { const k = (warn + i / 4) % 1, w = on ? r * (0.15 + 0.85 * Math.min(1, t + i * 0.12)) : r * (1 - k); g.beginPath(); g.arc(x, y, Math.max(2, w), 0, TAU); ink(g, i % 2 ? d : c, on ? 5 - i : 2.4, (on ? 1 - t * 0.5 : 0.35 + 0.6 * k) * end); }
      break;
    case 'refraction':
      for (let i = -3; i <= 3; i++) {
        const off = (i / 3.2) * r, side = i < 0 ? -1 : 1, bow = i === 0 ? r * 0.98 : off + side * (r * 0.98 - Math.abs(off)) * 0.8;
        g.beginPath(); g.moveTo(x - r * 1.35, y + off); g.bezierCurveTo(x - r * 0.75, y + off, x - r * 0.7, y + bow, x, y + bow); g.bezierCurveTo(x + r * 0.7, y + bow, x + r * 0.75, y + off, x + r * 1.35, y + off);
        g.setLineDash(FLOW); g.lineDashOffset = -time * 46; ink(g, i % 2 ? d : c, 2.4, 0.85 * end * warn);
      }
      g.setLineDash(NONE);
      g.beginPath(); for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU + Math.PI / 8 + time * 0.12, px = x + Math.cos(q) * r * 0.62, py = y + Math.sin(q) * r * 0.62; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); g.globalAlpha = 0.12 * end; g.fillStyle = d; g.fill(); ink(g, d, 2.6, 0.9 * end);
      break;
    case 'gridfire': {
      const n = a.todo >= 21 ? 4 : a.todo >= 13 ? 3 : 2, w = r * 0.86;
      // A dark bed and a white-hot mesh: orange alone drowns among orange machines.
      g.globalAlpha = 0.3 * end * warn; g.fillStyle = INK; g.fillRect(x - w, y - w, w * 2, w * 2);
      for (let i = -n; i <= n; i++) { const o = (i / n) * w; line(g, x + o, y - w * warn, x + o, y + w * warn); g.moveTo(x - w * warn, y + o); g.lineTo(x + w * warn, y + o); ink(g, i === 0 || i === -n || i === n ? HOT : c, i === 0 ? 3.4 : 2.4, 0.95 * end); }
      // The nodes: filled once their shell has come down.
      for (let i = 0; i < a.todo; i++) { const q = gridPoint(i, a.todo), px = x + q[0] * TILE, py = y + q[1] * TILE, hit = i < a.done; g.globalAlpha = end * warn; g.fillStyle = INK; g.fillRect(px - 6, py - 6, 12, 12); g.fillStyle = hit ? HOT : c; g.fillRect(px - (hit ? 4.5 : 2.5), py - (hit ? 4.5 : 2.5), hit ? 9 : 5, hit ? 9 : 5); }
      break;
    }
    case 'reassembly':
      // Points leave their places, wander, and settle again.
      for (let i = 0; i < 64; i++) { const q = roll(i) * TAU, w = Math.sqrt(roll(i + 50)) * r * 0.96, away = Math.sin(Math.PI * (on ? t : 0)) * 30, px = x + Math.cos(q) * w + Math.cos(q * 5 + time * 3) * away, py = y + Math.sin(q) * w + Math.sin(q * 7 + time * 3) * away - away * 0.5, z = i % 4 ? 6 : 9; g.globalAlpha = 0.75 * end * warn; g.fillStyle = INK; g.fillRect(px - z / 2 - 1.5, py - z / 2 - 1.5, z + 3, z + 3); g.globalAlpha = end * warn; g.fillStyle = i % 3 ? c : d; g.fillRect(px - z / 2, py - z / 2, z, z); }
      // The reach of a few kernels, wide open while everything is apart.
      for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU + time * 0.3, w = r * 0.56; g.beginPath(); g.arc(x + Math.cos(q) * w, y + Math.sin(q) * w, r * (0.2 + 0.2 * Math.sin(Math.PI * t)), 0, TAU); ink(g, i % 2 ? d : c, 2.6, 0.85 * end * warn); }
      for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(x, y, r * ((t + i * 0.5) % 1), 0, TAU); ink(g, d, 3, (1 - ((t + i * 0.5) % 1)) * end); }
      break;
    case 'focus':
      for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU + time * 0.35, from = r * 2.1 * (1 - 0.25 * warn), to = r * 0.55; line(g, x + Math.cos(q) * from, y + Math.sin(q) * from, x + Math.cos(q) * to, y + Math.sin(q) * to); ink(g, i % 2 ? d : c, 2 + 2 * Math.max(0, Math.sin(time * 6 - i)), 0.95 * end * warn); }
      for (let i = 0; i < 4; i++) { const q = (i / 4) * TAU; g.beginPath(); g.arc(x, y, r * 0.55, q + 0.22, q + TAU / 4 - 0.22); ink(g, d, 4, end); }
      break;
    case 'converge':
      // Curves with all kinds of ripples; the longer it goes on, the flatter.
      for (let i = -2; i <= 2; i++) { const o = i * r * 0.32, half = Math.sqrt(Math.max(0, r * r - o * o)) * 0.94, amp = 15 * (1 - Math.min(1, t * 2.4)) * warn; g.beginPath(); for (let j = 0; j <= 16; j++) { const px = x - half + (j / 16) * half * 2, py = y + o + Math.sin(j * (1.1 + 0.2 * i) + time * 7 + i) * amp; if (j) g.lineTo(px, py); else g.moveTo(px, py); } ink(g, i % 2 ? d : c, 2.6, 0.85 * end * warn); }
      g.beginPath(); for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU + Math.PI / 6, w = r * 0.97, px = x + Math.cos(q) * w, py = y + Math.sin(q) * w; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); ink(g, d, 3.4, 0.9 * end * warn);
      break;
    case 'blockade':
      for (let i = 1; i <= 4; i++) { const w = r * (i / 4.4); g.beginPath(); for (let j = 0; j <= 40; j++) { const q = (j / 40) * TAU, k = w * (1 + 0.1 * Math.sin(q * 3 + i) + 0.06 * Math.sin(q * 5 - i * 2)), px = x + Math.cos(q) * k, py = y + Math.sin(q) * k; if (j) g.lineTo(px, py); else g.moveTo(px, py); } ink(g, i % 2 ? c : d, 2, 0.8 * end * warn); }
      for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU + Math.PI / 8, px = x + Math.cos(q) * r * 0.86, py = y + Math.sin(q) * r * 0.86, h = 22 * warn; line(g, px, py, px, py - h); ink(g, d, 4.5, end); dot(g, px, py - h, 3.4, c, end); }
      break;
    case 'storm':
      for (let i = 0; i < 9; i++) { g.beginPath(); for (let j = 0; j <= 14; j++) { const u = j / 14, q = i * 0.698 + u * 2.3 + time * (0.9 + 0.12 * (i % 3)), w = r * (0.12 + 0.86 * u) + Math.sin(j * 1.7 + i * 3 + time * 4) * 7 * u, px = x + Math.cos(q) * w, py = y + Math.sin(q) * w; if (j) g.lineTo(px, py); else g.moveTo(px, py); } ink(g, i % 3 === 0 ? d : c, 2.2, 0.8 * end * warn); }
      break;
  }
  g.globalAlpha = 1;
}

const [zone, own] = (() => { const r = BRANCHES.kriging.rules[0]; return r.trait === 'KrigingVarianceReveal' ? [r.radius * TILE, r.own * TILE] : [0, 0]; })();

/** What the second stages look like. It reads the match and keeps nothing of its own, so there is nothing to clean up. */
export class BranchFx {
  /** What lies on the ground, under everybody. `flat`: the drawn picture, where the halls wear lines. */
  ground(g: G, sim: Sim, units: readonly Unit[], buildings: readonly Building[], viewer: PlayerId, all: boolean, now: number, time: number, flat: boolean): void {
    const t = sim.traits;
    if (!t) return;
    g.save();
    for (const b of buildings) {
      const s = t.stages[b.owner];
      if (!s.branch || !b.done) continue;
      const { role } = BUILDINGS[b.type], mine = all || !sim.foes(b.owner, viewer);
      if (flat && role === 'hall') crest(g, s.branch, b.x, b.y, b.w * TILE * 0.5, time, false, this.done(sim, b.owner));
      if (!s.ready) continue;
      if (s.branch === 'kriging' && role === 'supply') {
        const [c, d] = HUE.kriging;
        g.globalAlpha = 0.045; g.fillStyle = c; g.beginPath(); g.arc(b.x, b.y, zone, 0, TAU); g.fill();
        g.setLineDash(FLOW); g.lineDashOffset = time * 6; g.beginPath(); g.arc(b.x, b.y, zone, 0, TAU); ink(g, c, 2, mine ? 0.6 : 0.75); g.setLineDash(NONE);
        for (let i = 1; i <= 2; i++) { g.beginPath(); g.arc(b.x, b.y, zone * i * 0.31, 0, TAU); ink(g, d, 1.2, 0.35); }
      }
      if (s.branch === 'fdm' && t.links.get(b.id)) {
        // A cell around every building that has locked.
        const [c] = HUE.fdm, m = 7, x0 = b.tx * TILE - m, y0 = b.ty * TILE - m, w = b.w * TILE + m * 2, h = b.h * TILE + m * 2;
        g.beginPath(); g.rect(x0, y0, w, h); for (let i = 1; i < b.w; i++) { g.moveTo(x0 + (w * i) / b.w, y0); g.lineTo(x0 + (w * i) / b.w, y0 + h); } for (let i = 1; i < b.h; i++) { g.moveTo(x0, y0 + (h * i) / b.h); g.lineTo(x0 + w, y0 + (h * i) / b.h); }
        ink(g, c, 1.8, 0.7);
      }
    }
    for (const u of units) {
      const x = t.of(u), s = t.stages[u.owner], mine = all || !sim.foes(u.owner, viewer);
      if (x.phantom) { g.setLineDash(FINE); g.lineDashOffset = -time * 30; g.beginPath(); g.ellipse(u.x, u.y + 4, u.r + 6, (u.r + 6) * 0.75, 0, 0, TAU); ink(g, HUE.ensemble[0], 1.8, 0.85); g.setLineDash(NONE); }
      // A raised shield is there for everybody to see: two plates before the front.
      if (x.alt && x.waits) for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(u.x, u.y - 10, u.r + 18 + k * 7, u.turret - 0.95, u.turret + 0.95); ink(g, HUE.pinn[k], 5 - k * 2, 0.95); }
      if (!s.ready || !mine && !x.found) continue;
      if (x.hidden) { g.setLineDash(FLOW); g.lineDashOffset = -time * 40; g.beginPath(); g.ellipse(u.x, u.y + 2, u.r + 9, (u.r + 9) * 0.7, 0, 0, TAU); ink(g, HUE.metamaterial[x.found ? 0 : 1], 2.2, 0.9); g.setLineDash(NONE); }
      else if (x.charge > 6) { g.beginPath(); g.arc(u.x, u.y, u.r + 8, -TAU / 4, -TAU / 4 + TAU * Math.min(1, x.charge / 72)); ink(g, HUE.lagging[1], 3, 0.9); }
      if (x.support > 0) for (let i = 0; i < x.mates; i++) { const o = sim.units.get(x.partners[i]); if (o && o.id > u.id) { line(g, u.x, u.y, o.x, o.y); ink(g, HUE.meshless[1], 1.1, 0.4); } }
      if (s.branch === 'kriging' && u.mode === 'burrowed') { g.setLineDash(FLOW); g.lineDashOffset = time * 6; g.beginPath(); g.arc(u.x, u.y, own, 0, TAU); ink(g, HUE.kriging[0], 1.6, 0.6); g.setLineDash(NONE); }
      if (x.unsure) { g.setLineDash(FINE); g.beginPath(); g.arc(u.x, u.y, u.r + 6, 0, TAU); ink(g, '#FF7A3C', 1.8, 0.8); g.setLineDash(NONE); }
    }
    for (const a of t.powers) if (all || a.owner === viewer || sim.fog[viewer].visibleAt(a.x, a.y)) power(g, a, t.stages[a.owner].branch!, t.spec(a).radius * TILE, now, time, !sim.foes(a.owner, viewer));
    g.restore();
  }

  /** How far the second stage of a side has come, 0-1. */
  done(sim: Sim, p: PlayerId): number { const s = sim.traits!.stages[p]; return s.ready ? 1 : 1 - s.left / (BRANCHES[s.branch!].seconds * TICK_RATE); }

  /** The half of the decoration that stands before a hall. */
  hall(g: G, sim: Sim, b: Building, time: number): void {
    const id = sim.traits?.stages[b.owner].branch;
    if (!id || !b.done || BUILDINGS[b.type].role !== 'hall') return;
    g.save(); crest(g, id, b.x, b.y, b.w * TILE * 0.5, time, true, this.done(sim, b.owner)); g.restore();
  }

  /** Traces in the air, from a ring of fixed length. */
  air(g: G, sim: Sim, viewer: PlayerId, all: boolean, now: number): void {
    const trails = sim.traits?.trails;
    if (!trails) return;
    g.save(); g.lineCap = 'round';
    for (let i = 0; i < TRAILS; i++) {
      const age = (now - trails.at[i]) / TICK_RATE;
      if (age < 0 || age > 0.7) continue;
      const kind = trails.kind(i), { color, life, width } = TRAIL[kind], k = 1 - age / life, x0 = trails.x0[i], y0 = trails.y0[i], x1 = trails.x1[i], y1 = trails.y1[i];
      if (k <= 0 || !all && !sim.fog[viewer].visibleAt(x0, y0) && !sim.fog[viewer].visibleAt(x1, y1)) continue;
      if (kind === 'shell') { const up = k > 0.7 ? (k - 0.7) * 420 : 0; line(g, x0, y0 - up - 26 * k, x0, y0 - up); ink(g, color, width, k); g.beginPath(); g.arc(x0, y0, 6 + 26 * (1 - k), 0, TAU); ink(g, color, 3 * k + 0.6, k); continue; }
      if (kind === 'lag' || kind === 'charge') { g.beginPath(); g.arc(x0, y0 - 8, 8 + 18 * (kind === 'lag' ? 1 - k : k), 0, TAU); ink(g, color, width, 0.8 * k); if (kind === 'lag') continue; }
      // It bends where it goes astray.
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - 8, dx = x1 - x0, dy = y1 - y0, bow = kind === 'deflect' ? 0.28 : kind === 'split' ? 0.2 : 0;
      g.beginPath(); g.moveTo(x0, y0 - 8); g.quadraticCurveTo(mx - dy * bow, my + dx * bow, x1, y1 - 8); ink(g, color, width * (0.5 + 0.5 * k), 0.9 * k);
    }
    g.restore();
  }
}
