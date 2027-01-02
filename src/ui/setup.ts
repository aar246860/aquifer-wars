import { STYLES, type Difficulty } from '../ai';
import { scheduleOf } from '../ai/schedule';
import type { FactionId } from '../data';
import { REBUILD, TURBO, bandwidthFor, type MatchRuleset } from '../data/ruleset';
import type { PhysicsMode } from '../engine/physics';
import { FACTION_NAME } from '../i18n/names';
import type { MapId } from '../map/mapData';
import { english, t } from '../i18n';

export type { Difficulty, MapId };
export interface MatchSetup { /** Every hall may take one branch out of two. Left out: the classic match. */ branches?: true; faction: FactionId; opponent: FactionId; map: MapId; difficulty: Difficulty; /** The computer plays both sides, and the user watches. */ spectate?: boolean; /** Four players on the basin: two sides of two, or everybody alone. Left out: a duel. */ format?: 'teams' | 'ffa'; /** Who plays at the side of the user; only with `teams`. */ ally?: FactionId; /** Seconds in which nobody can cross the middle. */ ceasefire?: 300 | 480; /** Everything unlocked from the start, and everything faster. */ turbo?: true; /** Left out: the rules the game was balanced with. */ physics?: 'pde2d'; /** Relaxation time of the ground-water flux, h; only with `pde2d`. */ lag?: number }

export const FACTIONS = Object.keys(FACTION_NAME) as FactionId[];
export const FACTION_SHORT: Record<FactionId, string> = { analyticals: t('解析派'), numerics: t('數值派'), agents: t('AI 派'), stochastics: t('序率派') };
export const MAPS: Record<MapId, { name: string; text: string }> = {
  standard: { name: t('標準對稱場'), text: t('兩側相同，高出水量井群在中央斷層帶。') },
  river: { name: t('河川補注走廊'), text: t('兩座橋渡河，河水會定期回湧；近河井群補注 2.5 倍。') },
  fault: { name: t('高異質斷層帶'), text: t('解析派護盾在中央走廊會流失到 70%，兩側可繞行。') },
  basin: { name: t('四象限盆地'), text: t('四家各據一角，出水量最高的井群在中央，兩道斷層在此交會。') },
};
/** What the ground does where the flow equation is solved. */
export const COMPUTED: Record<MapId, string> = {
  standard: t('兩側相同；中央斷層核阻水，兩側水位各自升降。'),
  river: t('河水經河床滲入，近河井不易抽乾。'),
  fault: t('兩道斷層核把水位切成幾塊；解析派護盾會流失到 70%。'),
  basin: t('中央斷層核阻水，四個角落的水位各自升降。'),
};
export const PHYSICS: Record<PhysicsMode, { name: string; text: string }> = {
  legacy: { name: t('標準模式'), text: t('原有規則，教學與戰役皆採用') },
  pde2d: { name: t('真實 PDE 水文模式'), text: t('逐格求解二維地下水流，下陷不可逆') },
};
export const RULES: Record<'classic' | 'branches', { name: string; text: string }> = {
  classic: { name: t('經典對戰'), text: t('原有規則，沒有分支') },
  branches: { name: t('進階分支對戰'), text: t('主堡升階時，兩條分支擇一') },
};
export type Format = 'duel' | 'teams' | 'ffa';
export const FORMATS: Record<Format, { name: string; text: string }> = {
  duel: { name: t('1 對 1'), text: t('你與一位電腦對手') },
  teams: { name: t('2 對 2'), text: t('你與電腦隊友，對抗兩家電腦；共享視野') },
  ffa: { name: t('四方混戰'), text: t('四派各自為戰，最後存活者獲勝') },
};
/** Minutes without fighting. */
export const PEACE = { 0: { name: t('關閉（預設）'), text: t('開局即可交戰') }, 300: { name: t('5 分鐘'), text: t('前 5 分鐘，水力阻隔屏障擋住所有部隊') }, 480: { name: t('8 分鐘'), text: t('前 8 分鐘，水力阻隔屏障擋住所有部隊') } } as const;
export const TURBO_TEXT = { off: { name: t('關閉（預設）'), text: t('原有資源與速度') }, on: { name: t('開啟'), text: t('開局資源充足，科技全數解鎖，施工、訓練與冷卻約快一倍') } } as const;

/** One click sets the format, the ceasefire, the speed and the branches. Sides, difficulty and ground water stay as they are. */
export type PresetId = 'standard' | 'ceasefire' | 'turbo' | 'teams' | 'ffa';
type Rules = Pick<MatchSetup, 'format' | 'ceasefire' | 'turbo' | 'branches'>;
export const PRESETS: Record<PresetId, { name: string; text: string; rules: Rules }> = {
  standard: { name: t('標準對戰'), text: t('一對一，原有規則'), rules: {} },
  ceasefire: { name: t('停火滿裝戰'), text: t('停火 5 分鐘後決戰'), rules: { ceasefire: 300, branches: true } },
  turbo: { name: t('全科技超頻'), text: t('開局就能升階'), rules: { turbo: true, branches: true } },
  teams: { name: t('四人盆地 2 對 2'), text: t('與電腦隊友並肩'), rules: { format: 'teams', branches: true } },
  ffa: { name: t('四人盆地混戰'), text: t('四派各自為戰'), rules: { format: 'ffa', branches: true } },
};
const RULE_KEYS = ['format', 'ceasefire', 'turbo', 'branches'] as const;

export function applyPreset(s: MatchSetup, id: PresetId): MatchSetup {
  const next: MatchSetup = { ...s };
  for (const k of RULE_KEYS) delete next[k];
  const { format, ...rest } = PRESETS[id].rules;
  return choose({ ...next, ...rest }, { format });
}
/** Which of them is in force, if any. */
export const presetOf = (s: MatchSetup): PresetId | null => (Object.keys(PRESETS) as PresetId[]).find((id) => RULE_KEYS.every((k) => PRESETS[id].rules[k] === s[k])) ?? null;

/** Everybody in the match, the user first. Four sides are always four schools. */
export function lineup({ faction, opponent, format, ally }: MatchSetup): FactionId[] {
  if (!format) return [faction, opponent];
  const foes = FACTIONS.filter((f) => f !== faction && f !== opponent && (format === 'ffa' || f !== ally));
  // The starts are north-west, south-east, north-east and south-west: the ally holds the other corner on the same side.
  return format === 'ffa' ? [faction, opponent, ...foes] : [faction, opponent, foes[0], ally!];
}
/** What the simulation is told about it; nothing at all for a standard match. */
export function rulesOf({ format, ceasefire, turbo }: MatchSetup): MatchRuleset | undefined {
  if (!format && !ceasefire && !turbo) return undefined;
  const bandwidth = bandwidthFor(format ? 4 : 2, ceasefire);
  return { ...(ceasefire && { ceasefire }), ...(turbo && { turbo }), ...(bandwidth && { bandwidth }), ...(format === 'teams' && { teams: [0, 1, 1, 0] }) };
}

/** Hours: beyond this the flux would lag for half a match. */
const LONGEST_LAG = 12;

export const DIFFICULTIES: Record<Difficulty, { name: string; text: string }> = {
  easy: { name: t('簡單'), text: t('進攻晚、兵力少') },
  standard: { name: t('標準'), text: t('約四分鐘後進攻') },
};

/** What a difficulty means under the rules that are chosen: when the first attack comes is worked out, not written down. */
export function difficultyText(s: MatchSetup, d: Difficulty): string {
  const rules = rulesOf(s);
  if (!rules) return DIFFICULTIES[d].text;
  if (rules.ceasefire) return d === 'easy' ? t('停火結束後進攻，兵力少') : t('停火結束後立即進攻');
  const minutes = Math.round(scheduleOf(rules, STYLES[d]).firstWave / 30) / 2;
  return d === 'easy' ? t('約 {0} 分鐘後進攻，兵力少', minutes) : t('約 {0} 分鐘後進攻', minutes);
}
/** When somebody among four is out. */
export const eliminationRule = (s: MatchSetup): string => t('主堡全失後，{0} 秒內未完成新主堡即遭淘汰', REBUILD / (s.turbo ? TURBO.build : 1));

/** The whole choice in a few words, for the place where the match is started; and what is different from a usual one. */
export function digest(s: MatchSetup): { says: string; rules: string[] } {
  const { format, ceasefire, turbo, spectate } = s, names = lineup(s).map((f) => FACTION_SHORT[f]), bandwidth = rulesOf(s)?.bandwidth;
  const says = [
    format ? FORMATS[format].name : spectate ? t('{0}對{1}', names[0], names[1]) : t('對手：{0}', names[1]),
    format === 'teams' && t('對手：{0}', names.slice(1, 3).join(english ? ', ' : '、')),
    ceasefire && t('停火 {0} 分鐘', ceasefire / 60), turbo && t('超頻'),
  ].filter(Boolean).join('・');
  const rules = [difficultyText(s, s.difficulty)];
  if (format) rules.push(eliminationRule(s));
  if (bandwidth) rules.push(t('每方研究頻寬上限 {0}', bandwidth));
  return { says, rules };
}

const RIVAL: Record<FactionId, FactionId> = { analyticals: 'numerics', numerics: 'analyticals', agents: 'numerics', stochastics: 'numerics' };
export const DEFAULT_SETUP: MatchSetup = { faction: 'analyticals', opponent: RIVAL.analyticals, map: 'standard', difficulty: 'standard' };

/** Changes one choice, and whatever else has to follow: an opponent of the same faction gives way, four players need the basin, and two do not fill it. */
export function choose(s: MatchSetup, change: Partial<MatchSetup>): MatchSetup {
  const next: MatchSetup = { ...s, ...change };
  if (next.opponent === next.faction) next.opponent = RIVAL[next.faction];
  if (change.map && !('format' in change)) { if (change.map === 'basin') next.format ??= 'teams'; else delete next.format; }
  // Both computers can only be watched in a duel.
  if (next.spectate && next.format) { if ('spectate' in change) delete next.format; else delete next.spectate; }
  if (next.format) next.map = 'basin'; else { delete next.format; if (next.map === 'basin') next.map = DEFAULT_SETUP.map; }
  if (change.turbo) next.branches = true;
  if (next.format === 'teams') {
    if (next.ally === undefined || next.ally === next.faction) next.ally = FACTIONS.find((f) => f !== next.faction && f !== next.opponent)!;
    if (next.ally === next.opponent) next.opponent = FACTIONS.find((f) => f !== next.faction && f !== next.ally)!;
  } else delete next.ally;
  return next;
}

/** Links are typed by hand as well: the singular, and the short name, mean the same side. */
const ALIAS: Record<string, FactionId> = { analytical: 'analyticals', numeric: 'numerics', numerical: 'numerics', agent: 'agents', ai: 'agents', stochastic: 'stochastics' };
const side = (v: string | null): string | null => (v !== null && Object.hasOwn(ALIAS, v) ? ALIAS[v] : v);

export interface UrlSetup {
  setup: MatchSetup;
  /** 0 when the address names none. */
  seed: number;
  /** A valid `faction` skips the menu. */
  direct: boolean;
  /** What was asked for and could not be had, in the player's words. */
  notes: string[];
}

/** Reads `?mode=spectate&faction=&opponent=&map=&difficulty=&seed=`. Whatever is not available falls back to a default, and says so. */
export function parseSetup(search: string): UrlSetup {
  const q = new URLSearchParams(search);
  const notes: string[] = [];
  const isFaction = (v: string | null): v is FactionId => v !== null && (FACTIONS as string[]).includes(v);
  let setup = DEFAULT_SETUP;

  const faction = side(q.get('faction')), direct = isFaction(faction);
  if (direct) setup = choose({ ...setup, opponent: RIVAL[faction] }, { faction });
  else if (faction !== null) notes.push(t('網址指定的陣營不存在，請重新選擇'));

  const opponent = side(q.get('opponent'));
  if (isFaction(opponent) && opponent !== setup.faction) setup = { ...setup, opponent };
  else if (opponent !== null) notes.push(t('{0}，對手改為{1}', isFaction(opponent) ? t('雙方不能同派') : t('網址指定的對手不存在'), FACTION_NAME[setup.opponent]));

  const format = q.get('format');
  if (format === 'teams' || format === 'ffa') {
    setup = choose(setup, { format });
    const ally = side(q.get('ally'));
    if (format === 'teams' && isFaction(ally) && ally !== setup.faction) setup = choose(setup, { ally });
  } else if (format !== null && format !== 'duel') notes.push(t('網址指定的對戰人數不存在，改為一對一'));

  const map = q.get('map');
  if (map === 'basin' && !setup.format) setup = choose(setup, { map });
  else if (map !== null && !(setup.format && map === 'basin')) {
    if (!Object.hasOwn(MAPS, map)) notes.push(t('網址指定的地圖不存在，改用{0}', MAPS.standard.name));
    else if (setup.format) notes.push(t('四人對戰只在{0}進行', MAPS.basin.name));
    else setup = { ...setup, map: map as MapId };
  }

  const difficulty = q.get('difficulty');
  if (difficulty !== null) {
    if (!Object.hasOwn(DIFFICULTIES, difficulty)) notes.push(t('網址指定的難度不存在，改用{0}', DIFFICULTIES.standard.name));
    else setup = { ...setup, difficulty: difficulty as Difficulty };
  }

  const physics = q.get('physics');
  if (physics === 'pde2d') setup = { ...setup, physics };
  else if (physics !== null && physics !== 'legacy') notes.push(t('網址指定的水文模式不存在，改用{0}', PHYSICS.legacy.name));
  const tau = q.get('tau');
  if (tau !== null) {
    const lag = /^\d+(\.\d+)?$/.test(tau) ? Number(tau) : NaN;
    if (!setup.physics || !(lag <= LONGEST_LAG)) notes.push(t('網址的通量鬆弛時間無效（真實 PDE 水文模式，0 至 {0} 小時）', LONGEST_LAG));
    else if (lag > 0) setup = { ...setup, lag };
  }

  const branches = q.get('branches');
  if (branches === '1') setup = { ...setup, branches: true };
  else if (branches !== null && branches !== '0') notes.push(t('網址指定的對戰規則不存在，改用{0}', RULES.classic.name));

  const ceasefire = q.get('ceasefire');
  if (ceasefire === '5' || ceasefire === '8') setup = { ...setup, ceasefire: ceasefire === '5' ? 300 : 480 };
  else if (ceasefire !== null && ceasefire !== '0') notes.push(t('網址指定的停火時間不存在，改為不停火'));
  if (q.get('turbo') === '1') setup = { ...setup, turbo: true };

  const mode = q.get('mode');
  if (mode === 'spectate' && setup.format) notes.push(t('四人對戰不能觀戰，改為親自指揮'));
  else if (mode === 'spectate') setup = { ...setup, spectate: true };
  else if (mode !== null) notes.push(t('網址指定的模式不存在，改為親自指揮'));

  const text = q.get('seed');
  const seed = text !== null && /^\d{1,9}$/.test(text) ? Number(text) : 0;
  if (text !== null && seed === 0) notes.push(t('網址的亂數種子無效，改用隨機種子'));
  return { setup, seed, direct, notes };
}
