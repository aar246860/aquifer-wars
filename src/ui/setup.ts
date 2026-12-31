import type { Difficulty } from '../ai';
import type { FactionId } from '../data';
import type { PhysicsMode } from '../engine/physics';
import { FACTION_NAME } from '../i18n/names';
import type { MapId } from '../map/mapData';
import { t } from '../i18n';

export type { Difficulty, MapId };
export interface MatchSetup { /** Every hall may take one branch out of two. Left out: the classic match. */ branches?: true; faction: FactionId; opponent: FactionId; map: MapId; difficulty: Difficulty; /** The computer plays both sides, and the user watches. */ spectate?: boolean; /** Left out: the rules the game was balanced with. */ physics?: 'pde2d'; /** Relaxation time of the ground-water flux, h; only with `pde2d`. */ lag?: number }

export const FACTIONS = Object.keys(FACTION_NAME) as FactionId[];
export const MAPS: Record<MapId, { name: string; text: string }> = {
  standard: { name: t('標準對稱場'), text: t('兩側相同，高出水量井群在中央斷層帶。') },
  river: { name: t('河川補注走廊'), text: t('兩座橋渡河，河水會定期回湧；近河井群補注 2.5 倍。') },
  fault: { name: t('高異質斷層帶'), text: t('解析派護盾在中央走廊會流失到 70%，兩側可繞行。') },
};
/** What the ground does where the flow equation is solved. */
export const COMPUTED: Record<MapId, string> = {
  standard: t('兩側相同；中央斷層核阻水，兩側水位各自升降。'),
  river: t('河水經河床滲入，近河井不易抽乾。'),
  fault: t('兩道斷層核把水位切成幾塊；解析派護盾會流失到 70%。'),
};
export const PHYSICS: Record<PhysicsMode, { name: string; text: string }> = {
  legacy: { name: t('標準模式'), text: t('原有規則，教學與戰役皆採用') },
  pde2d: { name: t('真實 PDE 水文模式'), text: t('逐格求解二維地下水流，下陷不可逆') },
};
export const RULES: Record<'classic' | 'branches', { name: string; text: string }> = {
  classic: { name: t('經典對戰'), text: t('原有規則，沒有分支') },
  branches: { name: t('進階分支對戰'), text: t('主堡升階時，兩條分支擇一') },
};
/** Hours: beyond this the flux would lag for half a match. */
const LONGEST_LAG = 12;

export const DIFFICULTIES: Record<Difficulty, { name: string; text: string }> = {
  easy: { name: t('簡單'), text: t('進攻晚、兵力少') },
  standard: { name: t('標準'), text: t('約四分鐘後進攻') },
};

const RIVAL: Record<FactionId, FactionId> = { analyticals: 'numerics', numerics: 'analyticals', agents: 'numerics', stochastics: 'numerics' };
export const DEFAULT_SETUP: MatchSetup = { faction: 'analyticals', opponent: RIVAL.analyticals, map: 'standard', difficulty: 'standard' };

/** Changes one choice; an opponent of the same faction gives way. */
export function choose(s: MatchSetup, change: Partial<MatchSetup>): MatchSetup {
  const next = { ...s, ...change };
  return next.opponent === next.faction ? { ...next, opponent: RIVAL[next.faction] } : next;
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

  const map = q.get('map');
  if (map !== null) {
    if (!Object.hasOwn(MAPS, map)) notes.push(t('網址指定的地圖不存在，改用{0}', MAPS.standard.name));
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

  const mode = q.get('mode');
  if (mode === 'spectate') setup = { ...setup, spectate: true };
  else if (mode !== null) notes.push(t('網址指定的模式不存在，改為親自指揮'));

  const text = q.get('seed');
  const seed = text !== null && /^\d{1,9}$/.test(text) ? Number(text) : 0;
  if (text !== null && seed === 0) notes.push(t('網址的亂數種子無效，改用隨機種子'));
  return { setup, seed, direct, notes };
}
