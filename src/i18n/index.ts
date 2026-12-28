import { EN } from './en';
import { STORY } from './en.story';

/**
 * The interface in two languages. The Chinese sentence is the key of its translation, so the source reads as before and a sentence
 * without a translation does not compile. The language is settled once, when the page loads; to change it is to load the page again.
 */
export type Lang = 'zh' | 'en';
export type Key = keyof typeof EN | keyof typeof STORY;
const WORDS: Readonly<Record<Key, string>> = { ...EN, ...STORY };

const KEPT = 'aquifer_wars_lang_v1';

/** `?lang=` first, then what was chosen before, then Chinese. index.html repeats this for the line before the script. */
export function languageFor(search: string, kept: string | null): Lang {
  const asked = new URLSearchParams(search).get('lang');
  return asked === 'en' || asked === 'zh' ? asked : kept === 'en' ? 'en' : 'zh';
}
const recalled = (): string | null => { try { return localStorage.getItem(KEPT); } catch { return null; } };
const keep = (lang: Lang): void => { try { localStorage.setItem(KEPT, lang); } catch { /* refused: the address still says it */ } };

/** Tests and tools run without a page, in Chinese. */
export const LANG: Lang = typeof location === 'undefined' ? 'zh' : languageFor(location.search, recalled());
export const english = LANG === 'en';
if (typeof document !== 'undefined') {
  document.documentElement.lang = english ? 'en' : 'zh-Hant';
  if (/[?&]lang=(en|zh)\b/.test(location.search)) keep(LANG);
}

/** Puts the values into the places {0}, {1} and so on. */
export const fill = (text: string, ...values: readonly (string | number)[]): string => text.replace(/\{(\d)\}/g, (hole, i: string) => String(values[Number(i)] ?? hole));
export const t = (text: Key, ...values: readonly (string | number)[]): string => fill(english ? WORDS[text] : text, ...values);

/** What stands between the parts of a list, of a sentence, a name and what it says, a side and what is its. */
export const LIST = english ? ', ' : '、', NEXT = english ? '; ' : '；', SAYS = english ? ': ' : '：', OF = english ? ' - ' : '・', GAP = english ? '\u00a0 ' : '　';

/** The other language, in its own words. Only the story's typeface has all of the Chinese ones, so the English cover fetches it. */
export const OTHER = english ? '中文' : 'English';

/** Loads the page again in the other language. The address carries it, for pages opened from disk that may keep nothing. */
export function switchLanguage(lang: Lang): void {
  keep(lang);
  location.search = `?lang=${lang}${new URLSearchParams(location.search).has('debug') ? '&debug' : ''}`;
}
