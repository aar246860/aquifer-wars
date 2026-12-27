import { BUILDINGS, type BuildingType, type FactionId } from '../data';
import type { Sim } from '../engine/sim';
import type { Building } from '../engine/types';
import { beats } from '../render/construct/beats';
import type { Noise, Part, Tone } from './wreck';

/**
 * What a building site sounds like. Every school builds in its own way: glass and brass that find their chord, steel and welding torches,
 * static that clears into a hum, and a rumble under crystals that come to agree on one note.
 */
const tone = (type: OscillatorType, from: number, to: number, delay: number, dur: number, gain: number): Tone => ({ type, from, to, dur, gain, delay });
const noise = (filter: BiquadFilterType, from: number, to: number, delay: number, dur: number, gain: number, q = 0.8): Noise => ({ filter, from, to, dur, gain, q, delay });
/** Struck glass with a little brass in it: the note, and two partials above it that do not fit, as in every bell. */
const chime = (f: number, delay: number, dur: number, gain: number): Tone[] => [tone('sine', f, f, delay, dur, gain), tone('sine', f * 2.76, f * 2.75, delay, dur * 0.34, gain * 0.2), tone('triangle', f / 2, f / 2, delay, dur * 0.6, gain * 0.22)];
/** Steel on steel. */
const clank = (f: number, delay: number, gain: number): Part[] => [tone('square', f, f * 0.93, delay, 0.06, gain * 0.3), tone('triangle', f * 1.47, f * 1.44, delay, 0.16, gain * 0.45), noise('bandpass', 2600, 1100, delay, 0.05, gain, 1.4)];

export type Moment = 'found' | 'lay' | 'step' | 'near' | 'done' | 'gone';
/** How loud each is on the battlefield. Always below a shot nearby: whoever fights hears the fight. */
export const SITE_LOUD: Readonly<Record<Moment, number>> = { found: 0.5, lay: 0.2, step: 0.26, near: 0.3, done: 0.62, gone: 0.5 };
/** Seconds after the last stroke of work at which it is seen to be over. */
const LOCK = 0.12;
/** While the foundation is laid: shares of the work. */
const LAID = [0.06, 0.115, 0.17] as const;

/** Five notes that go with one another in any order: D, E, F sharp, A, B, up over two octaves. */
const SCALE = [293.7, 329.6, 370, 440, 493.9, 587.3, 659.3, 740, 880, 987.8] as const;

/** `k`: how much of the work is done, 0-1; `i`: which step it is; `big`: a hall. */
export const SITE_SOUNDS: Readonly<Record<FactionId, Readonly<Record<Moment, (k: number, i: number, big: boolean) => readonly Part[]>>>> = {
  analyticals: {
    // Rings click onto the ground from the outside in, each a little higher.
    found: () => [0, 1, 2, 3].flatMap((i) => [tone('sine', 440 * 1.31 ** i, 440 * 1.31 ** i, 0.1 + i * 0.16, 0.34, 0.24 - i * 0.03), noise('bandpass', 3200, 2400, 0.1 + i * 0.16, 0.025, 0.3, 3)]),
    // Ticks go around the dial.
    lay: (_k, i) => Array.from({ length: 5 }, (_, j) => noise('bandpass', 2300 + 260 * i, 1800, j * 0.13, 0.022, 0.5, 5)),
    step: (k) => { const f = SCALE[Math.min(SCALE.length - 1, Math.floor(k * SCALE.length))]; return [...chime(f, 0, 0.62, 0.3), noise('bandpass', 2700, 1900, 0, 0.03, 0.3, 2.5)]; },
    // The outer rings draw in.
    near: () => [noise('bandpass', 700, 2100, 0, 0.3, 0.2, 4), ...chime(440, 0.24, 0.5, 0.26)],
    done: (_k, _i, big) => [noise('bandpass', 2400, 1500, LOCK, 0.05, 0.7, 1.6), tone('sine', 73.4, 73.4, LOCK, big ? 1.5 : 0.9, 0.55), ...[293.7, 440, 587.3, 740].flatMap((f, i) => [tone('sine', f, f, LOCK + i * 0.028, 1.5 - i * 0.16, 0.3 - i * 0.035), tone('sine', f * 2.003, f * 2.003, LOCK + i * 0.028, 0.5, 0.05)])],
    gone: () => [...[740, 587, 440, 330].map((f, i) => tone('sine', f, f * 0.94, i * 0.07, 0.3, 0.26)), noise('highpass', 4200, 2600, 0, 0.16, 0.22), noise('lowpass', 700, 160, 0.16, 0.3, 0.4)],
  },
  numerics: {
    // The deck comes down, and the first posts are bolted to it.
    found: (_k, _i, big) => [tone('sine', big ? 74 : 92, 30, 0.3, 0.5, 1), noise('lowpass', 1100, 70, 0.3, 0.4, 1), tone('square', 196, 150, 0.3, 0.09, 0.22), ...clank(330, 0.95, 0.42), ...clank(392, 1.25, 0.34)],
    // Posts and bars go up and are bolted.
    lay: (_k, i) => [...clank(294 + 49 * i, 0, 0.8), ...clank(262 + 58 * i, 0.34, 0.6), noise('bandpass', 1900, 2600, 0.12, 0.16, 0.24, 6)],
    // A block drops into its cell; then the arc spits along its edge.
    step: (_k, i) => [...clank(210 + ((i * 7) % 5) * 26, 0, 0.75), tone('sine', 120, 48, 0, 0.14, 0.6), ...(i % 2 ? [] : [0.1, 0.19, 0.33, 0.41, 0.58].map((d, j) => noise('bandpass', 5200 - j * 300, 3600, d, 0.075, 0.6, 2.2))), ...(i % 2 ? [] : [tone('sawtooth', 100, 98, 0.1, 0.55, 0.09)])],
    near: () => [noise('highpass', 2600, 4200, 0, 0.55, 0.3), noise('highpass', 3000, 4600, 0.4, 0.45, 0.24), ...clank(262, 0.2, 0.4)],
    done: (_k, _i, big) => [noise('highpass', 3400, 1700, 0, 0.6, 0.42), tone('sine', big ? 78 : 96, 27, LOCK, big ? 0.75 : 0.55, 1), noise('lowpass', 1500, 60, LOCK, 0.4, 1), tone('square', 165, 158, LOCK, 0.1, 0.26), ...clank(247, LOCK + 0.17, 0.7), noise('highpass', 2200, 5200, 0.42, 0.5, 0.16)],
    gone: () => [...clank(294, 0, 0.6), ...clank(220, 0.13, 0.6), noise('lowpass', 1200, 70, 0.22, 0.6, 0.9), tone('sine', 100, 30, 0.24, 0.45, 0.8), ...clank(180, 0.42, 0.4)],
  },
  agents: {
    // Four brackets lock, and grains of static start to fall.
    found: () => [...[0, 1, 2, 3].map((i) => tone('triangle', 1175, 880, 0.12 + i * 0.13, 0.03, 0.32)), ...[0.5, 0.56, 0.66, 0.71, 0.84, 0.95].map((d, i) => noise('bandpass', 5200 - i * 430, 3000, d, 0.03, 0.34, 2))],
    lay: (_k, i) => Array.from({ length: 7 }, (_, j) => noise('bandpass', 5400 - ((i * 5 + j * 3) % 7) * 420, 2600, j * 0.07 + 0.02 * ((i + j) % 3), 0.026, 0.5, 2.2)),
    // Every epoch there is less static and more of the hum.
    step: (k, i) => [...Array.from({ length: Math.max(1, Math.round(6 * (1 - k))) }, (_, j) => noise('bandpass', 4600 - ((i * 7 + j * 5) % 9) * 260, 2200, j * 0.036, 0.024, 0.42 * (1 - 0.6 * k), 2.4)), tone('sine', 110, 110, 0.02, 0.5 + 0.4 * k, 0.12 + 0.34 * k), tone('triangle', 220, 220, 0.02, 0.26, 0.05 + 0.1 * k)],
    near: () => [tone('sine', 660, 220, 0, 0.8, 0.12), noise('bandpass', 5200, 1300, 0, 0.8, 0.12, 5), tone('sine', 110, 110, 0, 0.9, 0.36)],
    done: (_k, _i, big) => [tone('triangle', 988, 988, 0, 0.045, 0.34), tone('triangle', 1319, 1319, 0.075, 0.16, 0.3), noise('highpass', 5200, 3800, 0.075, 0.02, 0.4), tone('sine', 55, 55, 0.05, big ? 1.4 : 0.95, 0.8), tone('sine', 110, 110, 0.05, 1.1, 0.4), tone('triangle', 165, 165, 0.05, 0.7, 0.1)],
    gone: () => [...[0, 1, 2, 3, 4].map((i) => noise('bandpass', 3000 + i * 500, 1500, i * 0.05, 0.035, 0.42, 2)), tone('sine', 220, 45, 0, 0.5, 0.42), tone('triangle', 660, 120, 0, 0.3, 0.14)],
  },
  stochastics: {
    // Something moves below, and the ground gives.
    found: (_k, _i, big) => [noise('lowpass', 150, 60, 0, big ? 1.9 : 1.4, 1), tone('sine', 46, 31, 0, 1.3, 0.8), ...[0.03, 0.14, 0.2, 0.41].map((d, i) => noise('bandpass', 1500 - i * 210, 420, d, 0.06, 0.6, 1.8))],
    lay: (_k, i) => [noise('lowpass', 170, 80, 0, 1.2, 1), tone('sine', 41 + 3 * i, 35, 0, 1.1, 0.6), noise('bandpass', 1300 + 170 * i, 420, 0.22, 0.06, 0.6, 2)],
    // Four voices around one note; the more is known, the closer they are.
    step: (k, i) => [noise('lowpass', 420, 90, 0, 0.32, 0.6), ...[-1, 0.8, -0.45, 1.3].map((side, j) => { const f = 554.4 * (1 + side * 0.24 * (1 - k) * (0.7 + 0.12 * ((i * 3 + j) % 5))); return tone('sine', f, f * 1.003, 0.03 + j * 0.034 * (1 - 0.7 * k), 0.42, 0.13); })],
    near: () => [noise('lowpass', 120, 240, 0, 1.1, 0.8), ...[0, 1, 2, 3].map((j) => tone('sine', 530 + j * 17, 554, j * 0.05, 0.9, 0.09))],
    // They fall into each other, and there is one note.
    done: (_k, _i, big) => [...[392, 466, 659, 784].map((f) => tone('sine', f, 554.4, 0, 0.13, 0.2)), noise('bandpass', 2300, 700, 0.13, 0.055, 1, 1.2), tone('sine', big ? 118 : 138, 34, 0.13, big ? 0.8 : 0.6, 1), noise('lowpass', 900, 60, 0.13, 0.55, 0.8), tone('sine', 277.2, 277.2, 0.13, 1.2, 0.34), tone('sine', 554.4, 554.4, 0.13, 0.8, 0.2)],
    gone: () => [noise('lowpass', 900, 70, 0, 0.7, 0.9), tone('sine', 90, 32, 0, 0.5, 0.7), ...[620, 480, 390, 700].map((f, i) => tone('sine', f, f * 0.7, i * 0.06, 0.24, 0.14))],
  },
};

export interface SiteCue { key: string; gap: number; x: number; y: number; loud: number; /** Seconds until what is meant arrives. */ lag: number; parts: readonly Part[] }

/** Follows the work on every building and says what is to be heard. It reads the match and changes nothing. */
export class SiteSounds {
  private readonly last = new Map<number, number>();

  /** Unfinished at the tick before: once it is gone from the match nothing else tells. */
  has(id: number): boolean { return this.last.has(id); }

  /** After the events of a tick have been read. */
  update(sim: Sim, play: (cue: SiteCue, b: Building) => void): void {
    for (const id of this.last.keys()) if (sim.buildings.get(id)?.done !== false) this.last.delete(id);
    for (const b of sim.buildings.values()) {
      if (b.done) continue;
      // Work that was going on before anybody listened makes no noise afterwards.
      const p = b.progress, was = this.last.get(b.id) ?? (p < 0.02 ? -1 : p);
      this.last.set(b.id, p);
      if (p <= was) continue;
      if (was < 0) { play(siteCue(b.type, 'found', b.x, b.y, 0, 0), b); continue; }
      const l = LAID.findIndex((a) => a > was && a <= p);
      if (l >= 0) play(siteCue(b.type, 'lay', b.x, b.y, 0, l), b);
      const { at } = beats(b.type), i = at.findIndex((a) => a > was && a <= p);
      if (i >= 0) play(siteCue(b.type, 'step', b.x, b.y, i / at.length, i), b);
      if (was < 0.89 && p >= 0.89) play(siteCue(b.type, 'near', b.x, b.y, 1, 0), b);
    }
  }
}

export function siteCue(type: BuildingType, moment: Moment, x: number, y: number, k = 1, i = 0): SiteCue {
  const { faction, role } = BUILDINGS[type];
  return { key: `site-${faction}-${moment}`, gap: moment === 'step' ? 110 : 60, x, y, loud: SITE_LOUD[moment], lag: moment === 'step' ? beats(type).lag : 0, parts: SITE_SOUNDS[faction][moment](k, i, role === 'hall') };
}
