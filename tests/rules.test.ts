import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DUCK_GAIN, GameAudio, PITCH_SPREAD, attenuation, pitchVariation } from '../src/audio/audio';
import { BUILDINGS, UNITS } from '../src/data';
import { Sim } from '../src/engine/sim';
import { aceFor } from '../src/ui/ace';
import { MOVED_KEYS, cardFor, freeScrollKeys } from '../src/ui/commandCard';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const sources = [...files('src'), 'index.html'];

describe('4 px proximity system', () => {
  const css = readFileSync('src/ui/styles.css', 'utf8'), all = files('src').filter((f) => f.endsWith('.css')).map((f) => readFileSync(f, 'utf8')).join('\n');

  it('defines only the seven allowed distances', () => {
    const vars = [...css.matchAll(/--sp-(\d+):\s*(\d+)px/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(vars.map((v) => v[1])).toEqual([4, 8, 12, 16, 24, 32, 48]);
    for (const [name, value] of vars) expect(name).toBe(value);
  });

  it('uses nothing but those variables for every margin, padding and gap', () => {
    const decls = [...all.matchAll(/(?:^|[\s;{])((?:margin|padding|gap|row-gap|column-gap)(?:-[a-z]+)?)\s*:\s*([^;}]+)/g)];
    expect(decls.length).toBeGreaterThan(30);
    // One more kind: what a notch or the bar of a phone takes away, along the edge of the screen (`--st`, `--sr`, `--sb`, `--sl` in touch.css).
    const bad = decls.filter((d) => !d[2].trim().split(/\s+/).every((v) => v === '0' || /^var\(--s[trbl]0?\)$/.test(v) || /^var\(--sp-(4|8|12|16|24|32|48)\)$/.test(v))).map((d) => d[0].trim());
    expect(bad).toEqual([]);
  });

  it('has no inline spacing in components', () => {
    const hits = sources.filter((f) => f.endsWith('.tsx')).filter((f) => /style=\{\{[^}]*(margin|padding|gap)/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});

describe('no emoji, no external assets', () => {
  it('source has neither emoji nor references to image, sound or remote files', () => {
    expect(sources.length).toBeGreaterThan(25);
    for (const f of sources) {
      const text = readFileSync(f, 'utf8');
      expect(text.match(/\p{Extended_Pictographic}/u), f).toBeNull();
      // Nine exceptions, each agreed with the author, and three of the corridor for its own pictures and the music of the game: the page names the picture for shared links, these files list one folder of local files apiece, three of sound, one of the film, one of its lettering, the others of what scripts have baked.
      const named = [...text.matchAll(/["'`(][^"'`()\s]+\.(png|jpe?g|gif|webp|avif|mp3|ogg|wav|mp4|webm|woff2?|bust)\b/gi)].map((m) => m[0]);
      expect(named, f).toEqual({ 'index.html': ['"https://aar246860.github.io/aquifer-wars/og-cover.jpg'], [join('src', 'ui', 'shell', 'art.ts')]: ["'../../../assets/shell/beta/*.webp", "'../../../assets/shell/*.webp", "'../../../assets/leaders/*.webp", "'../../../assets/branches/*.webp", "`../../../assets/branches/${id}.webp", "`../../../assets/branches/unit-${id}.webp", '`../../../assets/leaders/${f}.webp', '`../../../assets/leaders/${f}${part}.webp'], [join('src', 'ui', 'fonts.css')]: ['serif', 'serif-arc', 'sans', 'sans-story', 'sans-arc', 'digits'].map((n) => `"../../assets/fonts/aquifer-${n}.woff2`), [join('src', 'ui', 'cursors.css')]: ['default', 'ally', 'attack', 'move', 'ability', 'invalid', 'pan'].flatMap((n) => ['', '', '@2x'].map((k) => `"../../assets/cursors/${n}${k}.png`)), [join('src', 'ui', 'shell', 'film.ts')]: ['`${BASE}video/aquifer-wars-intro-web.mp4', '`${BASE}video/aquifer-wars-intro-web.webm'], [join('src', 'comms', 'bust', 'assets.ts')]: ["'../../../assets/busts/*.bust"], [join('src', 'modes', 'corridor', 'gl', 'pack.ts')]: ["'../../../../assets/figures/*.webp", "'../../../../assets/figures/*.avif", "'../../../../assets/heroes/*.webp", "'../../../../assets/heroes/*.avif"], [join('src', 'modes', 'corridor', 'ui', 'faces.ts')]: ["'../../../../assets/heroes/faces/*.webp", '`../../../../assets/heroes/faces/${id}.webp'], [join('src', 'modes', 'corridor', 'sound.ts')]: ["'../../../assets/music/*.mp3", '`/${id}.mp3'], [join('src', 'audio', 'clips.ts')]: ["'../../assets/audio/*.mp3"], [join('src', 'audio', 'voices.ts')]: ["'../../assets/voice/*/*.mp3"], [join('src', 'audio', 'music.ts')]: ["'../../assets/music/*.mp3"], [join('src', 'render', 'stage2', 'atlas.ts')]: ["'../../../assets/stage2/*.webp", "'../../../assets/stage2/*.avif"] }[f] ?? []);
      // Two addresses, both in one file: the author's website and the place for feedback. They are links, never loaded.
      // The page names itself and its picture for whoever shares the link: the tags for that ask for whole addresses.
      const far = [...text.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '').matchAll(/https?:\/\/[^'"`\s]*/g)].map((m) => m[0]);
      expect(far, f).toEqual(f === join('src', 'ui', 'shell', 'links.ts') ? ['https://aar246860.github.io/yflin_web/', 'https://github.com/aar246860/aquifer-wars/issues'] : f === 'index.html' ? ['https://aar246860.github.io/aquifer-wars/', 'https://aar246860.github.io/aquifer-wars/og-cover.jpg'] : []);
    }
  });
});

describe('unit names', () => {
  it('calls the siege unit 加密網格攻城車 everywhere the player reads it', () => {
    expect(UNITS.mesh.name).toBe('加密網格攻城車');
    expect(BUILDINGS.fvm.blurb).toContain('加密網格攻城車');
    const old = sources.filter((f) => /攻城砲|重砲|砲架/.test(readFileSync(f, 'utf8')));
    expect(old).toEqual([]);
  });
});

describe('audio rules', () => {
  it('varies pitch by at most 8% either way', () => {
    expect(PITCH_SPREAD).toBe(0.08);
    expect(pitchVariation(0)).toBeCloseTo(0.92, 9);
    expect(pitchVariation(1)).toBeCloseTo(1.08, 9);
  });
  it('ducks by 10 dB and fades with distance', () => {
    expect(20 * Math.log10(DUCK_GAIN)).toBeCloseTo(-10, 6);
    expect(attenuation(0)).toBe(1);
    expect(attenuation(400)).toBeGreaterThan(attenuation(800));
    expect(attenuation(5000)).toBe(0);
  });
  it('stays silent instead of failing when there is no AudioContext', () => {
    expect(typeof AudioContext).toBe('undefined');
    const audio = new GameAudio();
    const sim = new Sim({ seed: 1 });
    expect(() => { audio.unlock(); audio.tap('pick'); audio.comms('move', 'numerics'); audio.baseAlarm(); audio.setMuted(true); sim.step(); audio.consume(sim, 0); }).not.toThrow();
    expect(audio.muted).toBe(true);
  });
});

describe('command card', () => {
  const sim = new Sim({ seed: 1 });
  const probe = [...sim.units.values()].find((u) => u.owner === 0)!;

  it('locks the barracks until a tower stands and names the missing building', () => {
    const locked = (): string | undefined => cardFor(sim, 0, [probe], true, { m: 'none' }).find((b) => b?.id === 'build-darcy')!.locked;
    expect(locked()).toContain('邊界條件塔');
    sim.spawnBuilding(0, 'boundary', 13, 12, true);
    expect(locked()).toBeUndefined();
  });

  it('gives the agents a full card without clashing hotkeys', () => {
    const own = new Sim({ seed: 1, factions: ['agents', 'numerics'] });
    const units = (['crawler', 'blackbox', 'pinn'] as const).map((t) => own.spawnUnit(0, t, 900, 900));
    const ids = (g: typeof units, page: boolean): string[] => cardFor(own, 0, g, page, { m: 'none' }).flatMap((b) => (b ? [b.id] : []));
    expect(ids([units[0]], true)).toEqual(expect.arrayContaining(['build-datalake', 'build-tokenCache', 'build-featureWell', 'build-proxyPrinter']));
    for (const [g, page] of [...units.map((u): [typeof units, boolean] => [[u], false]), [units, false], [[units[0]], true]] as [typeof units, boolean][]) {
      const keys = cardFor(own, 0, g, page, { m: 'none' }).flatMap((b) => (b ? [b.hotkey] : []));
      // With the keys moved nothing is left on W, A, S and D, and no two commands share a key.
      const moved = freeScrollKeys(cardFor(own, 0, g, page, { m: 'none' })).flatMap((b) => (b ? [b.hotkey] : []));
      expect(moved.filter((k) => 'WASD'.includes(k))).toEqual([]);
      expect(new Set(moved).size).toBe(keys.length);
      expect(keys.filter((k) => Object.values(MOVED_KEYS).includes(k))).toEqual([]);
      expect(keys.length).toBeGreaterThan(3);
      expect(new Set(keys).size, keys.join()).toBe(keys.length);
      expect(keys.some((k) => k === 'W' || k === 'D' || k === 'U')).toBe(false);
    }
  });

  it('never shows two buttons with the same hotkey, for any selection of either faction', () => {
    const make = (type: keyof typeof UNITS) => sim.spawnUnit(UNITS[type].faction === 'analyticals' ? 0 : 1, type, 900, 900);
    const theirs = (Object.keys(UNITS) as (keyof typeof UNITS)[]).map(make);
    const groups = [...theirs.map((u) => [u]), theirs.filter((u) => u.owner === 0), theirs.filter((u) => u.owner === 1)];
    for (const g of groups) {
      for (const page of [false, true]) {
        const keys = cardFor(sim, g[0].owner, g, page, { m: 'none' }).flatMap((b) => (b ? [b.hotkey] : []));
        expect(keys.length).toBeGreaterThan(3);
        expect(new Set(keys).size, keys.join()).toBe(keys.length);
        // W always scrolls and U is reserved for the ultimates. D scrolls too, except with a ram in the selection.
        expect(keys.some((k) => k === 'W' || k === 'U')).toBe(false);
        expect(keys.includes('D'), g.map((u) => u.type).join()).toBe(!page && g.some((u) => u.type === 'mesh') || (page && !g.some((u) => UNITS[u.type].role === 'worker') && g.some((u) => u.type === 'mesh')));
      }
    }
  });
});

describe('ace slot', () => {
  const HALL = { analyticals: 'sanctum', numerics: 'thmFoundry', agents: 'orchestrator', stochastics: 'assimilator' } as const, SCHOOL = { analyticals: 'darcy', numerics: 'fvm', agents: 'proxyPrinter', stochastics: 'spawner' } as const;

  it.each(['analyticals', 'numerics', 'agents', 'stochastics'] as const)('%s: barracks, ultimate building, site, cooldown or charge, ready', (f) => {
    const sim = new Sim({ seed: 1, factions: [f, f === 'numerics' ? 'agents' : 'numerics'] }), p = sim.players[0];
    p.compute = 300;
    expect(aceFor(sim, 0)).toMatchObject({ stage: 'barracks', label: '需兵營', detail: BUILDINGS[SCHOOL[f]].name });
    sim.spawnBuilding(0, SCHOOL[f], 14, 12, true);
    expect(aceFor(sim, 0)).toMatchObject({ stage: 'building', label: '需終極建築', detail: BUILDINGS[HALL[f]].name });
    const site = sim.spawnBuilding(0, HALL[f], 18, 12, false);
    site.progress = 0.42;
    expect(aceFor(sim, 0)).toMatchObject({ stage: 'site', label: '施工 42%', progress: 0.42 });
    site.done = true;
    if (f === 'agents') {
      p.charge = 40;
      expect(aceFor(sim, 0)).toMatchObject({ stage: 'waiting', label: '充能 40/100', progress: 0.4 });
      p.charge = 100;
    } else {
      p.compute = 10;
      expect(aceFor(sim, 0)).toMatchObject({ stage: 'waiting', why: '算力經費不足' });
      p.compute = 300;
      expect(aceFor(sim, 0).charge).toBeNull();
    }
    expect(aceFor(sim, 0)).toMatchObject({ stage: 'ready', label: '可施放', why: '' });
    p.ultimateAt = sim.tick + 30 * 24;
    expect(aceFor(sim, 0)).toMatchObject({ stage: 'waiting', label: '冷卻 30 秒' });
    // It never opens a door that the simulation keeps shut.
    p.ultimateAt = 0;
    site.dead = true;
    sim.buildings.delete(site.id);
    expect(aceFor(sim, 0).why).not.toBe('');
  });

  it('the build page asks for Compute as well', () => {
    const sim = new Sim({ seed: 1 }), worker = [...sim.units.values()].find((u) => u.owner === 0)!;
    Object.assign(sim.players[0], { data: 999, compute: 199 });
    const button = () => cardFor(sim, 0, [worker], true, { m: 'none' }).find((b) => b?.id === 'build-sanctum')!;
    expect(button()).toMatchObject({ hotkey: 'C', cost: { data: 250, compute: 200, bandwidth: 0 }, poor: true });
    sim.players[0].compute = 200;
    expect(button().poor).toBe(false);
  });
});

/** Records what the game asks of the browser's audio, on a clock that the test sets. */
function fakeAudio(): { clock: { t: number }; tones: { type: string; from: number }[]; gains: { gain: { log: [string, number, number][] } }[]; restore: () => void } {
  const clock = { t: 0 }, tones: { type: string; from: number }[] = [], gains: { gain: { log: [string, number, number][] } }[] = [];
  const param = () => { const log: [string, number, number][] = []; const put = (k: string) => (v: number, t: number) => { log.push([k, v, t]); }; return { value: 1, log, setValueAtTime: put('set'), linearRampToValueAtTime: put('ramp'), exponentialRampToValueAtTime: put('exp'), setTargetAtTime: put('target'), cancelScheduledValues: () => { log.length = 0; } }; };
  const node = () => { const n = { gain: param(), pan: param(), frequency: param(), Q: param(), type: '', buffer: null, connect: (o: unknown) => o, start() {}, stop() {} }; return n; };
  class Ctx {
    state = 'running'; sampleRate = 8; destination = node();
    get currentTime(): number { return clock.t; }
    createGain() { const n = node(); gains.push(n); return n; }
    createDynamicsCompressor = node; createStereoPanner = node; createBiquadFilter = node; createBufferSource = node;
    createBuffer = () => ({ getChannelData: () => new Float32Array(8) });
    createOscillator() { const n = node(); n.start = () => { tones.push({ type: n.type, from: n.frequency.log[0][1] }); }; return n; }
  }
  Object.assign(globalThis, { AudioContext: Ctx });
  return { clock, tones, gains, restore: () => { delete (globalThis as { AudioContext?: unknown }).AudioContext; } };
}

describe('sound of an ultimate', () => {
  it('ducks the battlefield by 10 dB for 1.5 s; against the base alarm the later end wins, in either order', () => {
    const run = (first: 'alarm' | 'ultimate', gap: number): [number, number][] => {
      const f = fakeAudio();
      try {
        const audio = new GameAudio();
        audio.unlock();
        const battle = f.gains[1].gain; // the master comes first, then the battle bus
        const play = (k: string): void => { if (k === 'alarm') audio.baseAlarm(); else audio.ultimate('numerics'); };
        play(first);
        if (gap > 0) { f.clock.t = gap; play(first === 'alarm' ? 'ultimate' : 'alarm'); }
        return battle.log.filter(([k, v]) => k === 'set' && v === DUCK_GAIN).map(([, v, t]) => [v, t]);
      } finally { f.restore(); }
    };
    expect(run('ultimate', 0)).toEqual([[DUCK_GAIN, 1.5]]);
    expect(run('alarm', 0)).toEqual([[DUCK_GAIN, 1.8]]);
    expect(run('alarm', 0.1)).toEqual([[DUCK_GAIN, 1.8]]);
    expect(run('alarm', 1)).toEqual([[DUCK_GAIN, 2.5]]);
    expect(run('ultimate', 0.5)).toEqual([[DUCK_GAIN, 2.3]]);
  });

  it('is a different one for every faction, and reaches the player from anywhere on the map', () => {
    const heard = (['analyticals', 'numerics', 'agents', 'stochastics'] as const).map((faction) => {
      const f = fakeAudio();
      try {
        const audio = new GameAudio(), sim = new Sim({ seed: 1 });
        audio.unlock();
        audio.listenerX = audio.listenerY = 0;
        sim.events.length = 0;
        sim.events.push({ e: 'ultimate', owner: 1, faction, x: 1900, y: 1400 });
        expect(sim.fog[0].visibleAt(1900, 1400)).toBe(false);
        audio.consume(sim, 0);
        return JSON.stringify(f.tones);
      } finally { f.restore(); }
    });
    expect(new Set(heard).size).toBe(4);
    for (const h of heard) expect(JSON.parse(h).length).toBeGreaterThan(2);
  });
});

describe('data tables match the requirements', () => {
  it('unit numbers', () => {
    const row = (id: keyof typeof UNITS) => { const u = UNITS[id]; return [u.data, u.compute, u.bandwidth, u.hp, u.shield, u.armor, u.weapon.damage, u.weapon.range, u.weapon.cooldown, u.speed]; };
    expect(row('probe')).toEqual([50, 0, 1, 20, 20, 'light', 5, 1.2, 1.0, 2.8]);
    expect(row('theis')).toEqual([100, 25, 2, 80, 60, 'light', 14, 4.5, 1.1, 2.6]);
    expect(row('mirror')).toEqual([125, 100, 2, 60, 80, 'light', 10, 5.5, 1.3, 2.4]);
    expect(row('rover')).toEqual([50, 0, 1, 50, 0, 'light', 5, 1.2, 1.0, 2.7]);
    expect(row('upwind')).toEqual([60, 0, 1, 65, 0, 'light', 9, 4.0, 0.9, 2.7]);
    expect(row('mesh')).toEqual([150, 100, 2, 160, 0, 'heavy', 18, 5.5, 1.6, 2.0]);
    expect(row('crawler')).toEqual([50, 0, 1, 40, 0, 'light', 4, 1.5, 0.9, 3.0]);
    expect(row('blackbox')).toEqual([75, 15, 1, 60, 0, 'light', 13, 4.5, 0.85, 3.0]);
    expect(row('pinn')).toEqual([140, 110, 2, 135, 0, 'heavy', 18, 5.5, 1.4, 2.3]);
    expect([UNITS.pinn.calibration, UNITS.pinn.weapon.type, UNITS.crawler.siphon]).toEqual([5.5, 'siege', 4]);
    const s = UNITS.mesh.siege!;
    expect([s.weapon.damage, s.weapon.type, s.weapon.range, s.weapon.cooldown, s.weapon.heat, s.transformTime]).toEqual([42, 'siege', 9.5, 2.4, 22, 1.5]);
  });
  it('building numbers', () => {
    const row = (id: keyof typeof BUILDINGS) => { const b = BUILDINGS[id]; return [b.data, b.hp, b.shield, b.bandwidth]; };
    expect(row('axiom')).toEqual([400, 750, 750, 10]);
    expect(row('boundary')).toEqual([100, 200, 200, 8]);
    expect(BUILDINGS.boundary.field).toBe(6);
    expect(row('command')).toEqual([400, 1500, 0, 10]);
    expect(row('server')).toEqual([100, 400, 0, 8]);
    expect(row('datalake')).toEqual([400, 1300, 0, 10]);
    expect(row('tokenCache')).toEqual([100, 300, 0, 8]);
    expect([BUILDINGS.datalake.calibration, BUILDINGS.tokenCache.calibration, BUILDINGS.featureWell.data, BUILDINGS.proxyPrinter.data, BUILDINGS.proxyPrinter.hp]).toEqual([8, 7, 75, 150, 700]);
    for (const id of ['sanctum', 'thmFoundry', 'orchestrator'] as const) {
      const b = BUILDINGS[id];
      expect([b.data, b.compute, b.buildTime, b.w, b.h, b.sight, b.bandwidth, b.hotkey, b.role]).toEqual([250, 200, 45, 3, 3, 8, 0, 'C', 'ultimate']);
    }
    expect([row('sanctum').slice(1, 3), row('thmFoundry').slice(1, 3), row('orchestrator').slice(1, 3), BUILDINGS.orchestrator.calibration]).toEqual([[400, 400], [850, 0], [750, 0], 8]);
    expect([BUILDINGS.analyticExtractor.data, BUILDINGS.darcy.data, BUILDINGS.refinery.data, BUILDINGS.fvm.data]).toEqual([75, 150, 75, 150]);
  });
});