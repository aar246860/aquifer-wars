import { TILE, WORLD_H, WORLD_W } from '../engine/constants';
import { english } from '../i18n';
import { cased } from '../render/groundFx';
import { WORDS } from '../render/lettering';
import type { Beacon, Director } from './director';

const INK = { strike: '#FF8A4A', hold: '#5BF0E2', go: '#FFE27A' } as const;
type G = CanvasRenderingContext2D;
interface Look { camX: number; camY: number; w: number; h: number; scale: number }

/** `view`: a plate at the edge of the view stays inside it, however long its words are. */
function label(g: G, text: string, at: number, y: number, color: string, view?: Look): void {
  g.font = `700 13px ${WORDS}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(text).width + 14, x = view ? Math.max(view.camX + w / 2 + 4, Math.min(view.camX + view.w - w / 2 - 4, at)) : at;
  g.globalAlpha = 0.86; g.fillStyle = '#12171B'; g.fillRect(x - w / 2, y - 10, w, 20);
  g.globalAlpha = 1; g.fillStyle = color; g.fillRect(x - w / 2, y - 10, 3, 20); g.fillText(text, x + 1.5, y + 0.5);
}

/** Two armies in the same colours: ours stand on a closed cyan ring, theirs in orange brackets with an arrow overhead. Shape tells them apart, too. */
function sides(g: G, d: Director, { camX, camY, w, h }: Look): void {
  const ours = new Path2D(), theirs = new Path2D(), arrows = new Path2D();
  const add = (x: number, y: number, r: number, own: boolean): void => {
    if (x < camX - r - 30 || x > camX + w + r + 30 || y < camY - r - 40 || y > camY + h + r + 30) return;
    if (own) { ours.moveTo(x + r, y); ours.arc(x, y, r, 0, Math.PI * 2); return; }
    const k = r * 0.45;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { theirs.moveTo(x + sx * r, y + sy * (r - k)); theirs.lineTo(x + sx * r, y + sy * r); theirs.lineTo(x + sx * (r - k), y + sy * r); }
    const top = y - r - 7;
    arrows.moveTo(x, top); arrows.lineTo(x - 7, top - 9); arrows.lineTo(x + 7, top - 9); arrows.closePath();
  };
  for (const u of d.sim.units.values()) if (!u.dead && (u.owner === 0 || d.sim.canSee(0, u))) add(u.x, u.y, u.r + 5, u.owner === 0);
  for (const b of d.sim.buildings.values()) if (!b.dead && b.owner === 1 && d.sim.canSee(0, b)) add(b.x, b.y, (Math.max(b.w, b.h) * TILE) / 2 + 4, false);
  cased(g, ours, INK.hold, 2, 0.9);
  cased(g, theirs, INK.strike, 2.5, 1);
  g.globalAlpha = 1; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#12171B'; g.stroke(arrows); g.fillStyle = INK.strike; g.fill(arrows);
}

/** Rings on the ground, with what is to be done there; for whatever lies outside the view an arrow at its edge. */
export function drawMarks(g: G, d: Director, look: Look, now: number, calm: boolean): void {
  const { camX, camY, w, h, scale } = look;
  g.save();
  g.setTransform(scale, 0, 0, scale, -camX * scale, -camY * scale);
  if (d.play.alike) sides(g, d, look);
  d.play.paint?.(g, now, calm);
  g.globalAlpha = 1;
  // While the story is told, nothing tells yet what comes out of it.
  const edge: { x: number; y: number }[] = [], inside: { x: number; y: number }[] = [];
  for (const b of d.shot ? [] : d.play.beacons()) {
    const color = INK[b.kind];
    if (b.x > camX - b.r && b.x < camX + w + b.r && b.y > camY - b.r && b.y < camY + h + b.r) {
      const ring = new Path2D(), turn = calm ? 0 : now / 2600;
      for (let i = 0; i < 4; i++) {
        const a = turn + (i * Math.PI) / 2;
        ring.moveTo(b.x + b.r * Math.cos(a), b.y + b.r * Math.sin(a));
        ring.arc(b.x, b.y, b.r, a, a + 1.05);
      }
      cased(g, ring, color, 3, 0.95);
      label(g, b.label, b.x, b.y - b.r - 14, color);
      inside.push({ x: b.x, y: b.y - b.r - 14 });
      continue;
    }
    const x = Math.max(camX + 60, Math.min(camX + w - 60, b.x)), y = Math.max(camY + 40, Math.min(camY + h - 40, b.y)), a = Math.atan2(b.y - y, b.x - x), arrow = new Path2D();
    // Two that lie the same way would write over each other: the first one speaks for both.
    if (edge.some((e) => Math.abs(e.x - x) < (english ? 140 : 100) && Math.abs(e.y - y) < 24)) continue;
    edge.push({ x, y });
    arrow.moveTo(x + 26 * Math.cos(a), y + 26 * Math.sin(a));
    arrow.lineTo(x + 12 * Math.cos(a + 0.7), y + 12 * Math.sin(a + 0.7));
    arrow.lineTo(x + 12 * Math.cos(a - 0.7), y + 12 * Math.sin(a - 0.7));
    arrow.closePath();
    g.globalAlpha = 1; g.fillStyle = color; g.fill(arrow);
    const lx = x - 22 * Math.cos(a), ly = y - 22 * Math.sin(a), close = inside.find((q) => Math.abs(q.x - lx) < 150 && Math.abs(q.y - ly) < 22);
    label(g, b.label, lx, close ? close.y - 24 : ly, color, look);
  }
  // Those who have a name of their own wear it. Of many who share one, only as many as there is room for: every plate stays legible.
  const named = [...d.play.names].flatMap(([id, { name }]) => { const u = d.sim.units.get(id); return u && d.sim.canSee(0, u) ? [{ u, name }] : []; });
  const shared = (name: string): number => named.filter((q) => q.name === name).length, taken: { x: number; y: number }[] = [];
  for (const { u, name } of named.sort((p, q) => shared(p.name) - shared(q.name))) {
    const y = u.y - u.r - 34;
    if (shared(name) > 2 && taken.some((t) => Math.abs(t.x - u.x) < 110 && Math.abs(t.y - y) < 60)) continue;
    taken.push({ x: u.x, y });
    label(g, name, u.x, y, u.owner === 0 ? INK.hold : INK.strike);
  }
  g.restore();
}

export function markMinimap(g: G, beacons: readonly Beacon[], w: number, h: number, now: number): void {
  g.lineWidth = 2;
  for (const b of beacons) {
    g.strokeStyle = INK[b.kind];
    g.beginPath(); g.arc((b.x * w) / WORLD_W, (b.y * h) / WORLD_H, 5 + Math.floor((now / 300) % 3), 0, Math.PI * 2); g.stroke();
  }
}
