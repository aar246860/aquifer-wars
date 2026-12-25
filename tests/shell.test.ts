import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../src/campaign/missions';
import { EVENING } from '../src/campaign/missions/unsteady.script';
import { unpack } from '../src/comms/bust/file';
import type { FactionId } from '../src/data';
import { DT } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import { createAi } from '../src/ai';
import { Hydro } from '../src/ui/hydro';
import { chapterOf } from '../src/ui/shell/TitleScreen';
import { answer } from '../src/ui/shell/faces';
import { actOf } from '../src/ui/shell/stage/acts';
import { FINEST, courant, refine, well } from '../src/ui/shell/telemetry';

/** Width and height of a WebP, whichever of its three kinds it is. */
function sizeOf(path: string): [number, number] {
  const b = readFileSync(path), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('pictures of the shell', () => {
  it('have the names, sizes and weights that assets/shell/SOURCES.md promises', () => {
    const rules: [RegExp, number, number, number][] = [[/^cover$/, 1920, 1080, 320], [/^cover-far$/, 480, 270, 16], [/^stage-(analyticals|numerics|agents|stochastics)$/, 504, 504, 40], [/^result-(analyticals|numerics|agents|stochastics)-(won|lost)$/, 1920, 1080, 320]];
    for (const file of readdirSync('assets/shell').filter((f) => f.endsWith('.webp'))) {
      const rule = rules.find(([name]) => name.test(file.slice(0, -5)));
      expect(rule, file).toBeDefined();
      expect(sizeOf(`assets/shell/${file}`), file).toEqual([rule![1], rule![2]]);
      expect(statSync(`assets/shell/${file}`).size, file).toBeLessThanOrEqual(rule![3] * 1024);
    }
    expect(readdirSync('assets/shell/beta')).toEqual(['cover.webp']);
    expect(statSync('assets/shell/beta/cover.webp').size).toBeLessThan(60 * 1024);
  });
  it('heroes stay within their budget and have every bone that moves them', () => {
    for (const file of readdirSync('assets/stage')) {
      const faction = file.split('.')[0] as FactionId, packed = readFileSync(`assets/stage/${file}`), data = unpack(new Uint8Array(gunzipSync(packed)));
      expect(packed.length).toBeLessThan(720 * 1024);
      expect(data.triangles).toBeLessThan(95_000);
      const bones = new Set(data.bones.map(([name]) => name)), act = actOf(faction, true);
      for (const t of [0, 1.7, 40]) for (const on of [0, 0.5, 1]) for (const [name, turn] of Object.entries(act(t, on, t, [1, -1]).pose)) { expect(bones.has(name), name).toBe(true); expect(turn.every((v) => Number.isFinite(v) && Math.abs(v) < 1.6)).toBe(true); }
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
    const lines = EVENING.flatMap((f) => f.lines).filter((l) => l.who === 'mist'), at = lines.findIndex((l) => l.text.startsWith('沈知微'));
    expect(at).toBeGreaterThan(0);
    expect(lines.map((l) => !!l.known)).toEqual(lines.map((_, i) => i >= at));
  });
});
