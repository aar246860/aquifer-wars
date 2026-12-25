import { PICTURE } from '../../comms/portraitRenderer';

/**
 * The voice without a signature. Until it gives its name there is only a signal: no head, of no side. Afterwards one sees a
 * person in the dark, with an observer's goggles, and never more than that.
 */
const { w: W, h: H } = PICTURE;

/** Shadow noise in rings, and the wave of the voice. `loud` 0 to 1; `t` seconds. */
export function drawSignal(g: CanvasRenderingContext2D, t: number, loud: number): void {
  const beat = Math.floor(t * 11);
  let s = (beat * 7919 + 29) >>> 0;
  g.globalAlpha = 1; g.fillStyle = '#0B0C12'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const r = Math.hypot(x - W / 2, (y - H / 2) * 1.1), ring = 0.5 + 0.5 * Math.sin(r * 0.42 - t * 2.4), v = (s >>> 24) / 255;
    if (v * (0.45 + 0.75 * ring) < 0.62 + r * 0.0022) continue;
    g.fillStyle = v > 0.93 ? '#5E5378' : ring > 0.7 ? '#372F4A' : '#221E2F';
    g.fillRect(x, y, 2, 2);
  }
  const bars = 27, step = 4, left = (W - bars * step) / 2;
  for (let i = 0; i < bars; i++) {
    const at = (i - (bars - 1) / 2) / (bars / 2), wave = Math.abs(Math.sin(t * 7.1 + i * 0.9) * 0.6 + Math.sin(t * 12.7 + i * 1.7) * 0.4), h = 2 + 2 * Math.round((1 - at * at) * (2 + loud * 15 * (0.25 + wave)));
    g.fillStyle = loud > 0 ? '#CDB6F0' : '#6F6190';
    g.fillRect(left + i * step, Math.round(H / 2 - h / 2), 2, h);
  }
}

/** Shen Zhiwei by the light of one dim lamp. The canvas may have any size of the same shape. */
export function drawObserver(g: CanvasRenderingContext2D, t: number, talking: boolean): void {
  const k = g.canvas.width / W, sway = Math.sin(t * 0.7) * 0.7, nod = (talking ? Math.sin(t * 5.3) * 0.5 : 0) + Math.sin(t * 1.1) * 0.4;
  const fill = (path: Path2D, style: string | CanvasGradient): void => { g.fillStyle = style; g.fill(path); };
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  g.globalAlpha = 1;
  const room = g.createRadialGradient(20, 34, 2, 46, 60, 100);
  room.addColorStop(0, '#5E4932'); room.addColorStop(0.4, '#2A2423'); room.addColorStop(1, '#090A0D');
  g.fillStyle = room; g.fillRect(0, 0, W, H);
  // Coat with its collar turned up.
  const coat = new Path2D('M4 124 C6 104 22 97 39 92 L45 82 L71 82 L77 92 C95 97 109 104 112 124 Z');
  const cloth = g.createLinearGradient(4, 0, 112, 0);
  cloth.addColorStop(0, '#7A6246'); cloth.addColorStop(0.35, '#332C2A'); cloth.addColorStop(1, '#0B0C0F');
  fill(coat, cloth);
  g.translate(sway, nod);
  // Short hair, the head before it, a scarf over the mouth.
  const lit = g.createLinearGradient(32, 0, 84, 0);
  lit.addColorStop(0, '#8A6B4C'); lit.addColorStop(0.28, '#3C302A'); lit.addColorStop(0.62, '#17161A'); lit.addColorStop(1, '#0C0D11');
  fill(new Path2D('M35 56 C31 26 45 14 59 14 C75 14 86 27 82 57 L80 72 L37 72 Z'), '#0D0C0F');
  fill(new Path2D('M38 45 C39 31 47 26 58 26 C70 26 78 32 78 46 L77 64 C75 76 67 84 58 84 C49 84 41 76 39 64 Z'), lit);
  fill(new Path2D('M36 38 C38 20 48 15 60 15 C74 15 83 25 81 45 C76 33 68 29 60 30 C50 31 41 31 36 45 Z'), '#141216');
  const scarf = g.createLinearGradient(34, 0, 84, 0);
  scarf.addColorStop(0, '#6E5A50'); scarf.addColorStop(0.35, '#352D31'); scarf.addColorStop(1, '#111116');
  fill(new Path2D('M38 65 C46 70 52 67 58 67 C65 67 71 70 78 65 L80 86 C73 95 45 95 36 86 Z'), scarf);
  g.strokeStyle = 'rgba(8,8,10,.7)'; g.lineWidth = 1; g.stroke(new Path2D('M40 75 C50 80 66 80 77 74 M39 83 C50 88 67 88 78 82'));
  // Goggles: strap, two dark lenses, the lamp in one of them.
  fill(new Path2D('M35 46 L82 46 L82 52 L35 53 Z'), '#131215');
  for (const x of [48, 69]) {
    const glass = g.createRadialGradient(x - 3, 47, 1, x, 50, 10);
    glass.addColorStop(0, x < 60 ? '#C99A58' : '#5B4B3A'); glass.addColorStop(0.35, x < 60 ? '#5C452B' : '#241F1E'); glass.addColorStop(1, '#0A0A0D');
    g.beginPath(); g.ellipse(x, 50, 9.4, 8, 0, 0, 7); g.fillStyle = '#4C4136'; g.fill();
    g.beginPath(); g.ellipse(x, 50, 7.6, 6.3, 0, 0, 7); g.fillStyle = glass; g.fill();
  }
  // The edge that the lamp finds.
  g.strokeStyle = 'rgba(232,176,112,.55)'; g.lineWidth = 1.1; g.stroke(new Path2D('M37 40 C36 24 46 15 58 15 M38 58 L39 64 M37 72 L36 86'));
  g.restore();
  const dark = g.createRadialGradient(g.canvas.width * 0.4, g.canvas.height * 0.45, g.canvas.width * 0.2, g.canvas.width / 2, g.canvas.height / 2, g.canvas.width * 0.8);
  dark.addColorStop(0, 'rgba(6,7,10,0)'); dark.addColorStop(1, 'rgba(6,7,10,.5)');
  g.fillStyle = dark; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
}
