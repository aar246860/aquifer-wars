import type { BranchId } from '../data/branches';
import { SiteSounds, siteCue, type SiteCue } from './construct';
import type { Cue, Spoken, VoiceBook } from '../comms/machine';
import type { Voice } from '../comms/bust/performer';
import type { FactionId } from '../data';
import type { PlayerId, SimEvent } from '../engine/types';
import type { Sim } from '../engine/sim';
import { Clips } from './clips';
import { Music, type TrackId } from './music';
import { Voices } from './voices';
import { Crowd, WRECKS, buildingWreck, seconds, unitWreck, type Noise, type Part, type Sounding, type Tone, type WreckSize } from './wreck';

/** Volume the battlefield drops to while the base alarm sounds: -10 dB. */
export const DUCK_GAIN = 10 ** (-10 / 20);
/** The battlefield while somebody is talking: -4.5 dB. It gives way within 60 ms and comes back over 250 ms. */
export const TALK_GAIN = 10 ** (-4.5 / 20), TALK_DOWN = 0.06, TALK_UP = 0.25;
/** Volume of everything together, and the time in which the mute button takes it to nothing at all. */
export const MASTER_GAIN = 0.5, MUTE_FADE = 0.03;
export const PITCH_SPREAD = 0.08;
/** px beyond the view centre at which a battlefield sound has faded out */
const EARSHOT = 1300;

/** Uniform in ±8%, so repeated acknowledgements never sound machine-gunned. */
export const pitchVariation = (r: number): number => 1 + (r * 2 - 1) * PITCH_SPREAD;

/** Loudness at a distance from the view centre: full nearby, zero at the edge of earshot. */
export const attenuation = (distance: number): number => {
  const k = Math.max(0, 1 - distance / EARSHOT);
  return k * k;
};

/** End of ducking after another reason of `hold` seconds has come up. */
export const laterEnd = (end: number, now: number, hold: number): number => Math.max(end, now + hold);

/** Length of the base alarm. */
const ALARM_MS = 1900;
/** Timbre and pitch of the radio of each faction. */
const VOICE: Record<FactionId, { wave: OscillatorType; base: number }> = {
  analyticals: { wave: 'sine', base: 620 }, numerics: { wave: 'square', base: 390 }, agents: { wave: 'triangle', base: 760 }, stochastics: { wave: 'triangle', base: 500 },
};

/** Two short clicks, seconds: a relay that closes on something, and a deeper key that sends something off. */
export const TAP: Record<'pick' | 'order', readonly Part[]> = {
  pick: [{ type: 'triangle', from: 1750, to: 1320, dur: 0.028, gain: 0.3 }, { filter: 'bandpass', from: 3600, to: 2400, dur: 0.012, gain: 0.22, q: 1.2 }],
  order: [{ type: 'triangle', from: 620, to: 980, dur: 0.036, gain: 0.38 }, { filter: 'bandpass', from: 2200, to: 1300, dur: 0.014, gain: 0.26, q: 1.2 }],
};

type Bus = 'battle' | 'ui' | 'alarm' | 'voice' | 'music';
interface Playing extends Sounding { out: GainNode; stops: AudioScheduledSourceNode[] }

const WRECK_LOUD: Record<WreckSize, number> = { light: 0.55, heavy: 0.75, building: 1, hall: 1.2 };
/** A hall is heard at least this well, however far away the player is looking. */
const HALL_FLOOR = 0.4;

/** Loudness of the recorded clips. The ambience stays well below everything that carries information. */
const AMBIENCE_GAIN = 0.35, CLIP_GAIN = 0.8, VOICE_GAIN = 0.65;
/** The menu has nothing else to listen to; in a match the music lies about 10 dB below the voices. */
const THEME_GAIN = 0.4, SCORE_GAIN = 0.17;
/** Music while somebody is talking: -6 dB. */
const UNDER_VOICE = 0.5;
/** The radio cue that opens the channel for a recorded line steps back behind it. */
const CUE_UNDER_VOICE = 0.45;
/** Seconds in which a line that is cut off fades. */
const CUT = 0.04;
/** Seconds within which an opening clip that is still being decoded may start late. */
const LATE = 2;

/** Sound is synthesised on the spot; a few recorded clips may lie on top. Without an AudioContext every call is a silent no-op. */
const MOTIF: Readonly<Record<BranchId, readonly [number, number, number]>> = {
  lagging: [294, 370, 440], metamaterial: [440, 370, 294], fdm: [196, 247, 294], meshless: [294, 247, 196], attention: [392, 494, 659], pinn: [659, 494, 392], kriging: [262, 330, 466], ensemble: [466, 330, 262],
};

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  /** Behind the battlefield: steps back for voices, whatever the alarm does to the bus itself. */
  private room!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private mutedFlag = false;
  private lastAlarm = -Infinity;
  /** Audio time until which a bus stays ducked. */
  private readonly duckedUntil = { battle: 0, voice: 0 };
  private readonly lastPlayed = new Map<string, number>();
  private readonly crowd = new Crowd<Playing>();
  /** The battlefield sound being put together; nothing of it starts before the crowd lets it in. */
  private draft: { part: Part; pitch: number }[] | null = null;
  private ambient: GainNode | null = null;
  private ambienceOn = false;
  /** `performance.now()` at which an opening clip was asked for before it was decoded. */
  private openingAsked = -Infinity;
  private voiceFlag = true;
  private musicFlag = true;
  /** Just switched on by hand: whoever does that wants to hear something. */
  private musicBack = false;
  private musicLevel = 0;
  /** The line that was asked for last, and what is playing of it. */
  private spoken: Spoken | null = null;
  private speaking: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** Listens to the voices, for the mouths of the portraits. Made when somebody first asks. */
  private ear: { node: AnalyserNode; bins: Uint8Array<ArrayBuffer>; heard: Voice & { bars: Float32Array } } | null = null;
  listenerX = 0;
  listenerY = 0;

  constructor(private readonly clips = new Clips(), private readonly voices = new Voices(), private readonly score = new Music()) {}

  /** Call from a user gesture. Failure leaves the game silent but running. */
  unlock(): void {
    try {
      if (!this.ctx) {
        if (typeof AudioContext === 'undefined') return;
        const ctx = new AudioContext();
        this.master = ctx.createGain();
        this.master.gain.value = this.mutedFlag ? 0 : MASTER_GAIN;
        const limiter = ctx.createDynamicsCompressor();
        this.master.connect(limiter).connect(ctx.destination);
        const level = (gain: number): GainNode => { const g = ctx.createGain(); g.gain.value = gain; return g; };
        const bus = (gain: number): GainNode => { const g = level(gain); g.connect(this.master); return g; };
        this.buses = { battle: level(1), ui: bus(0.8), alarm: bus(0.9), voice: bus(VOICE_GAIN), music: bus(0) };
        this.room = bus(1);
        this.buses.battle.connect(this.room);
        this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.ctx = ctx;
        void this.clips.load(ctx).then(() => this.clipsReady());
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  get muted(): boolean { return this.mutedFlag; }
  /** Everything passes the master, so nothing is left once this is zero; and it is zero, not merely close to it. */
  setMuted(m: boolean): void {
    this.mutedFlag = m;
    if (this.ctx) this.glide(this.master.gain, m ? 0 : MASTER_GAIN, MUTE_FADE);
  }
  /** From wherever it stands to this value, in a straight line that arrives. */
  private glide(g: AudioParam, to: number, seconds: number): void {
    const t = this.ctx!.currentTime, from = g.value;
    g.cancelScheduledValues(t);
    g.setValueAtTime(from, t);
    g.linearRampToValueAtTime(to, t + seconds);
  }

  private ready(key: string, gapMs: number): boolean {
    if (!this.ctx || this.ctx.state !== 'running') return false;
    const now = performance.now();
    if (now - (this.lastPlayed.get(key) ?? -Infinity) < gapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private out(bus: Bus, gain: number, pan: number): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    g.connect(p).connect(this.buses[bus]);
    return g;
  }

  private part(dest: AudioNode, s: Part, pitch = 1): AudioScheduledSourceNode | null { return 'filter' in s ? this.noise(dest, s, pitch) : this.tone(dest, s, pitch); }

  private tone(dest: AudioNode, t: Tone, pitch = 1): AudioScheduledSourceNode | null {
    if (this.draft) { this.draft.push({ part: t, pitch }); return null; }
    const ctx = this.ctx!;
    const at = ctx.currentTime + (t.delay ?? 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = t.type;
    o.frequency.setValueAtTime(t.from * pitch, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, t.to * pitch), at + t.dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(t.gain, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + t.dur);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + t.dur + 0.02);
    return o;
  }

  private noise(dest: AudioNode, n: Noise, pitch = 1): AudioScheduledSourceNode | null {
    if (this.draft) { this.draft.push({ part: n, pitch }); return null; }
    const ctx = this.ctx!;
    const at = ctx.currentTime + (n.delay ?? 0);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuffer;
    f.type = n.filter;
    f.Q.value = n.q ?? 0.8;
    f.frequency.setValueAtTime(n.from * pitch, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, n.to * pitch), at + n.dur);
    g.gain.setValueAtTime(n.gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + n.dur);
    s.connect(f).connect(g).connect(dest);
    s.start(at, Math.random() * 0.5);
    s.stop(at + n.dur + 0.02);
    return s;
  }

  // ---- interface sounds: played by the input handler, on the frame of the click ------------

  /** Under every click that selects or orders something, at once and every time: whoever answers over the radio comes on top, or stays silent. */
  tap(what: 'pick' | 'order'): void {
    if (!this.ready(`tap-${what}`, 0)) return;
    const d = this.out('ui', 0.6, 0);
    for (const s of TAP[what]) this.part(d, s);
  }

  // ---- recorded lines ----------------------------------------------------------------------

  /** Null when this build carries no recordings, so that there is nothing to switch. */
  get voiceOn(): boolean | null { return this.voices.any ? this.voiceFlag : null; }
  setVoice(on: boolean): void { this.voiceFlag = on; if (!on) this.hush(); }

  /** Call as often as you like: loads the lines of that faction once, as soon as there is sound. */
  cast(faction: FactionId): void { if (this.ctx && this.voiceFlag) void this.voices.load(this.ctx, faction); }

  /** One line of a side that has just been chosen. True once it can be played. */
  async fetchLine(faction: FactionId, id: string): Promise<boolean> { return !!this.ctx && this.voiceFlag && this.voices.one(this.ctx, faction, id); }

  voiceBook(faction: FactionId): VoiceBook {
    return {
      has: (id) => this.voices.has(faction, id),
      seconds: (id) => (this.voiceFlag && this.ctx?.state === 'running' ? this.voices.get(faction, id)?.duration ?? 0 : 0),
    };
  }

  /** Call as often as you like with what is being said: a new line replaces the old one, null ends it. */
  speak(line: Spoken | null, faction: FactionId): void {
    if (line === this.spoken) return;
    this.spoken = line;
    this.hush();
    const buffer = line && this.voiceFlag ? this.voices.get(faction, line.id) : undefined;
    if (!this.ctx || !buffer) return;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(this.buses.voice);
    source.start();
    this.speaking = { source, gain };
    this.glide(this.room.gain, TALK_GAIN, TALK_DOWN);
    source.onended = () => { if (this.speaking?.source === source) this.quiet(); };
  }

  /** What the recording sounds like just now; null while none is playing. The object is the same every time. */
  hear(): Voice | null {
    const { ctx } = this;
    if (!ctx || !this.speaking) return null;
    if (!this.ear) {
      const node = ctx.createAnalyser();
      node.fftSize = 1024; node.smoothingTimeConstant = 0.35; node.minDecibels = -75; node.maxDecibels = -18;
      this.buses.voice.connect(node);
      this.ear = { node, bins: new Uint8Array(node.frequencyBinCount), heard: { level: 0, low: 0, high: 0, bars: new Float32Array(16) } };
    }
    const { node, bins, heard } = this.ear, hz = ctx.sampleRate / node.fftSize;
    node.getByteFrequencyData(bins);
    const band = (from: number, to: number): number => {
      const a = Math.max(1, Math.round(from / hz)), b = Math.max(a + 1, Math.round(to / hz));
      let sum = 0;
      for (let i = a; i < b; i++) sum += bins[i];
      return sum / (b - a) / 255;
    };
    // Vowels open the mouth, hissing sounds spread it.
    heard.low = Math.min(1, Math.max(0, band(200, 900) - 0.22) * 1.9);
    heard.high = Math.min(1, Math.max(0, band(1500, 6000) - 0.12) * 2.2);
    heard.level = Math.max(heard.low, heard.high * 0.6);
    for (let i = 0; i < 16; i++) heard.bars[i] = Math.min(1, Math.max(0, band(140 * 1.27 ** i, 140 * 1.27 ** (i + 1)) - 0.15) * 1.6);
    return heard;
  }

  private hush(): void {
    if (!this.speaking) return;
    const { source, gain } = this.speaking, t = this.ctx!.currentTime;
    gain.gain.setTargetAtTime(0, t, CUT / 4);
    source.stop(t + CUT * 2);
    this.quiet();
  }
  /** Nobody is talking any more. A line that follows at once takes the battlefield down again from where it is. */
  private quiet(): void { this.speaking = null; this.glide(this.room.gain, 1, TALK_UP); }

  /** What comes over the radio: every faction has a timbre of its own. A recorded line may follow the cue. */
  comms(cue: Cue, faction: FactionId, voiced = false): void {
    // The base alarm goes first; it alone ducks the battlefield.
    if (cue === 'warning' && performance.now() - this.lastAlarm < ALARM_MS) return;
    if (!this.ready(`comms-${cue}`, cue === 'warning' ? 400 : 45)) return;
    const { wave, base } = VOICE[faction], d = this.out('ui', voiced ? 0.5 * CUE_UNDER_VOICE : 0.5, 0), p = pitchVariation(Math.random());
    const note = (from: number, to: number, dur: number, gain: number, delay = 0, type = wave): void => { this.tone(d, { type, from: base * from, to: base * to, dur, gain, delay }, p); };
    if (cue === 'select') {
      // The channel opens with 80 ms of static, then beeps.
      this.noise(d, { filter: 'highpass', from: 1800, to: 2600, dur: 0.08, gain: 0.22 }, p);
      note(1.5, 1.5, 0.05, 0.22, 0.05); note(2, 2, 0.06, 0.2, 0.1);
    } else if (cue === 'move') { note(1, 1.26, 0.07, 0.32); note(1.5, 1.54, 0.09, 0.24, 0.06); }
    else if (cue === 'attack') { note(0.56, 0.38, 0.07, 0.34); note(0.5, 0.3, 0.09, 0.34, 0.075); this.noise(d, { filter: 'bandpass', from: 1800, to: 900, dur: 0.06, gain: 0.3 }, p); }
    else if (cue === 'gather') { note(1.7, 2.25, 0.09, 0.3, 0, 'sine'); note(2.5, 2.5, 0.1, 0.2, 0.07); }
    else if (cue === 'warning') { note(1.9, 1.8, 0.07, 0.24, 0, 'square'); note(1.4, 1.35, 0.09, 0.24, 0.1, 'square'); }
    else {
      for (let i = 0; i < 4; i++) note(i % 2 ? 1.18 : 0.94, i % 2 ? 0.8 : 1.3, 0.05, 0.26, i * 0.055, 'sawtooth');
      this.noise(d, { filter: 'bandpass', from: 2600, to: 700, dur: 0.24, gain: 0.34, q: 5 }, p);
    }
  }

  click(): void { if (this.ready('click', 30)) this.noise(this.out('ui', 0.5, 0), { filter: 'highpass', from: 2400, to: 1600, dur: 0.03, gain: 0.5 }); }
  /** A path is taken for good: a low bell with a hard edge, and the bolt behind it. */
  seal(): void {
    if (!this.ready('seal', 300)) return;
    const d = this.out('ui', 0.62, 0);
    this.tone(d, { type: 'triangle', from: 196, to: 147, dur: 0.5, gain: 0.5 }); this.tone(d, { type: 'sine', from: 73, to: 55, dur: 0.6, gain: 0.7 });
    this.tone(d, { type: 'sine', from: 588, to: 586, dur: 0.34, gain: 0.16 }); this.noise(d, { filter: 'highpass', from: 3200, to: 1800, dur: 0.05, gain: 0.34 });
    this.noise(d, { filter: 'lowpass', from: 420, to: 120, dur: 0.16, gain: 0.5, delay: 0.09 });
  }
  place(): void {
    if (!this.ready('place', 60)) return;
    const d = this.out('ui', 0.6, 0);
    this.tone(d, { type: 'square', from: 170, to: 80, dur: 0.14, gain: 0.3 });
    this.noise(d, { filter: 'lowpass', from: 900, to: 200, dur: 0.12, gain: 0.5 });
  }
  error(): void {
    if (!this.ready('error', 160)) return;
    const d = this.out('ui', 0.5, 0);
    this.tone(d, { type: 'square', from: 190, to: 180, dur: 0.09, gain: 0.3 });
    this.tone(d, { type: 'square', from: 150, to: 140, dur: 0.13, gain: 0.3, delay: 0.1 });
  }

  /** Three-note alarm; meanwhile the battlefield and whoever is talking are ducked by 10 dB. */
  baseAlarm(): void {
    const now = performance.now();
    if (!this.ctx || now - this.lastAlarm < 9000) return;
    this.lastAlarm = now;
    const d = this.out('alarm', 0.55, 0);
    for (let i = 0; i < 3; i++) {
      this.tone(d, { type: 'sawtooth', from: 740, to: 720, dur: 0.17, gain: 0.35, delay: i * 0.42 });
      this.tone(d, { type: 'sawtooth', from: 494, to: 480, dur: 0.2, gain: 0.35, delay: i * 0.42 + 0.19 });
    }
    this.duck('battle', 1.8, 1);
    this.duck('voice', 1.8, 0.3);
  }

  /** Ducks a bus by 10 dB. When two reasons overlap, it comes back after the later one. */
  private duck(bus: 'battle' | 'voice', hold: number, release: number): void {
    const g = this.buses[bus].gain, t = this.ctx!.currentTime;
    const end = this.duckedUntil[bus] = laterEnd(this.duckedUntil[bus], t, hold);
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    const full = bus === 'voice' ? VOICE_GAIN : 1;
    g.linearRampToValueAtTime(DUCK_GAIN * full, t + 0.08);
    g.setValueAtTime(DUCK_GAIN * full, end);
    g.linearRampToValueAtTime(full, end + release);
  }

  /** A side has chosen, or its second stage begins: heard by both. The two branches of a faction are mirror images of one motif. */
  private branch(id: BranchId, ready: boolean): void {
    if (!this.ready('branch', 200)) return;
    const d = this.out('alarm', 0.45, 0), notes = MOTIF[id];
    notes.slice(0, ready ? 3 : 2).forEach((f, i) => {
      this.tone(d, { type: 'sine', from: f, to: f, dur: 0.5, gain: 0.3, delay: i * 0.12 });
      this.tone(d, { type: 'triangle', from: f * 2, to: f * 2, dur: 0.25, gain: 0.1, delay: i * 0.12 });
    });
  }
  /** A power of the second stage: the motif of its branch run together, over a blow. Shorter and lighter than an ultimate. */
  private power(d: AudioNode, id: BranchId): void {
    const [a, , b] = MOTIF[id];
    this.tone(d, { type: 'sine', from: 130, to: 42, dur: 0.5, gain: 0.7 });
    this.tone(d, { type: 'triangle', from: a, to: b, dur: 0.7, gain: 0.3 });
    this.tone(d, { type: 'sine', from: a * 1.5, to: b * 1.5, dur: 0.8, gain: 0.2, delay: 0.06 });
    this.noise(d, { filter: 'bandpass', from: a * 2, to: b * 3, dur: 0.55, gain: 0.3, q: 2 });
  }

  /** Launch of an ultimate: heard by both sides at full volume, wherever it happens. */
  ultimate(faction: FactionId): void {
    if (!this.ready('ultimate', 120)) return;
    const d = this.out('alarm', 0.8, 0);
    this.duck('battle', 1.5, 0.6);
    if (faction === 'analyticals') {
      // Two phases of one swelling chord, the second a step behind.
      [196, 294, 440].forEach((f, i) => {
        this.tone(d, { type: 'sine', from: f, to: f * 1.5, dur: 1.1, gain: 0.32, delay: i * 0.05 });
        this.tone(d, { type: 'triangle', from: f * 1.005, to: f * 1.5, dur: 1.1, gain: 0.22, delay: 0.28 + i * 0.05 });
      });
      this.tone(d, { type: 'sine', from: 1760, to: 880, dur: 0.9, gain: 0.12, delay: 0.1 });
    } else if (faction === 'numerics') {
      // Hydraulics building up, then the press comes down.
      this.noise(d, { filter: 'bandpass', from: 300, to: 1500, dur: 0.4, gain: 0.5, q: 3 });
      this.tone(d, { type: 'sawtooth', from: 55, to: 110, dur: 0.42, gain: 0.35 });
      this.tone(d, { type: 'sine', from: 95, to: 24, dur: 1, gain: 0.95, delay: 0.42 });
      this.noise(d, { filter: 'lowpass', from: 1400, to: 50, dur: 0.95, gain: 0.95, delay: 0.42 });
      [0.6, 0.78, 1.0].forEach((delay) => this.tone(d, { type: 'square', from: 180, to: 60, dur: 0.08, gain: 0.25, delay }));
    } else if (faction === 'stochastics') {
      // Many voices that agree on nothing slide together onto one note.
      [311, 370, 466, 554, 659, 831, 988].forEach((f, i) => {
        this.tone(d, { type: i % 2 ? 'triangle' : 'sine', from: f * (i % 2 ? 1.13 : 0.88), to: 523, dur: 0.75, gain: 0.16, delay: i * 0.02 });
      });
      this.noise(d, { filter: 'bandpass', from: 5200, to: 520, dur: 0.75, gain: 0.35, q: 4 });
      [262, 523, 784, 1047].forEach((f) => this.tone(d, { type: 'sine', from: f, to: f, dur: 1.1, gain: 0.24, delay: 0.74 }));
    } else {
      // Tokens racing up a scale and a carrier locking on.
      [523, 784, 659, 1047, 880, 1319, 1175, 1760].forEach((f, i) => this.tone(d, { type: 'square', from: f, to: f, dur: 0.06, gain: 0.2, delay: i * 0.07 }));
      this.tone(d, { type: 'sawtooth', from: 2400, to: 300, dur: 0.6, gain: 0.16, delay: 0.56 });
      this.tone(d, { type: 'square', from: 90, to: 180, dur: 0.6, gain: 0.25, delay: 0.56 });
    }
  }

  // ---- recorded clips ----------------------------------------------------------------------

  /** False when there is no such clip, so that the caller can fall back to synthesis. */
  private clip(id: 'opening' | 'victory' | 'defeat'): boolean {
    const buffer = this.clips.get(id);
    if (!buffer) return false;
    const s = this.ctx!.createBufferSource();
    s.buffer = buffer;
    s.connect(this.out('alarm', CLIP_GAIN, 0));
    s.start();
    return true;
  }

  /** Start of a match. Nothing is heard without a clip. */
  opening(): void { if (!this.ctx || !this.clip('opening')) this.openingAsked = performance.now(); }

  /** Call as often as you like: the background plays while the match runs, and is ducked with the battlefield. */
  ambience(on: boolean): void {
    if (on === this.ambienceOn) return;
    this.ambienceOn = on;
    this.applyAmbience();
  }

  private applyAmbience(): void {
    const buffer = this.clips.get('ambience');
    if (!this.ctx || !buffer) return;
    if (!this.ambient) {
      if (!this.ambienceOn) return;
      this.ambient = this.ctx.createGain();
      this.ambient.gain.value = 0;
      this.ambient.connect(this.buses.battle);
      const s = this.ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.connect(this.ambient);
      s.start();
    }
    this.ambient.gain.setTargetAtTime(this.ambienceOn ? AMBIENCE_GAIN : 0, this.ctx.currentTime, 0.4);
  }

  private clipsReady(): void {
    this.applyAmbience();
    if (performance.now() - this.openingAsked < LATE * 1000) this.clip('opening');
    this.openingAsked = -Infinity;
  }

  result(won: boolean): void {
    if (!this.ready('result', 1000)) return;
    if (this.clip(won ? 'victory' : 'defeat')) return;
    const d = this.out('alarm', 0.6, 0);
    (won ? [392, 494, 587, 784] : [392, 349, 294, 196]).forEach((f, i) =>
      this.tone(d, { type: 'triangle', from: f, to: f, dur: 0.5, gain: 0.45, delay: i * 0.2 }));
  }

  // ---- soundtrack --------------------------------------------------------------------------

  /** Null when this build carries no music, so that there is nothing to switch. */
  get musicOn(): boolean | null { return this.score.any ? this.musicFlag : null; }
  setMusic(on: boolean): void { this.musicFlag = this.musicBack = on; }

  /** Call as often as you like with the track of the moment. While it may not be heard it goes on in silence. */
  music(track: TrackId | null, audible: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.score.update(this.ctx, this.buses.music, this.musicFlag ? track : null, this.musicBack);
    this.musicBack = false;
    // The base alarm goes first, then whoever is talking.
    const under = now < this.duckedUntil.voice ? DUCK_GAIN : this.speaking ? UNDER_VOICE : 1;
    const level = audible ? (track === 'theme' ? THEME_GAIN : SCORE_GAIN) * under : 0;
    if (level === this.musicLevel || track === null) return;
    this.musicLevel = level;
    this.buses.music.gain.setTargetAtTime(level, now, 0.12);
  }

  // ---- battlefield sounds ------------------------------------------------------------------

  /** `viewer` is null for somebody who watches both sides: the fight sounds, and nothing that is news for one side only. */
  consume(sim: Sim, viewer: PlayerId | null): void {
    for (const ev of sim.events) this.event(ev, sim, viewer);
    this.sites.update(sim, (cue) => { if (sim.fog[viewer ?? 0].visibleAt(cue.x, cue.y)) this.site(cue); });
  }

  /** The last stroke. One's own is news wherever one looks: too far away to be heard there, it is heard softly here. */
  private finished(ev: SimEvent & { e: 'complete' }, sim: Sim, viewer: PlayerId | null, seen: boolean): void {
    const b = sim.buildings.get(ev.id); if (!b) return;
    const cue = siteCue(b.type, 'done', ev.x, ev.y);
    if (attenuation(Math.hypot(ev.x - this.listenerX, ev.y - this.listenerY)) >= 0.2) { if (seen) this.site(cue); }
    else if (ev.owner === viewer && this.ready('complete', 100)) { const d = this.out('ui', 0.32, 0); for (const s of cue.parts) this.part(d, s); }
  }

  private readonly sites = new SiteSounds();
  /** Work on a building site, on the battlefield like everything else; whoever shoots nearby drowns it out. */
  private site({ key, gap, x, y, loud, lag, parts }: SiteCue): void { this.battle(key, gap, x, y, loud, (d, p) => { for (const s of parts) this.part(d, { ...s, delay: (s.delay ?? 0) + lag }, p); }); }

  /** Plays a battlefield sound if it is near enough and there is room for it. */
  private battle(key: string, gap: number, x: number, y: number, loud: number, make: (d: AudioNode, p: number) => void, wreck?: WreckSize): void {
    const dx = x - this.listenerX, dy = y - this.listenerY, keep = wreck === 'hall';
    const k = Math.max(keep ? HALL_FLOOR : 0, attenuation(Math.hypot(dx, dy)) * loud);
    if (k < 0.01 || !this.ready(key, gap)) return;
    const out = this.out('battle', k, dx / 900), draft: { part: Part; pitch: number }[] = this.draft = [];
    make(out, pitchVariation(Math.random()));
    this.draft = null;
    const now = this.ctx!.currentTime;
    const it: Playing = { loud: k, sources: draft.length, until: now + seconds(draft.map((s) => s.part)) + 0.02, wreck: !!wreck, keep, out, stops: [] };
    const cut = this.crowd.admit(it, now);
    if (!cut) return;
    for (const old of cut) {
      old.out.gain.setTargetAtTime(0, now, 0.005);
      for (const s of old.stops) s.stop(now + 0.025);
    }
    for (const s of draft) it.stops.push(this.part(out, s.part, s.pitch)!);
  }

  /** The end of a unit or a building. Whoever loses a building in a fight is told, wherever they look. */
  private wreck(ev: SimEvent & { e: 'death' }, sim: Sim, viewer: PlayerId | null): void {
    const mine = ev.owner === viewer;
    if (!mine && !sim.fog[viewer ?? 0].visibleAt(ev.x, ev.y)) return;
    if (ev.building && this.sites.has(ev.id)) {
      // It had not been finished: the site falls silent in its own way.
      this.site(siteCue(ev.building, 'gone', ev.x, ev.y));
      if (mine && sim.events.some((o) => o.e === 'hit' && o.id === ev.id)) this.loss();
      return;
    }
    const { faction, size } = ev.building ? buildingWreck(ev.building) : unitWreck(ev.unit!);
    // A building that nobody hit was called off by its owner.
    const fell = !ev.building || sim.events.some((o) => o.e === 'hit' && o.id === ev.id);
    this.battle(`wreck-${faction}-${size}`, size === 'hall' ? 0 : 60, ev.x, ev.y, WRECK_LOUD[size] * (fell ? 1 : 0.35), (d, p) => { for (const s of WRECKS[faction][size]) this.part(d, s, p); }, size);
    if (ev.building && mine && fell) this.loss();
  }

  /** A building of one's own is gone: two low bell notes, after the alarm if that is still sounding. */
  private loss(): void {
    if (!this.ready('loss', 1500)) return;
    const wait = Math.max(0, ALARM_MS - (performance.now() - this.lastAlarm)) / 1000, d = this.out('alarm', 0.5, 0);
    [392, 262].forEach((f, i) => {
      this.tone(d, { type: 'sine', from: f, to: f * 0.99, dur: 0.6, gain: 0.5, delay: wait + i * 0.24 });
      this.tone(d, { type: 'triangle', from: f * 2, to: f * 1.98, dur: 0.3, gain: 0.14, delay: wait + i * 0.24 });
    });
  }

  /** One second less until a barrier comes down: a dry knock, and it rises towards the end. */
  countdown(left: number): void {
    if (!this.ready('countdown', 400)) return;
    const d = this.out('ui', 0.5, 0), f = left <= 3 ? 440 : 294;
    this.tone(d, { type: 'sine', from: f, to: f * 0.99, dur: 0.16, gain: 0.5 });
    this.tone(d, { type: 'triangle', from: f / 2, to: f / 2.1, dur: 0.12, gain: 0.4 });
  }

  /** The barrier of a ceasefire breaks: a deep blow that sinks away, and behind it water that is let go. */
  private breach(): void {
    if (!this.ready('breach', 1000)) return;
    const d = this.out('alarm', 0.95, 0);
    this.tone(d, { type: 'sine', from: 96, to: 31, dur: 1.7, gain: 0.95 });
    this.tone(d, { type: 'triangle', from: 62, to: 38, dur: 1.2, gain: 0.5, delay: 0.05 });
    this.tone(d, { type: 'sine', from: 220, to: 55, dur: 0.5, gain: 0.35 });
    this.noise(d, { filter: 'lowpass', from: 900, to: 90, dur: 1.5, gain: 0.5, delay: 0.03 });
  }

  private event(ev: SimEvent, sim: Sim, viewer: PlayerId | null): void {
    if (ev.e === 'attacked') {
      if (ev.owner === viewer) this.baseAlarm();
      return;
    }
    if (ev.e === 'truce') { this.breach(); return; }
    if (ev.e === 'ultimate') { this.ultimate(ev.faction); return; }
    if (ev.e === 'branch') { this.branch(ev.branch, ev.ready); return; }
    const heard = (x: number, y: number): boolean => sim.fog[viewer ?? 0].visibleAt(x, y);
    const play = (key: string, gap: number, x: number, y: number, loud: number, make: (d: AudioNode, p: number) => void): void => {
      if (heard(x, y)) this.battle(key, gap, x, y, loud, make);
    };
    switch (ev.e) {
      case 'power': play('power', 200, ev.x, ev.y, 0.75, (d) => this.power(d, ev.branch)); break;
      case 'beam':
        play(`beam-${ev.unit}`, 45, ev.x0, ev.y0, 0.45, (d, p) => {
          this.tone(d, { type: ev.unit === 'blackbox' ? 'square' : 'sawtooth', from: { theis: 1900, blackbox: 2400, pinn: 760 }[ev.unit as string] ?? 1200, to: 320, dur: 0.13, gain: 0.3 }, p);
          this.tone(d, { type: 'sine', from: 2600, to: 900, dur: 0.1, gain: 0.25 }, p);
        });
        break;
      case 'shot':
        if (ev.kind === 'bullet') play('bullet', 40, ev.x, ev.y, 0.4, (d, p) => this.noise(d, { filter: 'bandpass', from: 2300, to: 700, dur: 0.07, gain: 0.8 }, p));
        else if (ev.kind === 'shell') play('shell', 60, ev.x, ev.y, 0.55, (d, p) => { this.noise(d, { filter: 'lowpass', from: 1500, to: 240, dur: 0.18, gain: 0.8 }, p); this.tone(d, { type: 'square', from: 150, to: 55, dur: 0.16, gain: 0.3 }, p); });
        else if (ev.kind === 'tool' && sim.units.get(ev.id)?.type === 'swarm') play('bite', 55, ev.x, ev.y, 0.3, (d, p) => { this.noise(d, { filter: 'highpass', from: 3400, to: 1500, dur: 0.05, gain: 0.6 }, p); this.tone(d, { type: 'triangle', from: 1250, to: 520, dur: 0.06, gain: 0.3 }, p); });
        else if (ev.kind === 'arty') play('arty', 60, ev.x, ev.y, 0.9, (d, p) => { this.noise(d, { filter: 'lowpass', from: 900, to: 90, dur: 0.45, gain: 1 }, p); this.tone(d, { type: 'sine', from: 120, to: 34, dur: 0.4, gain: 0.9 }, p); });
        break;
      case 'hit':
        if (ev.shield) play('shield', 70, ev.x, ev.y, 0.25, (d, p) => this.tone(d, { type: 'sine', from: 1500, to: 2100, dur: 0.09, gain: 0.4 }, p));
        else if (sim.buildings.has(ev.id)) play('dent', 90, ev.x, ev.y, 0.4, (d, p) => { this.noise(d, { filter: 'lowpass', from: 700, to: 130, dur: 0.1, gain: 0.9 }, p); this.tone(d, { type: 'triangle', from: 130, to: 60, dur: 0.1, gain: 0.5 }, p); });
        break;
      case 'arc':
        // A crack for every jump, each a little higher.
        play('arc', 60, ev.x, ev.y, 0.55, (d, p) => {
          ev.to.forEach((_, i) => { this.noise(d, { filter: 'highpass', from: 5200, to: 2400, dur: 0.05, gain: 0.55 - i * 0.09, delay: i * 0.045 }, p); this.tone(d, { type: 'square', from: 900 + i * 260, to: 260, dur: 0.06, gain: 0.16, delay: i * 0.045 }, p); });
          this.tone(d, { type: 'sawtooth', from: 140, to: 70, dur: 0.12, gain: 0.3 }, p);
        });
        break;
      case 'mark':
        if (ev.gen === 0) play('mark', 90, ev.x, ev.y, 0.6, (d, p) => { [1320, 990].forEach((f, i) => this.tone(d, { type: 'triangle', from: f, to: f, dur: 0.09, gain: 0.35, delay: i * 0.08 }, p)); });
        break;
      case 'chain':
        // The same burst a third higher with every link: one can hear how long the chain gets.
        play('chain', 40, ev.x, ev.y, 0.9, (d, p) => {
          const k = 2 ** ((ev.gen * 4) / 12);
          this.tone(d, { type: 'sine', from: 150 * k, to: 46, dur: 0.24, gain: 0.8 }, p);
          this.noise(d, { filter: 'bandpass', from: 4200, to: 900, dur: 0.18, gain: 0.7 }, p);
          this.tone(d, { type: 'triangle', from: 523 * k, to: 530 * k, dur: 0.2, gain: 0.32 }); this.tone(d, { type: 'triangle', from: 784 * k, to: 790 * k, dur: 0.16, gain: 0.2, delay: 0.04 });
        });
        break;
      case 'reflect':
        play('reflect', 90, ev.x, ev.y, 0.5, (d, p) => { this.tone(d, { type: 'sine', from: 2100, to: 3100, dur: 0.12, gain: 0.35 }, p); this.tone(d, { type: 'triangle', from: 1400, to: 2050, dur: 0.16, gain: 0.25, delay: 0.02 }, p); });
        break;
      case 'skill':
        if (ev.kind === 'tide') play('tide', 120, ev.x, ev.y, 0.6, (d, p) => { this.tone(d, { type: 'sine', from: 130, to: 330, dur: 0.42, gain: 0.5 }, p); this.tone(d, { type: 'triangle', from: 262, to: 660, dur: 0.42, gain: 0.18 }, p); });
        // Trickles that look for a way.
        if (ev.kind === 'braid') play('braid', 120, ev.x, ev.y, 0.6, (d, p) => { [520, 690, 610, 830, 740].forEach((f, i) => this.tone(d, { type: 'sine', from: f, to: f * 1.5, dur: 0.06, gain: 0.3, delay: i * 0.09 }, p)); this.noise(d, { filter: 'bandpass', from: 700, to: 1900, dur: 0.5, gain: 0.3, q: 1.4 }, p); });
        if (ev.kind !== 'karst') break;
        // The head bites, and pressure builds up behind it.
        play('skill', 120, ev.x, ev.y, 0.75, (d, p) => {
          this.tone(d, { type: 'sawtooth', from: 62, to: 190, dur: 0.42, gain: 0.32 }, p);
          this.noise(d, { filter: 'bandpass', from: 320, to: 1700, dur: 0.45, gain: 0.6, q: 1.6 }, p);
          this.noise(d, { filter: 'lowpass', from: 260, to: 90, dur: 0.75, gain: 0.8 }, p);
        });
        break;
      case 'tide':
        if (ev.phase === 'rise') play('rise', 120, ev.x, ev.y, 0.85, (d, p) => { this.noise(d, { filter: 'bandpass', from: 380, to: 2600, dur: 0.38, gain: 0.8, q: 0.7 }, p); this.tone(d, { type: 'sine', from: 90, to: 170, dur: 0.3, gain: 0.7 }, p); });
        // The same rush backwards: it gets lower and faster until everything meets.
        else if (ev.phase === 'ebb') play('ebb', 120, ev.x, ev.y, 0.8, (d, p) => { this.noise(d, { filter: 'bandpass', from: 2800, to: 260, dur: 0.44, gain: 0.8, q: 1.1 }, p); this.tone(d, { type: 'sine', from: 520, to: 70, dur: 0.42, gain: 0.45 }, p); });
        else play('clash', 120, ev.x, ev.y, 1, (d, p) => {
          const n = ev.ids.length;
          this.tone(d, { type: 'sine', from: 140, to: 34, dur: 0.42, gain: 1 }, p); this.noise(d, { filter: 'lowpass', from: 2600, to: 200, dur: 0.24, gain: 0.8 }, p);
          // One bell more for every two that were caught.
          [523, 659, 784, 1047].slice(0, Math.floor(n / 2)).forEach((f, i) => this.tone(d, { type: 'triangle', from: f, to: f, dur: 0.28, gain: 0.24, delay: 0.04 + i * 0.05 }));
        });
        break;
      case 'stream': {
        const at = ev.arms[Math.floor(ev.arms.length / 2)];
        // Every fork a step higher; the last one splashes.
        play(`stream-${ev.level}`, 80, at.x0, at.y0, 0.8, (d, p) => {
          this.noise(d, { filter: 'bandpass', from: 500 + ev.level * 420, to: 1500 + ev.level * 600, dur: 0.24, gain: 0.7, q: 0.9 }, p);
          this.tone(d, { type: 'triangle', from: 294 * 1.335 ** ev.level, to: 300 * 1.335 ** ev.level, dur: 0.16, gain: 0.26 });
          if (at.tip) { this.tone(d, { type: 'sine', from: 130, to: 42, dur: 0.3, gain: 0.85 }, p); this.noise(d, { filter: 'highpass', from: 2400, to: 1100, dur: 0.5, gain: 0.26 }, p); }
          if (ev.level === 3) [784, 988, 1175, 1568].forEach((f, i) => this.tone(d, { type: 'triangle', from: f, to: f, dur: 0.18, gain: 0.24, delay: i * 0.06 }));
        });
        break;
      }
      case 'erupt':
        // Thump, burst, and the water that comes down again; a rising call when several fly.
        play('erupt', 120, ev.x, ev.y, 1, (d, p) => {
          this.tone(d, { type: 'sine', from: 112, to: 30, dur: 0.5, gain: 1 }, p);
          this.noise(d, { filter: 'bandpass', from: 420, to: 3600, dur: 0.34, gain: 0.9, q: 0.8 }, p);
          this.noise(d, { filter: 'highpass', from: 2600, to: 1200, dur: 0.95, gain: 0.22 }, p);
          if (ev.hits > 2) [392, 587, 880].forEach((f, i) => this.tone(d, { type: 'triangle', from: f, to: f * 1.02, dur: 0.16, gain: 0.26, delay: 0.05 + i * 0.055 }));
        });
        break;
      case 'land':
        play('land', 70, ev.x, ev.y, ev.heavy ? 0.6 : 0.35, (d, p) => { this.tone(d, { type: 'sine', from: ev.heavy ? 88 : 150, to: 40, dur: 0.18, gain: 0.8 }, p); this.noise(d, { filter: 'lowpass', from: 900, to: 120, dur: 0.16, gain: 0.6 }, p); });
        break;
      case 'splash':
        play('splash', 50, ev.x, ev.y, 0.9, (d, p) => { this.noise(d, { filter: 'lowpass', from: 2200, to: 80, dur: 0.5, gain: 1 }, p); this.tone(d, { type: 'sine', from: 90, to: 30, dur: 0.42, gain: 0.9 }, p); });
        break;
      case 'death':
        this.wreck(ev, sim, viewer);
        break;
      case 'complete':
        this.finished(ev, sim, viewer, heard(ev.x, ev.y));
        break;
      case 'trained':
        if (ev.owner === viewer && this.ready('trained', 100)) {
          const d = this.out('ui', 0.4, 0);
          this.tone(d, { type: 'triangle', from: 587, to: 587, dur: 0.1, gain: 0.35 });
          this.tone(d, { type: 'triangle', from: 880, to: 880, dur: 0.14, gain: 0.35, delay: 0.08 });
        }
        break;
      case 'crack':
        // Dry snaps, further and further apart, over a growl that rises.
        play('crack', 300, ev.x, ev.y, 0.9, (d, p) => {
          this.tone(d, { type: 'triangle', from: 34, to: 62, dur: 1.5, gain: 0.55 }, p);
          this.noise(d, { filter: 'lowpass', from: 120, to: 340, dur: 1.5, gain: 0.5 }, p);
          [0, 0.07, 0.19, 0.24, 0.46, 0.83].forEach((delay, i) => { this.noise(d, { filter: 'bandpass', from: 2600 - i * 240, to: 900, dur: 0.05, gain: 0.8, q: 2.2, delay }, p); this.tone(d, { type: 'square', from: 310 - i * 24, to: 80, dur: 0.045, gain: 0.2, delay }, p); });
        });
        break;
      case 'subside':
        play('subside', 300, ev.x, ev.y, 1, (d, p) => {
          this.tone(d, { type: 'sine', from: 96, to: 22, dur: 0.95, gain: 1 }, p);
          this.noise(d, { filter: 'lowpass', from: 900, to: 50, dur: 1.1, gain: 1 }, p);
          this.tone(d, { type: 'triangle', from: 70, to: 26, dur: 0.8, gain: 0.7 }, p);
          [0.05, 0.13, 0.22, 0.36, 0.55, 0.78].forEach((delay, i) => this.noise(d, { filter: 'bandpass', from: 900 - i * 110, to: 240, dur: 0.08, gain: 0.55 - i * 0.06, q: 1.4, delay }, p));
          // The more fall in, the lower the drum that follows.
          if (ev.ids && ev.ids.length > 1) this.tone(d, { type: 'sine', from: 180 - Math.min(80, ev.ids.length * 9), to: 40, dur: 0.4, gain: 0.8, delay: 0.09 }, p);
        });
        break;
      case 'flood':
        // It concerns the whole map, so it is heard wherever one looks: a horn that swells, then the roar.
        play(`flood-${ev.phase}`, 1000, this.listenerX, this.listenerY, ev.phase === 'warn' ? 0.55 : 0.75, (d, p) => {
          if (ev.phase === 'warn') { for (const [f, delay] of [[196, 0], [196, 0.42], [294, 0.84]] as const) { this.tone(d, { type: 'triangle', from: f * 0.98, to: f, dur: 0.36, gain: 0.5, delay }, p); this.tone(d, { type: 'sine', from: f / 2, to: f / 2, dur: 0.38, gain: 0.5, delay }, p); } this.noise(d, { filter: 'bandpass', from: 260, to: 900, dur: 1.6, gain: 0.3, q: 0.7 }, p); }
          else { this.noise(d, { filter: 'bandpass', from: 240, to: 1500, dur: 2.6, gain: 0.8, q: 0.5 }, p); this.noise(d, { filter: 'lowpass', from: 520, to: 90, dur: 3.4, gain: 0.8 }, p); this.tone(d, { type: 'sine', from: 44, to: 70, dur: 2.4, gain: 0.7 }, p); }
        });
        break;
      case 'swept':
        play('swept', 140, ev.x, ev.y, 0.95, (d, p) => { this.noise(d, { filter: 'highpass', from: 700, to: 2400, dur: 0.4, gain: 0.7 }, p); this.tone(d, { type: 'sine', from: 210, to: 60, dur: 0.3, gain: 0.8 }, p); });
        break;
      case 'refill':
        play('refill', 160, ev.x, ev.y, 0.6, (d, p) => { [392, 523, 659].forEach((f, i) => this.tone(d, { type: 'sine', from: f * 0.94, to: f, dur: 0.16, gain: 0.35, delay: i * 0.07 }, p)); this.noise(d, { filter: 'bandpass', from: 500, to: 1900, dur: 0.4, gain: 0.3, q: 1.2 }, p); });
        break;
      case 'wave':
        play('wave', 100, ev.x, ev.y, 1, (d) => { this.tone(d, { type: 'sine', from: 60, to: 320, dur: 0.5, gain: 0.8 }); this.tone(d, { type: 'triangle', from: 1200, to: 300, dur: 0.6, gain: 0.35 }); this.noise(d, { filter: 'bandpass', from: 400, to: 2600, dur: 0.55, gain: 0.7 }); });
        break;
      case 'compact':
        play('compact', 420, ev.x, ev.y, 0.7, (d, p) => { this.tone(d, { type: 'sine', from: 75, to: 30, dur: 0.4, gain: 0.9 }, p); this.noise(d, { filter: 'lowpass', from: 700, to: 80, dur: 0.35, gain: 0.7 }, p); });
        break;
      case 'recompile':
        play('recompile', 400, ev.x, ev.y, 0.5, (d) => { [420, 330, 247].forEach((f, i) => this.tone(d, { type: 'square', from: f, to: f * 0.9, dur: 0.1, gain: 0.3, delay: i * 0.11 })); });
        break;
      case 'landed':
        play('landed', 100, ev.x, ev.y, 0.9, (d) => { this.noise(d, { filter: 'bandpass', from: 3200, to: 300, dur: 0.35, gain: 0.7 }); this.tone(d, { type: 'square', from: 220, to: 660, dur: 0.2, gain: 0.3 }); });
        break;
      case 'collapse':
        play('collapse', 250, ev.x, ev.y, 0.6, (d) => { [1319, 988, 659, 440].forEach((f, i) => this.tone(d, { type: 'square', from: f, to: f * 0.7, dur: 0.08, gain: 0.22, delay: i * 0.07 })); });
        break;
      case 'mine':
        play('mine', 110, ev.x, ev.y, 0.1, (d, p) => this.tone(d, { type: 'triangle', from: 1700, to: 1100, dur: 0.05, gain: 0.5 }, p));
        break;
      case 'runaway':
        play('runaway', 200, ev.x, ev.y, 0.5, (d, p) => { [900, 1340, 610].forEach((f, i) => this.tone(d, { type: 'square', from: f, to: f * 0.8, dur: 0.07, gain: 0.3, delay: i * 0.08 }, p)); });
        break;
      case 'overheat':
        play('overheat', 100, ev.x, ev.y, 0.7, (d) => { this.noise(d, { filter: 'highpass', from: 700, to: 4200, dur: 0.9, gain: 0.5 }); this.tone(d, { type: 'square', from: 520, to: 90, dur: 0.6, gain: 0.25 }); });
        break;
      case 'mode':
        if (ev.mode === 'burrowing' || ev.mode === 'surfacing') {
          play('burrow', 80, ev.x, ev.y, 0.55, (d, p) => { this.noise(d, { filter: 'lowpass', from: ev.mode === 'burrowing' ? 1100 : 260, to: ev.mode === 'burrowing' ? 160 : 1100, dur: 0.7, gain: 0.8 }, p); });
          break;
        }
        if (ev.mode === 'burrowed') break;
        play('mode', 80, ev.x, ev.y, 0.5, (d) => { this.tone(d, { type: 'square', from: 110, to: 210, dur: 0.22, gain: 0.25 }); this.noise(d, { filter: 'bandpass', from: 600, to: 1400, dur: 0.2, gain: 0.5 }); });
        break;
      case 'wall':
        play('wall', 80, ev.x, ev.y, 0.7, (d) => { this.tone(d, { type: 'sine', from: 220, to: 880, dur: 0.4, gain: 0.5 }); this.tone(d, { type: 'triangle', from: 330, to: 1320, dur: 0.4, gain: 0.3 }); });
        break;
      case 'spike':
        play('spike', 80, ev.x0, ev.y0, 0.7, (d, p) => {
          this.noise(d, { filter: 'bandpass', from: 700, to: 2600, dur: 0.22, gain: 0.8 }, p);
          [0, 0.05, 0.1].forEach((delay, i) => this.tone(d, { type: 'triangle', from: 520 + i * 180, to: 160, dur: 0.12, gain: 0.35, delay }, p));
        });
        break;
      case 'miss':
        play('miss', 90, ev.x, ev.y, 0.25, (d, p) => this.noise(d, { filter: 'bandpass', from: 900, to: 4200, dur: 0.1, gain: 0.7, q: 3 }, p));
        break;
      case 'mutate':
        play('mutate', 100, ev.x, ev.y, 0.6, (d, p) => {
          this.tone(d, { type: 'sine', from: 140, to: 420, dur: 0.45, gain: 0.45 }, p);
          [660, 880, 1320].forEach((f, i) => this.tone(d, { type: 'triangle', from: f * 0.9, to: f, dur: 0.12, gain: 0.2, delay: 0.12 + i * 0.09 }, p));
        });
        break;
      case 'wallHit':
        play('wallHit', 60, ev.x, ev.y, 0.4, (d, p) => this.tone(d, { type: 'sine', from: 900, to: 500, dur: 0.12, gain: 0.5 }, p));
        break;
      default:
        break;
    }
  }
}
