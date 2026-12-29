/**
 * Matches of the corridor among computer players only, without a picture: node scripts/corridor/arena.mjs [matches] [seed] [file]
 * Line-ups are drawn so that every hero plays about as often as the others. 沈知微 takes part, never together with 灰霧.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createServer } from 'vite';

const matches = Number(process.argv[2] ?? 60), seed0 = Number(process.argv[3] ?? 1), out = process.argv[4];
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const { World } = await server.ssrLoadModule('/src/modes/corridor/sim/world.ts');
const { Minds } = await server.ssrLoadModule('/src/modes/corridor/sim/ai.ts');
const { HERO_IDS, WHO } = await server.ssrLoadModule('/src/modes/corridor/sim/roster.ts');
let s = seed0 * 7919;
const roll = () => { s = (s + 0x6d2b79f5) | 0; let a = Math.imul(s ^ (s >>> 15), s | 1); a ^= a + Math.imul(a ^ (a >>> 7), a | 61); return ((a ^ (a >>> 14)) >>> 0) / 4294967296; };
const bag = [];
const draw = () => {
  const six = [];
  while (six.length < 6) {
    if (!bag.length) { const all = HERO_IDS.map((_, i) => i); while (all.length) bag.push(all.splice(Math.floor(roll() * all.length), 1)[0]); }
    const i = bag.findIndex((h) => !six.includes(h) && !(h === WHO.shen && six.includes(WHO.mist)) && !(h === WHO.mist && six.includes(WHO.shen)));
    if (i < 0) { bag.push(...HERO_IDS.map((_, j) => j)); continue; }
    six.push(bag.splice(i, 1)[0]);
  }
  for (let i = 5; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [six[i], six[j]] = [six[j], six[i]]; }
  return six;
};

const hero = HERO_IDS.map((id) => ({ id, games: 0, wins: 0, kills: 0, falls: 0, helps: 0, dealt: 0, healed: 0, taken: 0 }));
const moods = [0, 0, 0, 0, 0, 0];
const rows = [], began = performance.now();
for (let n = 0; n < matches; n++) {
  const picks = draw(), w = new World(seed0 * 1000 + n, picks), m = new Minds(w, -1, (process.env.WITS ?? '0.75,0.75').split(',').map(Number));
  const ruins = Array(6).fill(0);
  let guard = 0; while (w.winner < 0 && guard++ < 60 * 60 * 15) {
    m.step(); w.step();
    if (guard % 6 === 0) { for (let i = 0; i < 6; i++) { if (!ruins[i] && !w.units[22 + i].live) ruins[i] = Math.round(w.t); moods[w.units[i].live ? m.minds[i].mood : 5]++; } }
  }
  for (let i = 0; i < 6; i++) { const u = w.units[i], h = hero[picks[i]]; h.games++; if (u.team === w.winner) h.wins++; h.kills += u.kills; h.falls += u.falls; h.helps += u.helps; h.dealt += u.dealt; h.healed += u.healed; h.taken += u.taken; }
  rows.push({ n, picks: picks.map((p) => HERO_IDS[p]), winner: w.winner, seconds: Math.round(w.t), score: [...w.score], levels: w.units.slice(0, 6).map((u) => u.level), stuck: m.stuck, ruins, bad: w.units.some((u) => !Number.isFinite(u.x + u.y + u.hp)), ...w.tally });
}
const ms = performance.now() - began, mean = (f) => rows.reduce((a, r) => a + f(r), 0) / rows.length, t = rows.map((r) => r.seconds).sort((a, b) => a - b);
const report = {
  matches, seed: seed0, msPerMatch: Math.round(ms / matches), undecided: rows.filter((r) => r.winner < 0).length, notFinite: rows.filter((r) => r.bad).length,
  minutes: { mean: +(mean((r) => r.seconds) / 60).toFixed(2), min: +(t[0] / 60).toFixed(2), median: +(t[t.length >> 1] / 60).toFixed(2), max: +(t.at(-1) / 60).toFixed(2), within5to8: rows.filter((r) => r.seconds >= 300 && r.seconds <= 480).length },
  outerFalls: +mean((r) => Math.min(...[r.ruins[2], r.ruins[5]].filter(Boolean), 999)).toFixed(0), innerFalls: +mean((r) => Math.min(...[r.ruins[1], r.ruins[4]].filter(Boolean), 999)).toFixed(0),
  moods: Object.fromEntries(['push', 'fight', 'retreat', 'drink', 'regroup', 'gone'].map((k, i) => [k, Math.round((100 * moods[i]) / moods.reduce((a, b) => a + b))])),
  westWins: rows.filter((r) => r.winner === 0).length, kills: +mean((r) => r.score[0] + r.score[1]).toFixed(1), fallsUnderTower: +mean((r) => r.dives).toFixed(1), drinks: +mean((r) => r.drinks).toFixed(1), sinks: +mean((r) => r.sinks).toFixed(1), stuck: +mean((r) => r.stuck).toFixed(2), level: +mean((r) => r.levels.reduce((a, b) => a + b) / 6).toFixed(1),
  heroes: Object.fromEntries(hero.map((h) => [h.id, { games: h.games, winRate: +((100 * h.wins) / Math.max(1, h.games)).toFixed(1), k: +(h.kills / h.games).toFixed(1), d: +(h.falls / h.games).toFixed(1), a: +(h.helps / h.games).toFixed(1), dealt: Math.round(h.dealt / h.games), taken: Math.round(h.taken / h.games), healed: Math.round(h.healed / h.games) }])),
};
const { heroes, ...rest } = report; console.log(JSON.stringify(rest)); console.table(heroes);
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, `${JSON.stringify({ ...report, rows }, null, 1)}\n`); }
await server.close();
