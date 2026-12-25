import type { CommsView, Mood } from '../machine';

/** What the ear hears of a recording just now, all from 0 to 1; `bars` are 16 bands from low to high. */
export interface Voice { level: number; low: number; high: number; bars: ArrayLike<number> }

/** One moment of the play: everything the renderer needs besides the figure itself. Angles in radians, ways in cm. */
export interface Act {
  time: number;
  body: { yaw: number; pitch: number; roll: number; y: number; z: number };
  head: { yaw: number; pitch: number; roll: number };
  /** Parts of a face, 0 at rest: open mouth, spread (+) or round (-) lips, closed lids, brows down (+), a curled lip. */
  jaw: number; wide: number; lids: number; brow: number; snarl: number;
  /** Where the eyes look, relative to the head: right, up. */
  gaze: [number, number];
  /** Lamps of the figure: how bright, how far towards the colour of an attack, all in one point (the filter of the stochastics). */
  glow: number; flash: number; joined: number; pattern: number; bars: Float32Array;
  key: number; rim: number; alarm: number; zoom: number; shake: [number, number];
  tear: number; fringe: number; snow: number; red: number; heat: number; crack: number; ring: number; weak: number; launch: number; voice: number; contrast: number;
}

const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth wandering between -1 and 1. */
const drift = (t: number, salt: number): number => { const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f); return (hash(i + salt * 57) * (1 - k) + hash(i + 1 + salt * 57) * k) * 2 - 1; };
const bell = (x: number, w: number): number => (x < 0 || x > w ? 0 : Math.sin((x / w) * Math.PI));
const decay = (x: number, rate: number): number => (x < 0 ? 0 : Math.exp(-x * rate));

/** What the visor of the agents shows, see `leds` in shaders.ts. */
const PATTERN: Record<Mood, number> = { IDLE: 0, SELECT: 0, MOVE: 6, ATTACK: 2, WARNING: 3, ANNOYED: 4, ULTIMATE: 5 };

interface Aim { yaw: number; pitch: number; roll: number; z: number; y: number; body: number; lids: number; brow: number; snarl: number; jaw: number; wide: number; contact: number; glow: number; flash: number; key: number; rim: number; zoom: number; contrast: number }
const REST: Aim = { yaw: 0, pitch: 0, roll: 0, z: 0, y: 0, body: 0, lids: 0.22, brow: 0.32, snarl: 0, jaw: 0, wide: 0, contact: 0, glow: 0.75, flash: 0, key: 1, rim: 1, zoom: 1, contrast: 0.25 };
const AIMS: Record<Mood, Partial<Aim>> = {
  IDLE: {},
  // Looks up into the camera.
  SELECT: { yaw: -0.2, pitch: -0.02, brow: -0.25, lids: 0, contact: 1, glow: 1.15, rim: 1.2 },
  MOVE: { yaw: 0.14, pitch: 0.05, z: 1.2, lids: 0.16, brow: 0.35, glow: 1, zoom: 1.03, contrast: 0.45 },
  ATTACK: { yaw: -0.1, pitch: 0.11, z: 3.4, body: -0.05, lids: 0.24, brow: 1, snarl: 0.75, jaw: 0.25, wide: 0.45, contact: 0.75, glow: 1.7, flash: 1, key: 1.12, rim: 1.5, zoom: 1.09, contrast: 0.7 },
  ANNOYED: { yaw: -0.26, pitch: 0.03, roll: 0.2, z: 1.6, lids: 0.42, brow: 0.75, snarl: 0.35, wide: 0.3, contact: 1, glow: 0.85, zoom: 1.07, contrast: 0.4 },
  WARNING: { yaw: 0.1, pitch: -0.06, z: -1.2, body: 0.07, lids: 0, brow: -0.55, jaw: 0.22, wide: 0.3, glow: 1.2, flash: 0.25, key: 0.62, rim: 0.7, zoom: 1.02, contrast: 0.55 },
  ULTIMATE: { yaw: -0.16, pitch: -0.1, z: 3, y: 0.4, lids: 0.05, brow: 0.7, snarl: 0.5, jaw: 0.35, wide: 0.2, contact: 0.9, glow: 2.4, flash: 0.8, key: 1.25, rim: 2.1, zoom: 1.16, contrast: 0.75 },
};

/**
 * Turns the state of the comms into movement. The state machine decides, this only plays: it follows its clock, so that
 * a paused game shows a still picture, and everything it does flows from where it was before.
 */
export class Performer {
  private readonly now: Aim = { ...REST };
  private mouth = 0; private spread = 0; private teeth = 0;
  private readonly heard = new Float32Array(16);
  private last = -1;
  constructor(private readonly salt = 1) {}

  /** `calm` is the wish for less motion: no shaking, no tearing, no flicker. */
  step(v: CommsView, voice: Voice | null, calm = false): Act {
    const t = v.time, first = this.last < 0 || t < this.last, dt = first ? 0 : Math.min(0.1, t - this.last), { now, salt } = this;
    this.last = t;
    const aim: Aim = { ...REST, ...AIMS[v.mood] };
    const quick = v.mood === 'IDLE' ? 3.2 : v.mood === 'MOVE' ? 9 : 13;
    for (const k of Object.keys(aim) as (keyof Aim)[]) now[k] = first ? aim[k] : now[k] + (aim[k] - now[k]) * (1 - Math.exp(-dt * quick));

    // ---- speech ----
    let open = 0, wide = 0, level = 0;
    const bars = this.heard;
    if (v.talking && voice) { level = voice.level; open = Math.min(1, voice.low * 1.25); wide = (voice.high - voice.low * 0.55) * 1.3; } else if (v.talking) {
      // No recording: about six syllables a second, some of them swallowed.
      const beat = t * 6.1 + salt, i = Math.floor(beat), loud = 0.35 + 0.65 * hash(i + 3);
      open = Math.sin((beat - i) * Math.PI) ** 1.4 * loud * (hash(i * 1.7) > 0.14 ? 1 : 0.1); wide = hash(i + 9) * 1.4 - 0.7; level = open;
    }
    const chase = (from: number, to: number, up: number, down: number): number => (first ? to : from + (to - from) * (1 - Math.exp(-dt * (to > from ? up : down))));
    this.mouth = chase(this.mouth, open, 38, 20);
    this.spread = chase(this.spread, v.talking ? wide : 0, 22, 14);
    this.teeth = chase(this.teeth, v.talking ? 1 : 0, 14, 9);
    for (let i = 0; i < 16; i++) bars[i] = chase(bars[i], v.talking ? (voice ? voice.bars[i] : level * (0.4 + 0.6 * hash(i + Math.floor(t * 14))) * (1 - i / 22)) : 0, 40, 16);

    // ---- small life ----
    const breath = Math.sin(t * 1.55 + salt), beats = t / 3.7 + salt * 0.31, blinkAt = Math.floor(beats), since = (beats - blinkAt) * 3.7 - hash(blinkAt + salt) * 2.6;
    const blink = bell(since, 0.17), dart = Math.floor(t / 1.3 + salt * 0.7), away = 1 - now.contact;
    const nod = v.mood === 'ULTIMATE' ? 0 : bell(v.answered, 0.42) * (v.mood === 'MOVE' ? 0.17 : 0.1);
    const speak = this.mouth * 0.05 - 0.02 * this.teeth;
    const head = {
      yaw: now.yaw + 0.055 * drift(t * 0.42, salt) + 0.03 * this.teeth * drift(t * 2.3, salt + 3),
      pitch: now.pitch + 0.014 * breath + 0.022 * drift(t * 0.36, salt + 1) + nod - speak,
      roll: now.roll + 0.018 * drift(t * 0.31, salt + 2) + 0.03 * this.teeth * drift(t * 1.9, salt + 4),
    };
    const body = { yaw: now.body + 0.012 * drift(t * 0.25, salt + 5), pitch: 0.012 * breath + now.z * 0.014, roll: 0.008 * drift(t * 0.3, salt + 6), y: 0.16 * breath + now.y, z: now.z };
    const act: Act = {
      time: t, head, body, bars,
      jaw: Math.max(this.mouth * 0.85, now.jaw * (1 - 0.5 * this.teeth)), wide: now.wide + this.spread * 0.8, lids: Math.max(blink, now.lids), brow: now.brow + 0.18 * this.mouth, snarl: now.snarl,
      // Into the camera the eyes turn against the head; otherwise they jump from one thing to the next.
      gaze: [now.contact * -(0.5 + now.yaw) + away * (hash(dart + salt) * 0.5 - 0.3), away * (hash(dart + 40 + salt) * 0.16 - 0.06)],
      glow: now.glow * (1 + 0.45 * this.mouth) + 0.05 * breath, flash: now.flash, joined: v.converged ? 1 : 0, pattern: v.talking && v.mood !== 'WARNING' ? 1 : PATTERN[v.mood],
      key: now.key, rim: now.rim, alarm: 0, zoom: now.zoom, shake: [0, 0], contrast: now.contrast,
      tear: 0, fringe: 0.25, snow: 0, red: 0, heat: 0, crack: 0, ring: 0, weak: v.foe ? 1 : v.subject === null && v.mood !== 'ULTIMATE' ? 0.4 : 0, launch: 0, voice: this.teeth,
    };

    // ---- events ----
    const jolt = (size: number, hz = 24): void => { if (!calm) { const i = Math.floor(t * hz); act.shake[0] += (hash(i) * 2 - 1) * size; act.shake[1] += (hash(i + 71) * 2 - 1) * size; } };
    if (v.opened < 0.3) { act.snow = decay(v.opened, 16) * 0.75; act.tear = calm ? 0 : decay(v.opened, 12) * 0.8; }
    if (v.mood === 'ATTACK') { const k = decay(v.age, 7); act.glow += 1.2 * k; act.jaw = Math.max(act.jaw, 0.75 * decay(v.age, 5)); jolt(0.5 * k); }
    if (v.mood === 'MOVE') jolt(0.16 * decay(v.age, 9));
    if (v.mood === 'ANNOYED') {
      // The head comes over with a jerk, the eyes roll once, and the signal tears.
      head.yaw += 0.1 * Math.sin(v.age * 15) * decay(v.age, 3.4);
      act.gaze[1] += 0.42 * bell(v.age - 0.3, 0.8);
      if (!calm) { const burst = hash(Math.floor(t * 5)) > 0.52 ? 1 : 0.12; act.tear = Math.max(act.tear, 0.55 * burst * (0.4 + decay(v.age, 1.2))); act.fringe += 1.3 * burst; act.snow = Math.max(act.snow, 0.1 * burst); }
    }
    if (v.mood === 'WARNING') {
      const pulse = calm ? 0.7 : 0.5 + 0.5 * Math.sin(t * 13), hit = v.trouble === 'hurt' ? decay(v.age, 3) : 0.12;
      act.alarm = 0.35 + 1.5 * pulse; act.red = 0.3 + 0.35 * pulse; jolt(0.18 + 0.85 * hit);
      // Turns away from the blow and squints.
      head.yaw += 0.2 * decay(v.age, 5); head.roll -= 0.13 * decay(v.age, 4) * (v.trouble === 'hurt' ? 1 : 0.3); act.lids = Math.max(act.lids, 0.85 * decay(v.age, 6));
      if (!calm) act.fringe += 0.6 * hit;
      if (v.trouble === 'heat') { act.heat = 1; act.alarm *= 1.2; }
      if (v.trouble === 'ood') { act.fringe += calm ? 0.8 : 2.4; act.tear = calm ? 0 : Math.max(act.tear, 0.75); }
      if (v.trouble === 'fracture') act.crack = calm ? 0.8 : 0.55 + 0.45 * pulse;
      if (v.trouble === 'exposed') act.ring = 1;
    }
    if (v.mood === 'ULTIMATE') { act.launch = Math.min(1, v.age * 4) * (1 - Math.min(1, Math.max(0, v.age - 2) / 0.5)); act.glow += 1.4 * decay(v.age, 2.4); jolt(0.34 * decay(v.age, 1.6)); act.jaw = Math.max(act.jaw, 0.6 * decay(v.age - 0.15, 2)); act.fringe += 0.5; }
    return act;
  }
}
