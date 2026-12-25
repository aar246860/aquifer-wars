import { describe, expect, it } from 'vitest';
import { COARSE, FINE, adaptiveMesh, bipolar, flowNet, pulseNodes, type Cell } from '../src/render/fields';

describe('flow net of a well and its image', () => {
  it('streamlines and equipotentials cross at right angles', () => {
    const e = 1e-5;
    for (const sigma of [0.4, 1.3, 2.9, 4.4, 5.8]) {
      for (const tau of [-2, -0.7, 0, 0.45, 1.6]) {
        const [x, y] = bipolar(60, sigma, tau);
        const s = bipolar(60, sigma + e, tau), t = bipolar(60, sigma, tau + e);
        const u = [s[0] - x, s[1] - y], v = [t[0] - x, t[1] - y];
        expect(Math.abs((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v)))).toBeLessThan(1e-3);
      }
    }
  });

  it('keeps the head constant along an equipotential and on the wall itself', () => {
    // Head of a well pair: ln(distance to image / distance to well).
    const head = ([x, y]: [number, number]): number => Math.log(Math.hypot(x + 60, y) / Math.hypot(x - 60, y));
    for (const line of flowNet(60, 170).equip) for (const p of line) expect(head(p)).toBeCloseTo(head(line[0]), 6);
    expect(head([0, 33])).toBeCloseTo(0, 9);
  });

  it('stays inside its reach and has both families', () => {
    const net = flowNet(60, 170);
    expect(net.stream.length).toBeGreaterThanOrEqual(14);
    expect(net.equip.length).toBeGreaterThanOrEqual(10);
    for (const p of [...net.stream, ...net.equip].flat()) expect(Math.hypot(...p)).toBeLessThanOrEqual(170);
  });
});

describe('adaptive siege mesh', () => {
  const foci = [{ x: 803, y: 611, reach: 165 }, { x: 640, y: 560, reach: 120 }];
  const cells = adaptiveMesh(foci);
  const dist = (c: Cell): number => Math.min(...foci.map((f) => Math.hypot(c.x + c.s / 2 - f.x, c.y + c.s / 2 - f.y)));

  it('is coarse outside and fine at the targets', () => {
    const mean = (s: number): number => { const l = cells.filter((c) => c.s === s).map(dist); expect(l.length).toBeGreaterThan(0); return l.reduce((a, b) => a + b, 0) / l.length; };
    const d = [FINE, 16, 32, COARSE].map(mean);
    expect(d).toEqual([...d].sort((a, b) => a - b));
    for (const f of foci) expect(cells.find((c) => f.x >= c.x && f.x < c.x + c.s && f.y >= c.y && f.y < c.y + c.s)!.s).toBe(FINE);
  });

  it('covers its area without overlap, and neighbours differ by one level at most', () => {
    const at = new Map<string, number>();
    for (const c of cells) for (let y = c.y; y < c.y + c.s; y += FINE) for (let x = c.x; x < c.x + c.s; x += FINE) {
      expect(at.has(`${x},${y}`)).toBe(false);
      at.set(`${x},${y}`, c.s);
    }
    for (const [k, s] of at) {
      const [x, y] = k.split(',').map(Number);
      for (const n of [at.get(`${x + FINE},${y}`), at.get(`${x},${y + FINE}`)]) if (n) expect(Math.max(n, s) / Math.min(n, s)).toBeLessThanOrEqual(2);
    }
  });
});

describe('siege pulse', () => {
  it('hops over grid nodes from the ram to the target', () => {
    for (const [x, y] of [[700, 180], [130, 420], [420, 900]]) {
      const p = pulseNodes(400, 200, x, y);
      expect(p[0]).toEqual([400, 200]);
      expect(p[p.length - 1]).toEqual([x, y]);
      expect(p.length).toBeGreaterThan(6);
      for (const n of p.slice(1, -1)) expect([n[0] % 16, n[1] % 16]).toEqual([0, 0]);
    }
  });
});
