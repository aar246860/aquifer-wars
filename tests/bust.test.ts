import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { GameAudio } from '../src/audio/audio';
import { BUST_BUDGET } from '../src/comms/bust/assets';
import { CAST as PEOPLE } from '../src/campaign/cast';
import { BUST_OF, CAST, FACTIONS, SQUAD, bustFor, type BustId } from '../src/comms/bust/cast';
import { split, unpack } from '../src/comms/bust/file';
import { Performer, type Act, type Voice } from '../src/comms/bust/performer';
import type { CommsView, Mood, Trouble } from '../src/comms/machine';
import { UNITS, type UnitType } from '../src/data';

const units = Object.keys(CAST) as BustId[], file = (u: BustId) => readFileSync(`assets/busts/${u}.bust`), load = (u: BustId) => unpack(new Uint8Array(gunzipSync(split(new Uint8Array(file(u))).mesh)));
const view = (mood: Mood, age: number, more: Partial<CommsView> = {}): CommsView => ({
  mood, faction: 'analyticals', rank: 'line', subject: 'theis', foe: false, trouble: mood === 'WARNING' ? 'hurt' : null, caption: '', line: '', name: '', talking: false,
  time: 10 + age, age, answered: age, opened: 9, converged: false, ...more,
});
/** The last of many moments, 60 a second. */
const play = (seconds: number, at: (age: number) => CommsView, voice: Voice | null = null, calm = false): Act[] => {
  const p = new Performer(), out: Act[] = [];
  for (let t = 0; t <= seconds; t += 1 / 60) { const a = p.step(at(t), voice, calm); out.push({ ...a, bars: a.bars.slice(), shake: [...a.shake] }); }
  return out;
};

describe('busts', () => {
  it('has a file for each figure of the cast, and none for anybody else', () => {
    expect(readdirSync('assets/busts').sort()).toEqual(units.map((u) => `${u}.bust`).sort());
    for (const f of FACTIONS) { expect(SQUAD[f]).toHaveLength(5); expect(SQUAD[f]).toEqual(expect.arrayContaining(Object.values(BUST_OF[f]))); for (const id of SQUAD[f]) expect(CAST[id].faction).toBe(f); }
    for (const [who, { bust }] of Object.entries(PEOPLE)) if (who === 'mist') expect(bust).toBeNull(); else expect(units).toContain(bust);
  });

  it('no two units share a head; buildings are answered for by the headquarters', () => {
    const own = (Object.keys(UNITS) as UnitType[]).map((subject) => bustFor({ faction: UNITS[subject].faction, rank: 'tactical', subject }));
    expect(own).toEqual(Object.keys(UNITS));
    expect(new Set(units.map((u) => createHash('sha256').update(file(u)).digest('hex'))).size).toBe(20);
    expect(bustFor({ faction: 'numerics', rank: 'command', subject: 'command' })).toBe('command');
    expect(bustFor({ faction: 'agents', rank: 'command', subject: null })).toBe('datalake');
  });

  it('keeps the figures of one faction within the budget', () => {
    for (const f of FACTIONS) expect(SQUAD[f].reduce((sum, u) => sum + file(u).length, 0), f).toBeLessThanOrEqual(BUST_BUDGET);
  });

  it.each(units)('%s is a sound mesh with its paint', (u) => {
    const d = load(u), paint = Buffer.from(split(new Uint8Array(file(u))).paint);
    expect(paint.toString('latin1', 0, 4) + paint.toString('latin1', 8, 12)).toBe('RIFFWEBP');
    expect(d.corners).toBeLessThanOrEqual(10_000);
    expect(d.triangles).toBeGreaterThan(5_000);
    expect(d.index.every((i) => i < d.corners)).toBe(true);
    let flat = 0;
    for (let i = 0; i < d.index.length; i += 3) if (d.index[i] === d.index[i + 1] || d.index[i + 1] === d.index[i + 2] || d.index[i] === d.index[i + 2]) flat++;
    expect(flat).toBe(0);
    expect(d.position.every(Number.isFinite)).toBe(true);
    expect(d.reach[0]).toBeLessThanOrEqual(-0.12); expect(d.reach[0]).toBeGreaterThanOrEqual(-0.42); expect(d.reach[1]).toBeGreaterThanOrEqual(0.12); expect(d.reach[1]).toBeLessThanOrEqual(0.42); expect(d.reach[2]).toBeGreaterThanOrEqual(0.08); expect(d.reach[2]).toBeLessThanOrEqual(0.3);
    // Every corner lies on the paint, some go with the head and some stay.
    for (let i = 0; i < d.corners; i++) {
      const [x, y, z] = d.position.subarray(3 * i, 3 * i + 3), s = x * d.view[0] + z * d.view[1] + d.view[2], t = y * d.rows[0] + d.rows[1];
      if (s < -0.05 || s > 1.05 || t < -0.05 || t > 1.05) throw new Error(`corner ${i}`);
    }
    const head = Array.from({ length: d.corners }, (_, i) => d.share[2 * i]);
    expect(Math.max(...head)).toBe(255);
    expect(Math.min(...head)).toBe(0);
  });

  it('refuses what is no bust', () => { expect(() => split(new TextEncoder().encode('nothing'))).toThrow(); });
});

describe('performer', () => {
  it('plays the same thing twice', () => {
    const run = () => JSON.stringify(play(2, (t) => view('ATTACK', t, { talking: t < 1 })));
    expect(run()).toBe(run());
  });

  it('looks different in every mood', () => {
    const last = (m: Mood) => play(0.8, (t) => view(m, t)).at(-1)!;
    const moods: Mood[] = ['IDLE', 'SELECT', 'MOVE', 'ATTACK', 'ANNOYED', 'WARNING', 'ULTIMATE'], seen = moods.map((m) => { const a = last(m); return [a.head.yaw, a.head.pitch, a.head.roll, a.lids, a.jaw, a.glow, a.zoom].map((v) => v.toFixed(2)).join(); });
    expect(new Set(seen).size).toBe(moods.length);
    expect(last('ATTACK').zoom).toBeGreaterThan(last('IDLE').zoom);
    expect(last('ANNOYED').head.roll).toBeGreaterThan(0.12);
    expect(last('WARNING').red).toBeGreaterThan(0.2);
    expect(last('ULTIMATE').launch).toBeGreaterThan(0.9);
  });

  it('opens the mouth with the voice, and shuts it afterwards', () => {
    const voice = (low: number, high: number): Voice => ({ level: low, low, high, bars: new Float32Array(16).fill(low) }), talk = (v: Voice) => play(0.5, (t) => view('SELECT', t, { talking: true }), v).at(-1)!;
    expect(talk(voice(0.9, 0.1)).jaw).toBeGreaterThan(talk(voice(0.1, 0.1)).jaw + 0.3);
    const p = new Performer();
    let a = p.step(view('SELECT', 0, { talking: true }), voice(1, 0));
    for (let i = 1; i < 90; i++) a = p.step(view('SELECT', i / 60, { talking: i < 30 }), i < 30 ? voice(1, 0) : null);
    expect(a.jaw).toBeLessThan(0.03);
    // Without a recording it moves all the same.
    const jaws = play(1.2, (t) => view('SELECT', t, { talking: true })).map((q) => q.jaw);
    expect(Math.max(...jaws)).toBeGreaterThan(0.3);
    expect(Math.min(...jaws.slice(20))).toBeLessThan(0.15);
  });

  it('neither shakes nor tears for those who want less motion', () => {
    const troubles: Trouble[] = ['hurt', 'heat', 'ood', 'fracture', 'exposed'];
    for (const act of [...(['ATTACK', 'MOVE', 'ANNOYED', 'ULTIMATE'] as Mood[]).flatMap((m) => play(1, (t) => view(m, t, { opened: t }), null, true)), ...troubles.flatMap((trouble) => play(1, (t) => view('WARNING', t, { trouble }), null, true))]) {
      expect(act.shake).toEqual([0, 0]);
      expect(act.tear).toBe(0);
    }
    expect(play(1, (t) => view('ATTACK', t)).some((a) => a.shake[0] !== 0)).toBe(true);
  });

  it('shows each trouble in its own way, and the filter of the stochastics as one point', () => {
    const last = (trouble: Trouble) => play(0.6, (t) => view('WARNING', t, { trouble })).at(-1)!;
    expect(last('heat').heat).toBe(1);
    expect(last('fracture').crack).toBeGreaterThan(0.5);
    expect(last('exposed').ring).toBe(1);
    expect(last('ood').fringe).toBeGreaterThan(last('hurt').fringe + 1);
    expect(play(0.1, (t) => view('IDLE', t, { converged: true })).at(-1)!.joined).toBe(1);
  });
});

describe('voice for the mouths', () => {
  it('hears nothing where there is no sound', () => {
    const audio = new GameAudio();
    audio.unlock();
    expect(audio.hear()).toBeNull();
    for (const f of new Set(units.map((u) => CAST[u].faction))) { audio.speak({ id: 'line-ready-1' }, f); expect(audio.hear()).toBeNull(); }
  });
});
