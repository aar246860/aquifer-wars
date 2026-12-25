import { readFileSync, writeFileSync } from 'node:fs';
import { expect } from 'vitest';
import { CAST, type Line } from '../src/campaign/cast';
import type { Act, Scene } from '../src/campaign/director';
import type { Storylet } from '../src/campaign/storylets';

export interface Script { BRIEFING: readonly Act[]; SCENES: Record<string, Scene>; STORYLETS: readonly Storylet[]; EVENING: readonly Act[]; DEBTS?: Record<string, string>; SIGN?: { label: string; lines: readonly Line[] } }

const BIBLE = 'docs/NARRATIVE_BIBLE.md';
const says = (ls: readonly Line[]): string => ls.map((l) => `- **${CAST[l.who].name}**：${l.text}`).join('\n');
const cond = (c: unknown): string => (Array.isArray(c) ? (c[0] === -Infinity ? `≤${c[1]}` : c[1] === Infinity ? `≥${c[0]}` : `${c[0]} 到 ${c[1]}`) : String(c));
const act = (f: Act): string => `〔${f.place}${f.note ? `，${f.note}` : ''}${f.only ? `。只在：${f.only.label}` : ''}〕\n\n${says(f.lines)}`;

export const linesOf = (s: Script): { battle: Line[]; talk: Line[] } => ({
  battle: [...Object.values(s.SCENES).flatMap((c) => c.lines), ...s.STORYLETS.flatMap((r) => r.lines)],
  talk: [...s.BRIEFING, ...s.EVENING].flatMap((f) => f.lines).concat(s.SIGN?.lines ?? []),
});

/** The script of a mission as a screenplay. */
export function screenplay(s: Script): string {
  return [
    '### 簡報', ...s.BRIEFING.map(act),
    '### 戰場', ...Object.values(s.SCENES).map((c) => `〔${c.cue}〕\n\n${says(c.lines)}`),
    '### 局內插話', `| 觸發條件 | 台詞 |\n|---|---|\n${s.STORYLETS.map((r) => `| ${Object.entries(r.when).map(([k, c]) => `\`${k}\` ${cond(c)}`).join('、')} | ${r.lines.map((l) => `${CAST[l.who].name}：${l.text}`).join('<br>')} |`).join('\n')}`,
    '### 戰後', ...s.EVENING.map(act), ...(s.SIGN ? [`〔玩家按「${s.SIGN.label}」〕\n\n${says(s.SIGN.lines)}`] : []),
    ...(s.DEBTS ? ['### 未結事項', Object.values(s.DEBTS).map((t) => `- ${t}`).join('\n')] : []),
  ].join('\n\n');
}

/** The bible has to say exactly what is played; `AW_WRITE=1` prints it anew. */
export function printed(id: string, play: string): void {
  const text = readFileSync(BIBLE, 'utf8').replaceAll('\r\n', '\n'), open = `<!-- SCRIPT:${id} -->\n`, i = text.indexOf(open) + open.length, j = text.indexOf(`<!-- /SCRIPT:${id} -->`);
  expect(i).toBeGreaterThan(open.length);
  expect(j).toBeGreaterThanOrEqual(i);
  if (process.env.AW_WRITE) writeFileSync(BIBLE, `${text.slice(0, i)}\n${play}\n\n${text.slice(j)}`);
  else expect(text.slice(i, j).trim()).toBe(play);
}
