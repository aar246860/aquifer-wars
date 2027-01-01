import type { Difficulty } from '../../ai';
import type { GameAudio } from '../../audio/audio';
import type { Line } from '../cast';
import { Director, type Frame, type Mission } from '../director';
import { Campaign, type CampaignView } from '../session';
import { ArcBook, type Shelf } from './book';
import { CHAPTERS, WITHOUT, chapterOf, type Chapter } from './chapters';
import { Desk, type Mark, type Notice, type Tone } from './desk';
import { Narrator, type Memory, type Said } from './narrator';
import type { ArcPlay, Board, Meter, Room } from './stage';
import { t } from './words';

/** A paper on the desk, before a chapter begins: it can only be signed. */
export interface Paper { title: string; clauses: string[]; seal: string; answers: string[]; /** What the council says to a remark. */ reply: string | null }
export interface Evening { frames: Frame[]; answers: string[]; reply: Frame | null; notes: string[] }
export type Ending = 'a' | 'b';

/** What the panels of the arc show beside the things every mission has. */
export interface ArcView extends CampaignView {
  arc: {
    shelf: Readonly<Shelf>; memory: Memory; chapter: Chapter | null;
    paper: Paper | null; signed: boolean; /** The call has been heard before. */ heard: boolean; briefing: Frame | null; evening: Evening | null; ending: Ending | null; clean: boolean;
    notice: Notice | null; tone: Tone; marks: readonly Mark[]; board: Board | null; meters: Meter[];
  };
}

const crew = (said: readonly Said[]): Line[] => said.flatMap((s) => (s.by === 'crew' ? [s.line] : []));

/** The second campaign as long as its menu, a paper or a chapter is open. The shell treats it like the first one. */
export class Arc extends Campaign {
  readonly records: ArcBook;
  private chapter: Chapter | null = null;
  private room: Room | null = null;
  private paper: Paper | null = null;
  private signed = false;
  private recalled = false;
  private briefing: Frame | null = null;
  private evening: Evening | null = null;
  private ending: Ending | null = null;
  private clean = false;
  private seen = 0;
  /** How the letter of this chapter was signed: whoever tries again does not get it twice. */
  private answer: number | null = null;

  constructor(readonly skin: CampaignView['skin'] = undefined, records = new ArcBook()) { super(); this.records = records; }
  private get play(): ArcPlay | null { return (this.director?.play as ArcPlay | undefined) ?? null; }

  override prepare(id: string): Director | null {
    const i = chapterOf(id);
    if (i < 0) return null;
    const again = this.chapter?.id === id ? this.answer : null, chapter = CHAPTERS[i], room: Room = { narrator: new Narrator(this.records.start(i)), desk: new Desk() };
    const mission: Mission = {
      ...chapter, briefing: () => [], orders: () => chapter.orders, without: WITHOUT,
      build: (d, level) => chapter.build(d, room, level),
    };
    this.chapter = chapter; this.room = room;
    this.director = new Director(mission, this.records.now.level);
    this.evening = null; this.ending = null; this.signed = false; this.spoken = null; this.seen = 0;
    const said = room.narrator.tell(`m${i + 1}_doc`), of = (by: string): string[] => said.flatMap((s) => (s.by === by && 'text' in s ? [s.text] : []));
    this.paper = { title: of('doc')[0], clauses: of('paper'), seal: of('seal')[0], answers: room.narrator.answers, reply: null };
    this.briefing = null; this.answer = null;
    if (again !== null) { this.sign(again); this.signed = true; }
    this.recalled = again !== null;
    this.screen = 'briefing';
    return this.director;
  }
  /** The paper is signed. Whoever adds a remark gets an answer. */
  sign(i: number): void {
    const { room, chapter } = this;
    if (!room || !chapter || !this.paper || this.briefing) return;
    this.answer = i;
    const said = room.narrator.answer(i), reply = said.find((s) => s.by === 'council');
    this.paper = { ...this.paper, reply: reply && 'text' in reply ? reply.text : null };
    this.briefing = { ...chapter.place, lines: crew(room.narrator.tell(`m${chapterOf(chapter.id) + 1}_brief`)) };
  }
  /** On to the crew. */
  file(): void { this.signed = true; }

  override toMenu(): void { super.toMenu(); this.chapter = this.room = this.paper = this.briefing = this.evening = this.ending = null; this.signed = false; this.answer = null; }

  override close(): void {
    const { director: d, room, chapter, play } = this;
    if (!d || !room || !chapter || !play) return;
    this.spoken = null;
    if (d.outcome !== 'won') { this.screen = 'lost'; return; }
    const i = chapterOf(chapter.id), { narrator } = room;
    if (i === 3) {
      this.ending = play.stage.chart.in('won_b') ? 'b' : 'a';
      this.clean = this.ending === 'a' && (play.stage.chart.context as { trips: number }).trips === 0;
      this.records.end(this.ending, this.clean);
      this.evening = { frames: [], answers: [], reply: null, notes: narrator.tell(`m4_ending_${this.ending}`).flatMap((s) => (s.by === 'note' ? [s.text] : [])) };
    } else this.evening = { frames: [{ ...chapter.place, lines: crew(narrator.tell(`m${i + 1}_evening`)) }], answers: narrator.answers, reply: null, notes: [] };
    this.records.win(chapter.id, i, narrator.keep());
    this.screen = 'debrief';
  }
  override choose(id: string): void {
    const { room, chapter, evening } = this;
    if (!room || !chapter || !evening || evening.reply || !evening.answers[Number(id)]) return;
    const lines = crew(room.narrator.answer(Number(id)));
    this.evening = { ...evening, reply: lines.length > 0 ? { ...chapter.place, lines } : null };
    this.records.win(chapter.id, chapterOf(chapter.id), room.narrator.keep());
  }
  override setLevel(level: Difficulty): void { this.records.setLevel(level); }

  /** The council has a tone of its own, in both senses. */
  override listen(audio: GameAudio): void {
    super.listen(audio);
    const now = this.room?.desk.current ?? null;
    if (!now || now.n === this.seen) return;
    this.seen = now.n;
    audio.comms(now.ruling ? 'gather' : now.tone === 'red' ? 'warning' : 'select', 'agents');
  }

  override view(): ArcView {
    const { room, play, records, chapter } = this, won = records.now.won;
    return {
      ...super.view(), progress: { won, level: records.now.level, turned: [], choices: {} }, turned: false, skin: this.skin,
      arc: {
        shelf: records.now, memory: room?.narrator.memory ?? records.memory, chapter, paper: this.paper, signed: this.signed, heard: this.recalled, briefing: this.briefing, evening: this.evening, ending: this.ending, clean: this.clean,
        notice: room?.desk.current ?? null, tone: room?.desk.tone ?? 'red', marks: room?.desk.marks ?? [], board: play?.board() ?? null, meters: play?.meters() ?? [],
      },
    };
  }
}
/** What has been put on record, in the words of the menu. */
export const onRecord = (m: Memory): string[] => [
  m.registry_access ? t('取得全網維運名單') : '', m.audit_logs_collected > 0 ? t('側錄 {0} 份', m.audit_logs_collected) : '', m.boomerang_triggered ? t('稽查光束照過第七保留站') : '',
  t('配合度 {0}', m.overload_compliance), m.anvil_stays ? t('鐵砧號留守') : '', m.objections > 0 ? t('異議 {0} 次，全數備查', m.objections) : '',
].filter(Boolean);
