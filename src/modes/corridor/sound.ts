import { ROSTER } from './sim/roster';
import { HEROES } from './sim/field';
import { NEWS } from './sim/units';
import type { World } from './sim/world';

/**
 * Sounds of the corridor. Every effect is computed once while the match loads and lies ready as a finished piece, so that nothing has
 * to be put together when a great blow lands. The four factions sound like what they are made of: brass and glass, steel and
 * steam, clicks of a relay, breaking crystal.
 *
 * Every skill has three parts: a breath drawn in for as long as it is prepared, the launch with a sharp top and a deep fall under
 * the sound of its faction, and a short answer when it has reached somebody. A great skill pushes the music and everything far away
 * behind a low-pass for a moment.
 */
const TUNES = import.meta.glob<string>('../../../assets/music/*.mp3', { query: '?url', import: 'default' });

/** One layer: an oscillator that glides, or noise through a filter that glides. Start, length, loudness; `hard` shapes the end. */
interface Layer { at?: number; dur: number; gain: number; wave?: OscillatorType; from: number; to: number; q?: number; pass?: BiquadFilterType; rise?: number }
const tone = (wave: OscillatorType, from: number, to: number, dur: number, gain: number, at = 0, rise = 0.002): Layer => ({ wave, from, to, dur, gain, at, rise });
const hiss = (pass: BiquadFilterType, from: number, to: number, dur: number, gain: number, q = 0.8, at = 0, rise = 0.002): Layer => ({ pass, from, to, dur, gain, q, at, rise });

const F = ['analyticals', 'numerics', 'agents', 'stochastics'] as const;
const PIECES = {
  // ---- a blow lands
  hit_analyticals: [tone('triangle', 1480, 1180, 0.13, 0.3), tone('sine', 190, 80, 0.12, 0.7), hiss('highpass', 3200, 1800, 0.05, 0.35)],
  hit_numerics: [tone('square', 230, 90, 0.09, 0.3), tone('sine', 130, 46, 0.17, 0.95), hiss('bandpass', 1500, 500, 0.1, 0.6, 1.4)],
  hit_agents: [tone('sawtooth', 900, 160, 0.07, 0.24), tone('sine', 170, 70, 0.1, 0.65), hiss('bandpass', 4200, 1600, 0.05, 0.4, 2)],
  hit_stochastics: [tone('triangle', 2100, 1500, 0.09, 0.22), tone('triangle', 2790, 2100, 0.12, 0.14, 0.012), tone('sine', 160, 70, 0.11, 0.6), hiss('highpass', 5000, 3000, 0.07, 0.34)],
  // ---- a skill begins, and flies
  cast_analyticals: [tone('sine', 440, 880, 0.2, 0.28, 0, 0.03), tone('sine', 660, 1320, 0.22, 0.16, 0.03, 0.03)],
  cast_numerics: [hiss('lowpass', 300, 1400, 0.2, 0.5, 1, 0, 0.05), tone('sawtooth', 70, 130, 0.18, 0.24, 0, 0.03)],
  cast_agents: [tone('square', 620, 930, 0.05, 0.13), tone('square', 930, 1240, 0.05, 0.13, 0.055), tone('square', 1240, 1860, 0.06, 0.11, 0.11)],
  cast_stochastics: [tone('triangle', 300, 520, 0.24, 0.24, 0, 0.05), hiss('bandpass', 900, 2600, 0.24, 0.24, 3, 0, 0.08)],
  shoot_analyticals: [tone('triangle', 1500, 640, 0.12, 0.26), hiss('highpass', 2600, 1500, 0.06, 0.22)],
  shoot_numerics: [tone('sine', 210, 60, 0.13, 0.75), hiss('lowpass', 2400, 400, 0.13, 0.6)],
  shoot_agents: [tone('sawtooth', 1600, 300, 0.09, 0.2), hiss('bandpass', 3600, 1800, 0.05, 0.24, 2)],
  shoot_stochastics: [tone('triangle', 1900, 900, 0.13, 0.2), tone('triangle', 2500, 1300, 0.1, 0.12, 0.02)],
  // ---- something goes off on the ground
  burst_analyticals: [tone('sine', 150, 48, 0.36, 0.95), hiss('lowpass', 1800, 260, 0.42, 0.5, 0.7), tone('triangle', 880, 1100, 0.3, 0.14, 0.02)],
  burst_numerics: [tone('sine', 120, 34, 0.42, 1.1), hiss('lowpass', 2600, 160, 0.45, 0.85, 0.6), tone('square', 90, 40, 0.16, 0.3)],
  burst_agents: [tone('sine', 170, 55, 0.24, 0.85), tone('sawtooth', 1300, 90, 0.22, 0.22), hiss('bandpass', 2600, 700, 0.2, 0.4, 1.6)],
  burst_stochastics: [tone('sine', 140, 50, 0.3, 0.8), hiss('highpass', 1800, 4200, 0.3, 0.4), tone('triangle', 1760, 1240, 0.26, 0.16, 0.03), tone('triangle', 2350, 1650, 0.24, 0.12, 0.07)],
  // ---- the three parts of a skill: drawn in, let go, arrived
  breath_analyticals: [hiss('bandpass', 700, 3400, 0.3, 0.3, 2.4, 0, 0.23), tone('sine', 330, 990, 0.3, 0.13, 0, 0.22)],
  breath_numerics: [hiss('lowpass', 220, 1900, 0.3, 0.5, 1.2, 0, 0.23), tone('sawtooth', 48, 104, 0.3, 0.16, 0, 0.22)],
  breath_agents: [hiss('bandpass', 1500, 6200, 0.3, 0.26, 4, 0, 0.23), tone('square', 240, 1450, 0.3, 0.05, 0, 0.22)],
  breath_stochastics: [hiss('bandpass', 500, 2700, 0.3, 0.32, 5, 0, 0.23), tone('triangle', 260, 610, 0.3, 0.13, 0.02, 0.2)],
  snap: [hiss('highpass', 5200, 2600, 0.035, 0.62), tone('triangle', 3100, 900, 0.03, 0.26)],
  dive: [tone('sine', 190, 38, 0.2, 0.95, 0, 0.003)],
  plunge: [tone('sine', 150, 24, 0.55, 1.15, 0, 0.004), hiss('lowpass', 700, 70, 0.4, 0.4, 0.7)],
  sure: [tone('triangle', 2350, 2350, 0.035, 0.24), tone('triangle', 3520, 3300, 0.06, 0.16, 0.022), tone('sine', 230, 96, 0.07, 0.5)],
  // ---- the great ones
  ult_analyticals: [tone('sine', 220, 880, 0.7, 0.3, 0, 0.3), tone('sine', 330, 1320, 0.7, 0.2, 0.05, 0.3), tone('sine', 110, 36, 0.8, 0.85, 0.55), hiss('lowpass', 900, 150, 0.8, 0.5, 0.7, 0.55)],
  ult_numerics: [tone('sawtooth', 55, 160, 0.6, 0.35, 0, 0.35), hiss('lowpass', 200, 3000, 0.6, 0.5, 0.8, 0, 0.45), tone('sine', 110, 28, 0.9, 1.1, 0.5), hiss('lowpass', 3000, 120, 0.9, 0.75, 0.6, 0.5)],
  ult_agents: [tone('square', 310, 1240, 0.45, 0.14, 0, 0.1), tone('sawtooth', 155, 620, 0.45, 0.16, 0, 0.1), tone('sine', 140, 40, 0.5, 0.95, 0.4), hiss('bandpass', 5000, 600, 0.5, 0.45, 1.5, 0.4)],
  ult_stochastics: [tone('triangle', 880, 440, 0.8, 0.2, 0, 0.3), tone('triangle', 1174, 587, 0.8, 0.15, 0.06, 0.3), hiss('bandpass', 400, 3400, 0.8, 0.4, 2.5, 0, 0.4), tone('sine', 120, 38, 0.8, 0.9, 0.5)],
  // ---- the lane
  small: [hiss('bandpass', 1900, 900, 0.045, 0.4, 1.2), tone('sine', 200, 110, 0.05, 0.3)],
  fall: [hiss('lowpass', 1500, 200, 0.2, 0.45), tone('triangle', 300, 90, 0.16, 0.24)],
  tower: [tone('sine', 420, 90, 0.2, 0.6), hiss('bandpass', 1200, 400, 0.16, 0.5, 1)],
  lock: [tone('square', 988, 988, 0.07, 0.2), tone('square', 740, 740, 0.12, 0.22, 0.09)],
  ruin: [tone('sine', 90, 24, 1.5, 1.1), hiss('lowpass', 1800, 80, 1.6, 0.9, 0.5), hiss('bandpass', 700, 300, 0.8, 0.4, 0.8, 0.18)],
  spring: [tone('sine', 392, 784, 0.4, 0.22, 0, 0.08), tone('sine', 587, 1174, 0.45, 0.16, 0.1, 0.08), hiss('bandpass', 700, 1900, 0.5, 0.16, 2, 0, 0.2)],
  drink: [tone('sine', 523, 1046, 0.22, 0.3, 0, 0.01), tone('sine', 784, 1568, 0.3, 0.24, 0.08, 0.01), hiss('bandpass', 900, 2600, 0.35, 0.25, 2.2, 0, 0.05)],
  crack: [hiss('lowpass', 500, 120, 0.9, 0.7, 0.9, 0, 0.1), tone('sine', 64, 40, 0.9, 0.7, 0, 0.1), hiss('highpass', 2500, 3500, 0.05, 0.3, 1, 0.25), hiss('highpass', 2500, 3500, 0.05, 0.26, 1, 0.47)],
  sink: [tone('sine', 86, 26, 0.9, 1), hiss('lowpass', 1100, 90, 0.8, 0.8)],
  shield: [tone('sine', 740, 1110, 0.2, 0.26, 0, 0.01), tone('triangle', 1480, 1480, 0.26, 0.1, 0.03)],
  block: [tone('triangle', 1900, 1400, 0.1, 0.24), hiss('highpass', 3000, 4000, 0.05, 0.25)],
  leap: [hiss('bandpass', 700, 2600, 0.17, 0.5, 1, 0, 0.04)],
  // ---- for the player
  kill: [tone('triangle', 587, 587, 0.12, 0.3), tone('triangle', 880, 880, 0.26, 0.32, 0.09), tone('sine', 110, 50, 0.3, 0.7)],
  death: [tone('sawtooth', 220, 55, 0.7, 0.24), tone('sine', 110, 36, 0.8, 0.7), hiss('lowpass', 900, 100, 0.6, 0.4)],
  level: [tone('triangle', 659, 659, 0.1, 0.2), tone('triangle', 988, 988, 0.2, 0.22, 0.08)],
  card: [tone('sine', 1046, 1046, 0.09, 0.24), tone('sine', 1568, 1568, 0.2, 0.2, 0.07)],
  back: [tone('sine', 262, 523, 0.4, 0.26, 0, 0.1)],
  ready: [tone('sine', 1318, 1318, 0.1, 0.16), tone('sine', 1760, 1760, 0.16, 0.14, 0.06)],
  no: [tone('triangle', 260, 200, 0.09, 0.26)],
  tap: [tone('triangle', 1750, 1320, 0.028, 0.3)],
} satisfies Record<string, readonly Layer[]>;
export type Piece = keyof typeof PIECES;
/** Seconds before the same piece may sound again. */
const REST: Partial<Record<Piece, number>> = { small: 0.07, fall: 0.09, lock: 0.5, tower: 0.09, ready: 0.2, no: 0.3, crack: 1, sure: 0.06, dive: 0.05 };
/** Seconds that a breath lasts as it lies ready; it is played faster or slower to fit. */
const BREATH = 0.3;
/** Pitch of the skills of a hero, slot by slot: the last is the deepest. */
const PITCH = [1.08, 0.93, 1.2, 0.78] as const;

async function press(layers: readonly Layer[], rate: number): Promise<AudioBuffer> {
  const long = Math.max(...layers.map((l) => (l.at ?? 0) + l.dur)) + 0.03, ctx = new OfflineAudioContext(1, Math.ceil(long * rate), rate);
  for (const l of layers) {
    const t = l.at ?? 0, g = ctx.createGain(), rise = Math.min(l.rise ?? 0.002, l.dur * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(l.gain, t + rise); g.gain.exponentialRampToValueAtTime(0.0005, t + l.dur); g.connect(ctx.destination);
    if (l.wave) { const o = ctx.createOscillator(); o.type = l.wave; o.frequency.setValueAtTime(l.from, t); o.frequency.exponentialRampToValueAtTime(l.to, t + l.dur); o.connect(g); o.start(t); o.stop(t + l.dur + 0.02); } else {
      const b = ctx.createBuffer(1, Math.ceil(l.dur * rate) + 1, rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = b; f.type = l.pass!; f.Q.value = l.q ?? 0.8; f.frequency.setValueAtTime(l.from, t); f.frequency.exponentialRampToValueAtTime(l.to, t + l.dur); s.connect(f).connect(g); s.start(t);
    }
  }
  return ctx.startRendering();
}

/** Voices that nothing holds back, and those that give way to a great blow. */
const LANES = 14, FAR = 8;
/** The low-pass when nothing is held back, Hz. */
const OPEN = 20000;
export class Sound {
  private ctx: AudioContext | null = null;
  private main!: GainNode; private tune!: GainNode; private bed!: GainNode; private veil!: BiquadFilterNode;
  private readonly gains: GainNode[] = []; private readonly pans: StereoPannerNode[] = []; private lane = 0; private farLane = 0;
  private readonly pieces = new Map<Piece, AudioBuffer>(); private readonly last = new Map<Piece, number>();
  private song: HTMLAudioElement | null = null;
  volume = 0.7; music = true;
  /** Middle of the view. */
  x = 0; y = 0;

  /** Behind the curtain. Without sound on this machine every later call does nothing. */
  async ready(): Promise<void> {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' }), squeeze = ctx.createDynamicsCompressor();
      squeeze.threshold.value = -16; squeeze.ratio.value = 5; squeeze.attack.value = 0.003; squeeze.release.value = 0.14;
      this.main = ctx.createGain(); this.main.gain.value = this.volume * 0.62; this.main.connect(squeeze).connect(ctx.destination);
      this.tune = ctx.createGain(); this.tune.gain.value = 0;
      this.bed = ctx.createGain(); this.veil = ctx.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.Q.value = 0.5; this.veil.frequency.value = OPEN; this.tune.connect(this.veil); this.veil.connect(this.bed).connect(this.main);
      for (let i = 0; i < LANES + FAR; i++) { const g = ctx.createGain(), p = ctx.createStereoPanner(); p.connect(g).connect(i < LANES ? this.main : this.veil); this.gains.push(g); this.pans.push(p); }
      await Promise.all(Object.entries(PIECES).map(async ([id, layers]) => { this.pieces.set(id as Piece, await press(layers, ctx.sampleRate)); }));
      this.ctx = ctx; this.wake();
    } catch { this.ctx = null; }
  }
  /** Browsers start sound only after a key or a click. */
  wake(): void { if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => undefined); if (this.song?.paused && this.music) void this.song.play().catch(() => undefined); }
  setVolume(v: number): void { this.volume = v; if (this.ctx) this.main.gain.setTargetAtTime(v * 0.62, this.ctx.currentTime, 0.02); }
  setMusic(on: boolean): void { this.music = on; if (this.ctx) this.tune.gain.setTargetAtTime(on ? 0.3 : 0, this.ctx.currentTime, 0.2); if (on) this.wake(); }

  /** The match is over or left. */
  hush(): void { this.song?.pause(); this.song = null; }

  async playTune(id: string): Promise<void> {
    if (!this.ctx) return;
    const load = Object.entries(TUNES).find(([p]) => p.endsWith(`/${id}.mp3`))?.[1]; if (!load) return;
    this.song?.pause(); const a = new Audio(await load()); a.loop = true; this.song = a; this.ctx.createMediaElementSource(a).connect(this.tune); this.setMusic(this.music);
  }

  /** Music and distant sounds dive under water for a moment and come back to exactly where they were. A second dive takes over from the first. */
  private duck(deep: number, hold: number): void {
    const { ctx } = this; if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, f = this.veil.frequency, g = this.bed.gain;
    f.cancelScheduledValues(t); g.cancelScheduledValues(t); f.setValueAtTime(Math.max(200, f.value), t); g.setValueAtTime(g.value, t);
    f.exponentialRampToValueAtTime(420, t + 0.03); g.linearRampToValueAtTime(deep, t + 0.03); f.setValueAtTime(420, t + 0.03 + hold); g.setValueAtTime(deep, t + 0.03 + hold); f.exponentialRampToValueAtTime(OPEN, t + hold + 0.55); g.linearRampToValueAtTime(1, t + hold + 0.55);
  }

  play(id: Piece, gain = 1, pan = 0, rate = 1, far = false): void {
    const { ctx } = this, b = this.pieces.get(id); if (!ctx || !b || ctx.state !== 'running' || gain < 0.02) return;
    const now = ctx.currentTime; if (now - (this.last.get(id) ?? -9) < (REST[id] ?? 0.035)) return; this.last.set(id, now);
    let i = this.lane; if (far) { i = LANES + this.farLane; this.farLane = (this.farLane + 1) % FAR; } else this.lane = (i + 1) % LANES; this.gains[i].gain.setValueAtTime(gain, now); this.pans[i].pan.setValueAtTime(Math.max(-0.8, Math.min(0.8, pan)), now);
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (0.95 + Math.random() * 0.1); s.connect(this.pans[i]); s.start(now);
  }
  private at(id: Piece, x: number, y: number, gain: number, rate = 1, far = false): void { const d = Math.hypot(x - this.x, y - this.y), k = Math.max(0, 1 - d / 820); this.play(id, gain * k * k, (x - this.x) / 640, rate, far); }
  private kin(kind: 'breath' | 'hit' | 'cast' | 'shoot' | 'burst' | 'ult', who: number): Piece { return `${kind}_${F[F.indexOf(ROSTER[who].faction)]}`; }

  /** Every hero a little higher or lower than the next, every skill of a hero apart from the others. */
  private pitch(who: number, slot: number): number { return PITCH[slot] * (0.95 + ((who * 3) % 10) * 0.011); }

  /** A piece of news of the match. */
  hear(w: World, me: number, kind: number, x: number, y: number, a: number, b: number, c: number, d: number): void {
    const { units } = w;
    switch (kind) {
      case NEWS.hurt: if (b < HEROES) { const own = b === me || c === me; if (c >= 0 && c < HEROES) { this.at(this.kin('hit', units[c].who), x, y, (own ? 0.75 : 0.3) * Math.min(1.2, 0.5 + a / 130), 1.1 - Math.min(0.3, a / 600), !own); if (c === me && b !== me && a > 12) this.at('sure', x, y, d >= 0 ? 0.6 : 0.34, 1.12 - Math.min(0.3, a / 500)); } else if (own) this.at('small', x, y, 0.5); } else this.at('small', x, y, c === me ? 0.4 : 0.1, 1, c !== me); break;
      case NEWS.cast: { const own = a === me; const { who } = units[a], long = ROSTER[who].skills[b].wind; if (b === 3) this.at(this.kin('ult', who), x, y, 1); else this.at(this.kin('cast', who), x, y, own ? 0.42 : 0.24, this.pitch(who, b), !own);
        if (long > 0.06) this.at(this.kin('breath', who), x, y, own ? 0.8 : 0.36, Math.min(3, BREATH / (long + 0.03)), !own); break; }
      case NEWS.fire: {
        const own = a === me, { who } = units[a], p = this.pitch(who, b); this.at('snap', x, y, own ? 0.7 : 0.3, p, !own); this.at(b === 3 ? 'plunge' : 'dive', x, y, (own ? 0.8 : 0.4) * (b === 3 ? 1.2 : 1), p, !own && b < 3);
        if (b === 3 && Math.hypot(x - this.x, y - this.y) < 620) this.duck(own ? 0.3 : 0.5, own ? 0.26 : 0.14); break; }
      case NEWS.shoot: if (b >= 0) this.at(this.kin('shoot', b >> 2), x, y, 0.6); else if (b === -2) this.at('tower', x, y, 0.5); else if (c < HEROES) this.at(this.kin('shoot', units[c].who), x, y, c === me ? 0.34 : 0.16, 1.25, c !== me); break;
      case NEWS.burst: this.at(this.kin('burst', b >> 2), x, y, b % 4 === 3 ? 1.2 : 0.75, this.pitch(b >> 2, b % 4)); break;
      case NEWS.kill: this.play(b === me ? 'death' : 'kill', a === me || b === me ? 0.95 : 0.45, 0, a === me ? 1 : 0.84); break;
      case NEWS.fall: this.at('fall', x, y, 0.35, 1, true); break;
      case NEWS.level: if (a === me) this.play('level', 0.6); break;
      case NEWS.lock: if (b === me) this.play('lock', 0.9); break;
      case NEWS.ruin: this.play('ruin', 1); break;
      case NEWS.spring: this.at('spring', x, y, 0.7); break;
      case NEWS.drink: this.at('drink', x, y, b === me ? 0.9 : 0.6); break;
      case NEWS.crack: this.at('crack', x, y, 0.8); break;
      case NEWS.sink: this.at('sink', x, y, 0.9); break;
      case NEWS.block: this.at('block', x, y, 0.5); break;
      case NEWS.leap: this.at('leap', x, y, 0.45); break;
      case NEWS.wall: this.at('shield', x, y, 0.5); break;
      case NEWS.card: if (a === me) this.play('card', 0.7); break;
      case NEWS.back: if (a === me) this.play('back', 0.7); break;
      case NEWS.strike: if (units[a].shot <= 0) this.at('leap', x, y, a === me ? 0.3 : 0.14, 1.7); break;
    }
  }
  close(): void { this.song?.pause(); this.song = null; void this.ctx?.close().catch(() => undefined); this.ctx = null; }
}
