import type { FactionId } from '../data';

/**
 * Recorded lines of the characters: assets/voice/<faction>/<line>.mp3, where the line is named as in comms/lines.ts.
 * Only this file, clips.ts and music.ts may name sound files. The list is made at build time.
 * The beta is a single page and goes without them: there the radio cue answers alone.
 */
const FOUND: Record<string, string> = import.meta.env.MODE === 'beta' ? {} : import.meta.glob<string>('../../assets/voice/*/*.mp3', { eager: true, query: '?url', import: 'default' });

/** All files together, in bytes. Only those of the player's own faction are ever loaded. */
export const VOICE_BUDGET = 3 * 1024 * 1024;

/** By `faction/line`. */
export const voiceUrls = (files: Record<string, string>): Map<string, string> =>
  new Map(Object.entries(files).map(([path, url]) => [path.split('/').slice(-2).join('/').slice(0, -'.mp3'.length), url]));

/** Decoded lines. One that cannot be read or decoded is simply missing. */
export class Voices {
  private readonly ready = new Map<string, AudioBuffer>();
  private readonly asked = new Set<FactionId>();

  constructor(private readonly urls: ReadonlyMap<string, string> = voiceUrls(FOUND)) {}

  get any(): boolean { return this.urls.size > 0; }
  has(faction: FactionId, id: string): boolean { return this.urls.has(`${faction}/${id}`); }
  get(faction: FactionId, id: string): AudioBuffer | undefined { return this.ready.get(`${faction}/${id}`); }

  /** One line alone, for the choice of sides. True when it can be played. */
  async one(ctx: BaseAudioContext, faction: FactionId, id: string): Promise<boolean> {
    const key = `${faction}/${id}`, url = this.urls.get(key);
    if (url && !this.ready.has(key)) await this.fetch(ctx, key, url);
    return this.ready.has(key);
  }

  /** Loads the lines of a faction; asking again does nothing. */
  async load(ctx: BaseAudioContext, faction: FactionId): Promise<void> {
    if (this.asked.has(faction)) return;
    this.asked.add(faction);
    await Promise.all([...this.urls].filter(([key]) => key.startsWith(`${faction}/`)).map(([key, url]) => this.fetch(ctx, key, url)));
  }

  private async fetch(ctx: BaseAudioContext, key: string, url: string): Promise<void> {
    try {
      const answer = await fetch(url);
      if (answer.ok) this.ready.set(key, await ctx.decodeAudioData(await answer.arrayBuffer()));
    } catch { /* missing */ }
  }
}
