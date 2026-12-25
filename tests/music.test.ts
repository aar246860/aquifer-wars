import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUCK_GAIN, GameAudio } from '../src/audio/audio';
import { Clips } from '../src/audio/clips';
import { MUSIC_BUDGET, Music, SCORE, TRACK_IDS, trackUrls, type TrackId } from '../src/audio/music';
import { Voices } from '../src/audio/voices';

interface Played { url: string; at: number; end: number; loop: boolean; ramps: [number, number][] }
const LENGTH = 77;

/** An audio clock that the test moves, and a list of what was played on it. */
function browser(broken: string[] = []) {
  const asked: string[] = [], played: Played[] = [], targets: number[] = [], clock = { t: 0 };
  const param = (log: [number, number][] = []) => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime(v: number, at: number) { log.push([v, at]); }, setTargetAtTime(v: number) { targets.push(v); } });
  const node = () => { const ramps: [number, number][] = []; return { type: '', ramps, gain: param(ramps), Q: param(), frequency: param(), pan: param(), connect: (o: unknown) => o, start() {}, stop() {} }; };
  class Ctx {
    state = 'running'; sampleRate = 10; destination = {};
    get currentTime() { return clock.t; }
    createGain = node; createDynamicsCompressor = node; createStereoPanner = node; createBiquadFilter = node; createOscillator = node;
    createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
    createBufferSource() {
      const p: Played = { url: '', at: 0, end: Infinity, loop: false, ramps: [] };
      const s = { ...node(), buffer: { url: '', duration: 0 }, loop: false,
        connect: (o: { ramps?: [number, number][] }) => { p.ramps = o.ramps ?? []; return o; },
        start: (at: number) => { p.url = s.buffer.url; p.at = at; if (p.url) played.push(p); },
        stop: (at: number) => { p.end = at; p.loop = s.loop; } };
      return s;
    }
    decodeAudioData = async (url: unknown) => { if (broken.includes(url as string)) throw new Error('Unable to decode audio data'); return { url, duration: LENGTH }; };
  }
  vi.stubGlobal('AudioContext', Ctx);
  vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return { ok: true, arrayBuffer: async () => url }; });
  const audio = new GameAudio(new Clips(new Map()), new Voices(new Map([['agents/launch', 'voice']])), new Music(new Map(TRACK_IDS.map((id) => [id, id]))));
  /** Lets the game call in ten times a second for so long. */
  const pass = async (seconds: number, track: TrackId | null, audible = true): Promise<void> => {
    for (let i = 0; i < seconds * 10; i++) { audio.music(track, audible); clock.t += 0.1; if (i < 3) await new Promise((done) => setTimeout(done, 1)); }
  };
  return { audio, asked, played, targets, clock, pass };
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the soundtrack', () => {
  it('a battle track waits for the opening sound, runs twice, rests for 40 seconds and comes back', async () => {
    const b = browser();
    b.audio.unlock();
    await b.pass(LENGTH * 2 + SCORE.entry + SCORE.rest + 5, 'agents');
    expect(b.asked).toEqual(['agents']);
    expect(b.played).toHaveLength(2);
    const [first, second] = b.played;
    expect(first).toMatchObject({ url: 'agents', loop: true });
    expect(first.at).toBeCloseTo(SCORE.entry, 0);
    expect(first.end - first.at).toBeCloseTo(LENGTH * 2, 6);
    // It fades in, and is silent by the time it stops.
    expect(first.ramps).toEqual([[1, first.at + SCORE.fadeIn], [0, first.end]]);
    expect(second.at - first.end).toBeCloseTo(SCORE.rest, 0);
    expect(SCORE.rest).toBe(40);
  });

  it('the theme is played once; the match takes over, and the end of the match is quiet', async () => {
    const b = browser();
    b.audio.unlock();
    await b.pass(300, 'theme');
    expect(b.played.map((p) => [p.url, p.loop])).toEqual([['theme', false]]);
    await b.pass(10, 'numerics');
    expect(b.played.map((p) => p.url)).toEqual(['theme', 'numerics']);
    expect(b.played[0].end).toBeCloseTo(300 + SCORE.leave, 0);
    const over = b.clock.t;
    await b.pass(300, null);
    expect(b.played).toHaveLength(2);
    expect(b.played[1].end).toBeCloseTo(over + SCORE.leave, 0);
  });

  it('is silent during a pause and goes on afterwards instead of starting again', async () => {
    const b = browser();
    b.audio.unlock();
    await b.pass(10, 'agents');
    await b.pass(5, 'agents', false);
    expect(b.targets.at(-1)).toBe(0);
    await b.pass(5, 'agents');
    expect(b.targets.at(-1)).toBeGreaterThan(0);
    expect(b.played).toHaveLength(1);
  });

  it('steps back behind a voice, and further behind the base alarm', async () => {
    const b = browser();
    b.audio.unlock(); b.audio.cast('agents');
    await b.pass(10, 'agents');
    const full = b.targets.at(-1)!;
    b.audio.speak({ id: 'launch' }, 'agents');
    await b.pass(1, 'agents');
    expect(b.targets.at(-1)! / full).toBeCloseTo(0.5, 6);
    vi.spyOn(performance, 'now').mockReturnValue(1e6);
    b.audio.baseAlarm();
    b.audio.music('agents', true);
    expect(b.targets.at(-1)! / full).toBeCloseTo(DUCK_GAIN, 6);
    b.audio.speak(null, 'agents');
    await b.pass(3, 'agents');
    expect(b.targets.at(-1)).toBe(full);
  });

  it('switched off it leaves and loads nothing; switched on again it starts at once', async () => {
    const b = browser();
    b.audio.unlock();
    b.audio.setMusic(false);
    await b.pass(10, 'agents');
    expect([b.asked, b.played, b.audio.musicOn]).toEqual([[], [], false]);
    b.audio.setMusic(true);
    const back = b.clock.t;
    await b.pass(2, 'agents');
    expect(b.played[0].at - back).toBeLessThan(1);
  });

  it('without files there is no switch, and a broken file is silence', async () => {
    const b = browser(['agents']);
    b.audio.unlock();
    await b.pass(20, 'agents');
    expect([b.asked, b.played]).toEqual([['agents'], []]);
    expect(new GameAudio(new Clips(new Map()), new Voices(new Map()), new Music(new Map())).musicOn).toBeNull();
  });

  it('the folder holds the five known tracks, registered and within the budget', () => {
    expect(readdirSync('assets/music').sort()).toEqual([...TRACK_IDS.map((id) => `${id}.mp3`), 'SOURCES.md'].sort());
    expect(existsSync('assets/music/SOURCES.md')).toBe(true);
    const register = readFileSync('assets/music/SOURCES.md', 'utf8');
    for (const id of TRACK_IDS) expect(register).toContain(`\`${id}.mp3\``);
    expect(TRACK_IDS.reduce((sum, id) => sum + statSync(`assets/music/${id}.mp3`).size, 0)).toBeLessThanOrEqual(MUSIC_BUDGET);
    expect([...trackUrls({ '../../assets/music/theme.mp3': 'a', '../../assets/music/other.mp3': 'b' })]).toEqual([['theme', 'a']]);
  });
});
