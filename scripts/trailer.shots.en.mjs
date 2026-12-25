/**
 * The English trailer, in the lit picture. Same shape as trailer.shots.mjs, times are seconds of the film.
 * The music has 100 beats a minute, so every cut lies on a multiple of 0.6.
 */
export const LENGTH = 43.2;
export const MUSIC = 'artifacts/music/WAV/01 - Aquifer Wars.wav';
export const TITLE = 'AQUIFER WARS', CALL = 'PLAY FREE IN YOUR BROWSER · OPEN BETA';
export const COLOR = { analyticals: '#5FE3D6', numerics: '#FF9A3D', agents: '#B6F23C', stochastics: '#C6A2FF', plain: '#F4CD5C' };

export const FORMATS = {
  reels: { file: 'trailer-en-reels-9x16', cover: 'trailer-en-cover-9x16', w: 1080, h: 1920, fps: 30, rate: '16M' },
  landscape: { file: 'trailer-en-landscape-16x9', cover: 'trailer-en-cover-16x9', w: 1920, h: 1080, fps: 60, rate: '24M' },
};
/** Where words and faces may be on the upright film: Instagram covers the rest, among it the lowest 35 percent. */
export const SAFE = { left: 65, top: 270, right: 950, bottom: 1248 };

const tiles = (x, y) => [x * 32, y * 32];
const match = (faction, opponent, map, seed, at) => ({ url: `faction=${faction}&opponent=${opponent}&map=${map}&seed=${seed}`, match: { faction, opponent, seed }, start: at });
const ultimate = (faction, x, y) => ({ url: `scenario=ultimates&faction=${faction}`, cast: tiles(x, y), castAt: 1.05 });
const pumping = { url: 'seed=3&faction=analyticals&opponent=numerics', stage: 'pumping' };

/**
 * As in trailer.shots.mjs, and
 * lead    seconds by which the sound of the shot comes before its picture
 * mix     how the shot comes in: a file of scripts/transitions, its settings, and how long it takes; its middle is the cut
 */
export const SHOTS = [
  { from: 0, to: 3, url: 'scenario=stage2-slice', start: 0.71, speed: 0.64, see: [[[668, 792], [650, 796]], [[688, 808], [668, 808]]], zoom: [3, 3], loud: -13 },
  { from: 3, to: 6, ...pumping, start: 5, see: [[[180, 1290], [180, 1306]], [[320, 1325], [330, 1335]]], zoom: [3, 3], loud: -22, lead: 0.2 },
  { from: 6, to: 9.6, ...pumping, on: ['subside', 7.8], speed: 1.4, see: [[[140, 1296], [132, 1306]], [[250, 1322], [240, 1316]]], zoom: [4, 4], loud: -15, lead: 0.2 },
  { from: 9.6, to: 13.2, url: 'scenario=skirmish', start: 3.2, see: [[[590, 830], [620, 830]], [[520, 860], [550, 860]]], zoom: [3, 3], loud: -19, lead: 0.2, mix: { file: 'Shockwave', time: 0.6, set: { tileSize: 0.03, scatter: 1.1, diagonal: 0.35 } } },
  { from: 13.2, to: 16.8, url: 'scenario=stage2-slice', start: 1.93, see: [[[728, 806], [718, 806]], [[742, 812], [728, 812]]], zoom: [3.5, 3.9], loud: -17, lead: 0.2, mix: { file: 'WhipPan', time: 0.4, set: { direction: [-1, 0], blur: 0.5 } } },
  { from: 16.8, to: 20.4, url: 'scenario=agents', start: 1, see: [[[610, 790], [640, 790]], [[540, 860], [570, 860]]], zoom: [3, 3], loud: -19, lead: 0.2 },
  { from: 20.4, to: 24, url: 'scenario=stochastics', start: 0.6, see: [[[600, 780], [640, 780]], [[520, 850], [550, 850]]], zoom: [3, 3], loud: -19, lead: 0.2 },
  { from: 24, to: 26.4, ...match('analyticals', 'stochastics', 'fault', 2, 887), see: [[[1240, 900], [1256, 930]], [[1236, 900], [1256, 900]]], zoom: [3, 3], loud: -15 },
  { from: 26.4, to: 27.6, ...ultimate('analyticals', 18.5, 25), start: 1, see: [[[592, 830]], [[600, 800]]], zoom: [3, 3], loud: -15, mix: { file: 'FadeColor', time: 0.5, set: { colorPhase: 0.35, color: [0.01, 0.02, 0.03, 1] } } },
  { from: 27.6, to: 28.8, ...ultimate('analyticals', 18.5, 25), on: ['wave', 28.2], see: [[[592, 830]], [[600, 800]]], zoom: [3, 3], loud: -12 },
  { from: 28.8, to: 31.2, ...ultimate('numerics', 23, 24), start: 1, see: [[[730, 800], [736, 810]], [[650, 775], [666, 775]]], zoom: [3, 3], loud: -13, lead: 0.2 },
  { from: 31.2, to: 33.6, ...ultimate('agents', 22.6, 25), start: 1, see: [[[700, 820], [723, 820]], [[680, 800], [700, 800]]], zoom: [3, 3], loud: -13, lead: 0.2 },
  { from: 33.6, to: 36, ...ultimate('stochastics', 18, 25), start: 1, see: [[[610, 820], [640, 820]], [[600, 800], [640, 800]]], zoom: [3, 3], loud: -13, lead: 0.2 },
  { from: 36, to: 37.2, ...match('stochastics', 'numerics', 'river', 2, 252.6), see: [[[1190, 1110], [1220, 1110]], [[1190, 1099], [1230, 1099]]], zoom: [3, 3], loud: -14 },
  { from: 37.2, to: 37.8, ...match('stochastics', 'numerics', 'standard', 3, 251), see: [[[1300, 1060]], [[1310, 1046]]], zoom: [3, 3], loud: -14 },
  { from: 37.8, to: 38.4, ...match('stochastics', 'agents', 'standard', 2, 423.95), see: [[[1584, 1040], [1584, 1036]], [[1584, 1020], [1584, 1016]]], zoom: [3, 3], loud: -13 },
  { from: 38.4, to: LENGTH, title: true, url: 'seed=11&faction=analyticals&opponent=numerics', stage: 'finale', start: 1.4, speed: 0.7, see: [[[664, 1036], [664, 1026]], [[664, 912], [664, 904]]], zoom: [2.35, 2.7], loud: -17 },
];

/** One line at a time, every word whole from its first frame. No line stands while one shot turns into the next. `low`: at the lower right of the wide film, where the wells are not. */
export const CAPTIONS = [
  { from: 0.3, to: 1.4, text: 'ONE AQUIFER.' },
  { from: 1.5, to: 2.95, text: 'FOUR WAYS TO WIN.' },
  { from: 3.15, to: 4.4, low: true, text: 'EVERY WELL DRAWS' },
  { from: 4.5, to: 5.95, low: true, text: 'FROM THE SAME WATER.' },
  { from: 6.15, to: 7.5, low: true, text: 'PUMP TOO HARD.' },
  { from: 7.8, to: 9.3, low: true, text: 'THE GROUND GIVES WAY.' },
  { from: 26.7, to: 28.7, of: 'analyticals', text: 'LAGGING DARCY RESONANCE' },
  { from: 28.9, to: 31.1, of: 'numerics', text: 'FULLY IMPLICIT COMPACTION' },
  { from: 31.3, to: 33.5, of: 'agents', text: 'ZERO-SHOT ORCHESTRATION' },
  { from: 33.7, to: 35.9, of: 'stochastics', text: 'ENKF: SEE EVERYTHING' },
];

/** The face, the name, and what is said. The voice begins `lead` before the cut, whatever silence the recording opens with.
 *  `off`: the words have gone by then, before the picture is torn away. */
export const INTROS = [
  { from: 9.6, to: 13.2, show: 9.9, off: 13, faction: 'analyticals', text: 'THE ANALYTICALS', said: 'Theis vanguard, standing by.', line: 'line-ready-1', lead: 0.2, rank: 'line', subject: 'theis' },
  { from: 13.2, to: 16.8, show: 13.4, faction: 'numerics', text: 'THE NUMERICS', said: 'Fine mesh, hit it!', line: 'tactical-attack-2', lead: 0.2, rank: 'tactical', subject: 'mesh' },
  { from: 16.8, to: 20.4, show: 16.8, faction: 'agents', text: 'THE AGENTS', said: 'Ninety-nine percent confident.', line: 'line-ready-3', lead: 0.2, rank: 'line', subject: 'blackbox' },
  { from: 20.4, to: 24, show: 20.4, faction: 'stochastics', text: 'THE STOCHASTICS', said: 'Swarms, gather.', line: 'line-ready-1', lead: 0.2, up: 1.5, rank: 'line', subject: 'swarm' },
];

/** What a voice does to the music: it triggers a compressor, which is set until it takes away this much, dB; times in ms. */
export const DUCK = { depth: -7, attack: 80, release: 250, ratio: 6 };
/** Sounds made for the film: a riser ends on its second, a drop and a blow begin on theirs. `db` is their peak. */
export const MADE = [{ riser: 9.6, db: -13 }, { riser: 26.4, db: -11 }, { drop: 26.4, db: -7 }, { riser: 36, db: -11 }, { blow: 38.4, db: -5 }, { blow: 40.8, db: -8 }];
export const FLASHES = [36, 38.4, 40.8];
export const COVER_AT = 41.4;
/** Labels of the game that are not in English, as the film shows them. */
export const LABELS = { 'MISS / 雜訊': 'MISS / NOISE' };
