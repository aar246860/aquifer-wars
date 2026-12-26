import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUCK_GAIN, GameAudio } from '../src/audio/audio';
import { CLIP_BUDGET, CLIP_IDS, Clips, clipUrls, seamless, type ClipId } from '../src/audio/clips';

interface Source { kind: 'tone' | 'clip'; buffer: unknown; loop: boolean; into: unknown }
interface Gain { value: number; into: unknown; log: [string, number][] }

/** A browser with sound, as far as the game asks for it. */
function browser(files: Record<string, 'good' | 'broken' | 'absent'>) {
  const sources: Source[] = [], gains: Gain[] = [], asked: string[] = [];
  const param = (g?: Gain) => ({
    get value() { return g?.value ?? 0; }, set value(v: number) { if (g) g.value = v; },
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {},
    linearRampToValueAtTime(v: number) { g?.log.push(['ramp', v]); }, setTargetAtTime(v: number) { g?.log.push(['target', v]); },
  });
  const buffer = (length: number, data = new Float32Array(length)) => ({ length, sampleRate: 10, numberOfChannels: 1, getChannelData: () => data });
  const plain = () => ({ type: '', Q: param(), frequency: param(), pan: param(), connect: (o: unknown) => o });
  class Ctx {
    state = 'running'; sampleRate = 10; currentTime = 0; destination = {};
    createGain() { const g: Gain = { value: 1, into: null, log: [] }; gains.push(g); const n = { gain: param(g), g, connect: (o: unknown) => { g.into = (o as { g?: Gain }).g ?? o; return o; } }; return n; }
    createDynamicsCompressor = plain; createStereoPanner = plain; createBiquadFilter = plain;
    createBuffer = (_: number, n: number) => buffer(n);
    private source(kind: Source['kind']) { const s: Source = { kind, buffer: null, loop: false, into: null }; return Object.assign({ set buffer(b: unknown) { s.buffer = b; }, set loop(l: boolean) { s.loop = l; } }, plain(), { connect: (o: unknown) => { s.into = (o as { g?: Gain }).g ?? o; return o; }, start: () => { sources.push(s); }, stop() {} }); }
    createOscillator() { return this.source('tone'); }
    createBufferSource() { return this.source('clip'); }
    decodeAudioData = async (a: ArrayBuffer) => { if (a.byteLength === 0) throw new Error('Unable to decode audio data'); return buffer(100); };
  }
  vi.stubGlobal('AudioContext', Ctx);
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    if (files[url] === 'absent') throw new TypeError('Failed to fetch');
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(files[url] === 'good' ? 8 : 0) };
  });
  return { sources, gains, asked };
}
const clips = (...ids: ClipId[]) => new Clips(new Map(ids.map((id) => [id, id])));
const settle = () => new Promise((done) => setTimeout(done, 5));
afterEach(() => { vi.unstubAllGlobals(); });

describe('recorded clips', () => {
  it('without files nothing is asked for, and the end of a match is synthesised', async () => {
    const b = browser({}), audio = new GameAudio(new Clips(new Map()));
    audio.unlock(); audio.opening(); audio.ambience(true);
    await settle();
    expect(b.asked).toEqual([]);
    expect(b.sources).toEqual([]);
    audio.result(true);
    expect(b.sources.map((s) => s.kind)).toEqual(['tone', 'tone', 'tone', 'tone']);
  });

  it.each(['absent', 'broken'] as const)('%s files leave the game as it is without them', async (how) => {
    const b = browser({ ambience: how, opening: how, victory: how, defeat: how }), audio = new GameAudio(clips(...CLIP_IDS));
    audio.unlock(); audio.opening(); audio.ambience(true);
    await settle();
    expect(b.asked.sort()).toEqual([...CLIP_IDS].sort());
    expect(b.sources).toEqual([]);
    audio.result(false);
    expect(b.sources.map((s) => s.kind)).toEqual(['tone', 'tone', 'tone', 'tone']);
  });

  it('plays the opening once although it was asked for before it was decoded, and the end instead of the synthesis', async () => {
    const b = browser({ opening: 'good', victory: 'good' }), audio = new GameAudio(clips('opening', 'victory'));
    audio.unlock(); audio.opening();
    expect(b.sources).toEqual([]);
    await settle();
    expect(b.sources.map((s) => s.kind)).toEqual(['clip']);
    audio.result(true);
    expect(b.sources.map((s) => s.kind)).toEqual(['clip', 'clip']);
  });

  it('loops one ambience on the battlefield bus: silent while paused, muted by the master, ducked by the alarm', async () => {
    const b = browser({ ambience: 'good' }), audio = new GameAudio(clips('ambience')), [master, battle] = b.gains.length ? b.gains : (audio.unlock(), b.gains);
    audio.ambience(true);
    await settle();
    audio.ambience(false); audio.ambience(true); audio.ambience(false);
    expect(b.sources).toHaveLength(1);
    expect(b.sources[0].loop).toBe(true);
    const own = b.sources[0].into as Gain;
    expect(own.into).toBe(battle);
    // Between the two stands what makes room for voices.
    expect((battle.into as Gain).into).toBe(master);
    expect(own.log.map(([, v]) => v > 0)).toEqual([true, false, true, false]);
    audio.setMuted(true);
    expect(master.log.at(-1)).toEqual(['ramp', 0]);
    vi.spyOn(performance, 'now').mockReturnValue(1e6);
    audio.baseAlarm();
    expect(battle.log).toContainEqual(['ramp', DUCK_GAIN]);
    vi.restoreAllMocks();
  });

  it('blends the end of a loop into its beginning', () => {
    const data = Float32Array.from({ length: 100 }, (_, i) => i), made = { data: new Float32Array(0) };
    const ctx = { createBuffer: (_: number, n: number) => { made.data = new Float32Array(n); return { getChannelData: () => made.data }; } };
    seamless(ctx as unknown as BaseAudioContext, { length: 100, sampleRate: 10, numberOfChannels: 1, getChannelData: () => data } as unknown as AudioBuffer);
    expect(made.data).toHaveLength(80);
    expect(made.data[0]).toBe(80); // goes on where the last sample, 79, stops
    expect(made.data[20]).toBe(20);
    expect(made.data[79]).toBe(79);
  });

  it('knows its files by name only', () => {
    expect([...clipUrls({ '../../assets/audio/victory.mp3': 'a', '../../assets/audio/other.mp3': 'b' })]).toEqual([['victory', 'a']]);
  });

  it('the folder holds known, registered MP3 files within the budget', () => {
    const dir = 'assets/audio', files = readdirSync(dir).filter((f) => f !== 'SOURCES.md');
    expect(existsSync(`${dir}/SOURCES.md`)).toBe(true);
    const registered = readFileSync(`${dir}/SOURCES.md`, 'utf8').split('## 登記')[1];
    for (const f of files) {
      expect(CLIP_IDS.map((id) => `${id}.mp3`)).toContain(f);
      expect(registered).toContain(`\`${f}\``);
    }
    expect(files.reduce((sum, f) => sum + statSync(`${dir}/${f}`).size, 0)).toBeLessThanOrEqual(CLIP_BUDGET);
  });
});
