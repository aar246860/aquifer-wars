import type { BustId } from '../comms/bust/cast';
import type { FactionId } from '../data';
import type { CommsView, Mood } from '../comms/machine';
import { t } from '../i18n';

/** The five who speak in the campaign. They appear nowhere else. */
export type Who = 'lin' | 'eos' | 'zhou' | 'mist' | 'null';

export interface Character {
  name: string;
  /** Rank and foreign name, as on the plate under the picture. */
  title: string;
  callsign: string;
  faction: FactionId;
  /** Which of the existing heads is lent to this person. Null: no head of any side (ui/veil.ts). */
  face: Pick<CommsView, 'rank' | 'subject'> | null;
  /** Whose sculpted bust this person has; without one the head above is shown. */
  bust: BustId | null;
  /** Colour of the light on this person, which tells it from ordinary units with the same head. */
  light: string;
}

export const CAST: Record<Who, Character> = {
  lin: { name: t('林澈'), title: t('觀測官 Vaelen'), callsign: t('基準一'), faction: 'analyticals', face: { rank: 'line', subject: null }, bust: 'theis', light: '#5BF0E2' },
  eos: { name: t('艾歐斯'), title: t('議長 Eos'), callsign: t('議長席'), faction: 'analyticals', face: { rank: 'command', subject: null }, bust: 'axiom', light: '#F2EFE9' },
  zhou: { name: t('老周'), title: t('RIG COMMANDER Korr'), callsign: t('鐵砧'), faction: 'numerics', face: { rank: 'command', subject: null }, bust: 'command', light: '#FF9A3C' },
  mist: { name: t('灰霧'), title: t('加密訊號'), callsign: t('無署名'), faction: 'stochastics', face: null, bust: null, light: '#B79BE0' },
  null: { name: t('零度'), title: t('首席架構師 Null'), callsign: 'NULL', faction: 'agents', face: { rank: 'command', subject: null }, bust: 'datalake', light: '#C6F26A' },
};

/** The voice of the fog, from the line on in which it gives its name. */
export const NAMED: Pick<Character, 'name' | 'title' | 'callsign'> = { name: t('沈知微'), title: t('觀測員'), callsign: t('沈知微') };
export const personOf = (who: Who, known: boolean): Character => (who === 'mist' && known ? { ...CAST.mist, ...NAMED } : CAST[who]);

export interface Line {
  who: Who;
  /** The speaker has given a name, and is seen as a person from now on. */
  known?: true;
  text: string;
  mood?: Extract<Mood, 'SELECT' | 'ATTACK' | 'ANNOYED' | 'WARNING'>;
  /** A recording of that faction that opens the line. */
  voice?: string;
}

/** What the picture of somebody shows while a line of theirs is `age` seconds old; `line` null: they listen. */
export function faceOf(who: Who, line: Line | null, age: number, time: number, talking: boolean): CommsView {
  const c = CAST[who], mood = line ? line.mood ?? 'SELECT' : 'IDLE';
  return {
    mood, faction: c.faction, rank: c.face?.rank ?? 'line', subject: c.face?.subject ?? null, foe: false, trouble: mood === 'WARNING' ? 'hurt' : null,
    caption: '', line: line?.text ?? '', name: c.name, talking, time, age, answered: age, opened: 9, converged: false,
  };
}
