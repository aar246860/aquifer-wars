import { BUILDINGS, UNITS, type BuildingType, type FactionId, type UnitType } from '../data';

export interface Tone { type: OscillatorType; from: number; to: number; dur: number; gain: number; delay?: number }
export interface Noise { filter: BiquadFilterType; from: number; to: number; dur: number; gain: number; q?: number; delay?: number }
export type Part = Tone | Noise;
export type WreckSize = 'light' | 'heavy' | 'building' | 'hall';

const tone = (type: OscillatorType, from: number, to: number, delay: number, dur: number, gain: number): Tone => ({ type, from, to, dur, gain, delay });
const noise = (filter: BiquadFilterType, from: number, to: number, delay: number, dur: number, gain: number, q = 0.8): Noise => ({ filter, from, to, dur, gain, q, delay });

/** What is heard when something falls apart: every faction is made of something else. */
export const WRECKS: Readonly<Record<FactionId, Readonly<Record<WreckSize, readonly Part[]>>>> = {
  // Glass shatters and its ring slides down; halls are stone, with a bell inside.
  analyticals: {
    light: [noise('highpass', 5200, 3000, 0, 0.09, 0.36), tone('sine', 3100, 2300, 0, 0.12, 0.24), tone('sine', 2350, 1150, 0.03, 0.22, 0.24)],
    heavy: [noise('highpass', 4200, 2400, 0, 0.14, 0.39), tone('sine', 2640, 1900, 0, 0.18, 0.22), tone('sine', 1980, 900, 0.06, 0.4, 0.25), tone('triangle', 880, 330, 0.08, 0.42, 0.22), noise('highpass', 6000, 4200, 0.2, 0.2, 0.17)],
    building: [noise('lowpass', 1100, 120, 0, 0.7, 1), tone('sine', 196, 185, 0.05, 1.1, 0.7), tone('sine', 523, 494, 0.05, 0.8, 0.28), noise('lowpass', 800, 140, 0.25, 0.4, 0.7), noise('lowpass', 620, 90, 0.55, 0.6, 0.6), noise('highpass', 5200, 3400, 0.08, 0.25, 0.3)],
    hall: [noise('lowpass', 1200, 60, 0, 1.2, 0.75), tone('sine', 98, 92, 0.05, 1.9, 0.68), tone('sine', 247, 233, 0.05, 1.6, 0.3), tone('sine', 587, 523, 0.05, 1.1, 0.19), noise('lowpass', 900, 120, 0.4, 0.5, 0.6), noise('lowpass', 700, 70, 0.85, 1.1, 0.6), noise('highpass', 5200, 2800, 0.1, 0.5, 0.22), tone('sine', 131, 87, 0.9, 1.1, 0.38)],
  },
  // Plate caves in and pressure escapes; frames bend, come down and scatter.
  numerics: {
    light: [noise('lowpass', 1000, 130, 0, 0.13, 1.5), tone('square', 210, 75, 0, 0.12, 0.52), noise('highpass', 2600, 4800, 0.07, 0.18, 0.45)],
    heavy: [noise('lowpass', 900, 70, 0, 0.32, 1.2), tone('sine', 110, 34, 0, 0.35, 0.96), tone('square', 330, 95, 0.02, 0.16, 0.36), noise('highpass', 1800, 4600, 0.12, 0.38, 0.42), tone('square', 520, 210, 0.2, 0.09, 0.24)],
    building: [tone('sawtooth', 140, 62, 0, 0.5, 0.3), noise('bandpass', 500, 1300, 0, 0.42, 0.6, 4), noise('lowpass', 1500, 50, 0.35, 0.85, 1), tone('sine', 95, 28, 0.35, 0.7, 0.9), tone('square', 620, 240, 0.62, 0.08, 0.2), tone('square', 480, 170, 0.8, 0.09, 0.18)],
    hall: [tone('sawtooth', 120, 44, 0, 0.8, 0.28), noise('bandpass', 380, 1500, 0, 0.6, 0.56, 4), noise('lowpass', 1600, 40, 0.5, 1.5, 0.8), tone('sine', 85, 24, 0.5, 1.2, 0.8), noise('lowpass', 900, 60, 1, 0.9, 0.64), tone('square', 620, 240, 0.9, 0.08, 0.16), tone('square', 480, 170, 1.15, 0.09, 0.16), tone('square', 390, 130, 1.45, 0.1, 0.14)],
  },
  // The signal breaks up and its pitch falls through the floor; buildings lose their power.
  agents: {
    light: [tone('square', 1760, 1700, 0, 0.035, 0.45), tone('square', 990, 940, 0.045, 0.035, 0.45), tone('sawtooth', 1400, 90, 0.085, 0.165, 0.6)],
    heavy: [tone('square', 1320, 1280, 0, 0.05, 0.3), tone('square', 740, 700, 0.06, 0.05, 0.3), tone('square', 1100, 1050, 0.12, 0.04, 0.25), tone('sawtooth', 1100, 45, 0.16, 0.34, 0.45), tone('square', 180, 40, 0.16, 0.34, 0.3)],
    building: [tone('sawtooth', 440, 30, 0, 1, 0.45), tone('square', 220, 28, 0, 1.1, 0.3), noise('bandpass', 3800, 700, 0.05, 0.5, 0.6, 3), tone('square', 1480, 1400, 0.3, 0.04, 0.2), tone('square', 830, 790, 0.42, 0.04, 0.2), noise('lowpass', 900, 60, 0.35, 0.8, 0.8)],
    hall: [tone('sawtooth', 520, 24, 0, 1.7, 0.36), tone('square', 260, 24, 0, 1.8, 0.28), noise('bandpass', 4200, 500, 0.05, 0.9, 0.7, 3), tone('square', 1480, 1400, 0.25, 0.04, 0.2), tone('square', 830, 790, 0.4, 0.04, 0.2), tone('square', 1170, 1110, 0.62, 0.04, 0.2), noise('lowpass', 1000, 40, 0.5, 1.4, 0.9), tone('sine', 80, 26, 0.8, 1.1, 0.8)],
  },
  // Something wet bursts and gasps; a nest sinks into itself and heaves once more.
  stochastics: {
    light: [noise('bandpass', 900, 260, 0, 0.12, 1.7, 2), tone('sine', 420, 95, 0, 0.11, 1.02), noise('bandpass', 1700, 800, 0.09, 0.16, 0.68, 3)],
    heavy: [noise('bandpass', 700, 180, 0, 0.24, 1.25, 2), tone('sine', 300, 55, 0, 0.24, 1), tone('sine', 190, 420, 0.13, 0.08, 0.56), noise('bandpass', 1300, 480, 0.18, 0.32, 0.75, 3), tone('triangle', 150, 62, 0.2, 0.3, 0.5)],
    building: [noise('lowpass', 1500, 110, 0, 0.7, 1), tone('triangle', 440, 120, 0.05, 0.6, 0.5), tone('sine', 130, 40, 0, 0.55, 0.9), tone('sine', 48, 82, 0.4, 0.4, 0.6), tone('sine', 82, 32, 0.75, 0.45, 0.6), noise('bandpass', 420, 1100, 0.25, 0.3, 1, 4), noise('bandpass', 900, 260, 0.6, 0.6, 1.2, 3)],
    hall: [noise('lowpass', 1700, 70, 0, 1.2, 0.8), tone('sine', 120, 34, 0, 0.8, 0.8), tone('sine', 42, 78, 0.6, 0.5, 0.56), tone('sine', 78, 27, 1.05, 0.9, 0.64), noise('bandpass', 380, 1200, 0.35, 0.4, 0.96, 4), noise('bandpass', 1100, 260, 0.75, 0.6, 0.96, 3), noise('lowpass', 500, 50, 1, 1, 0.64), tone('triangle', 440, 98, 0.1, 0.9, 0.5)],
  },
};

export const unitWreck = (type: UnitType): { faction: FactionId; size: WreckSize } => ({ faction: UNITS[type].faction, size: UNITS[type].armor === 'heavy' ? 'heavy' : 'light' });
export const buildingWreck = (type: BuildingType): { faction: FactionId; size: WreckSize } => ({ faction: BUILDINGS[type].faction, size: BUILDINGS[type].role === 'hall' ? 'hall' : 'building' });
export const seconds = (parts: readonly Part[]): number => Math.max(...parts.map((s) => (s.delay ?? 0) + s.dur));

/** Sources the battlefield may use at once, and how many wrecks may be among them. */
export const MAX_SOURCES = 24, MAX_WRECKS = 4;

export interface Sounding { loud: number; sources: number; until: number; wreck: boolean; keep: boolean }

/** Decides what may sound on the battlefield. When it is full the quietest gives way; a hall is always heard. */
export class Crowd<T extends Sounding> {
  private list: T[] = [];

  /** The sounds to cut off for the new one, or null when the new one has to go without. */
  admit(it: T, now: number): T[] | null {
    this.list = this.list.filter((o) => o.until > now);
    const left = [...this.list], cut: T[] = [];
    const over = (): 'wreck' | 'any' | null =>
      it.wreck && left.filter((o) => o.wreck).length >= MAX_WRECKS ? 'wreck'
        : left.reduce((n, o) => n + o.sources, it.sources) > MAX_SOURCES ? 'any' : null;
    for (let why = over(); why; why = over()) {
      const weakest = left.filter((o) => !o.keep && (why === 'any' || o.wreck)).sort((a, b) => a.loud - b.loud)[0];
      if (!weakest || (!it.keep && weakest.loud >= it.loud)) {
        if (!it.keep) return null;
        break;
      }
      left.splice(left.indexOf(weakest), 1);
      cut.push(weakest);
    }
    this.list = [...left, it];
    return cut;
  }
}
