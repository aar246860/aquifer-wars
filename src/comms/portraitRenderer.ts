import { BUILDINGS, type BuildingType, type FactionId } from '../data';
import { Prng } from '../engine/prng';
import { buildingSprite, silhouette } from '../render/sprites';
import { HEADS, RIM, type Head, type Light } from './heads';
import type { CommsView } from './machine';
import { raster, rotation, turn, type Pose, type Raster, type V3 } from './raster';

/** The picture is drawn small and shown at twice its size, dot by dot. */
export const DOTS_W = 58;
export const DOTS_H = 62;
export const PICTURE = { w: DOTS_W * 2, h: DOTS_H * 2 };
/** Where the middle of the head sits. */
const CX = 29, CY = 27;
/** Turns of the head come in steps, so that a handful of pictures serves every movement. */
const STEP = 0.07;
const KEPT = 96;
/** Seconds of white noise when the channel opens. */
const OPENING = 0.08;

interface Paint { back: string; tense: string; line: string; dim: string; hot: string }
const PAINT: Record<FactionId, Paint> = {
  analyticals: { back: '#12282C', tense: '#0B1A1D', line: '#2B8F8A', dim: '#1C4A4C', hot: '#8FF7EC' },
  numerics: { back: '#262320', tense: '#17120E', line: '#B5631D', dim: '#4A3421', hot: '#FFB35C' },
  agents: { back: '#171D22', tense: '#0C1013', line: '#5C861C', dim: '#2C3B22', hot: '#D2FF66' },
  stochastics: { back: '#211830', tense: '#130D1E', line: '#7A56A6', dim: '#3B2A55', hot: '#A7F3D0' },
};

const wave = (t: number, hz: number): number => Math.sin(t * hz * Math.PI * 2);
const ease = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** Same number for the same moment: a frozen clock shows a frozen picture. */
const moment = (t: number, hz: number, salt = 0): Prng => new Prng(Math.floor(t * hz + 1e-6) * 7919 + salt * 104729 + 1);

/** Attitude of the head, how far it leans, and how wide the eyes are open. */
export function poseOf(v: CommsView, calm = false): Pose & { dx: number; dy: number; open: number } {
  const t = v.time, p = { yaw: 0.3 * wave(t, 0.11), pitch: 0.05 * wave(t, 0.17), roll: 0, dx: 0, dy: 0, open: 1 };
  const blink = moment(t, 0.27).next() * 3;
  const phase = (t * 0.27) % 1 / 0.27;
  if (phase > blink && phase < blink + 0.13) p.open = 0.15;
  const nod = v.answered < 0.45 ? Math.sin((v.answered / 0.45) * Math.PI) : 0;
  if (v.mood === 'MOVE' || v.mood === 'ATTACK') {
    const k = ease(v.age / 0.15) * (1 - ease((v.age - 1.1) / 0.3));
    p.yaw *= 1 - k;
    p.pitch = (v.mood === 'ATTACK' ? 0.24 : 0.17) * k;
    p.dy = 3 * k;
    p.open = v.mood === 'ATTACK' ? 0.6 : 0.8;
  } else if (v.mood === 'ANNOYED') {
    p.yaw = v.age < 0.7 ? 0.36 * Math.sin(v.age * 18) : 0.1;
    p.roll = 0.26 * ease(v.age / 0.25);
    p.open = 0.45;
  } else if (v.mood === 'WARNING') {
    p.pitch = -0.08;
    p.yaw = v.trouble === 'hurt' ? 0.2 * Math.cos(v.age * 9) * Math.max(0, 1 - v.age) : 0.12 * wave(t, 0.6);
  } else if (v.mood === 'ULTIMATE') {
    p.yaw = 0;
    p.pitch = -0.14 * ease(v.age / 0.4);
    p.dy = -1;
  }
  if (v.mood !== 'ULTIMATE') p.pitch += 0.26 * nod;
  // Two screen pixels are one dot.
  if (!calm) {
    const hard = v.mood === 'WARNING' && v.trouble === 'hurt' ? 2 : 1;
    const shaking = v.mood === 'WARNING' || ((v.mood === 'MOVE' || v.mood === 'ATTACK') && v.age < 0.3) || (v.mood === 'ULTIMATE' && v.age < 1.2);
    if (shaking) { const r = moment(t, 20, 3); p.dx += Math.round((r.next() * 2 - 1) * hard); p.dy += Math.round((r.next() * 2 - 1) * hard); }
  }
  return p;
}

interface Bust { image: HTMLCanvasElement; depth: Float32Array }

export class PortraitRenderer {
  private readonly stage = document.createElement('canvas');
  private readonly s: CanvasRenderingContext2D;
  private readonly heads = new Map<string, Bust>();
  private readonly holograms = new Map<BuildingType, HTMLCanvasElement>();
  /** Milliseconds of the last picture, for the performance check. */
  cost = 0;

  constructor() {
    this.stage.width = DOTS_W;
    this.stage.height = DOTS_H;
    this.s = this.stage.getContext('2d', { willReadFrequently: true })!;
  }

  draw(g: CanvasRenderingContext2D, v: CommsView, calm: boolean): void {
    const t0 = performance.now(), { s } = this;
    s.globalAlpha = 1;
    s.globalCompositeOperation = 'source-over';
    this.background(v);
    this.figure(v, calm);
    if (v.mood === 'ULTIMATE') this.launch(v);
    if (v.trouble) this.trouble(v, calm);
    this.channel(v);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.stage, 0, 0, PICTURE.w, PICTURE.h);
    // Lines of the tube, at the full resolution of the screen.
    g.fillStyle = 'rgba(6,8,10,0.26)';
    for (let y = 1; y < PICTURE.h; y += 2) g.fillRect(0, y, PICTURE.w, 1);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(0, Math.floor((v.time * 34) % (PICTURE.h + 24)) - 12, PICTURE.w, 10);
    if (v.trouble) this.edge(g, v, calm);
    this.cost = performance.now() - t0;
  }

  private dot(x: number, y: number, color: string, w = 1, h = 1): void {
    this.s.fillStyle = color;
    this.s.fillRect(Math.round(x), Math.round(y), w, h);
  }

  // ---- background ---------------------------------------------------------------------------

  private background(v: CommsView): void {
    const { s } = this, c = PAINT[v.faction], t = v.time;
    const tense = v.mood === 'MOVE' || v.mood === 'ATTACK' || v.mood === 'ULTIMATE';
    const line = tense ? c.hot : c.line, dim = tense ? c.line : c.dim;
    s.fillStyle = v.trouble === 'heat' ? '#4A140C' : tense ? c.tense : c.back;
    s.fillRect(0, 0, DOTS_W, DOTS_H);
    if (v.faction === 'analyticals') {
      // Lines of equal head, and one sine that runs through them.
      for (let i = 0; i < 6; i++) for (let x = 0; x < DOTS_W; x++) this.dot(x, 5 + i * 10 + 3 * Math.sin(x * 0.11 + i * 0.8 + t * 0.5), dim);
      for (let x = 0; x < DOTS_W; x++) this.dot(x, 15 + 7 * Math.sin(x * 0.2 - t * 2.2), line);
    } else if (v.faction === 'numerics') {
      const red = v.trouble === 'heat';
      for (let y = 0; y < 9; y++) for (let x = 0; x < 8; x++) {
        const r = moment(t, 1.5, x * 31 + y * 17 + 5).next(), diagonal = Math.abs(x - y) < 2;
        this.dot(2 + x * 7, 2 + y * 7, red ? (r > 0.6 ? '#C23A1C' : '#6E2012') : r > (diagonal ? 0.45 : 0.86) ? line : dim, 5, 2);
      }
    } else if (v.faction === 'agents') {
      // A lattice; now and then a pulse runs down one of its edges.
      s.strokeStyle = dim;
      s.lineWidth = 1;
      s.beginPath();
      for (let i = -4; i < 8; i++) { s.moveTo(i * 10 + 0.5, 0); s.lineTo(i * 10 + 36.5, 62); s.moveTo(i * 10 + 36.5, 0); s.lineTo(i * 10 + 0.5, 62); }
      s.stroke();
      for (let i = 0; i < 4; i++) { const k = (t * 0.45 + i * 0.29) % 1; this.dot(i * 14 + 2 + k * 36 - (i > 1 ? 18 : 0), k * 62, line, 2, 2); }
    } else {
      // Probability fog: points that gather around three wells.
      const r = new Prng(77);
      for (let i = 0; i < 90; i++) {
        const a = r.next() * 6.28 + t * (0.05 + r.next() * 0.12), d = Math.sqrt(-2 * Math.log(r.next() + 1e-4)) * 9, w = i % 3;
        this.dot([9, 48, 28][w] + Math.cos(a) * d, [14, 20, 48][w] + Math.sin(a) * d * 0.9, i % 7 === 0 ? line : dim);
      }
    }
    if (v.subject && v.subject in BUILDINGS && !v.foe) this.hologram(v.subject as BuildingType, c.hot, t);
  }

  /** The selected building, projected behind the commander. */
  private hologram(type: BuildingType, color: string, t: number): void {
    const { s } = this;
    let image = this.holograms.get(type);
    if (!image) { image = silhouette(buildingSprite(type).image, color); this.holograms.set(type, image); }
    const sprite = buildingSprite(type).image;
    s.globalAlpha = 0.34 + 0.05 * wave(t, 0.8);
    s.drawImage(image, -7, -6, 34, 34);
    s.globalAlpha = 0.5;
    s.drawImage(sprite, -7, -6, 34, 34);
    s.globalAlpha = 1;
  }

  // ---- figure -------------------------------------------------------------------------------

  private bust(key: string, make: () => Raster): Bust {
    let b = this.heads.get(key);
    if (b) { this.heads.delete(key); this.heads.set(key, b); return b; }
    const r = make(), image = document.createElement('canvas');
    image.width = r.w; image.height = r.h;
    const c = image.getContext('2d')!, d = c.createImageData(r.w, r.h);
    d.data.set(r.data);
    c.putImageData(d, 0, 0);
    b = { image, depth: r.depth };
    this.heads.set(key, b);
    if (this.heads.size > KEPT) this.heads.delete(this.heads.keys().next().value!);
    return b;
  }

  private figure(v: CommsView, calm: boolean): void {
    const { s } = this, def = HEADS[v.faction][v.rank], id = `${v.faction}/${v.rank}`, p = poseOf(v, calm);
    const breath = Math.round(0.7 + 0.7 * wave(v.time, 0.28));
    const body = this.bust(`${id}/body`, () => raster(def.body, { yaw: 0, pitch: 0, roll: 0 }, DOTS_W, DOTS_H, CX, CY, RIM[v.faction]));
    const q = { yaw: Math.round(p.yaw / STEP), pitch: Math.round(p.pitch / STEP), roll: Math.round(p.roll / STEP) };
    const pose = { yaw: q.yaw * STEP, pitch: q.pitch * STEP, roll: q.roll * STEP };
    const head = this.bust(`${id}/${q.yaw},${q.pitch},${q.roll}`, () => raster(def.head, pose, DOTS_W, DOTS_H, CX, CY, RIM[v.faction]));
    const x = Math.round(p.dx), y = Math.round(p.dy) + breath;
    s.drawImage(body.image, Math.round(p.dx / 2), Math.round(p.dy / 2) + breath);
    // Of the stochastics there is always more than one possible outline.
    if (v.faction === 'stochastics' && !v.converged && !calm) {
      const r = moment(v.time, 9, 11);
      s.globalAlpha = 0.28;
      for (let i = 0; i < 2; i++) s.drawImage(head.image, x + Math.round((r.next() * 2 - 1) * 1.6), y + Math.round((r.next() * 2 - 1) * 1.6));
      s.globalAlpha = 1;
    }
    s.drawImage(head.image, x, y);
    this.lights(def, v, pose, head.depth, x, y, p.open);
  }

  private lights(def: Head, v: CommsView, pose: Pose, depth: Float32Array, dx: number, dy: number, open: number): void {
    const { s } = this, m = rotation(pose), t = v.time;
    const seen = def.lights.map((l) => {
      const q = turn(m, l.p), x = q[0] + CX, y = q[1] + CY, i = Math.floor(y) * DOTS_W + Math.floor(x);
      return { x: x + dx, y: y + dy, on: q[2] > (depth[i] ?? -Infinity) - 3 };
    });
    const flash = v.mood === 'SELECT' && v.age < 0.35 ? 1.25 : 1;
    if (def.visor && (v.mood === 'MOVE' || v.mood === 'ATTACK')) {
      const q = turn(m, def.visor.p as V3);
      this.dot(q[0] + CX + dx - def.visor.w, q[1] + CY + dy, def.visor.color, def.visor.w * 2, Math.round(def.visor.h * ease(v.age / 0.15)));
    }
    if (def.links) {
      s.strokeStyle = v.mood === 'IDLE' ? 'rgba(150,205,50,0.55)' : 'rgba(198,242,106,0.85)';
      s.lineWidth = 1;
      s.beginPath();
      for (const [a, b] of def.links) if (seen[a].on && seen[b].on) { s.moveTo(seen[a].x, seen[a].y); s.lineTo(seen[b].x, seen[b].y); }
      s.stroke();
    }
    if (v.converged && def.lights.some((l) => l.kind === 'cloud')) { this.focus(seen); return; }
    def.lights.forEach((l, i) => { if (seen[i].on) this.light(l, seen[i].x, seen[i].y, open, flash, t, i, v); });
  }

  private light(l: Light, x: number, y: number, open: number, flash: number, t: number, i: number, v: CommsView): void {
    const look = v.mood === 'IDLE' || v.mood === 'SELECT' ? wave(t, 0.23) : 0;
    if (l.kind === 'lens') {
      const { s } = this;
      s.fillStyle = l.color;
      s.beginPath(); s.ellipse(x, y, l.r * flash, Math.max(0.6, l.r * open * flash), 0, 0, Math.PI * 2); s.fill();
      this.dot(x + look * l.r * 0.5 - 0.5, y - 0.5, '#FFFFFF', l.r > 2.5 ? 2 : 1, open < 0.4 ? 1 : l.r > 2.5 ? 2 : 1);
    } else if (l.kind === 'slit') {
      const w = Math.round(l.r * 2);
      this.dot(x - l.r, y - 0.5, l.color, w, open < 0.4 ? 1 : 2);
      this.dot(x + look * (l.r - 1) - 0.5, y - 0.5, '#FFFFFF', 2, open < 0.4 ? 1 : 2);
    } else if (l.kind === 'node') {
      const on = (Math.sin(t * 2.4 + i * 1.7) + 1) / 2, k = Math.max(1, Math.round(l.r * (0.9 + 0.5 * on) * flash));
      this.dot(x - k / 2, y - k / 2, on > 0.75 ? '#FFFFFF' : l.color, k, k);
    } else {
      // An eye that is a sample: points around a mean that wanders a little.
      const r = moment(t, 6, i + 21), n = Math.round(l.r * 6);
      this.dot(x - 1 + look, y - 1, '#0E1F1A', 3, 3);
      for (let k = 0; k < n; k++) {
        const a = r.next() * 6.28, d = Math.sqrt(-2 * Math.log(r.next() + 0.02)) * l.r * 0.5;
        this.dot(x + look + Math.cos(a) * d - 0.5, y + Math.sin(a) * d * open - 0.5, k % 4 === 0 ? '#FFFFFF' : l.color);
      }
    }
  }

  /** Every point has come to the same place. */
  private focus(at: readonly { x: number; y: number }[]): void {
    const x = Math.round(at.reduce((a, p) => a + p.x, 0) / at.length), y = Math.round(at.reduce((a, p) => a + p.y, 0) / at.length);
    this.dot(x - 13, y, 'rgba(16,185,129,0.6)', 27, 1);
    this.dot(x, y - 9, 'rgba(16,185,129,0.6)', 1, 19);
    this.dot(x - 6, y, '#34D399', 13, 1);
    this.dot(x, y - 4, '#34D399', 1, 9);
    this.dot(x - 1, y - 1, '#A7F3D0', 3, 3);
    this.dot(x, y, '#FFFFFF');
  }

  // ---- what lies over the picture -----------------------------------------------------------

  private launch(v: CommsView): void {
    const { s } = this, k = v.age, fade = 1 - ease((k - 2) / 0.5);
    s.save();
    s.globalAlpha = 0.85 * fade;
    s.lineWidth = 1;
    if (v.faction === 'analyticals') {
      // One wave in two phases, teal and gold.
      for (let i = 0; i < 5; i++) for (const [color, lag] of [['#5FF2E4', 0], ['#F1C95A', 0.5]] as const) {
        const r = ((k * 26 + (i + lag) * 11) % 55);
        s.strokeStyle = color;
        s.beginPath(); s.arc(29, 28, r, 0, Math.PI * 2); s.stroke();
      }
    } else if (v.faction === 'numerics') {
      // The solver locks on: brackets close in, then hold.
      const d = 4 + 24 * (1 - ease(k / 0.6));
      s.strokeStyle = k > 0.6 ? '#FF5A2A' : '#FFB35C';
      s.lineWidth = 2;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const x = 29 + a * (18 + d), y = 27 + b * (18 + d);
        s.beginPath(); s.moveTo(x, y - b * 9); s.lineTo(x, y); s.lineTo(x - a * 9, y); s.stroke();
      }
      if (k > 0.6) { s.fillStyle = 'rgba(255,90,42,0.24)'; s.fillRect(0, (k * 60) % 62, 58, 5); }
    } else if (v.faction === 'agents') {
      // A tensor unfolds, slice by slice.
      for (let i = 0; i < 6; i++) {
        const o = ease((k - i * 0.12) / 0.4), r = 6 + i * 6 * o;
        s.strokeStyle = i % 2 ? '#F5B83D' : '#C6F26A';
        s.strokeRect(Math.round(29 - r + i * o) + 0.5, Math.round(27 - r - i * o) + 0.5, Math.round(r * 2), Math.round(r * 2));
      }
    } else {
      // Many possible paths, one place where they meet.
      const r = new Prng(5), c = ease(k / 0.7);
      for (let i = 0; i < 22; i++) {
        const a = r.next() * 6.28, b = a + (r.next() - 0.5) * 1.6 * (1 - c);
        s.strokeStyle = i % 3 ? 'rgba(52,211,153,0.8)' : 'rgba(203,166,238,0.8)';
        s.beginPath(); s.moveTo(29 + Math.cos(a) * 46, 27 + Math.sin(a) * 46); s.lineTo(29 + Math.cos(b) * (30 - 16 * c), 27 + Math.sin(b) * (30 - 16 * c)); s.stroke();
      }
    }
    s.restore();
  }

  private trouble(v: CommsView, calm: boolean): void {
    const { s } = this, t = v.time;
    if (v.faction === 'analyticals') {
      // Water on the lens, and a crack when the assumptions break.
      for (let i = 0; i < 7; i++) { const x = (i * 23 + 5) % 58, y = (i * 17 + t * (5 + i)) % 66; this.dot(x, y - 3, 'rgba(190,240,240,0.5)', 1, 4); this.dot(x, y, 'rgba(225,255,252,0.85)', 2, 2); }
      if (v.trouble === 'fracture') {
        for (const [color, o] of [['#081214', 0], ['#D8FFFA', 1]] as const) {
          s.strokeStyle = color;
          s.lineWidth = 1;
          s.beginPath(); s.moveTo(58 + o, 7); s.lineTo(41 + o, 17); s.lineTo(43 + o, 26); s.lineTo(28 + o, 33); s.lineTo(20 + o, 47); s.lineTo(6 + o, 53); s.moveTo(43 + o, 26); s.lineTo(54 + o, 38); s.stroke();
        }
      }
    } else if (v.faction === 'numerics') {
      if (v.trouble === 'heat') {
        for (let i = 0; i < 9; i++) { const k = (t * 0.7 + i * 0.137) % 1, r = 1 + Math.round(k * 4); s.globalAlpha = 0.55 * (1 - k); this.dot(6 + ((i * 19) % 46) + 3 * Math.sin(t * 2 + i), 60 - k * 56, '#F3E3D6', r, r); }
        s.globalAlpha = 1;
      } else for (let i = 0; i < 6; i++) { const r = moment(t, 8, i + 50); this.dot(r.next() * 58, r.next() * 62, '#FFC24A', 2, 1); }
    } else if (v.faction === 'agents') this.split(t, v.trouble === 'ood' ? 3 : 1, calm);
    else {
      // The outline itself becomes uncertain: rows slide apart.
      this.tear(t, calm ? 0 : v.trouble === 'exposed' ? 2 : 3, 0.3);
      for (let i = 0; i < 10; i++) { const r = moment(t, 8, i + 80); this.dot(r.next() * 58, r.next() * 62, i % 2 ? '#CBA6EE' : '#34D399'); }
    }
  }

  /** Red and blue drift away from green, and polygons tear out of the picture. */
  private split(t: number, d: number, calm: boolean): void {
    const { s } = this, src = s.getImageData(0, 0, DOTS_W, DOTS_H), out = s.createImageData(DOTS_W, DOTS_H), a = src.data, b = out.data;
    for (let y = 0; y < DOTS_H; y++) for (let x = 0; x < DOTS_W; x++) {
      const i = (y * DOTS_W + x) * 4, l = (y * DOTS_W + Math.max(0, x - d)) * 4, r = (y * DOTS_W + Math.min(DOTS_W - 1, x + d)) * 4;
      b[i] = a[l]; b[i + 1] = a[i + 1]; b[i + 2] = a[r + 2]; b[i + 3] = 255;
    }
    s.putImageData(out, 0, 0);
    if (d < 2) return;
    this.tear(t, calm ? 0 : 5, 0.3);
    for (let i = 0; i < 3; i++) {
      const r = moment(t, calm ? 0.5 : 5, i + 60), x = r.next() * 50, y = r.next() * 54, w = 5 + r.next() * 9;
      s.fillStyle = ['rgba(255,60,90,0.55)', 'rgba(60,220,255,0.5)', 'rgba(245,158,11,0.6)'][i];
      s.beginPath(); s.moveTo(x, y); s.lineTo(x + w, y + r.next() * 5); s.lineTo(x + w * r.next(), y + 7); s.fill();
    }
  }

  private tear(t: number, reach: number, share: number): void {
    if (reach === 0) return;
    const { s } = this, r = moment(t, 9, 31);
    for (let y = 0; y < DOTS_H; y += 5) {
      if (r.next() > share) { r.next(); continue; }
      const dx = Math.round((r.next() * 2 - 1) * reach);
      if (dx !== 0) s.drawImage(this.stage, 0, y, DOTS_W, 5, dx, y, DOTS_W, 5);
    }
  }

  /** Voice, static of a weak channel, and the burst of noise when it opens. */
  private channel(v: CommsView): void {
    const c = PAINT[v.faction], t = v.time;
    if (v.talking || v.answered < 0.6) {
      const r = moment(t, 14, 9);
      this.dot(0, 53, 'rgba(8,10,12,0.62)', DOTS_W, 9);
      for (let i = 0; i < 18; i++) {
        const h = 1 + Math.round((0.35 + 0.65 * r.next()) * 6 * (0.35 + 0.65 * Math.sin(((i + 0.5) / 18) * Math.PI)));
        this.dot(2 + i * 3, 57.5 - h / 2, c.hot, 2, h);
      }
    }
    const weak = v.foe ? 0.3 : v.subject === null && v.mood !== 'ULTIMATE' ? 0.13 : 0;
    const opening = v.opened < OPENING;
    if (!weak && !opening) return;
    const r = moment(t, 12, opening ? 2 : 1), n = opening ? 1500 : Math.round(DOTS_W * DOTS_H * weak * 0.35);
    for (let i = 0; i < n; i++) { const g = Math.floor(70 + r.next() * 170); this.dot(Math.floor(r.next() * DOTS_W), Math.floor(r.next() * DOTS_H), `rgba(${g},${g},${g},${opening ? 0.85 : 0.5})`, opening ? 2 : 1); }
    if (weak) this.dot(0, (t * 11) % 74 - 6, 'rgba(200,215,220,0.14)', DOTS_W, 5);
  }

  /** The border of a warning: at most three flashes a second, and none for those who asked for less motion. */
  private edge(g: CanvasRenderingContext2D, v: CommsView, calm: boolean): void {
    if (!calm && (v.age * 2.5) % 1 > 0.6) return;
    g.strokeStyle = v.trouble === 'hurt' || v.trouble === 'fracture' ? '#FF4A3A' : '#FFB020';
    g.lineWidth = 4;
    g.strokeRect(2, 2, PICTURE.w - 4, PICTURE.h - 4);
  }
}
