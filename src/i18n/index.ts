import { EN } from './en';

/**
 * The interface in two languages. The Chinese sentence is the key of its translation, so the source reads as before and a sentence
 * without a translation does not compile. The language is settled once, when the page loads; to change it is to load the page again.
 */
export type Lang = 'zh' | 'en';
export type Key = keyof typeof EN;

const KEPT = 'aquifer_wars_lang_v1';

/** `?lang=` first, then what was chosen before, then Chinese. The story exists in Chinese only, so its address always opens in Chinese. index.html repeats this for the line before the script. */
export function languageFor(search: string, kept: string | null): Lang {
  const q = new URLSearchParams(search), asked = q.get('lang');
  if (q.has('campaign')) return 'zh';
  return asked === 'en' || asked === 'zh' ? asked : kept === 'en' ? 'en' : 'zh';
}
const recalled = (): string | null => { try { return localStorage.getItem(KEPT); } catch { return null; } };
const keep = (lang: Lang): void => { try { localStorage.setItem(KEPT, lang); } catch { /* refused: the address still says it */ } };

/** Tests and tools run without a page, in Chinese. */
export const LANG: Lang = typeof location === 'undefined' ? 'zh' : languageFor(location.search, recalled());
export const english = LANG === 'en';
if (typeof document !== 'undefined') {
  document.documentElement.lang = english ? 'en' : 'zh-Hant';
  if (/[?&]lang=(en|zh)\b/.test(location.search) && !new URLSearchParams(location.search).has('campaign')) keep(LANG);
}

/** Puts the values into the places {0}, {1} and so on. */
export const fill = (text: string, ...values: readonly (string | number)[]): string => text.replace(/\{(\d)\}/g, (hole, i: string) => String(values[Number(i)] ?? hole));
export const t = (text: Key, ...values: readonly (string | number)[]): string => fill(english ? EN[text] : text, ...values);

/** What stands between the parts of a list, of a sentence, a name and what it says, a side and what is its. */
export const LIST = english ? ', ' : '、', NEXT = english ? '; ' : '；', SAYS = english ? ': ' : '：', OF = english ? ' - ' : '・';

/** The other language, in its own words. Only the story's typeface has all of the Chinese ones, so the English cover fetches it. */
export const OTHER = english ? '中文' : 'English';

/** Loads the page again in the other language. The address carries it, for pages opened from disk that may keep nothing. */
export function switchLanguage(lang: Lang): void {
  keep(lang);
  location.search = `?lang=${lang}${new URLSearchParams(location.search).has('debug') ? '&debug' : ''}`;
}
