/**
 * Turns raw recordings into the lines of the game: node scripts/voices.mjs
 * Cuts every take listed below, puts it on the radio of its faction, sets one loudness for all, and writes
 * assets/voice/<faction>/<line>.mp3 with assets/voice/manifest.json. The raw files stay in artifacts/voice-raw/.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { runnerImport } from 'vite';

const { voiced } = (await runnerImport('./src/comms/speech.ts')).module;

/**
 * Faction, line, raw recording, and the pieces of it that are used, in seconds. Several pieces shorten a long pause;
 * a piece that ends early leaves out words that the tool added.
 */
const TAKES = [
  ['analyticals', 'line-ready-1', 'audition/analyticals', [0.7, 3.55]],
  ['analyticals', 'launch', 'audition/analyticals', [4.7, 8.35]],
  ['analyticals', 'line-annoyed-3', 'audition/analyticals', [9.65, 14.45]],
  ['analyticals', 'line-ready-2', 'takes/analyticals/line-ready-2-v2', [0.85, 3.3]],
  ['analyticals', 'tactical-ready-1', 'takes/analyticals/tactical-ready-1-v2', [0.45, 3.45]],
  ['analyticals', 'tactical-ready-2', 'takes/analyticals/tactical-ready-2', [0.45, 3.5]],
  ['analyticals', 'worker-ready-2', 'takes/analyticals/worker-ready-2-v2', [0.45, 3.3]],
  ['analyticals', 'command-ready-2', 'takes/analyticals/command-ready-2-v2', [0.45, 3.6]],
  ['analyticals', 'worker-annoyed-1', 'takes/analyticals/worker-annoyed-1-v2', [0.42, 4.5]],
  ['analyticals', 'tactical-annoyed-1', 'takes/analyticals/tactical-annoyed-1', [0.42, 5.2]],
  ['analyticals', 'command-annoyed-3', 'takes/analyticals/command-annoyed-3-v2', [0.45, 4.35]],
  ['analyticals', 'line-attack-2', 'takes/analyticals/line-attack-2', [0.55, 2.95]],
  ['analyticals', 'line-attack-3', 'takes/analyticals/line-attack-3', [0.42, 3.3]],
  ['analyticals', 'tactical-attack-1', 'takes/analyticals/tactical-attack-1-v2', [0.45, 3.6]],
  ['numerics', 'tactical-annoyed-1', 'takes/numerics/tactical-annoyed-1', [0.42, 5.3]],
  ['numerics', 'worker-ready-1', 'takes/numerics/tactical-ready-2-v2', [1.93, 3.0]],
  ['numerics', 'line-ready-1', 'takes/numerics/line-ready-1-v2', [1.68, 2.85]],
  ['numerics', 'line-ready-2', 'takes/numerics/line-ready-2-v2', [0.55, 2.75]],
  ['numerics', 'tactical-ready-1', 'takes/numerics/tactical-ready-1-v2', [1.67, 3.0]],
  ['numerics', 'command-ready-3', 'takes/numerics/command-ready-3-v2', [1.2, 3.2]],
  ['numerics', 'worker-annoyed-1', 'takes/numerics/worker-annoyed-1', [0.42, 2.15]],
  ['numerics', 'line-annoyed-3', 'takes/numerics/line-annoyed-3-v2', [0.42, 2.15]],
  ['numerics', 'command-annoyed-2', 'takes/numerics/command-annoyed-2', [1.62, 4.35]],
  ['numerics', 'tactical-attack-2', 'takes/numerics/tactical-attack-2-v2', [0.42, 2.35]],
  ['agents', 'line-ready-3', 'audition/agents-2', [0.45, 3.75]],
  ['agents', 'launch', 'audition/agents', [4.7, 8.2]],
  ['agents', 'line-annoyed-1', 'audition/agents', [9.1, 14.6]],
  ['agents', 'line-ready-2', 'takes/agents/line-ready-2', [0.42, 1.25], [1.8, 2.55]],
  ['agents', 'tactical-ready-1', 'takes/agents/tactical-ready-1', [0.5, 2.1]],
  ['agents', 'tactical-ready-2', 'takes/agents/tactical-ready-2', [0.42, 1.7], [2.6, 3.3]],
  ['agents', 'worker-annoyed-1', 'takes/agents/worker-annoyed-1', [2.85, 4.05]],
  ['agents', 'tactical-annoyed-3', 'takes/agents/tactical-annoyed-3-v2', [0.42, 2.5], [3.35, 4.5]],
  ['agents', 'command-annoyed-1', 'takes/agents/command-annoyed-1-v2', [0.42, 1.75], [2.85, 4.5]],
  ['agents', 'line-attack-1', 'takes/agents/line-attack-1-v2', [0.55, 1.85]],
  ['agents', 'line-attack-3', 'takes/agents/line-attack-3-v2', [0.5, 2.0]],
  ['agents', 'tactical-attack-1', 'takes/agents/tactical-attack-1', [0.5, 1.95]],
  ['stochastics', 'tactical-ready-1', 'audition/stochastics-2', [0.45, 3.9]],
  ['stochastics', 'launch', 'audition/stochastics-2', [5.05, 8.9]],
  ['stochastics', 'tactical-annoyed-1', 'audition/stochastics-2', [9.7, 14.3]],
  ['stochastics', 'tactical-ready-2', 'takes/stochastics/tactical-ready-2', [0.42, 2.1], [2.6, 4.0]],
  ['stochastics', 'worker-annoyed-3', 'takes/stochastics/worker-annoyed-3', [0.42, 4.2]],
  ['stochastics', 'line-annoyed-2', 'takes/stochastics/line-annoyed-2', [0.5, 5.7]],
  ['stochastics', 'command-annoyed-2', 'takes/stochastics/command-annoyed-2', [0.42, 6.1]],
  ['stochastics', 'line-attack-1', 'takes/stochastics/line-attack-1-v2', [0.42, 4.0]],
  ['stochastics', 'line-attack-3', 'takes/stochastics/line-attack-3', [0.42, 4.35]],
  ['stochastics', 'line-ready-1', 'takes/stochastics/line-ready-1', [0.42, 3.6]],
  ['stochastics', 'line-ready-3', 'takes/stochastics/line-ready-3-v2', [0.42, 4.0]],
  ['stochastics', 'worker-ready-2', 'takes/stochastics/worker-ready-2-v2', [0.42, 3.1]],
  ['stochastics', 'command-ready-1', 'takes/stochastics/command-ready-1-v2', [0.42, 3.4]],
  ['stochastics', 'tactical-attack-1', 'takes/stochastics/tactical-attack-1-v2', [0.42, 3.6]],
];
/** Not in the game: only for listening, written to artifacts/voice-raw/candidates/. */
const CANDIDATES = [
  ['agents', 'worker-ready-3', 'takes/agents/worker-ready-3', [1.25, 2.35]],
];

/** An octave-like shadow below the voice, `share` as loud as the voice itself. */
const shadow = (pitch, share, low) => `asplit[x][y];[y]asetrate=48000*${pitch},aresample=48000,atempo=${(1 / pitch).toFixed(4)},volume=${share}[z];[x][z]amix=inputs=2:normalize=0,highpass=f=${low}`;
const analyticals = (share) => `${shadow(0.75, share, 90)},aecho=0.8:0.5:38|71:0.22|0.12`;
/** The radio of each faction. The first line of the analyticals was approved with a lighter shadow than the later ones. */
const radio = (faction, line) => ({
  analyticals: analyticals(line === 'line-ready-1' ? 0.45 : 0.7),
  numerics: 'highpass=f=260,lowpass=f=3600,volume=8dB,asoftclip=type=tanh,aecho=0.8:0.4:23:0.16',
  agents: 'highpass=f=320,lowpass=f=4200,acrusher=bits=7:mode=log:mix=0.35:samples=3,aecho=0.8:0.35:14:0.2',
  stochastics: `${shadow(0.68, 0.9, 80)},aecho=0.8:0.5:55|97:0.3|0.18`,
})[faction];

const RAW = 'artifacts/voice-raw', OUT = 'assets/voice', LOUDNESS = -19;
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args]);
const loudness = (file) => Number([...spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.matchAll(/I:\s+(-?[\d.]+)/g)].at(-1)[1]);

/** Pieces one after the other, each with its edges softened so that the joint does not click. */
const joined = (pieces) => `${pieces.map(([from, to], i) => `[0:a]atrim=${from}:${to},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=${(to - from - 0.02).toFixed(3)}:d=0.02[p${i}]`).join(';')};${pieces.map((_, i) => `[p${i}]`).join('')}concat=n=${pieces.length}:v=0:a=1[all];[all]`;

const manifest = {};
function convert(out, [faction, id, source, ...pieces]) {
  const line = voiced(faction).find((l) => l.id === id);
  if (!line) throw new Error(`${faction}/${id} is not in src/comms/speech.ts`);
  const file = `${out}/${faction}/${id}.mp3`, temp = `${RAW}/_temp.wav`, length = pieces.reduce((sum, [from, to]) => sum + to - from, 0);
  mkdirSync(`${out}/${faction}`, { recursive: true });
  // A single piece is cut while reading, as it was for the approved lines: the shadow depends on the very first sample.
  const [[from]] = pieces, one = pieces.length === 1;
  ffmpeg(...(one ? ['-ss', String(from), '-t', String(length)] : []), '-i', `${RAW}/${source}.wav`, '-filter_complex', `${one ? '[0:a]' : joined(pieces)}${radio(faction, id)}${one ? ',afade=t=in:d=0.02' : ''},apad=pad_dur=0.25,afade=t=out:st=${(length + 0.05).toFixed(2)}:d=0.2`, temp);
  // The loudness first and the limiter last, on the final sample rate: resampling after it would bring the peaks back.
  const gain = LOUDNESS - loudness(temp);
  ffmpeg('-i', temp, '-af', `aresample=24000,aformat=channel_layouts=mono,volume=${gain.toFixed(1)}dB,alimiter=limit=0.6:attack=2:release=40:level=disabled`, '-ac', '1', '-ar', '24000', '-b:a', '48k', file);
  rmSync(temp);
  console.log(`${file}  ${statSync(file).size} bytes  ${(length + 0.25).toFixed(1)} s  gain ${gain.toFixed(0)} dB  ${loudness(file)} LUFS`);
  return { script: createHash('sha256').update(line.speechScript).digest('hex').slice(0, 16), source: `${source}.wav`, pieces };
}
for (const take of TAKES) manifest[`${take[0]}/${take[1]}`] = convert(OUT, take);
for (const take of CANDIDATES) convert(`${RAW}/candidates`, take);
writeFileSync(`${OUT}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
