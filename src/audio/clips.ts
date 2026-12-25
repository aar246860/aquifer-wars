/**
 * Optional recorded sound. Only this file, voices.ts and music.ts may name sound files; this one those in
 * assets/audio/. The list is made at build time: a file that is not there is never asked for.
 */
export const CLIP_IDS = ['ambience', 'opening', 'victory', 'defeat'] as const;
export type ClipId = (typeof CLIP_IDS)[number];
/** All files together, in bytes. The beta carries them inside its single page. */
export const CLIP_BUDGET = 600 * 1024;

const FOUND = import.meta.glob<string>('../../assets/audio/*.mp3', { eager: true, query: '?url', import: 'default' });

/** Which of the known clips are among these files. */
export function clipUrls(files: Record<string, string>): Map<ClipId, string> {
  const named = Object.entries(files).map(([path, url]) => [path.split('/').at(-1)!.split('.')[0], url] as const);
  return new Map(CLIP_IDS.flatMap((id) => named.filter(([n]) => n === id).map(([, url]) => [id, url] as const)));
}

/** Seconds over which the end of a loop is blended into its beginning. */
const SEAM = 2;

/** A copy that repeats without a gap: its last seconds are laid over the first ones. */
export function seamless(ctx: BaseAudioContext, clip: AudioBuffer): AudioBuffer {
  const seam = Math.min(Math.floor(SEAM * clip.sampleRate), Math.floor(clip.length / 3)), length = clip.length - seam;
  const out = ctx.createBuffer(clip.numberOfChannels, length, clip.sampleRate);
  for (let c = 0; c < clip.numberOfChannels; c++) {
    const from = clip.getChannelData(c), to = out.getChannelData(c);
    to.set(from.subarray(0, length));
    for (let i = 0; i < seam; i++) to[i] = from[i] * Math.sqrt(i / seam) + from[length + i] * Math.sqrt(1 - i / seam);
  }
  return out;
}

/** Decoded clips. One that cannot be read or decoded is simply missing, and the game sounds as it does without it. */
export class Clips {
  private readonly ready = new Map<ClipId, AudioBuffer>();

  constructor(private readonly urls: ReadonlyMap<ClipId, string> = clipUrls(FOUND)) {}

  async load(ctx: BaseAudioContext): Promise<void> {
    await Promise.all([...this.urls].map(async ([id, url]) => {
      try {
        const answer = await fetch(url);
        if (!answer.ok) return;
        const clip = await ctx.decodeAudioData(await answer.arrayBuffer());
        this.ready.set(id, id === 'ambience' ? seamless(ctx, clip) : clip);
      } catch { /* missing */ }
    }));
  }

  get(id: ClipId): AudioBuffer | undefined { return this.ready.get(id); }
}
