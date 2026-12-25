import type { FactionId } from '../data';

/**
 * The soundtrack: assets/music/<track>.mp3. Only this file, clips.ts and voices.ts may name
 * sound files. The beta is a single page and goes without music.
 */
const FOUND: Record<string, string> = import.meta.env.MODE === 'beta' ? {} : import.meta.glob<string>('../../assets/music/*.mp3', { eager: true, query: '?url', import: 'default' });

export type TrackId = 'theme' | FactionId;
export const TRACK_IDS: readonly TrackId[] = ['theme', 'analyticals', 'numerics', 'agents', 'stochastics'];
/** All files together, in bytes. A match loads only the track of the player's own faction. */
export const MUSIC_BUDGET = 5 * 1024 * 1024;

/** In seconds. A battle track is played twice, then the field is left to itself for a while. */
export const SCORE = {
  passes: 2, rest: 40,
  /** The battle track waits for the opening sound of the match. */
  entry: 4, fadeIn: 1.5,
  /** The end of the second pass, and a track that has to go because another one is wanted. */
  fadeOut: 3, leave: 1.5,
} as const;

export const trackUrls = (files: Record<string, string>): Map<TrackId, string> => {
  const named = new Map(Object.entries(files).map(([path, url]) => [path.split('/').at(-1)!.split('.')[0], url]));
  return new Map(TRACK_IDS.flatMap((id) => (named.has(id) ? [[id, named.get(id)!] as const] : [])));
};

/** Plays one track at a time into `out`. Without a file, or with a broken one, there is silence. */
export class Music {
  private readonly ready = new Map<TrackId, AudioBuffer>();
  private readonly asked = new Set<TrackId>();
  private track: TrackId | null = null;
  /** Audio time at which the track starts, or starts again; never again after the theme. */
  private due = Infinity;
  private playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor(private readonly urls: ReadonlyMap<TrackId, string> = trackUrls(FOUND)) {}

  get any(): boolean { return this.urls.size > 0; }

  /** Call as often as you like with the track that belongs to the moment; null for none. `soon`: no opening sound to wait for. */
  update(ctx: BaseAudioContext, out: AudioNode, want: TrackId | null, soon = false): void {
    const now = ctx.currentTime;
    if (want !== this.track) {
      this.leave(now);
      this.track = want;
      this.due = want === 'theme' || soon ? now : now + SCORE.entry;
      if (want) void this.load(ctx, want);
    }
    const buffer = want ? this.ready.get(want) : undefined;
    if (!buffer || now < this.due) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(out);
    source.start(now);
    this.playing = { source, gain };
    if (want === 'theme') { this.due = Infinity; return; }
    const end = now + buffer.duration * SCORE.passes;
    source.loop = true;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + SCORE.fadeIn);
    gain.gain.setValueAtTime(1, end - SCORE.fadeOut);
    gain.gain.linearRampToValueAtTime(0, end);
    source.stop(end);
    this.due = end + SCORE.rest;
  }

  private leave(now: number): void {
    if (!this.playing) return;
    const { source, gain } = this.playing;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, SCORE.leave / 4);
    source.stop(now + SCORE.leave);
    this.playing = null;
  }

  private async load(ctx: BaseAudioContext, id: TrackId): Promise<void> {
    const url = this.urls.get(id);
    if (!url || this.asked.has(id)) return;
    this.asked.add(id);
    try {
      const answer = await fetch(url);
      if (answer.ok) this.ready.set(id, await ctx.decodeAudioData(await answer.arrayBuffer()));
    } catch { /* missing */ }
  }
}
