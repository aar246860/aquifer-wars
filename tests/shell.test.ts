import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../src/campaign/missions';
import { EVENING } from '../src/campaign/missions/unsteady.script';
import { DT } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import { createAi } from '../src/ai';
import { Hydro } from '../src/ui/hydro';
import { chapterOf } from '../src/ui/shell/TitleScreen';
import { answer } from '../src/ui/shell/faces';
import { LOOK } from '../src/ui/shell/leaders/look';
import { lay, stand } from '../src/ui/shell/leaders/renderer';
import { FINEST, courant, refine, well } from '../src/ui/shell/telemetry';
import { WELL, drawdown, equipotential, estimate, kriging, network, streamline, theis, variogram } from '../src/ui/shell/telemetry.models';

/** Width and height of a WebP, whichever of its three kinds it is. */
function sizeOf(path: string): [number, number] {
  const b = readFileSync(path), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('pictures of the shell', () => {
  it('have the names, sizes and weights that assets/shell/SOURCES.md promises', () => {
    const rules: [RegExp, number, number, number][] = [[/^cover$/, 1920, 1080, 320], [/^cover-far$/, 480, 270, 16], [/^result-(analyticals|numerics|agents|stochastics)-(won|lost)$/, 1920, 1080, 320]];
    for (const file of readdirSync('assets/shell').filter((f) => f.endsWith('.webp'))) {
      const rule = rules.find(([name]) => name.test(file.slice(0, -5)));
      expect(rule, file).toBeDefined();
      expect(sizeOf(`assets/shell/${file}`), file).toEqual([rule![1], rule![2]]);
      expect(statSync(`assets/shell/${file}`).size, file).toBeLessThanOrEqual(rule![3] * 1024);
    }
    for (const f of ['analyticals', 'numerics', 'agents', 'stochastics']) for (const name of [`result-${f}-won`, `result-${f}-lost`]) expect(readdirSync('assets/shell')).toContain(`${name}.webp`);
    expect(readdirSync('assets/shell/beta').sort()).toEqual(['cover.webp', ...['agents', 'analyticals', 'numerics', 'stochastics'].map((f) => `leader-${f}.webp`)]);
    for (const f of ['agents', 'analyticals', 'numerics', 'stochastics']) { expect(sizeOf(`assets/shell/beta/leader-${f}.webp`)).toEqual([480, 600]); expect(statSync(`assets/shell/beta/leader-${f}.webp`).size).toBeLessThan(40 * 1024); }
    expect(statSync('assets/shell/beta/cover.webp').size).toBeLessThan(60 * 1024);
  });
  it('the picture for shared links is there, has the size the page promises and stays below 300 KB', () => {
    const page = readFileSync('index.html', 'utf8'), b = readFileSync('public/og-cover.jpg');
    // The frame header of a JPEG: two bytes of height, two of width.
    let at = 2; while (![0xc0, 0xc2].includes(b[at + 1])) at += 2 + b.readUInt16BE(at + 2);
    expect([b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)]).toEqual([1200, 630]);
    expect(b.length).toBeLessThan(300_000);
    for (const [name, value] of [['image', 'https://aar246860.github.io/aquifer-wars/og-cover.jpg'], ['image:width', '1200'], ['image:height', '630']]) expect(page).toContain(`<meta property="og:${name}" content="${value}" />`);
  });
  it('every leader has a plate, a ground and maps of one shape, and the four together stay light', () => {
    let all = 0;
    for (const f of ['analyticals', 'numerics', 'agents', 'stochastics']) for (const [part, w, h] of [['', 1500, 1320], ['-back', 750, 660], ['-maps', 750, 1980]] as const) { expect(sizeOf(`assets/leaders/${f}${part}.webp`)).toEqual([w, h]); all += statSync(`assets/leaders/${f}${part}.webp`).size; }
    expect(readdirSync('assets/leaders')).toHaveLength(12);
    expect(all).toBeLessThan(1.4 * 1024 * 1024);
  });
  it('a plate covers its panel whatever its shape, and the face stays inside', () => {
    for (const [f, { face, crown }] of Object.entries(LOOK)) for (const [w, h] of [[585, 680], [285, 680], [390, 400], [130, 132], [700, 260], [200, 900]]) {
      const b = lay(face, w, h, 1, crown), x = b.x + face[0] * b.w, y = b.y + face[1] * b.h;
      expect([b.x <= 0, b.y <= 0, b.x + b.w >= w - 1e-6, b.y + b.h >= h - 1e-6], `${f} ${w} x ${h}`).toEqual([true, true, true, true]);
      expect([x > 0.2 * w, x < 0.8 * w, y > 0.2 * h, y < 0.8 * h], `${f} ${w} x ${h}`).toEqual([true, true, true, true]);
    }
  });
  it('tall headgear keeps air above it in the open card', () => {
    for (const f of ['analyticals', 'numerics'] as const) for (const [w, h] of [[1000, 782], [700, 560], [317, 782], [1200, 900], [1295, 783], [680, 484], [820, 340], [390, 340]]) {
      const { face, crown } = LOOK[f], b = stand(lay(face, w, h, 1.06, crown), face, w, h, 1.06, crown!);
      expect(b.y + crown! * b.h, `${f} ${w} x ${h}`).toBeGreaterThan(0.035 * h);
      // The eyes stay above the lettering, which begins at six tenths.
      expect(b.y + face[1] * b.h, `${f} ${w} x ${h}`).toBeLessThan(0.58 * h);
    }
  });
});

describe('instruments of the rig walker', () => {
  it('the mesh covers the square once, and is finest at the well', () => {
    for (let t = 0; t < 30; t += 1.3) {
      const at = well(t), cells = refine(at.x, at.y);
      expect(cells.reduce((sum, c) => sum + c.s * c.s, 0)).toBeCloseTo(1, 9);
      expect(cells.find((c) => at.x >= c.x && at.x < c.x + c.s && at.y >= c.y && at.y < c.y + c.s)!.level).toBe(FINEST);
    }
  });
  it('the speed is that of the well, and the step keeps the Courant number at one or below', () => {
    for (let t = 0; t < 30; t += 0.7) {
      const a = well(t), b = well(t + 1e-5);
      expect(Math.hypot(b.x - a.x, b.y - a.y) / 1e-5).toBeCloseTo(a.v, 2);
      const { cfl, halvings } = courant(a.v);
      expect(cfl).toBeLessThanOrEqual(1);
      if (halvings > 0) expect(cfl).toBeGreaterThan(0.5);
    }
  });
});

describe('instruments of the other three', () => {
  it('the well function has the values of the printed table, and both ways to it meet', () => {
    for (const [u, w] of [[1e-4, 8.6332], [0.01, 4.0379], [0.1, 1.8229], [1, 0.2194], [2, 0.0489], [5, 0.001148]]) expect(theis(u) / w).toBeCloseTo(1, 3);
    expect(theis(1 + 1e-9)).toBeCloseTo(theis(1), 7);
  });
  it('the flow net is one: heads are equal along a circle, stream lines cross it at right angles and end in the well', () => {
    const n = 16, head = (x: number, y: number): number => Math.log(Math.hypot(x + WELL, y) / Math.hypot(x - WELL, y));
    for (let j = 1; j < 9; j++) { const c = equipotential(j, n); for (const a of [0, 1, 2.5, 4]) expect(head(c.x + c.r * Math.cos(a), c.r * Math.sin(a))).toBeCloseTo((2 * Math.PI * j) / n, 9); }
    for (let j = 0; j < n; j++) {
      const line = streamline(j, n, 200), [[x0], [ex, ey]] = [line[0], line.at(-1)!];
      expect(x0).toBeCloseTo(0, 9);
      expect(Math.hypot(ex - WELL, ey)).toBeLessThan(0.03);
      // Along the line the head falls as fast as it can: the way is that of the gradient.
      const [a, m, b] = [line[59], line[60], line[61]], e = 1e-5, gx = (head(m[0] + e, m[1]) - head(m[0] - e, m[1])) / 2 / e, gy = (head(m[0], m[1] + e) - head(m[0], m[1] - e)) / 2 / e, dx = b[0] - a[0], dy = b[1] - a[1];
      expect((gx * dx + gy * dy) / Math.hypot(gx, gy) / Math.hypot(dx, dy)).toBeCloseTo(1, 4);
    }
  });
  it('the network answers well where it was taught, badly elsewhere, and its trust says so', () => {
    const inside: number[] = [], outside: number[] = [];
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const r = 0.1 + 0.13 * i, t = 0.1 + 0.13 * j, q = network(r, t), known = r >= 0.3 && r <= 1 && t >= 0.3 && t <= 1;
      expect(q.truth).toBe(drawdown(r, t));
      if (known) { inside.push(Math.abs(q.says - q.truth)); expect(q.trust).toBeGreaterThan(0.9); } else if (q.trust < 0.5) outside.push(Math.abs(q.says - q.truth));
    }
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    expect(Math.max(...inside)).toBeLessThan(0.08);
    expect(outside.length).toBeGreaterThan(10);
    expect(mean(outside)).toBeGreaterThan(5 * mean(inside));
  });
  it('kriging is exact at a borehole, its weights add up to one, and every new hole lowers the variance', () => {
    const { holes } = kriging(0), at = estimate(holes, holes[2]);
    expect(at.variance).toBeCloseTo(0, 9);
    expect(at.weights[2]).toBeCloseTo(1, 9);
    expect(estimate(holes, [0.3, 0.8]).weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect([variogram(0), variogram(2)]).toEqual([0, 1]);
    for (let i = 1; i < 10; i++) { expect(kriging(i).holes).toHaveLength(holes.length + i); expect(kriging(i).mean).toBeLessThan(kriging(i - 1).mean); }
    expect(kriging(10)).toBe(kriging(0));
  });
});

describe('water of a match', () => {
  it('counts what both sides pump, the lowest head and the times the ground gave way, and changes nothing', () => {
    const run = (hydro: Hydro | null): { sim: Sim; drawn: number; lowest: number; sunk: number } => {
      const sim = new Sim({ seed: 3, map: 'fault', factions: ['numerics', 'agents'] }), ais = [createAi('numerics', 0, 3), createAi('agents', 1, 3)];
      let drawn = 0, lowest = 100, sunk = 0;
      for (let i = 0; i < 24 * 240; i++) {
        for (const a of ais) a.update(sim);
        sim.step(); hydro?.observe(sim);
        for (const w of sim.wells) { if (w.amount > 0) drawn += w.drain * DT; lowest = Math.min(lowest, w.head); }
        sunk += sim.events.filter((e) => e.e === 'subside').length;
      }
      return { sim, drawn, lowest, sunk };
    };
    const hydro = new Hydro(), a = run(hydro), b = run(null);
    expect(hydro.view.drawn).toBeCloseTo(a.drawn, 6);
    expect(hydro.view.drawn).toBeGreaterThan(500);
    expect([hydro.view.lowest, hydro.view.sunk]).toEqual([a.lowest, a.sunk]);
    expect(a.sim.wells.map((w) => w.head)).toEqual(b.sim.wells.map((w) => w.head));
    expect(a.sim.players.map((p) => p.stats)).toEqual(b.sim.players.map((p) => p.stats));
  });
});

describe('words of the shell', () => {
  it('the way into the story names the mission that comes next', () => {
    expect(chapterOf([])).toContain('六關');
    expect(chapterOf(['ideal'])).toBe('繼續第 2 關：七成護盾');
    expect(chapterOf(MISSIONS.map((m) => m.id))).toContain('都已完成');
  });
  it('everybody on the stage answers with a line that has been recorded', () => {
    for (const f of ['analyticals', 'numerics', 'agents', 'stochastics'] as const) expect(statSync(`assets/voice/${f}/${answer(f).id}.mp3`).size).toBeGreaterThan(1000);
  });
  it('the fog is known from the line on in which it gives its name, and not before', () => {
    const lines = EVENING.flatMap((f) => f.lines).filter((l) => l.who === 'mist'), at = lines.findIndex((l) => l.text.startsWith('我叫沈知微'));
    expect(at).toBeGreaterThan(0);
    expect(lines.map((l) => !!l.known)).toEqual(lines.map((_, i) => i >= at));
  });
});
