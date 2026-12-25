import { BUILDINGS, CFL, OOD, UNITS, type BuildingType, type FactionId, type UnitType } from '../data';
import type { Sim } from '../engine/sim';
import type { Building, PlayerId, SimEvent, Unit } from '../engine/types';
import { LAUNCH, LAUNCH_ID, STANDBY, inTurn, paged, type Script } from './lines';

/** What the face in the comms frame is doing. */
export type Mood = 'IDLE' | 'SELECT' | 'MOVE' | 'ATTACK' | 'ANNOYED' | 'WARNING' | 'ULTIMATE';
export type Rank = 'worker' | 'line' | 'tactical' | 'command';
/** Why there is a warning: decides the filter over the picture. */
export type Trouble = 'hurt' | 'heat' | 'ood' | 'fracture' | 'exposed';
/** Sounds that the caller has to play. */
export type Cue = 'select' | 'move' | 'attack' | 'gather' | 'warning' | 'annoyed';

/** Recordings of the player's faction, by the name of the line. */
export interface VoiceBook {
  /** There is a recording, whether or not it can be heard just now. Decides the order of the lines. */
  has(id: string): boolean;
  /** Length of a recording that can be played right now, otherwise 0. */
  seconds(id: string): number;
}
const NO_VOICES: VoiceBook = { has: () => false, seconds: () => 0 };
/** A recorded line that is being spoken. Every time it is said it is a new object. */
export interface Spoken { readonly id: string }

/** Higher wins. MOVE and ATTACK share a step: the later order replaces the earlier one. */
export const PRIORITY: Record<Mood, number> = { ULTIMATE: 5, WARNING: 4, ANNOYED: 3, ATTACK: 2, MOVE: 2, SELECT: 1, IDLE: 0 };

/** All in seconds. */
export const TIMING = {
  select: 1.2, order: 1.4, ultimate: 2.5,
  /** A blow keeps the warning up this long, and the next one counts only after `hurtGap` from the last. */
  hurt: 1.2, hurtGap: 3,
  /** One page of a line, or longer if a recording takes its time. */
  page: 1.2,
  /** Longest pause between two clicks that still belong together. */
  patience: 2,
} as const;
/** Clicks on the same unit until it loses its patience. */
export const PATIENCE_CLICKS = 4;

export interface CommsView {
  mood: Mood;
  faction: FactionId;
  rank: Rank;
  /** What is selected; null while the headquarters stand by. */
  subject: UnitType | BuildingType | null;
  /** An enemy: seen, but not on our channel. */
  foe: boolean;
  /** Why the frame flashes; null without a warning. */
  trouble: Trouble | null;
  /** The bar under the picture: a page of the line, or the name. */
  caption: string;
  /** The whole of the last line, for the tooltip. */
  line: string;
  name: string;
  talking: boolean;
  /** Seconds: own clock, since the mood began, since the last answer, since the channel was opened. */
  time: number; age: number; answered: number; opened: number;
  /** The filter of the stochastics is running: every point of light in one place. */
  converged: boolean;
}

type Member = Unit | Building;
interface Speech { rank: number; pages: readonly string[]; line: string; at: number; page: number; part: keyof Script | null; voice: Spoken | null }

const RANK: Record<string, Rank> = { worker: 'worker', line: 'line', tactical: 'tactical', siege: 'tactical' };
const ORDER_OF_SPEECH: Record<Rank, number> = { tactical: 0, line: 1, worker: 2, command: 3 };
const rankOf = (e: Member): Rank => (e.kind === 'unit' ? RANK[UNITS[e.type].role] : 'command');
const nameOf = (e: Member): string => (e.kind === 'unit' ? UNITS[e.type] : BUILDINGS[e.type]).name;
const factionOf = (e: Member): FactionId => (e.kind === 'unit' ? UNITS[e.type] : BUILDINGS[e.type]).faction;

/** Trouble that lasts as long as its cause does. */
function lastingTrouble(sim: Sim, e: Member): Trouble | null {
  if (e.kind !== 'unit') return null;
  if (e.heat > CFL.warn || e.stun > 0) return 'heat';
  if (e.ood > OOD.warn || e.runaway > 0) return 'ood';
  if (e.mode === 'burrowed' && e.exposed) return 'exposed';
  if (e.maxShield > 0 && e.shield <= 0 && sim.onFault(e)) return 'fracture';
  return null;
}

/**
 * Decides who speaks, in which mood and what. It reads the simulation and never writes to it, keeps a clock of
 * its own that the caller moves, and draws no random number: lines simply take turns.
 */
export class Comms {
  readonly cues: Cue[] = [];
  private t = 0;
  private speaker: Member | null = null;
  private lasting: Trouble | null = null;
  private converged = false;
  private readonly until: Record<Exclude<Mood, 'IDLE'>, number> = { SELECT: 0, MOVE: 0, ATTACK: 0, ANNOYED: 0, WARNING: 0, ULTIMATE: 0 };
  private nextHurt = 0;
  private nextLasting = 0;
  private speech: Speech | null = null;
  private lastLine = '';
  private readonly turns = new Map<string, number>();
  private clicks = { id: 0, n: 0, at: -Infinity };
  private current: Mood = 'IDLE';
  private since = 0;
  private answeredAt = -Infinity;
  private openedAt = -Infinity;

  constructor(private readonly faction: FactionId, private readonly me: PlayerId = 0, private readonly voices: VoiceBook = NO_VOICES) {}

  /** Id of the one who speaks; 0 for the headquarters. */
  get speakerId(): number { return this.speaker?.id ?? 0; }
  get clickCount(): number { return this.clicks.n; }
  /** The recording that belongs to the caption; null when there is none, or when the line is over or was cut off. */
  get spoken(): Spoken | null { return this.page() === null ? null : this.speech!.voice; }

  // ---- what happens -------------------------------------------------------------------------

  /** Moves the clock. A paused game does not call it, or passes 0. */
  update(dt: number): void {
    this.t += dt;
    this.settle();
  }

  /** Something was selected. `pointed` is the one under the mouse; a box or a group names nobody. */
  open(sim: Sim, selected: readonly Member[], pointed = 0): void {
    const before = this.speaker?.id ?? 0, target = selected.find((e) => e.id === pointed);
    this.take(target ?? this.senior(selected));
    this.sync(sim, selected);
    const s = this.speaker;
    if (!s) { this.clicks.n = 0; return; }
    if (s.id !== before) this.clicks = { id: s.id, n: 0, at: -Infinity };
    this.openedAt = this.t;
    if (s.owner !== this.me) { this.settle(); return; }
    if (target) {
      const c = this.clicks;
      c.n = c.id === s.id && this.t - c.at <= TIMING.patience ? c.n + 1 : 1;
      c.id = s.id; c.at = this.t;
      if (c.n >= PATIENCE_CLICKS) {
        // One complaint at a time; whoever goes on clicking gets the next one afterwards.
        if (this.t >= this.until.ANNOYED) {
          this.until.ANNOYED = this.t + this.say('annoyed', PRIORITY.ANNOYED);
          this.cues.push('annoyed');
        }
        this.settle();
        return;
      }
    }
    this.until.SELECT = this.t + TIMING.select;
    this.answer('ready', 'select');
  }

  /** An order was given to the selection. Without a cue the caller has made a sound already. */
  order(kind: 'MOVE' | 'ATTACK', cue: 'move' | 'attack' | 'gather' | null): void {
    if (!this.speaker || this.speaker.owner !== this.me) { if (cue) this.cues.push(cue); return; }
    this.clicks.n = 0;
    this.until.MOVE = this.until.ATTACK = 0;
    this.until[kind] = this.t + TIMING.order;
    this.answer(kind === 'MOVE' ? 'move' : 'attack', cue);
  }

  /** After every tick: who is still there, how it is doing, and what hit it. */
  observe(sim: Sim, selected: readonly Member[], events: readonly SimEvent[]): void {
    this.sync(sim, selected);
    for (const ev of events) {
      if (ev.e === 'ultimate' && ev.owner === this.me) {
        this.until.ULTIMATE = this.t + TIMING.ultimate;
        this.utter(LAUNCH[this.faction], PRIORITY.ULTIMATE, LAUNCH_ID, null);
      } else if (ev.e === 'hit' && ev.id === this.speaker?.id && this.speaker.owner === this.me && this.t >= this.nextHurt) {
        this.nextHurt = this.t + TIMING.hurtGap;
        this.until.WARNING = this.t + TIMING.hurt;
        this.warn();
      }
    }
    this.settle();
  }

  /** The selection as it is now: a speaker who is gone hands over, one who is still there goes on. */
  sync(sim: Sim, selected: readonly Member[]): void {
    const s = this.speaker;
    if (!s || !selected.some((e) => e.id === s.id)) this.take(this.senior(selected));
    this.converged = sim.ultimates.some((f) => f.k === 'enkf' && f.owner === this.me);
    const now = this.speaker && this.speaker.owner === this.me ? lastingTrouble(sim, this.speaker) : null;
    if (now && now !== this.lasting && this.t >= this.nextLasting) { this.nextLasting = this.t + TIMING.hurtGap; this.lasting = now; this.warn(); }
    this.lasting = now;
    this.settle();
  }

  // ---- what it looks like -------------------------------------------------------------------

  mood(): Mood {
    let best: Mood = 'IDLE';
    for (const m of Object.keys(this.until) as Exclude<Mood, 'IDLE'>[]) {
      // The hair's breadth keeps a mood from outliving the last page of its own line.
      if ((this.t < this.until[m] - 1e-9 || (m === 'WARNING' && this.lasting)) && PRIORITY[m] > PRIORITY[best]) best = m;
    }
    return best;
  }

  view(): CommsView {
    const mood = this.mood(), s = this.speaker, foe = !!s && s.owner !== this.me;
    // The launch belongs to the whole faction: without one of our own on the line the headquarters show their face.
    const face = mood === 'ULTIMATE' && foe ? null : s;
    const name = face ? nameOf(face) : STANDBY;
    const page = this.page();
    return {
      mood, faction: face ? factionOf(face) : this.faction, rank: face ? rankOf(face) : 'command', subject: face?.type ?? null,
      foe: !!face && foe, trouble: mood === 'WARNING' ? this.lasting ?? 'hurt' : null,
      caption: page ?? name, line: this.lastLine, name, talking: page !== null,
      time: this.t, age: this.t - this.since, answered: this.t - this.answeredAt, opened: this.t - this.openedAt,
      converged: this.converged && !foe,
    };
  }

  // ---- inside -------------------------------------------------------------------------------

  /** Tactical units speak for the others, then the line, then workers; among equals the one with the lowest number. */
  private senior(selected: readonly Member[]): Member | null {
    let best: Member | null = null;
    for (const e of selected) {
      const d = best ? ORDER_OF_SPEECH[rankOf(e)] - ORDER_OF_SPEECH[rankOf(best)] : -1;
      if (d < 0 || (d === 0 && e.id < best!.id)) best = e;
    }
    return best;
  }

  private take(e: Member | null): void {
    if (e?.id === this.speaker?.id) return;
    this.speaker = e;
    this.lasting = null;
    this.nextHurt = this.nextLasting = 0;
    // Nothing of the previous one is left but a launch, which is everybody's.
    for (const m of ['SELECT', 'MOVE', 'ATTACK', 'ANNOYED', 'WARNING'] as const) this.until[m] = 0;
    if (this.speech && this.speech.rank < PRIORITY.ULTIMATE) this.speech = null;
    this.lastLine = '';
    this.clicks = { id: e?.id ?? 0, n: 0, at: -Infinity };
  }

  private settle(): void {
    const m = this.mood();
    if (m !== this.current) { this.current = m; this.since = this.t; }
  }

  private page(): string | null {
    const s = this.speech;
    if (!s) return null;
    return s.pages[Math.floor((this.t - s.at) / s.page + 1e-9)] ?? null;
  }

  /** The unit answers. It talks over a warning, but not over a complaint or a launch. */
  private answer(part: 'ready' | 'move' | 'attack', cue: Cue | null): void {
    this.answeredAt = this.t;
    if (cue) this.cues.push(cue);
    const busy = this.page() !== null ? this.speech!.rank : 0;
    if (busy !== PRIORITY.ANNOYED && busy !== PRIORITY.ULTIMATE && !this.goesOn(part)) this.say(part, PRIORITY.MOVE);
    this.settle();
  }

  /** Quick clicks do not chop up a recording: the same one finishes its line, unless a new order needs another. */
  private goesOn(part: 'ready' | 'move' | 'attack'): boolean {
    const now = this.spoken ? this.speech!.part : null;
    return now !== null && (part === now || (part === 'ready' && now === 'attack'));
  }

  /** A warning waits for an answer that is just being given. */
  private warn(): void {
    this.cues.push('warning');
    const busy = this.page() !== null ? this.speech!.rank : 0;
    if (busy === 0 || busy === PRIORITY.ANNOYED) this.say('warning', PRIORITY.WARNING);
  }

  /** Next line of that kind, in turn. Returns how long it takes. */
  private say(part: keyof Script, rank: number): number {
    const s = this.speaker!, key = `${s.kind === 'unit' ? s.type : 'command'}/${part}`, lines = inTurn(factionOf(s), rankOf(s), part, (id) => this.voices.has(id));
    const n = this.turns.get(key) ?? 0;
    this.turns.set(key, n + 1);
    const { text, id } = lines[n % lines.length];
    return this.utter(text, rank, id, part);
  }

  private utter(text: string, rank: number, id: string, part: keyof Script | null): number {
    const { pages, line } = paged(text), seconds = this.voices.seconds(id), page = Math.max(TIMING.page, seconds / pages.length);
    this.speech = { rank, pages, line, at: this.t, page, part, voice: seconds > 0 ? { id } : null };
    this.lastLine = line;
    return pages.length * page;
  }
}
