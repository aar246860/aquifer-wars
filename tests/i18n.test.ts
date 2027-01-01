import { describe, expect, it } from 'vitest';
import { LAUNCH, SCRIPTS, STANDBY, paged } from '../src/comms/lines';
import { BUILDINGS, FACTION_NAME, FIELD_NAME, ULTIMATES, UNITS } from '../src/data';
import { BRANCHES } from '../src/data/branches';
import { EN } from '../src/i18n/en';
import { DATA } from '../src/i18n/en.data';
import { LINES } from '../src/i18n/en.lines';
import { STORY } from '../src/i18n/en.story';
import { ARC } from '../src/campaign/bureaucracy/en';
import { LANG, fill, languageFor, t } from '../src/i18n';
import * as names from '../src/i18n/names';

const holes = (s: string): string[] => (s.match(/\{\w+\}/g) ?? []).sort();
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
const HAN = /[　-〿㐀-鿿＀-￯]/;

describe('language', () => {
  it('follows the address, then what was chosen before, then is Chinese; the story like everything else', () => {
    expect(languageFor('', null)).toBe('zh');
    expect(languageFor('?lang=en', null)).toBe('en');
    expect(languageFor('?lang=zh', 'en')).toBe('zh');
    expect(languageFor('?seed=1', 'en')).toBe('en');
    expect(languageFor('?lang=fr', null)).toBe('zh');
    expect(languageFor('?campaign=ideal&lang=en', null)).toBe('en');
    expect(languageFor('?campaign', 'en')).toBe('en');
    expect(languageFor('?campaign', null)).toBe('zh');
  });
  it('is Chinese without a page, and hands on the very tables of the rules', () => {
    expect(LANG).toBe('zh');
    expect(t('冷卻 {0} 秒', 7)).toBe('冷卻 7 秒');
    expect(fill('{1} of {0}', 4, 2)).toBe('2 of 4');
    expect(names.UNITS).toBe(UNITS);
    expect(names.BUILDINGS).toBe(BUILDINGS);
    expect(names.caption('水頭讀數穩定')).toBe('水頭讀數穩定');
  });
});

describe('English', () => {
  it('uses the same values as the Chinese sentence, and letters that the typefaces have', () => {
    for (const [zh, en] of [...Object.entries(EN), ...Object.entries(STORY), ...Object.entries(ARC)]) expect(holes(en), zh).toEqual(holes(zh));
    for (const table of [EN, STORY, ARC, DATA, LINES]) for (const [zh, en] of Object.entries(table)) expect(en, zh).toMatch(/^[\x20-\x7e]+$/);
  });
  it('has one translation for each sentence', () => {
    expect(Object.keys(STORY).filter((k) => Object.hasOwn(EN, k))).toEqual([]);
    // The second campaign brings its own table when it is opened. What both say, they say alike.
    const first: Record<string, string> = { ...EN, ...STORY };
    expect(Object.entries(ARC).filter(([k, en]) => Object.hasOwn(first, k) && first[k] !== en)).toEqual([]);
  });
  it('knows every name and description of the data, and no others', () => {
    const shown = new Set([UNITS, BUILDINGS, ULTIMATES, BRANCHES, FACTION_NAME, FIELD_NAME].flatMap(strings).filter((s) => HAN.test(s)));
    expect([...shown].filter((s) => !Object.hasOwn(DATA, s))).toEqual([]);
    expect(Object.keys(DATA).filter((s) => !shown.has(s))).toEqual([]);
    for (const d of [...Object.values(UNITS), ...Object.values(BUILDINGS), ...Object.values(ULTIMATES), ...Object.values(BRANCHES)]) expect(strings(names.inEnglish(d)).join(' ')).not.toMatch(HAN);
  });
  it('knows every page that a unit says, and no others', () => {
    const pages = new Set([STANDBY, ...[...strings(SCRIPTS), ...strings(LAUNCH)].flatMap((s) => paged(s).pages)]);
    expect([...pages].filter((p) => !Object.hasOwn(LINES, p))).toEqual([]);
    expect(Object.keys(LINES).filter((p) => !pages.has(p))).toEqual([]);
  });
});
