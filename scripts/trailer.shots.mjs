/**
 * What the trailer shows, says and plays; scripts/trailer.mjs films it. Times are seconds of the film.
 * The music has 100 beats a minute, so every cut lies on a multiple of 0.3 (half a beat).
 */
export const LENGTH = 43.2;
export const MUSIC = 'artifacts/music/WAV/01 - Aquifer Wars.wav';
export const TITLE = 'AQUIFER WARS', TAGLINE = '非平衡態地下水對決', CALL = '瀏覽器免費試玩 · Open Beta';
export const COLOR = { analyticals: '#5FE3D6', numerics: '#FF9A3D', agents: '#B6F23C', stochastics: '#C6A2FF', plain: '#E9B93A' };

export const FORMATS = {
  reels: { file: 'trailer-reels-9x16', w: 1080, h: 1920, fps: 30, rate: '12M' },
  landscape: { file: 'trailer-landscape-16x9', w: 1920, h: 1080, fps: 60, rate: '16M' },
};
/** Where words and faces may be on the upright film: Instagram covers the rest with its own buttons. */
export const SAFE = { left: 65, top: 270, right: 950, bottom: 1248 };

const tiles = (x, y) => [x * 32, y * 32];
/** A match of two computers, run again from its seed; `at` is the second at which the shot begins. */
const match = (faction, opponent, map, seed, at) => ({ url: `faction=${faction}&opponent=${opponent}&map=${map}&seed=${seed}`, match: { faction, opponent, seed }, start: at });
const ultimate = (faction, x, y) => ({ url: `scenario=ultimates&faction=${faction}`, cast: tiles(x, y), castAt: 1.05 });
/** Fifteen workers on three neighbouring wells. Nothing is preset: the level falls because they pump. */
const pumping = { url: 'seed=3&faction=analyticals&opponent=numerics', stage: 'pumping' };

/**
 * from, to   on the film
 * start      second of the scene at which the shot begins, or `on: [event, time on the film]`: the shot is laid so that it happens then
 * cast       where the player launches the ultimate, `castAt` seconds after the scene began
 * see        centre of the picture in world px for [upright, wide]; two of them make a slow move
 * zoom       for [upright, wide]
 * speed      how much faster the game runs than the film
 * loud       level of the game's own sounds, dB
 */
export const SHOTS = [
  { from: 0, to: 3, url: 'scenario=skirmish', start: 1.5, see: [[[600, 850], [630, 850]], [[630, 845], [650, 845]]], zoom: [3, 3], loud: -15 },
  { from: 3, to: 4.8, ...pumping, start: 5, see: [[[180, 1290], [180, 1300]], [[320, 1325], [320, 1335]]], zoom: [3, 3], loud: -24 },
  { from: 4.8, to: 7.2, ...pumping, on: ['subside', 7.2], speed: 6, see: [[[180, 1300]], [[320, 1335]]], zoom: [3, 3], loud: -24 },
  { from: 7.2, to: 9.6, ...pumping, on: ['subside', 7.2], see: [[[180, 1300], [180, 1305]], [[320, 1335], [320, 1340]]], zoom: [3, 3], loud: -15 },
  { from: 9.6, to: 13.2, url: 'scenario=skirmish', start: 3.2, see: [[[590, 830], [620, 830]], [[520, 860], [550, 860]]], zoom: [3, 3], loud: -20 },
  { from: 13.2, to: 16.8, url: 'scenario=ultimates&faction=numerics', start: 1.2, see: [[[600, 765], [640, 765]], [[500, 850], [530, 850]]], zoom: [3, 3], loud: -19 },
  { from: 16.8, to: 20.4, url: 'scenario=agents', start: 1, see: [[[610, 790], [640, 790]], [[540, 860], [570, 860]]], zoom: [3, 3], loud: -20 },
  { from: 20.4, to: 24, url: 'scenario=stochastics', start: 0.6, see: [[[600, 780], [640, 780]], [[520, 850], [550, 850]]], zoom: [3, 3], loud: -20 },
  { from: 24, to: 26.4, ...match('analyticals', 'stochastics', 'fault', 2, 887), see: [[[1240, 900], [1256, 930]], [[1236, 900], [1256, 900]]], zoom: [3, 3], loud: -18 },
  { from: 26.4, to: 27.3, ...ultimate('analyticals', 18.5, 25), start: 1, see: [[[592, 830]], [[600, 800]]], zoom: [3, 3], loud: -15 },
  { from: 27.3, to: 28.8, ...ultimate('analyticals', 18.5, 25), on: ['wave', 28.2], see: [[[592, 830]], [[600, 800]]], zoom: [3, 3], loud: -13 },
  { from: 28.8, to: 31.2, ...ultimate('numerics', 23, 24), start: 1, see: [[[730, 800], [736, 810]], [[650, 775], [666, 775]]], zoom: [3, 3], loud: -14 },
  { from: 31.2, to: 33.6, ...ultimate('agents', 22.6, 25), start: 1, see: [[[700, 820], [723, 820]], [[680, 800], [700, 800]]], zoom: [3, 3], loud: -14 },
  { from: 33.6, to: 36, ...ultimate('stochastics', 18, 25), start: 1, see: [[[610, 820], [640, 820]], [[600, 800], [640, 800]]], zoom: [3, 3], loud: -14 },
  { from: 36, to: 36.9, ...match('stochastics', 'numerics', 'river', 2, 252.6), see: [[[1190, 1110], [1220, 1110]], [[1190, 1099], [1230, 1099]]], zoom: [3, 3], loud: -15 },
  { from: 36.9, to: 37.5, ...match('stochastics', 'numerics', 'standard', 3, 251), see: [[[1300, 1060]], [[1310, 1046]]], zoom: [3, 3], loud: -15 },
  { from: 37.5, to: 38.4, ...match('stochastics', 'agents', 'standard', 2, 405.4), see: [[[1590, 1190], [1604, 1190]], [[1590, 1170], [1610, 1184]]], zoom: [3, 3], loud: -15 },
  { from: 38.4, to: LENGTH, end: true },
];

/** Large Chinese line with one short English line below. `voice` marks what somebody is saying. */
export const CAPTIONS = [
  { from: 0.3, to: 2.85, zh: '含水層，只有一座。', en: 'One aquifer for all.' },
  { from: 3, to: 4.8, zh: '每一口井，都在搶同一座含水層', en: 'Every well drinks from it' },
  { from: 4.8, to: 7.2, zh: '抽得越快，水位掉得越快', en: 'Pump faster, drain faster' },
  { from: 7.2, to: 9.6, zh: '抽過頭，地會塌', en: 'Overpump, and the ground gives way' },
  { from: 9.9, to: 12.9, voice: 'analyticals', zh: 'Theis 尖兵待命。', en: 'Theis vanguard, standing by.' },
  { from: 13.5, to: 15.9, voice: 'numerics', zh: '細網格轟擊！', en: 'Fine mesh, hit it!' },
  { from: 16.8, to: 20.25, voice: 'agents', zh: '信心值九成九。', en: 'Ninety-nine percent confident.' },
  { from: 20.55, to: 23.85, voice: 'stochastics', zh: '湧群聚集。', en: 'Swarms, gather.' },
  { from: 26.4, to: 28.8, of: 'analyticals', zh: '延遲達西共鳴核', en: 'Lagging Darcy Resonance' },
  { from: 28.8, to: 31.2, of: 'numerics', zh: '全隱式耦合壓密', en: 'Fully Implicit Compaction' },
  { from: 31.2, to: 33.6, of: 'agents', zh: '神經算子零樣本編排', en: 'Zero-Shot Orchestration' },
  { from: 33.6, to: 36, of: 'stochastics', zh: 'EnKF 全域資料同化', en: 'Global Data Assimilation' },
];

/** Face, name, and the recorded line that begins at `at`; `up` makes it louder, in dB. */
export const INTROS = [
  { from: 9.6, to: 13.2, faction: 'analyticals', zh: '理論解析解派', en: 'The Analyticals', line: 'line-ready-1', at: 9.9, rank: 'line', subject: 'theis' },
  { from: 13.2, to: 16.8, faction: 'numerics', zh: '數值解派', en: 'The Numerics', line: 'tactical-attack-2', at: 13.5, rank: 'tactical', subject: 'mesh' },
  { from: 16.8, to: 20.4, faction: 'agents', zh: 'AI / SciML 派', en: 'The Agents', line: 'line-ready-3', at: 16.8, rank: 'line', subject: 'blackbox' },
  { from: 20.4, to: 24, faction: 'stochastics', zh: '序率隨機派', en: 'The Stochastics', line: 'line-ready-1', at: 20.5, up: 1.5, rank: 'line', subject: 'swarm' },
];

/** Music under a voice, dB: deeper where the music is at its thickest. */
export const DUCK = { analyticals: -6, numerics: -6, agents: -8, stochastics: -8, sounds: -6, attack: 0.12, release: 0.35 };
/** A short flash where the music turns. */
export const FLASHES = [26.4, 36, 38.4, 40.8];
export const COVER_AT = 41.7;
