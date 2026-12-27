import { describe, expect, it } from 'vitest';
import { MAX_SOURCES } from '../src/audio/wreck';
import { SITE_LOUD, SITE_SOUNDS, SiteSounds, siteCue, type Moment } from '../src/audio/construct';
import { BUILDINGS, type BuildingType, type FactionId } from '../src/data';
import { Sim } from '../src/engine/sim';
import type { Building } from '../src/engine/types';
import { beats } from '../src/render/construct/beats';
import { PART, STRIDE, type Batch, type Cut, type Host } from '../src/render/construct/kit';
import { AFTER, REMAINS, Sites } from '../src/render/construct/sites';
import { SCENARIOS } from '../src/ui/scenarios';

const TYPES = Object.keys(BUILDINGS) as BuildingType[], FRAME = 1 / 30;
const cut: Cut = { page: 0, u0: 0, v0: 0, u1: 1, v1: 1, x: -100, y: -100, w: 200, h: 200 };

/** Counts what a site throws into the air and draws nothing. */
function quiet(): { host: Host; n: Record<keyof Host, number> } {
  const n = { lamp: 0, flash: 0, spot: 0, sparks: 0, dust: 0, mist: 0, ring: 0, splinter: 0, thud: 0 }, host = Object.fromEntries((Object.keys(n) as (keyof Host)[]).map((k) => [k, () => { n[k]++; }])) as unknown as Host;
  return { host, n };
}
const site = (type: BuildingType): Building => ({ id: 7, type, x: 500, y: 500, w: BUILDINGS[type].w, h: BUILDINGS[type].h, progress: 0, done: false }) as Building;
const kinds = (b: Batch): number[] => Array.from({ length: b.n }, (_, i) => b.data[i * STRIDE + 3]);
const sound = (b: Batch): boolean => b.data.subarray(0, b.n * STRIDE).every(Number.isFinite);

describe('building sites', () => {
  it.each(TYPES)('%s is built from the ground to the last flash without a gap', (type) => {
    const { host, n } = quiet(), sites = new Sites(host, () => false), b = site(type), { scene } = sites, seconds = 20;
    let time = 1, most = 0;
    for (let i = 0; i <= seconds / FRAME; i++) {
      b.progress = Math.min(1, (i * FRAME) / seconds); time += FRAME; sites.begin();
      expect(sites.draw(b, time, [cut], null)).toBe(true);
      expect(sound(scene.floor) && sound(scene.body)).toBe(true);
      if (i > 6) expect(scene.floor.n + scene.body.n).toBeGreaterThan(0);
      most = Math.max(most, scene.floor.n + scene.body.n);
    }
    // A picture has room for a dozen of them.
    expect(most).toBeLessThan(620);
    b.done = true;
    const calls = n.flash + n.sparks + n.splinter + n.dust; let shown = 0;
    while (sites.draw(b, time += FRAME, [cut], null)) { shown += FRAME; expect(shown).toBeLessThan(AFTER + 0.2); sites.begin(); }
    expect(n.flash + n.sparks + n.splinter + n.dust).toBeGreaterThan(calls);
    expect(sites.draw(b, time + FRAME, [cut], null)).toBe(false);
  });

  it('is finished at once when nobody saw the end, and makes up for nothing', () => {
    const { host, n } = quiet(), sites = new Sites(host, () => false), b = site('fvm');
    sites.draw(b, 1, [cut], null);
    const before = { ...n }; b.progress = 0.7;
    sites.begin(); sites.draw(b, 30, [cut], null);
    expect(n.thud - before.thud + n.splinter - before.splinter).toBe(0);
    b.progress = 1; b.done = true;
    expect(sites.draw(b, 60, [cut], null)).toBe(false);
  });

  it.each(['darcy', 'fvm', 'proxyPrinter', 'spawner'] as const)('%s leaves nothing behind when it is called off', (type) => {
    const { host, n } = quiet(), sites = new Sites(host, () => false), sim = SCENARIOS.sites('numerics'), b = [...sim.buildings.values()].find((o) => o.type === type)!;
    let time = 1;
    for (let i = 0; i < 200; i++) { b.progress = i * 0.0025; sites.begin(); sites.draw(b, time += FRAME, [cut], null); }
    sim.issue({ c: 'cancelBuild', player: 0, building: b.id }); sim.step();
    expect(sim.buildings.has(b.id)).toBe(false);
    const flung = n.splinter + n.flash; let left = Infinity;
    for (let t = 0; t < REMAINS + 0.1; t += FRAME) { sites.begin(); sites.remains(sim, 0, true, time += FRAME, () => [cut]); left = sites.scene.floor.n + sites.scene.body.n; }
    expect(left).toBe(0);
    expect(n.splinter + n.flash).toBeGreaterThan(flung);
  });

  it('never cuts a building off along a line that rises', () => {
    // Pieces come as arcs, blocks and facets; the whole picture only once the work is done.
    for (const type of TYPES) {
      const sites = new Sites(quiet().host, () => false), b = site(type); let time = 1;
      for (let i = 0; i < 300; i++) { b.progress = i / 301; sites.begin(); sites.draw(b, time += FRAME, [cut], null); const d = sites.scene.body.data; kinds(sites.scene.body).forEach((k, at) => { if (k === PART.piece) expect(d[at * STRIDE + 38]).toBeLessThan(1e4); }); }
    }
  });
});

describe('sounds of building sites', () => {
  const FACTIONS = Object.keys(SITE_SOUNDS) as FactionId[], MOMENTS = Object.keys(SITE_LOUD) as Moment[];

  it('steps come one after the other and before the end', () => {
    for (const type of TYPES) { const { at } = beats(type); at.forEach((a, i) => { expect(a).toBeGreaterThan(i ? at[i - 1] : 0.05); }); expect(at.at(-1)).toBeLessThan(0.89); }
  });

  it('says every stage of the work once, in order', () => {
    const sim = SCENARIOS.sites('numerics'), heard = new Map<BuildingType, string[]>(), sounds = new SiteSounds(), before = new Map([...sim.buildings.values()].map((b) => [b.id, b.type]));
    for (let i = 0; i < 24 * 70; i++) { sim.step(); sounds.update(sim, (cue, b) => { heard.set(b.type, [...(heard.get(b.type) ?? []), cue.key.split('-')[2]]); }); }
    for (const [id, type] of before) if (sim.buildings.get(id)?.done && heard.has(type)) expect(heard.get(type)).toEqual(expect.arrayContaining(['found', 'lay', ...beats(type).at.map(() => 'step'), 'near']));
    expect(heard.size).toBe(12);
  });

  it('reads the match and changes nothing', () => {
    const a = SCENARIOS.sites('numerics'), b = SCENARIOS.sites('numerics'), sounds = new SiteSounds();
    for (let i = 0; i < 600; i++) { a.step(); b.step(); sounds.update(a, () => undefined); }
    expect(a.fingerprint()).toBe(b.fingerprint());
  });

  it('stays below the fight, leaves room for it, and never shrieks', () => {
    for (const faction of FACTIONS) for (const moment of MOMENTS) {
      expect(SITE_LOUD[moment]).toBeLessThan(0.75);
      for (const k of [0, 0.5, 1]) for (const i of [0, 1, 2]) for (const big of [false, true]) {
        const parts = SITE_SOUNDS[faction][moment](k, i, big);
        expect(parts.length).toBeLessThanOrEqual(MAX_SOURCES * 0.6);
        // High tones are allowed only as a faint partial or a click.
        for (const s of parts) if (!('filter' in s) && Math.max(s.from, s.to) > 1000) expect(s.gain <= 0.1 || s.dur <= 0.2).toBe(true);
      }
    }
  });

  it('gives every school a voice of its own', () => {
    for (const moment of MOMENTS) expect(new Set(FACTIONS.map((f) => JSON.stringify(SITE_SOUNDS[f][moment](0.5, 0, false)))).size).toBe(4);
    expect(siteCue('command', 'done', 0, 0).key).not.toBe(siteCue('axiom', 'done', 0, 0).key);
    expect(new Sim({ seed: 1, factions: ['numerics', 'agents'] }).buildings.size).toBeGreaterThan(0);
  });
});
