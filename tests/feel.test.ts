import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameAudio, TAP } from '../src/audio/audio';
import { Clips } from '../src/audio/clips';
import { Music } from '../src/audio/music';
import { Voices } from '../src/audio/voices';
import { Feel, PING, PULSE, RIM, STRIKE, pulseSize, strikeLight } from '../src/render/feel';

const FRAME = 1 / 60;

describe('what the picture answers to the hand', () => {
  it('keeps to the lengths that were asked for', () => {
    expect([PULSE, STRIKE, PING]).toEqual([0.1, 0.25, 0.3]);
    expect(RIM).toBeGreaterThanOrEqual(0.1);
    expect(RIM).toBeLessThanOrEqual(0.12);
  });

  it('the ring goes out, comes back a little too far and locks', () => {
    const sizes = Array.from({ length: 101 }, (_, i) => pulseSize((i / 100) * PULSE));
    expect(Math.max(...sizes)).toBeCloseTo(1.26, 2);
    expect(Math.min(...sizes)).toBeCloseTo(0.94, 2);
    expect(sizes.indexOf(Math.max(...sizes))).toBeLessThan(sizes.indexOf(Math.min(...sizes)));
    expect([pulseSize(0), pulseSize(PULSE), pulseSize(9)]).toEqual([1, 1, 1]);
    for (let i = 1; i <= 100; i++) expect(Math.abs(sizes[i] - sizes[i - 1])).toBeLessThan(0.02);
  });

  it('a target flashes twice', () => {
    const lit = Array.from({ length: 250 }, (_, ms) => strikeLight(ms / 1000) > 0.05);
    expect(lit.filter((on, i) => on && !lit[i - 1])).toHaveLength(2);
    expect(strikeLight(STRIKE)).toBe(0);
  });

  it('is there in the first picture after the click, even one that comes late, and is gone in time', () => {
    const f = new Feel();
    f.pick(7); f.strike(8);
    // A frame of 100 ms: without care all of the pulse would have been over before anybody saw it.
    f.update(0.1);
    expect(f.pulse(7)).toEqual({ size: 1, white: true });
    expect([f.rim(7), f.struck(8)]).toEqual([1, 1]);
    let frames = 1;
    while (f.pulse(7)) { f.update(FRAME); frames++; }
    expect(frames * FRAME).toBeGreaterThan(0.09);
    expect(frames * FRAME).toBeLessThan(0.14);
    for (let i = 0; i < 12; i++) f.update(FRAME);
    expect([f.rim(7), f.struck(8), f.pulse(7)]).toEqual([0, null, null]);
  });

  it('nothing changes its size and nothing blinks for whoever asks for less motion', () => {
    const f = new Feel();
    f.calm = true;
    f.pick(1); f.strike(2);
    for (let i = 0; i < 6; i++) { f.update(FRAME); expect([f.pulse(1)?.size ?? 1, f.struck(2)]).toEqual([1, 1]); }
  });
});

describe('the click under every selection and order', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('is 20 to 40 ms long', () => {
    for (const parts of Object.values(TAP)) {
      const end = Math.max(...parts.map((p) => (p.delay ?? 0) + p.dur));
      expect(end).toBeGreaterThanOrEqual(0.02);
      expect(end).toBeLessThanOrEqual(0.04);
    }
  });
  it('sounds every time, however fast one clicks, on the way that the mute switch closes', () => {
    let started = 0;
    const gains: { gain: { value: number; setTargetAtTime(v: number): void } }[] = [];
    const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v: number) { this.value = v; }, cancelScheduledValues() {}, linearRampToValueAtTime(v: number) { this.value = v; } });
    const node = () => ({ gain: param(), frequency: param(), Q: param(), pan: param(), into: null as unknown, connect(o: unknown) { this.into = o; return o; }, start() { started++; }, stop() {} });
    vi.stubGlobal('AudioContext', class {
      state = 'running'; sampleRate = 10; currentTime = 0; destination = node();
      createGain() { const n = node(); gains.push(n); return n; }
      createDynamicsCompressor = node; createStereoPanner = node; createBiquadFilter = node; createOscillator = node; createBufferSource = node;
      createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
    });
    const audio = new GameAudio(new Clips(new Map()), new Voices(new Map()), new Music(new Map()));
    audio.unlock();
    for (let i = 0; i < 5; i++) { audio.tap('pick'); audio.tap('order'); }
    expect(started).toBe(5 * (TAP.pick.length + TAP.order.length));
    audio.setMuted(true);
    expect(gains[0].gain.value).toBe(0);
  });
});
