import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUST_OF, CAST, type BustId } from '../src/comms/bust/cast';
import { sizeFor } from '../src/comms/bust/live';
import type { Act } from '../src/comms/bust/performer';
import { KEEP, Shelf } from '../src/comms/bust/shelf';

/** The card, as far as the shelf knows it: who is on it, and the most there ever were. */
const card = { on: new Set<string>(), most: 0, fetched: 0 };
vi.mock('../src/comms/bust/assets', () => ({ loadBust: async (id: string) => { card.fetched++; if (id === 'gone') throw new Error('gone'); return { data: {}, size: 1 }; } }));
vi.mock('../src/comms/bust/renderer', () => ({
  BustRenderer: class {
    lost = false;
    has(id: string) { return card.on.has(id); }
    async add(id: string) { card.on.add(id); card.most = Math.max(card.most, card.on.size); }
    drop(id: string) { card.on.delete(id); }
    draw(_: unknown, id: string) { return card.on.has(id); }
  },
}));

const ALL = Object.keys(CAST) as BustId[], act = {} as Act, g = {} as CanvasRenderingContext2D;
let clock = 0;
beforeEach(() => { card.on.clear(); card.most = card.fetched = 0; clock = 10_000; vi.spyOn(performance, 'now').mockImplementation(() => clock); });
/** Whoever is asked for is looked at for a moment. */
const look = async (s: Shelf, id: BustId, ms = 2000): Promise<void> => { await s.want(id); expect(s.draw(g, id, act, 232, 248)).toBe(true); clock += ms; };

describe('figures on the graphics card', () => {
  it('stay four, however often sixteen of them take turns', async () => {
    const s = new Shelf(true);
    for (let round = 0; round < 5; round++) for (const id of ALL) await look(s, id);
    expect(ALL).toHaveLength(16);
    expect(card.on.size).toBe(KEEP);
    // The newcomer is there before the oldest one goes.
    expect(card.most).toBeLessThanOrEqual(KEEP + 1);
    expect(s.held).toHaveLength(KEEP);
  });

  it('stay few even when somebody clicks through all sixteen at once', async () => {
    const s = new Shelf(true);
    for (const id of [...ALL, ...ALL]) await look(s, id, 40);
    expect(card.most).toBeLessThanOrEqual(7);
    clock += 2000;
    s.draw(g, s.held.at(-1)!, act, 232, 248);
    expect(card.on.size).toBe(KEEP);
  });

  it('two factions in turn: the one looked at last is still there', async () => {
    const s = new Shelf(true), ours = Object.values(BUST_OF.analyticals), theirs = Object.values(BUST_OF.numerics);
    for (const id of ours) await s.want(id);
    for (let i = 0; i < 40; i++) { await look(s, theirs[i % 4]); await look(s, ours[i % 2]); expect(card.on.size).toBeLessThanOrEqual(KEEP); }
    const before = card.fetched;
    await look(s, ours[1]);
    expect(card.fetched).toBe(before);
  });

  it('whoever is on the screen is not taken away, even with five at once; afterwards there are four again', async () => {
    const s = new Shelf(true), room = ['theis', 'axiom', 'command', 'prior', 'datalake'] as const;
    // Whoever cannot be drawn is asked for by that.
    for (let i = 0; i < 6; i++) { for (const id of room) if (!s.draw(g, id, act, 232, 248)) await s.want(id); clock += 33; }
    const before = card.fetched;
    for (let i = 0; i < 60; i++) { for (const id of room) expect(s.draw(g, id, act, 232, 248)).toBe(true); clock += 33; }
    expect(card.fetched).toBe(before);
    for (let i = 0; i < 60; i++) { s.draw(g, 'theis', act, 232, 248); clock += 33; }
    expect(card.on.size).toBe(KEEP);
  });

  it('nobody is left once nobody is on the line, and by wish there never is anybody', async () => {
    const s = new Shelf(true);
    await look(s, 'theis');
    s.rest();
    expect(card.on.size).toBe(0);
    s.off = true;
    await s.want('theis');
    expect(s.draw(g, 'theis', act, 232, 248)).toBe(false);
    expect(card.on.size).toBe(0);
  });

  it('pictures come in three sizes at most', () => {
    expect([0, 80, 116, 232, 236, 300, 348, 400, 464, 2000].map((w) => sizeFor(w).w)).toEqual([232, 232, 232, 232, 232, 348, 348, 464, 464, 464]);
  });
});
