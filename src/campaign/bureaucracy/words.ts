import { english, fill } from '../../i18n';
import { ARC } from './en';

/** The words of the arc in the language of the page. The Chinese sentence is the key, as everywhere in the game. */
export const t = (text: keyof typeof ARC, ...values: readonly (string | number)[]): string => fill(english ? ARC[text] : text, ...values);

/** The six stations of the network. One of them is called the seventh. */
export const STATIONS = [
  { id: 'main', name: t('主井站') }, { id: 'north', name: t('北岸站') }, { id: 'marsh', name: t('濕地站') },
  { id: 'fan', name: t('扇央站') }, { id: 'gravel', name: t('礫石站') }, { id: 'seven', name: t('第七保留站') },
] as const;
export type StationId = (typeof STATIONS)[number]['id'];
