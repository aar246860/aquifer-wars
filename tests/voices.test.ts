import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from '../src/audio/audio';
import { Clips } from '../src/audio/clips';
import { VOICE_BUDGET, Voices, voiceUrls } from '../src/audio/voices';
import { LAUNCH, SCRIPTS, inTurn, paged } from '../src/comms/lines';
import { Comms, TIMING, type VoiceBook } from '../src/comms/machine';
import { subtitle, voiced } from '../src/comms/speech';
import type { FactionId } from '../src/data';
import type { SimEvent, Unit } from '../src/engine/types';
import { arena, at } from './helpers';

const FACTIONS: FactionId[] = ['analyticals', 'numerics', 'agents', 'stochastics'];
const DIR = 'assets/voice';
const onDisk = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.mp3')).map((f) => f.replace('.mp3', ''));
const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, 'utf8')) as Record<string, { script: string }>;

describe('the recordings', () => {
  it('are registered one by one, and each says what the script says today', () => {
    expect(onDisk.length).toBeGreaterThan(0);
    expect(Object.keys(manifest).sort()).toEqual([...onDisk].sort());
    for (const key of onDisk) {
      const [faction, id] = key.split('/') as [FactionId, string], line = voiced(faction).find((l) => l.id === id);
      expect(line, key).toBeDefined();
      expect(createHash('sha256').update(line!.speechScript).digest('hex').slice(0, 16), key).toBe(manifest[key].script);
    }
  });

  it('stay within the budget, with nothing else in the folder', () => {
    expect(existsSync(`${DIR}/SOURCES.md`)).toBe(true);
    expect(readdirSync(DIR).filter((f) => !FACTIONS.includes(f as FactionId)).sort()).toEqual(['SOURCES.md', 'manifest.json']);
    expect(onDisk.reduce((sum, f) => sum + statSync(`${DIR}/${f}.mp3`).size, 0)).toBeLessThanOrEqual(VOICE_BUDGET);
  });

  it('every script has Chinese on the screen and none in the mouth', () => {
    for (const f of FACTIONS) {
      expect(voiced(f).length, f).toBeGreaterThanOrEqual(12);
      for (const l of voiced(f)) {
        expect(l.subtitle, l.id).toMatch(/\p{Script=Han}/u);
        expect(l.speechScript, l.id).not.toMatch(/\p{Script=Han}/u);
        expect(l.direction, l.id).not.toBe('');
      }
    }
    expect(subtitle('stochastics', 'tactical-annoyed-1')).toBe(paged(SCRIPTS.stochastics.tactical.annoyed[0]).line);
    expect(subtitle('agents', 'launch')).toBe(paged(LAUNCH.agents).line);
    expect(() => subtitle('agents', 'line-ready-9')).toThrow('no such line');
  });

  it('are named by folder and file', () => {
    expect([...voiceUrls({ '../../assets/voice/agents/launch.mp3': 'u' })]).toEqual([['agents/launch', 'u']]);
  });
});

/** One unit on the line; the book holds the lines with these lengths. Zero: recorded, but not to be heard now. */
function scene(lengths: Record<string, number>, type: Unit['type'] = 'theis', faction: FactionId = 'analyticals') {
  const sim = arena(), u = sim.spawnUnit(0, type, at(20), at(20)), other = sim.spawnUnit(0, type, at(24), at(20));
  const book: VoiceBook = { has: (id) => id in lengths, seconds: (id) => lengths[id] ?? 0 };
  return { sim, u, other, comms: new Comms(faction, 0, book) };
}
const { ready, annoyed, attack, move } = SCRIPTS.analyticals.line;

describe('who may finish a line', () => {
  it('recorded lines come first, the others follow in their order', () => {
    expect(inTurn('analyticals', 'line', 'ready', (id) => id === 'line-ready-3').map((l) => l.text)).toEqual([ready[2], ready[0], ready[1]]);
    const { comms, sim, u, other } = scene({ 'line-ready-2': 0 }), heard: string[] = [];
    for (let i = 0; i < 4; i++) { comms.open(sim, [i % 2 ? other : u], (i % 2 ? other : u).id); heard.push(comms.view().line); }
    expect(heard).toEqual([ready[1], ready[0], ready[2], ready[1]]);
  });

  it('the caption stays as long as the recording, and no recording keeps the old pace', () => {
    const { comms, sim, u } = scene({ 'line-ready-1': 3 });
    comms.open(sim, [u], u.id);
    expect(comms.spoken).toEqual({ id: 'line-ready-1' });
    comms.update(2.9);
    expect([comms.view().caption, comms.view().talking]).toEqual([paged(ready[0]).pages[0], true]);
    comms.update(0.2);
    expect([comms.view().talking, comms.spoken]).toEqual([false, null]);
    comms.open(sim, [u], u.id);
    expect(comms.spoken).toBeNull();
    comms.update(TIMING.page);
    expect(comms.view().talking).toBe(false);
  });

  it('a complaint shares its time among the pages, and its mood lasts as long', () => {
    const { comms, sim, u } = scene({ 'line-annoyed-3': 5 });
    for (let i = 0; i < 4; i++) { comms.update(0.3); comms.open(sim, [u], u.id); }
    const { pages, line } = paged(annoyed[2]);
    expect(pages).toHaveLength(2);
    expect(comms.view().line).toBe(line);
    comms.update(2.4);
    expect(comms.view().caption).toBe(pages[0]);
    comms.update(0.2);
    expect(comms.view().caption).toBe(pages[1]);
    comms.update(2.3);
    expect(comms.mood()).toBe('ANNOYED');
    comms.update(0.2);
    expect(comms.mood()).toBe('IDLE');
  });

  it('clicking the same unit again does not chop up the line; another unit answers for itself', () => {
    const { comms, sim, u, other } = scene({ 'line-ready-1': 3, 'line-ready-2': 3 });
    comms.open(sim, [u], u.id);
    const first = comms.spoken;
    comms.update(0.5);
    comms.open(sim, [u], u.id);
    expect(comms.spoken).toBe(first);
    expect(comms.cues).toEqual(['select', 'select']);
    comms.open(sim, [other], other.id);
    expect(comms.spoken).toEqual({ id: 'line-ready-2' });
  });

  it('an attack cuts in on a greeting and is not cut by one; a move order without a recording falls silent', () => {
    const { comms, sim, u } = scene({ 'line-ready-1': 3, 'line-attack-1': 3 });
    comms.open(sim, [u], u.id);
    comms.order('ATTACK', 'attack');
    const shout = comms.spoken;
    expect(shout).toEqual({ id: 'line-attack-1' });
    comms.open(sim, [u], u.id);
    comms.order('ATTACK', 'attack');
    expect(comms.spoken).toBe(shout);
    expect(comms.view().line).toBe(paged(attack[0]).line);
    comms.order('MOVE', 'move');
    expect(comms.spoken).toBeNull();
    expect(comms.view().line).toBe(paged(move[0]).line);
  });

  it('a launch goes over everything, and nothing talks over it until it has ended', () => {
    const { comms, sim, u, other } = scene({ 'line-annoyed-3': 5, 'line-ready-1': 3, 'line-attack-1': 3, launch: 4 });
    for (let i = 0; i < 4; i++) { comms.update(0.3); comms.open(sim, [u], u.id); }
    expect(comms.spoken).toEqual({ id: 'line-annoyed-3' });
    comms.observe(sim, [u], [{ e: 'ultimate', owner: 0, faction: 'analyticals', x: 0, y: 0 } satisfies SimEvent]);
    const launch = comms.spoken;
    expect(launch).toEqual({ id: 'launch' });
    comms.order('ATTACK', 'attack');
    comms.open(sim, [other], other.id);
    comms.update(3.9);
    expect(comms.spoken).toBe(launch);
    comms.update(0.2);
    expect(comms.spoken).toBeNull();
  });

  it('whoever leaves the panel falls silent', () => {
    const { comms, sim, u } = scene({ 'line-ready-1': 3 });
    comms.open(sim, [u], u.id);
    comms.sync(sim, []);
    expect(comms.spoken).toBeNull();
  });
});

describe('playing them', () => {
  /** A browser with sound that notes what starts and what is told to stop. */
  function browser(broken: string[] = []) {
    const asked: string[] = [], started: string[] = [], stopped: string[] = [], ramps: [number, number][] = [];
    const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime(v: number, t: number) { ramps.push([v, t]); }, setTargetAtTime() {} });
    const ended: (() => void)[] = [];
    const node = () => ({ type: '', gain: param(), Q: param(), frequency: param(), pan: param(), connect: (o: unknown) => o, start() {}, stop() {} });
    class Ctx {
      state = 'running'; sampleRate = 10; currentTime = 0; destination = {};
      createGain = node; createDynamicsCompressor = node; createStereoPanner = node; createBiquadFilter = node; createOscillator = node;
      createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
      createBufferSource() { const s = { ...node(), buffer: { url: '' }, onended: () => {}, start: () => { if (s.buffer.url) { started.push(s.buffer.url); ended.push(() => s.onended()); } }, stop: () => { if (s.buffer.url) stopped.push(s.buffer.url); } }; return s; }
      decodeAudioData = async (url: unknown) => { if (broken.includes(url as string)) throw new Error('Unable to decode audio data'); return { url, duration: 3 }; };
    }
    vi.stubGlobal('AudioContext', Ctx);
    vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return { ok: true, arrayBuffer: async () => url }; });
    return { asked, started, stopped, ramps, ended };
  }
  const KEYS = ['agents/launch', 'agents/line-ready-3', 'analyticals/launch'];
  const make = () => new GameAudio(new Clips(new Map()), new Voices(new Map(KEYS.map((k) => [k, k]))));
  const settle = () => new Promise((done) => setTimeout(done, 5));
  afterEach(() => { vi.unstubAllGlobals(); });

  it('loads the own faction only, once, and not before there is sound', async () => {
    const b = browser(), audio = make(), book = audio.voiceBook('agents');
    audio.cast('agents');
    expect(b.asked).toEqual([]);
    audio.unlock(); audio.cast('agents'); audio.cast('agents');
    expect(book.seconds('launch')).toBe(0);
    await settle();
    expect(b.asked.sort()).toEqual(['agents/launch', 'agents/line-ready-3']);
    expect([book.has('launch'), book.seconds('launch'), book.has('line-ready-1'), book.seconds('line-ready-1')]).toEqual([true, 3, false, 0]);
  });

  it('one voice at a time: the next one stops the last, the same one is not started twice', async () => {
    const b = browser(), audio = make(), a = { id: 'line-ready-3' };
    audio.unlock(); audio.cast('agents');
    await settle();
    audio.speak(a, 'agents'); audio.speak(a, 'agents');
    expect([b.started, b.stopped]).toEqual([['agents/line-ready-3'], []]);
    audio.speak({ id: 'launch' }, 'agents');
    expect([b.started, b.stopped]).toEqual([['agents/line-ready-3', 'agents/launch'], ['agents/line-ready-3']]);
    audio.speak(null, 'agents');
    expect(b.stopped).toEqual(['agents/line-ready-3', 'agents/launch']);
  });

  it('the battlefield makes room for a voice: 4 to 5 dB within 80 ms, and back within 300 ms after the last word', async () => {
    const b = browser(), audio = make();
    audio.unlock(); audio.cast('agents');
    await settle();
    b.ramps.length = 0;
    audio.speak({ id: 'line-ready-3' }, 'agents');
    const [down, inTime] = b.ramps.at(-1)!, dB = 20 * Math.log10(down);
    expect(dB).toBeGreaterThanOrEqual(-5);
    expect(dB).toBeLessThanOrEqual(-4);
    expect(inTime).toBeGreaterThanOrEqual(0.05);
    expect(inTime).toBeLessThanOrEqual(0.08);
    b.ended.at(-1)!();
    expect(b.ramps.at(-1)![0]).toBe(1);
    expect(b.ramps.at(-1)![1]).toBeGreaterThanOrEqual(0.2);
    expect(b.ramps.at(-1)![1]).toBeLessThanOrEqual(0.3);
    // A line that is cut short by the next one: its end, which comes later, must not bring the noise back over the new voice.
    audio.speak({ id: 'line-ready-3' }, 'agents'); audio.speak({ id: 'launch' }, 'agents');
    b.ended.at(-2)!();
    expect(b.ramps.at(-1)![0]).toBe(down);
  });

  it('switched off it stops at once, has no length and stays off; a build without recordings has no switch', async () => {
    const b = browser(), audio = make();
    audio.unlock(); audio.cast('agents');
    await settle();
    audio.speak({ id: 'launch' }, 'agents');
    audio.setVoice(false);
    expect([audio.voiceOn, b.stopped, audio.voiceBook('agents').seconds('launch')]).toEqual([false, ['agents/launch'], 0]);
    audio.speak({ id: 'launch' }, 'agents');
    expect(b.started).toHaveLength(1);
    expect(new GameAudio(new Clips(new Map()), new Voices(new Map())).voiceOn).toBeNull();
  });

  it('a broken file is a line without a recording', async () => {
    browser(['agents/launch']);
    const audio = make();
    audio.unlock(); audio.cast('agents');
    await settle();
    expect([audio.voiceBook('agents').seconds('launch'), audio.voiceBook('agents').seconds('line-ready-3')]).toEqual([0, 3]);
  });
});
