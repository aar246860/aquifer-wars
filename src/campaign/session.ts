import type { Spoken } from '../comms/machine';
import type { GameAudio } from '../audio/audio';
import { CAST, type Line } from './cast';
import { Director, type Debrief, type Gauge, type Goal, type Lever, type Mission, type Play } from './director';
import { missionOf } from './missions';
import { ProgressBook, type Progress } from './progress';
import { t } from '../i18n';
import type { ComponentType } from 'react';
import type { Difficulty } from '../ai';
import type { Game } from '../ui/game';

export type Screen = 'select' | 'briefing' | 'field' | 'debrief' | 'lost';

/** What the interface shows of the campaign. */
export interface CampaignView {
  screen: Screen;
  progress: Progress;
  mission: Mission | null;
  goals: Goal[]; gauge: Gauge | null; countdown: { label: string; seconds: number } | null;
  names: Play['names']; levers: Lever[];
  /** The battle waits while a place is shown. */
  shot: boolean;
  reason: string;
  /** The turning point has been reached once: it can be tried again from there. */
  turned: boolean;
  debrief: Debrief | null;
  /** A campaign that brings its own screens and panels. */
  skin?: { Screens: ComponentType<{ game: Game; view: CampaignView }>; Field: ComponentType<{ game: Game; view: CampaignView; touch?: boolean; folds?: boolean }> };
}

const NOBODY: Play['names'] = new Map();

/** The campaign as long as its menu, a briefing or a mission is open. It knows nothing of the shell that shows it. */
export class Campaign {
  screen: Screen = 'select';
  director: Director | null = null;
  readonly book = new ProgressBook();
  /** The recording that is being said instead of the ones of the match. */
  spoken: Spoken | null = null;
  private heard = 0;
  private result: Debrief | null = null;

  /** Sets a mission up, with its briefing or straight at the turning point. */
  prepare(id: string, fromTurn = false): Director | null {
    const mission = missionOf(id);
    if (!mission) return null;
    this.director = new Director(mission, this.book.now.level, fromTurn, this.book.now.choices);
    this.result = null; this.spoken = null; this.heard = 0;
    this.screen = fromTurn ? 'field' : 'briefing';
    return this.director;
  }
  toMenu(): void { this.screen = 'select'; this.director = null; this.result = null; this.spoken = null; }

  /** After every tick of the battle. */
  observe(): void {
    const d = this.director;
    if (!d || this.screen !== 'field') return;
    d.observe();
    // Nothing of a side is left: the rules of the match have decided before the story could.
    if (d.sim.winner !== null) d.lose(t('我方建築全數失守。'));
    if (d.turned) this.book.turn(d.mission.id);
  }

  /** The battle is over and has faded: what comes now. */
  close(): void {
    const d = this.director;
    if (!d) return;
    this.spoken = null;
    if (d.outcome !== 'won') { this.screen = 'lost'; return; }
    this.result = d.play.debrief();
    this.book.win(d.mission.id, this.result.outcome);
    this.screen = 'debrief';
  }
  choose(id: string): void { const c = this.result?.choices.find((q) => q.id === id); if (this.director && c) this.book.win(this.director.mission.id, c.outcome); }
  setLevel(level: Difficulty): void { this.book.setLevel(level); }
  /** Pulls a lever of the mission. */
  pull(id?: string): boolean {
    const lever = this.director?.play.levers?.().find((l) => !id || l.id === id);
    if (!lever?.ready || this.director!.shot || this.director!.outcome !== 'running') return false;
    lever.run();
    return true;
  }

  /** Sound of a line: the crackle of the channel, and a recording where there is one. */
  voice(line: Line | null, audio: GameAudio): void {
    this.spoken = line?.voice ? { id: line.voice } : null;
    if (line) audio.comms(line.mood === 'WARNING' ? 'warning' : line.mood === 'ATTACK' ? 'attack' : 'select', CAST[line.who].faction, this.spoken !== null);
  }
  /** Every picture during a battle. */
  listen(audio: GameAudio): void {
    const now = this.director?.radio.onAir ?? null, n = now?.n ?? 0;
    if (n === this.heard) return;
    this.heard = n;
    this.voice(now?.line ?? null, audio);
  }

  view(): CampaignView {
    const d = this.director, play = d?.play;
    return {
      screen: this.screen, progress: this.book.now, mission: d?.mission ?? null,
      goals: play?.goals() ?? [], gauge: play?.gauge() ?? null, countdown: play?.countdown() ?? null,
      names: play?.names ?? NOBODY, levers: play?.levers?.() ?? [], shot: !!d?.shot, reason: d?.reason ?? '', turned: !!d && this.book.now.turned.includes(d.mission.id), debrief: this.result,
    };
  }
}
