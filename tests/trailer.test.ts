import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain script without types
import { STYLE_EN } from '../scripts/trailer.page.mjs';
// @ts-expect-error: a plain script without types
import * as film from '../scripts/trailer.shots.en.mjs';

interface Line { text: string; from: number; to: number }
const { CALL, CAPTIONS, INTROS, LENGTH, SHOTS, TITLE } = film as { CALL: string; CAPTIONS: Line[]; INTROS: (Line & { show: number; off?: number; said: string })[]; LENGTH: number; SHOTS: { from: number; to: number; mix?: { time: number } }[]; TITLE: string };
const lines: Line[] = [...CAPTIONS, ...INTROS.map((i) => ({ text: i.text, from: i.show, to: i.off ?? i.to }))];

describe('English trailer', () => {
  it('cuts from one shot to the next without a gap', () => {
    expect(SHOTS[0]!.from).toBe(0);
    expect(SHOTS.at(-1)!.to).toBe(LENGTH);
    for (const [i, s] of SHOTS.slice(1).entries()) expect(s.from).toBe(SHOTS[i]!.to);
  });

  // A transition tears the picture apart, and would tear words with it.
  it('shows no line of words while one shot turns into the next', () => {
    for (const s of SHOTS.filter((x) => x.mix)) for (const l of lines) expect(l.to <= s.from - s.mix!.time / 2 + 1e-6 || l.from >= s.from + s.mix!.time / 2 - 1e-6, `${l.text} at ${s.from} s`).toBe(true);
  });

  it('gives the lines one after another, and clips none of them', () => {
    for (const [i, l] of CAPTIONS.slice(1).entries()) expect(l.from).toBeGreaterThanOrEqual(CAPTIONS[i]!.to);
    expect((STYLE_EN as string).match(/\.kin[^}]*\}/g)!.join()).not.toMatch(/clip|mask|overflow/);
  });

  it('uses the terms of the game', () => {
    const all = [TITLE, CALL, ...lines.map((l) => l.text), ...INTROS.map((i) => i.said)].join('\n');
    expect(all).toContain('LAGGING DARCY RESONANCE');
    expect(all).not.toMatch(/delayed/i);
  });
});
