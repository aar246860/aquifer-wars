import { SUBSIDENCE } from '../data';
import { TICK_RATE, TILE } from '../engine/constants';
import type { Sink } from '../engine/types';
import { Prng } from '../engine/prng';

type G = CanvasRenderingContext2D;
const R = SUBSIDENCE.radius * TILE;
const sheets = new Map<number, HTMLCanvasElement>();

/** Sunken bowl with ring and radial cracks. The pattern belongs to the well, so it is drawn once. */
function sheet(id: number): HTMLCanvasElement {
  const hit = sheets.get(id);
  if (hit) return hit;
  const c = Object.assign(document.createElement('canvas'), { width: R * 2 + 8, height: R * 2 + 8 }), g = c.getContext('2d')!;
  const rng = new Prng(id * 7919 + 13);
  g.translate(c.width / 2, c.height / 2);
  const bowl = g.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
  bowl.addColorStop(0, 'rgba(58,40,26,0.62)');
  bowl.addColorStop(0.8, 'rgba(74,52,34,0.42)');
  bowl.addColorStop(1, 'rgba(74,52,34,0)');
  g.fillStyle = bowl;
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();

  const cracks = new Path2D(), SPOKES = 13;
  for (let i = 0; i < SPOKES; i++) {
    let a = ((i + rng.next() * 0.6) / SPOKES) * Math.PI * 2, r = R * (0.14 + rng.next() * 0.12);
    cracks.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    while (r < R * (0.78 + rng.next() * 0.2)) {
      r += 8 + rng.next() * 7;
      a += (rng.next() - 0.5) * 0.24;
      cracks.lineTo(Math.cos(a) * Math.min(r, R), Math.sin(a) * Math.min(r, R));
    }
  }
  // Settlement steps: broken rings, as around a real cone of depression.
  for (const k of [0.36, 0.6, 0.84]) {
    for (let a = 0; a < Math.PI * 2; a += 0.5) {
      if (rng.next() < 0.3) continue;
      const wob = (): number => R * k + (rng.next() - 0.5) * 7;
      const r0 = wob(), r1 = wob();
      cracks.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      cracks.lineTo(Math.cos(a + 0.24) * r1, Math.sin(a + 0.24) * r1);
      cracks.lineTo(Math.cos(a + 0.44) * r0, Math.sin(a + 0.44) * r0);
    }
  }
  g.lineJoin = 'round';
  g.translate(1, 1.5);
  g.strokeStyle = 'rgba(196,164,122,0.5)'; g.lineWidth = 2; g.stroke(cracks);
  g.translate(-1, -1.5);
  g.strokeStyle = '#2C1C11'; g.lineWidth = 2; g.stroke(cracks);
  sheets.set(id, c);
  return c;
}

/** Cracked ground; it opens from the well outwards and closes softly at the end. */
export function drawSink(g: G, s: Sink, tick: number): void {
  const left = (s.until - tick) / TICK_RATE, age = SUBSIDENCE.duration - left, c = sheet(s.id);
  g.save();
  g.beginPath();
  g.arc(s.x, s.y, R * Math.min(1, 0.2 + age * 2), 0, Math.PI * 2);
  g.clip();
  g.globalAlpha = Math.max(0, Math.min(1, left / 1.2));
  g.drawImage(c, Math.round(s.x - c.width / 2), Math.round(s.y - c.height / 2));
  g.restore();
}
