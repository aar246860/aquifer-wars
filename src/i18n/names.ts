import { paged } from '../comms/lines';
import * as data from '../data';
import * as branches from '../data/branches';
import { DATA } from './en.data';
import { LINES } from './en.lines';
import { english } from './index';

/**
 * The tables of src/data as the interface shows them. In Chinese they are the very same objects; in English they are copies with other words.
 * The rules, the computer player and the renderer keep reading src/data. Whatever puts a name on the screen reads this file.
 */
const WORDS = ['name', 'short', 'blurb', 'counter', 'text', 'plain', 'weakness', 'science', 'play'], PARTS = ['skill', 'research', 'rule', 'morph', 'power', 'stance', 'first', 'second'];
export const inEnglish = <T extends object>(d: T): T => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, WORDS.includes(k) && typeof v === 'string' ? DATA[v] ?? v : PARTS.includes(k) && v ? inEnglish(v as object) : v])) as T;
const words = <T extends Record<string, object>>(table: T): T => (english ? Object.fromEntries(Object.entries(table).map(([k, d]) => [k, inEnglish(d)])) as T : table);
const names = <T extends Record<string, string>>(table: T): T => (english ? Object.fromEntries(Object.entries(table).map(([k, v]) => [k, DATA[v] ?? v])) as T : table);

export const UNITS = words(data.UNITS), BUILDINGS = words(data.BUILDINGS), ULTIMATES = words(data.ULTIMATES);
export const BRANCHES = words(branches.BRANCHES);
export const pairFor = (faction: data.FactionId): readonly [branches.BranchDef, branches.BranchDef] => { const [a, b] = branches.branchPair(faction); return [BRANCHES[a.id], BRANCHES[b.id]]; };
export const FACTION_NAME = names(data.FACTION_NAME), FIELD_NAME = names(data.FIELD_NAME);
export const unitFor: typeof data.unitFor = (...of) => UNITS[data.unitFor(...of).id];
export const buildingFor: typeof data.buildingFor = (...of) => BUILDINGS[data.buildingFor(...of).id];

/** A caption is a page of what is said, or the name of who would say it. */
export const caption = (text: string): string => (english ? LINES[text] ?? DATA[text] ?? text : text);
/** The whole of what is said, on one line. */
export const quote = (text: string): string => (english ? paged(text).pages.map(caption).join(' ') : text);
