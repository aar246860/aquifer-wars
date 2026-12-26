import type { Sim } from '../engine/sim';
import type { Resource, Unit, Wall } from '../engine/types';
import { CFL } from '../data';
import { TILE } from '../engine/constants';
import type { Box } from './fieldLayer';
import { COARSE, adaptiveMesh, bipolar, flowNet, type Focus, type Pt, FINE, type Cell } from './fields';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** Cheap repeatable noise in 0..1. */
const noise = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A bright line with a dark casing reads on pale sand and on dark fault rock alike. */
export function cased(g: G, path: Path2D, color: string, width: number, alpha: number, casing = 0.45): void {
  g.globalAlpha = alpha * casing;
  g.strokeStyle = '#14181B';
  g.lineWidth = width + 2;
  g.stroke(path);
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(path);
  g.globalAlpha = 1;
}

const toPath = (lines: readonly Pt[][]): Path2D => {
  const p = new Path2D();
  for (const l of lines) l.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  return p;
};

// ---- wells ---------------------------------------------------------------------------------------

/** Rings closing in on a well that is being sampled, bunched towards the casing like a drawdown cone. */
export function drawdownRipples(g: G, r: Resource, time: number): void {
  for (let i = 0; i < 4; i++) {
    const k = (time * 0.55 + i / 4) % 1;
    const radius = 20 + 40 * (1 - k) ** 1.6;
    const p = new Path2D();
    p.ellipse(r.x, r.y + 4, radius * 1.15, radius * 0.8, 0, 0, TAU);
    cased(g, p, '#5CC8FF', 1 + k * 1.6, Math.min(1, k * 2.4) * 0.85, 0.35);
  }
}

// ---- analyticals ---------------------------------------------------------------------------------

/** Half the distance between the real well and its image, px. */
const WELL_OFFSET = 62;
const REACH = 178;
const NET = flowNet(WELL_OFFSET, REACH);
let netPaths: { stream: Path2D; equip: Path2D } | null = null;

export interface WallNet { angle: number; x: number; y: number; bornAt: number; image: Pt; real: Pt }

/** The net lies across the wall: the real well on the caster's side, the image on the other. */
export function placeNet(sim: Sim, wall: Wall, time: number): WallNet {
  const a = wall.tiles[0], b = wall.tiles[wall.tiles.length - 1];
  const x = ((a.tx + b.tx + 1) / 2) * TILE, y = ((a.ty + b.ty + 1) / 2) * TILE;
  let caster: Unit | undefined, best = Infinity;
  for (const u of sim.units.values()) {
    const d = Math.hypot(u.x - x, u.y - y);
    if (u.owner === wall.owner && u.type === 'mirror' && u.abilityCd > 0 && d < best) { caster = u; best = d; }
  }
  const back = caster ? Math.atan2(caster.y - y, caster.x - x) : 0;
  let angle = back;
  if (wall.tiles.length > 1) {
    angle = Math.atan2(b.ty - a.ty, b.tx - a.tx) + Math.PI / 2;
    if (Math.cos(angle - back) < 0) angle += Math.PI;
  }
  const dx = Math.cos(angle) * WELL_OFFSET, dy = Math.sin(angle) * WELL_OFFSET;
  return { angle, x, y, bornAt: time, real: [x + dx, y + dy], image: [x - dx, y - dy] };
}

/** The lines of a net never change while its wall stands, so they are stroked once. */
const netSheets = new WeakMap<WallNet, HTMLCanvasElement>();
function netLines(net: WallNet): HTMLCanvasElement {
  const hit = netSheets.get(net);
  if (hit) return hit;
  netPaths ??= { stream: toPath(NET.stream), equip: toPath(NET.equip) };
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(REACH) * 2 + 8;
  const g = c.getContext('2d')!;
  g.translate(c.width / 2, c.height / 2);
  g.rotate(net.angle);
  g.setLineDash([7, 5]);
  cased(g, netPaths.equip, '#F7FFFD', 1.5, 0.8, 0.7);
  g.setLineDash([]);
  cased(g, netPaths.stream, '#2FE0D0', 1.8, 0.85, 0.4);
  netSheets.set(net, c);
  return c;
}

export function drawFlowNet(g: G, net: WallNet, time: number, left: number): void {
  const lines = netLines(net);
  const age = time - net.bornAt;
  const alpha = Math.min(1, left / 1.2);
  g.save();
  g.translate(net.x, net.y);
  // The solution spreads outwards from the boundary.
  g.beginPath();
  g.arc(0, 0, REACH * Math.min(1, 0.15 + age * 2.2), 0, TAU);
  g.clip();
  g.fillStyle = '#2EC4B6';
  g.globalAlpha = 0.07 * alpha;
  g.fill();
  g.globalAlpha = alpha;
  g.drawImage(lines, -lines.width / 2, -lines.height / 2);
  g.rotate(net.angle);
  // Water parcels running along the streamlines, from the real well to the image.
  g.fillStyle = '#EFFFFD';
  g.globalAlpha = alpha;
  for (let i = 0; i < 14; i++) {
    const k = (time * 0.35 + i * 0.37) % 1;
    const [x, y] = bipolar(WELL_OFFSET, ((i + 0.5) / 14) * TAU, 2.6 - k * 5.2);
    if (Math.hypot(x, y) < REACH) g.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  g.restore();
  g.globalAlpha = 1;
}

/** Dashed outline of the image well, drawn over its see-through column. */
export function imageWellOutline(g: G, x: number, y: number): void {
  const p = new Path2D(), r = 14, h = 32;
  p.ellipse(x, y, r, r * 0.9, 0, 0, Math.PI);
  p.moveTo(x - r, y); p.lineTo(x - r, y - h);
  p.moveTo(x + r, y); p.lineTo(x + r, y - h);
  p.moveTo(x + r, y - h); p.ellipse(x, y - h, r, r * 0.9, 0, 0, TAU);
  g.setLineDash([4, 3]);
  cased(g, p, '#E9FFFC', 1.5, 0.95, 0.7);
  g.setLineDash([]);
}

/**
 * Shield and selection rings of the analytical faction. On homogeneous ground they are perfect
 * concentric circles; on the fault the assumption breaks, and so do the rings.
 */
export function concentricRings(g: G, u: Unit, x: number, y: number, broken: boolean, select: { color: string; alpha: number } | null, time: number, arc = '#3FE3D4'): void {
  const shield = u.maxShield > 0 ? u.shield / u.maxShield : 0;
  const cy = y + 2, r = u.r + 5;
  if (!broken) {
    const s = new Path2D();
    if (shield > 0.02) s.arc(x, cy, r + 4, -Math.PI / 2 - Math.PI * shield, -Math.PI / 2 + Math.PI * shield);
    cased(g, s, arc, 1.5, select ? 0.95 : 0.6, 0.3);
    if (!select) return;
    const c = new Path2D();
    c.arc(x, cy, r, 0, TAU);
    cased(g, c, select.color, 2.5, select.alpha, 0.85);
    return;
  }
  const beat = Math.floor(time * 14);
  const shards = (radius: number, n: number, seed: number, share: number): Path2D => {
    const p = new Path2D();
    for (let i = 0; i < n; i++) {
      const q = noise(u.id + i * 7 + seed, beat);
      if ((i + 0.5) / n > share || q < 0.14) continue;
      const a0 = (i / n) * TAU + q * 0.25, k = 0.84 + noise(i + seed, beat + u.id) * 0.34;
      const ox = (q - 0.5) * 4, oy = (noise(i, beat + seed) - 0.5) * 4;
      p.moveTo(x + ox + Math.cos(a0) * radius * k * 1.12, cy + oy + Math.sin(a0) * radius * k * 0.7);
      p.ellipse(x + ox, cy + oy, radius * k * 1.12, radius * k * 0.7, 0, a0, a0 + (TAU / n) * (0.45 + q * 0.3));
    }
    return p;
  };
  cased(g, shards(r + 6, 11, 3, Math.max(shield, 0.3)), '#FFC46B', 2, 1, 0.8);
  if (select) cased(g, shards(r + 1, 9, 40, 1), select.color, 2, select.alpha, 0.6);
}

// ---- numerics ------------------------------------------------------------------------------------

/** Implicit mode: the soldier is locked to a block of solid grid cells. */
export function cellBlock(g: G, x: number, y: number): void {
  const s = 12, x0 = (Math.round(x / s) - 1.5) * s, y0 = (Math.round((y + 3) / s) - 1.5) * s;
  g.fillStyle = '#14181B';
  g.fillRect(x0 - 2, y0 - 2, s * 3 + 4, s * 3 + 4);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = (i + j) % 2 ? '#B85A14' : '#F08A34';
      g.fillRect(x0 + i * s + 1, y0 + j * s + 1, s - 2, s - 2);
    }
  }
}

/** One adaptive mesh for all rams of a side, refined where they aim. */
export type Ram = { u: Unit; x: number; y: number; k: number };

function meshFoci(sim: Sim, rams: readonly Ram[]): Focus[] {
  const foci: Focus[] = [];
  for (const { u, x, y, k } of rams) {
    foci.push({ x, y, reach: 105 * k });
    const t = u.mode === 'siege' && u.stun === 0 ? sim.entity(u.target) : undefined;
    if (t && Math.hypot(t.x - u.x, t.y - u.y) < sim.weapon(u).range * TILE + 80) foci.push({ x: t.x, y: t.y, reach: 135 });
  }
  return foci;
}

/** Areas the ground projections can touch, in world pixels. */
export function projectionAreas(sim: Sim, rams: readonly Ram[], nets: readonly WallNet[]): Box[] {
  const around = (x: number, y: number, r: number): Box => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
  return [
    ...meshFoci(sim, rams).map((f) => around(f.x, f.y, f.reach + COARSE * 2)),
    ...nets.map((n) => around(n.x, n.y, REACH + 24)),
  ];
}

export function siegeMesh(g: G, sim: Sim, rams: readonly Ram[], time: number): void {
  if (rams.length === 0) return;
  const foci = meshFoci(sim, rams);
  const heat = Math.max(...rams.map((r) => r.u.heat / CFL.max));
  const { cells, lines, x, y } = meshSheet(foci);
  g.drawImage(lines, x, y);
  // A residual flickers through the finest cells.
  g.fillStyle = '#FF8A2B';
  g.globalAlpha = 0.18 + heat * 0.16;
  const sweep = Math.floor(time * 9);
  for (const c of cells) if (c.s <= 16 && noise(c.x + sweep, c.y) > 0.82) g.fillRect(c.x, c.y, c.s, c.s);
  g.globalAlpha = 1;
}

/** The mesh is redrawn only when a ram or a target has moved by a cell of the finest level. */
let meshCache: { key: string; cells: Cell[]; lines: HTMLCanvasElement; x: number; y: number } | null = null;
function meshSheet(foci: Focus[]): NonNullable<typeof meshCache> {
  const snap = foci.map((f) => ({ x: Math.round(f.x / FINE) * FINE, y: Math.round(f.y / FINE) * FINE, reach: Math.round(f.reach / FINE) * FINE }));
  const key = snap.map((f) => `${f.x},${f.y},${f.reach}`).join(' ');
  if (meshCache?.key === key) return meshCache;
  const cells = adaptiveMesh(snap);
  const b = boundsOf(cells);
  const lines = meshCache?.lines ?? document.createElement('canvas');
  // Setting the size also clears the canvas.
  lines.width = Math.max(1, b.x1 - b.x0 + 4);
  lines.height = Math.max(1, b.y1 - b.y0 + 4);
  const g = lines.getContext('2d')!, x = b.x0 - 2, y = b.y0 - 2;
  g.translate(-x, -y);
  const bySize = new Map<number, Path2D>();
  g.fillStyle = '#FF8A2B';
  for (const c of cells) {
    let p = bySize.get(c.s);
    if (!p) bySize.set(c.s, p = new Path2D());
    p.rect(c.x + 0.5, c.y + 0.5, c.s, c.s);
    g.globalAlpha = c.s >= COARSE ? 0.03 : 0.06;
    g.fillRect(c.x, c.y, c.s, c.s);
  }
  for (const [s, p] of [...bySize].sort((a, b) => b[0] - a[0])) {
    cased(g, p, s <= 16 ? '#FFA348' : '#FF7F22', 1, s >= COARSE ? 0.5 : s >= 32 ? 0.6 : 0.7, s <= 8 ? 0.2 : 0.4);
  }
  return meshCache = { key, cells, lines, x, y };
}

function boundsOf(cells: readonly Cell[]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const c of cells) { b.x0 = Math.min(b.x0, c.x); b.y0 = Math.min(b.y0, c.y); b.x1 = Math.max(b.x1, c.x + c.s); b.y1 = Math.max(b.y1, c.y + c.s); }
  return cells.length ? b : { x0: 0, y0: 0, x1: 0, y1: 0 };
}

/** CFL divergence: the solution oscillates between neighbouring nodes and grows without bound. */
export function sawtooth(g: G, u: Unit, x: number, y: number, time: number, strength: number): void {
  const beat = Math.floor(time * 24);
  const n = 28;
  for (const [pass, color] of [[0, '#FF3B22'], [1, '#FF9A3D']] as const) {
    const p = new Path2D();
    for (let i = 0; i <= n; i++) {
      const j = i % n, a = (j / n) * TAU;
      const amp = (5 + 13 * noise(j + pass * 50, beat + u.id)) * strength;
      const r = u.r + 17 + ((j + beat + pass) % 2 ? amp : -amp * 0.55);
      const px = x + Math.cos(a) * r * 1.1, py = y - 8 + Math.sin(a) * r;
      if (i) p.lineTo(px, py); else p.moveTo(px, py);
    }
    cased(g, p, color, pass ? 1.5 : 2.5, 0.95, 0.5);
  }
  if (strength < 1) return;
  // The classic plot of a blow-up: amplitude doubling every few nodes.
  const trace = new Path2D();
  for (let i = 0; i <= 18; i++) {
    const amp = 1.2 * 1.17 ** i * (0.75 + 0.5 * noise(i, beat));
    const px = x - 38 + i * 4.2, py = y - 62 + ((i + beat) % 2 ? amp : -amp);
    if (i) trace.lineTo(px, py); else trace.moveTo(px, py);
  }
  cased(g, trace, '#FF5A3A', 2, 1, 0.9);
}
