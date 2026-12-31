import type { Said } from './narrator';

/** What the council says. It has a channel of its own: it never cuts anybody of the crew short, and nobody can answer. */
export type Tone = 'red' | 'green' | 'cut';
export interface Notice { by: 'council' | 'audit'; text: string; ruling: boolean; /** Counts up, so that a listener notices a new one. */ n: number; /** Seconds of the battle. */ at: number; tone: Tone }
export interface Mark { text: string; /** Taken out of the file again. */ struck: boolean }

const least = 3.2, perLetter = 0.11, waiting = 1.6;
const hold = (n: Notice): number => (n.ruling ? 7 : Math.min(7, least + perLetter * [...n.text].length));

export class Desk {
  private mood: Tone = 'red';
  get tone(): Tone { return this.mood; }
  /** The council never finishes a sentence of its former mood. */
  set tone(to: Tone) { if (to === this.mood) return; this.mood = to; this.queue.length = 0; this.now = null; }
  /** Entries in the file on us, oldest first. */
  readonly marks: Mark[] = [];
  readonly log: Notice[] = [];
  private readonly queue: Notice[] = [];
  private now: Notice | null = null;
  private count = 0;

  post(said: readonly Said[], at: number): void {
    for (const s of said) {
      if (s.by !== 'council' && s.by !== 'audit') continue;
      if (s.mark) this.marks.push({ text: s.text, struck: false });
      const n: Notice = { by: s.by, text: s.text, ruling: s.ruling, n: ++this.count, at, tone: this.tone };
      this.log.push(n);
      // The ruling speaks at once.
      if (s.ruling) { this.queue.length = 0; this.now = n; } else this.queue.push(n);
    }
    this.tick(at);
  }
  /** One after the other. While more is waiting a notice makes room sooner, but never before it can be read. */
  tick(at: number): void {
    const { now } = this, next = this.queue[0];
    if (now && at - now.at < (next && !now.ruling ? Math.max(waiting, hold(now) * 0.6) : hold(now))) return;
    this.now = this.queue.shift() ?? null;
    if (this.now) this.now.at = at;
  }
  get current(): Notice | null { return this.now; }
  strike(): void { for (const m of this.marks) m.struck = true; }
}
