/** Turns the masters in artifacts/music/WAV into assets/music/<track>.mp3, all at one loudness: node scripts/music.mjs */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';

const TRACKS = { theme: '01 - Aquifer Wars', analyticals: '02 - The Hidden Flow', numerics: '03 - Hydraulic Dominion', agents: '04 - Latent Convergence', stochastics: '05 - Cone of Depression' };
const LOUDNESS = -18.5;
const measure = (file) => { const text = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=framelog=quiet:peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; return { loud: Number([...text.matchAll(/I:\s+(-?[\d.]+)/g)].at(-1)[1]), peak: Number([...text.matchAll(/Peak:\s+(-?[\d.]+)/g)].at(-1)[1]) }; };

mkdirSync('assets/music', { recursive: true });
for (const [id, name] of Object.entries(TRACKS)) {
  const from = `artifacts/music/WAV/${name}.wav`, to = `assets/music/${id}.mp3`, gain = LOUDNESS - measure(from).loud;
  // Volume only: anything else would touch the joint of the loop.
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', from, '-map_metadata', '-1', '-af', `volume=${gain.toFixed(1)}dB`, '-c:a', 'libmp3lame', '-b:a', '96k', to]);
  const { loud, peak } = measure(to);
  console.log(`${to}  ${statSync(to).size} bytes  gain ${gain.toFixed(1)} dB  ${loud} LUFS  peak ${peak} dB`);
}
