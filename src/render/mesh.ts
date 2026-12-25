/**
 * A tiny software renderer. Models are lists of solids; they are rasterised with a z-buffer in an
 * oblique projection (ground plane stays square, height goes up the screen), lit from the top left,
 * shaded in a few discrete steps and given an ink outline. This is how 1998 RTS sprites were made.
 */
export type Vec3 = [number, number, number];
export type Pattern =
  | 'tread' | 'panel' | 'hazard' | 'leds' | 'corrugated'
  /** Engraved concentric circles around the model origin: lines of equal head. */
  | 'contour'
  /** Spiral arms on a lathe, for the turning cone of depression. */
  | 'swirl'
  /** Broken horizontal bands: something that is only an image. */
  | 'slices'
  /** Orange matrix display / wire grid. */
  | 'screen' | 'grid'
  /** Rack front: blades with a dot matrix of running jobs. */
  | 'jobs'
  /** Floor markings on a square raster, in model space. */
  | 'raster'
  /** Faint streamlines through a gate, with ripples travelling along them. */
  | 'streams'
  /** Obsidian with data points / with runs of tokens / printed layer by layer. */
  | 'points' | 'tokens' | 'layers'
  /** Banded sparse matrix in glowing orange-red, a sweep running down its diagonal. */
  | 'jacobian';

interface Look {
  c: string; glow?: boolean; pattern?: Pattern;
  /** Opacity of a see-through solid, 0-1. Leave out for an opaque one. */
  glass?: number;
  /** Animation phase of a moving pattern. */
  phase?: number;
}
export type Solid =
  | (Look & { k: 'box'; at: Vec3; size: Vec3; rot?: number; top?: number })
  /** Prism over any convex outline, given counter-clockwise or clockwise; `base` and `top` scale its ends. */
  | (Look & { k: 'poly'; at: Vec3; pts: readonly (readonly [number, number])[]; h: number; base?: number; top?: number })
  | (Look & { k: 'cyl'; at: Vec3; r: number; h: number; top?: number; n?: number; rot?: number })
  | (Look & { k: 'dome'; at: Vec3; r: number; h: number })
  | (Look & { k: 'ring'; at: Vec3; r: number; inner: number; h: number })
  /** Surface of revolution through [radius, height] points, outside or inside visible. */
  | (Look & { k: 'lathe'; at: Vec3; profile: [r: number, z: number][]; n?: number })
  | (Look & { k: 'tube'; from: Vec3; to: Vec3; r: number; r2?: number });

interface Tri { p: [Vec3, Vec3, Vec3]; uv: [number, number][]; rgb: Vec3; glow: boolean; pattern?: Pattern; glass: number; phase: number }

/** Screen pixels climbed per unit of height. */
export const LIFT = 0.72;
const LIGHT: Vec3 = (() => {
  const v: Vec3 = [-0.55, -0.55, 0.85];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();
const SS = 3;
const INK: Vec3 = [13, 16, 19];

export const hexToRgb = (hex: string): Vec3 => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function solidToTris(s: Solid, out: Tri[]): void {
  const look = { rgb: hexToRgb(s.c), glow: !!s.glow, glass: s.glass ?? 0, phase: s.phase ?? 0, ...(s.pattern ? { pattern: s.pattern } : {}) };
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): void => {
    const len = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const w = len(a, b), h = len(b, c);
    out.push({ ...look, p: [a, b, c], uv: [[0, 0], [w, 0], [w, h]] });
    out.push({ ...look, p: [a, c, d], uv: [[0, 0], [w, h], [0, h]] });
  };
  const ringAt = (cx: number, cy: number, z: number, r: number, n: number, rot: number): Vec3[] =>
    Array.from({ length: n }, (_, i) => {
      const a = rot + (i / n) * Math.PI * 2;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
    });
  const loft = (lo: Vec3[], hi: Vec3[]): void => {
    for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length;
      quad(lo[i], lo[j], hi[j], hi[i]);
    }
  };
  const cap = (loop: Vec3[], c: Vec3): void => {
    for (let i = 0; i < loop.length; i++) {
      const j = (i + 1) % loop.length;
      const uv = (p: Vec3): [number, number] => [p[0] - c[0] + 500, p[1] - c[1] + 500];
      out.push({ ...look, p: [c, loop[i], loop[j]], uv: [uv(c), uv(loop[i]), uv(loop[j])] });
    }
  };

  if (s.k === 'box') {
    const [x, y, z] = s.at, [w, d, h] = s.size;
    const cos = Math.cos(s.rot ?? 0), sin = Math.sin(s.rot ?? 0);
    const loop = (k: number, zz: number): Vec3[] =>
      ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]) => {
        const lx = (sx * w * k) / 2, ly = (sy * d * k) / 2;
        return [x + lx * cos - ly * sin, y + lx * sin + ly * cos, zz];
      });
    const lo = loop(1, z), hi = loop(s.top ?? 1, z + h);
    loft(lo, hi);
    quad(hi[0], hi[1], hi[2], hi[3]);
  } else if (s.k === 'poly') {
    const [x, y, z] = s.at;
    const loop = (k: number, zz: number): Vec3[] => s.pts.map(([a, b]) => [x + a * k, y + b * k, zz]);
    const hi = loop(s.top ?? 1, z + s.h);
    loft(loop(s.base ?? 1, z), hi);
    cap(hi, [x, y, z + s.h]);
  } else if (s.k === 'cyl') {
    const [x, y, z] = s.at, n = s.n ?? 14;
    const hi = ringAt(x, y, z + s.h, s.r * (s.top ?? 1), n, s.rot ?? 0);
    loft(ringAt(x, y, z, s.r, n, s.rot ?? 0), hi);
    cap(hi, [x, y, z + s.h]);
  } else if (s.k === 'dome') {
    const [x, y, z] = s.at, n = 16, m = 5;
    let prev = ringAt(x, y, z, s.r, n, 0);
    for (let i = 1; i <= m; i++) {
      const a = (i / m) * (Math.PI / 2);
      const next = ringAt(x, y, z + Math.sin(a) * s.h, Math.max(0.05, Math.cos(a) * s.r), n, 0);
      loft(prev, next);
      prev = next;
    }
  } else if (s.k === 'ring') {
    const [x, y, z] = s.at, n = 20;
    const hiO = ringAt(x, y, z + s.h, s.r, n, 0), hiI = ringAt(x, y, z + s.h, s.inner, n, 0);
    loft(ringAt(x, y, z, s.r, n, 0), hiO);
    loft(ringAt(x, y, z, s.inner, n, 0), hiI);
    loft(hiO, hiI);
  } else if (s.k === 'lathe') {
    const [x, y, z] = s.at, n = s.n ?? 28, m = s.profile.length - 1;
    const loops = s.profile.map(([r, h]) => ringAt(x, y, z + h, Math.max(0.05, r), n, 0));
    for (let k = 0; k < m; k++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const u0 = i / n, u1 = (i + 1) / n, v0 = k / m, v1 = (k + 1) / m;
        out.push({ ...look, p: [loops[k][i], loops[k][j], loops[k + 1][j]], uv: [[u0, v0], [u1, v0], [u1, v1]] });
        out.push({ ...look, p: [loops[k][i], loops[k + 1][j], loops[k + 1][i]], uv: [[u0, v0], [u1, v1], [u0, v1]] });
      }
    }
  } else {
    const d: Vec3 = [s.to[0] - s.from[0], s.to[1] - s.from[1], s.to[2] - s.from[2]];
    const l = Math.hypot(...d) || 1;
    const w: Vec3 = [d[0] / l, d[1] / l, d[2] / l];
    const ref: Vec3 = Math.abs(w[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let u = cross(w, ref);
    const ul = Math.hypot(...u);
    u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const v = cross(w, u);
    const n = 8;
    const loop = (c: Vec3, r: number): Vec3[] => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      return [c[0] + u[0] * ca + v[0] * sa, c[1] + u[1] * ca + v[1] * sa, c[2] + u[2] * ca + v[2] * sa];
    });
    const a = loop(s.from, s.r), b = loop(s.to, s.r2 ?? s.r);
    loft(a, b);
    cap(a, s.from);
    cap(b, s.to);
  }
}

export interface Sprite { image: HTMLCanvasElement; shadow: HTMLCanvasElement; half: number }

const canvasOf = (n: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return [c, c.getContext('2d')!];
};

const hash = (x: number, y: number): number => {
  const h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

function patternFactor(p: Pattern, u: number, v: number): number {
  switch (p) {
    case 'tread': return Math.floor(u / 2.4) % 2 === 0 ? 0.62 : 1.1;
    case 'panel': return u % 14 < 0.8 || v % 14 < 0.8 ? 0.72 : 1;
    case 'hazard': return Math.floor((u + v) / 5) % 2 === 0 ? 0.2 : 1;
    case 'corrugated': return u % 4 < 1.6 ? 0.78 : 1.06;
    default: return 1;
  }
}

/** Render a model. `half` is half the sprite size in px; the model origin sits in the centre. */
export function renderSolids(solids: readonly Solid[], angle: number, half: number, scale = 1): Sprite {
  const n = half * 2, N = n * SS;
  const tris: Tri[] = [];
  for (const s of solids) solidToTris(s, tris);
  // Glass is blended over whatever opaque part lies behind it.
  tris.sort((a, b) => (a.glass ? 1 : 0) - (b.glass ? 1 : 0));
  const color = new Float32Array(N * N * 3);
  const depth = new Float32Array(N * N).fill(-Infinity);
  const cover = new Float32Array(N * N);
  const shade = new Uint8Array(N * N);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const k = scale * SS;

  const raster = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, put: (i: number, wa: number, wb: number, wc: number) => void): void => {
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(N - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const wa = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
        const wb = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
        const wc = 1 - wa - wb;
        if (wa >= -1e-4 && wb >= -1e-4 && wc >= -1e-4) put(y * N + x, wa, wb, wc);
      }
    }
  };

  for (const t of tris) {
    const w = t.p.map(([x, y, z]): Vec3 => [x * cos - y * sin, x * sin + y * cos, z]);
    const [a, b, c] = w;
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const nl = Math.hypot(nx, ny, nz) || 1;
    // Only faces turned to the viewer end up visible, so orient the normal that way.
    const flip = ny * LIFT + nz < 0 ? -1 : 1;
    nx = (nx / nl) * flip; ny = (ny / nl) * flip; nz = (nz / nl) * flip;
    const lit = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
    const lum = t.glow ? 1.12 : Math.round((0.4 + 0.82 * lit) * 9) / 9;

    const sx = w.map((v) => N / 2 + v[0] * k), sy = w.map((v) => N / 2 + (v[1] - v[2] * LIFT) * k);
    raster(sx[0], sy[0], sx[1], sy[1], sx[2], sy[2], (i, wa, wb, wc) => {
      const z = a[2] * wa + b[2] * wb + c[2] * wc;
      if (z <= depth[i]) return;
      const behind = depth[i] > -Infinity;
      if (!t.glass || !behind) depth[i] = z;
      cover[i] = t.glass ? cover[i] + (1 - cover[i]) * t.glass : 1;
      let f = lum;
      let rgb = t.rgb;
      if (t.pattern) {
        const u = t.uv[0][0] * wa + t.uv[1][0] * wb + t.uv[2][0] * wc;
        const v = t.uv[0][1] * wa + t.uv[1][1] * wb + t.uv[2][1] * wc;
        f *= patternFactor(t.pattern, u, v);
        if (t.pattern === 'leds' && u % 6 < 2.6 && v % 7 < 2) {
          rgb = hash(Math.floor(u / 6) + 31, Math.floor(v / 7) + 7) > 0.45 ? [224, 122, 34] : [217, 72, 59];
          f = 1.15;
        } else if (t.pattern === 'contour') {
          const mx = t.p[0][0] * wa + t.p[1][0] * wb + t.p[2][0] * wc, my = t.p[0][1] * wa + t.p[1][1] * wb + t.p[2][1] * wc;
          if ((Math.hypot(mx, my) + 100) % 6.5 < 1.5) { rgb = [42, 150, 142]; f = 1; }
        } else if (t.pattern === 'slices') {
          rgb = v % 7 < 3.6 ? [190, 255, 248] : [38, 128, 126];
          f = 1;
        } else if (t.pattern === 'swirl') {
          const arm = (((u * 3 + v * 1.15 + t.phase) % 1) + 1) % 1;
          rgb = arm < 0.2 ? [214, 255, 250] : arm < 0.42 ? [96, 232, 220] : [30, 160 - v * 70, 158 - v * 60];
          f = 1;
        } else if (t.pattern === 'screen') {
          const lit4 = u % 5 > 1.1 && v % 5 > 1.1;
          const q = hash(Math.floor(u / 5) + 17 + t.phase * 5, Math.floor(v / 5) + 3);
          rgb = !lit4 ? [38, 24, 16] : q > 0.72 ? [255, 214, 140] : q > 0.3 ? [250, 138, 40] : [150, 66, 20];
          f = 1.05;
        } else if (t.pattern === 'jobs') {
          const row = Math.floor(v / 4), col = Math.floor(u / 3);
          const dot = v % 4 > 1.2 && u % 3 > 0.8;
          const done = (hash(row + 11, 5) * 5 + t.phase * (1 + (row % 3))) % 5;
          rgb = !dot ? [30, 40, 48] : col < done ? (row % 4 === 3 ? [255, 214, 140] : [250, 138, 40]) : [74, 92, 106];
          f = 1.05;
        } else if (t.pattern === 'raster' || t.pattern === 'streams') {
          const mx = t.p[0][0] * wa + t.p[1][0] * wb + t.p[2][0] * wc, my = t.p[0][1] * wa + t.p[1][1] * wb + t.p[2][1] * wc;
          if (t.pattern === 'raster') {
            const near = (q: number): number => Math.abs(q - Math.round(q / 14) * 14);
            if (Math.min(Math.abs(mx), Math.abs(my)) < 1.1) rgb = [238, 122, 30];
            else if (Math.min(near(mx), near(my)) < 0.8) rgb = [206, 214, 220];
          } else {
            // Streamlines squeeze together in the throat of the gate.
            const psi = mx / (0.5 + (my / 42) ** 2 * 0.9);
            const crest = Math.sin(my * 0.32 + t.phase * Math.PI * 2);
            rgb = (((psi % 7) + 7) % 7) < 2 ? [70 + crest * 50, 196 + crest * 40, 186 + crest * 40] : [44, 104 + crest * 14, 106 + crest * 14];
            f = 1;
          }
        } else if (t.pattern === 'points') {
          const cu = Math.floor(u / 4), cv = Math.floor(v / 4);
          if (u - cu * 4 < 1.7 && v - cv * 4 < 1.7 && hash(cu, cv) > 0.45) { rgb = hash(cv, cu) > 0.7 ? [198, 242, 106] : [108, 168, 24]; f = 1.05; }
        } else if (t.pattern === 'tokens') {
          // Rows of runs, each a token of its own length.
          const row = Math.floor(v / 3.2), at = u + hash(row + t.phase, 9) * 20;
          if (v - row * 3.2 < 1.7 && hash(Math.floor(at / 4.5), row + t.phase) > 0.28 && at % 4.5 < 3.3) { rgb = hash(row, Math.floor(at / 4.5)) > 0.7 ? [198, 242, 106] : [132, 204, 22]; f = 1; }
        } else if (t.pattern === 'layers') {
          if (v % 4 < 1.1) { rgb = [92, 146, 20]; f = 1; }
        } else if (t.pattern === 'jacobian') {
          const col = Math.floor(u / 2.6), row = Math.floor(v / 2.6), off = Math.abs(col - row);
          const cell = u - col * 2.6 > 0.7 && v - row * 2.6 > 0.7;
          rgb = !cell ? [40, 16, 12] : off === 0 ? ((row + t.phase) % 5 < 2 ? [255, 236, 190] : [255, 150, 60]) : off === 1 || off === 4 ? [240, 84, 32] : [92, 28, 18];
          f = 1.08;
        } else if (t.pattern === 'grid') {
          rgb = u % 5 < 1.3 || v % 5 < 1.3 ? [255, 150, 52] : [44, 34, 28];
          f = 1.05;
        }
      }
      const a1 = t.glass && behind ? t.glass : 1, a0 = 1 - a1;
      color[i * 3] = color[i * 3] * a0 + rgb[0] * f * a1;
      color[i * 3 + 1] = color[i * 3 + 1] * a0 + rgb[1] * f * a1;
      color[i * 3 + 2] = color[i * 3 + 2] * a0 + rgb[2] * f * a1;
    });
    // shadow: slide every point away from the light until it meets the ground
    const gx = w.map((v) => N / 2 + (v[0] + v[2] * 0.6) * k), gy = w.map((v) => N / 2 + (v[1] + v[2] * 0.42) * k);
    raster(gx[0], gy[0], gx[1], gy[1], gx[2], gy[2], (i) => { shade[i] = 1; });
  }

  const [image, ictx] = canvasOf(n);
  const [shadow, sctx] = canvasOf(n);
  const img = ictx.createImageData(n, n), sh = sctx.createImageData(n, n);
  const solid = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0, cnt = 0, sc = 0, al = 0;
      for (let j = 0; j < SS; j++) {
        for (let i = 0; i < SS; i++) {
          const q = (y * SS + j) * N + x * SS + i;
          if (depth[q] > -Infinity) { r += color[q * 3]; g += color[q * 3 + 1]; b += color[q * 3 + 2]; al += cover[q]; cnt++; }
          sc += shade[q];
        }
      }
      const o = (y * n + x) * 4;
      if (cnt * 2 >= SS * SS) {
        const grit = 0.96 + hash(x, y) * 0.08;
        img.data[o] = (r / cnt) * grit;
        img.data[o + 1] = (g / cnt) * grit;
        img.data[o + 2] = (b / cnt) * grit;
        img.data[o + 3] = (al / cnt) * 255;
        solid[y * n + x] = 1;
      }
      if (sc * 2 >= SS * SS) sh.data[o + 3] = 96;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (solid[y * n + x]) continue;
      if ((x > 0 && solid[y * n + x - 1]) || (x < n - 1 && solid[y * n + x + 1]) || (y > 0 && solid[(y - 1) * n + x]) || (y < n - 1 && solid[(y + 1) * n + x])) {
        img.data.set([...INK, 255], (y * n + x) * 4);
      }
    }
  }
  ictx.putImageData(img, 0, 0);
  sctx.putImageData(sh, 0, 0);
  return { image, shadow, half };
}
