// Computer against computer under the extra rules: ceasefire, turbo and matches of four. Apart from balance.mjs, which plays the standard rules only.
//   node scripts/modes.mjs [folder] [matches per mode] [mode,mode] [classic]     e.g.  node scripts/modes.mjs docs/evidence/modes 24
// Writes matches.jsonl (one line per match) and summary.json.
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const FACTIONS = ['analyticals', 'numerics', 'agents', 'stochastics'], MAPS = ['standard', 'river', 'fault'], LIMIT_MIN = 45, TEAMS = [0, 1, 1, 0];
const PAIRS = FACTIONS.flatMap((a) => FACTIONS.filter((b) => b !== a).map((b) => [a, b]));
/** Every order of the four, mixed so that a handful of matches already has each faction in each corner. */
const ORDERS = FACTIONS.flatMap((a) => FACTIONS.flatMap((b) => FACTIONS.flatMap((c) => FACTIONS.map((d) => [a, b, c, d])))).filter((o) => new Set(o).size === 4).map((o, i) => ({ o, k: (i * 7) % 24 })).sort((a, b) => a.k - b.k).map(({ o }) => o);
const duel = (rules) => (i) => ({ map: MAPS[i % 3], factions: PAIRS[(i * 5) % 12], rules });
const four = (rules) => (i) => ({ map: 'basin', factions: ORDERS[i % 24], rules });
const MODES = {
  standard: duel(undefined), ceasefire5: duel({ ceasefire: 300 }), ceasefire8: duel({ ceasefire: 480 }), turbo: duel({ turbo: true }), turboCeasefire5: duel({ turbo: true, ceasefire: 300 }),
  teams: four({ teams: TEAMS }), ffa: four({}), teamsTurbo: four({ teams: TEAMS, turbo: true }), ffaTurbo: four({ turbo: true }), ffaCeasefire5: four({ ceasefire: 300 }), teamsTurboCeasefire5: four({ teams: TEAMS, turbo: true, ceasefire: 300 }),
};

async function work(jobs) {
  const vite = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  const { Sim } = await vite.ssrLoadModule('/src/engine/sim.ts'), { createAi } = await vite.ssrLoadModule('/src/ai/index.ts'), { bandwidthFor } = await vite.ssrLoadModule('/src/data/ruleset.ts');
  const { BUILDINGS, UNITS } = await vite.ssrLoadModule('/src/data/index.ts');
  for (const { mode, map, factions, rules, seed, branches } of jobs) {
    const own = rules && { ...rules, ...(bandwidthFor(factions.length, rules.ceasefire) ? { bandwidth: bandwidthFor(factions.length, rules.ceasefire) } : {}) };
    const sim = new Sim({ seed, factions, map, branches, rules: own }), bots = factions.map((f, i) => createAi(f, i, seed + i * 1000)), at = () => Math.round(sim.tick / 24);
    const side = factions.map((faction) => ({ faction, high: null, branch: null, ultimateBuilt: null, casts: [], powers: [], trained: 0, highTrained: 0, out: null, most: 0, full: null, homeless: 0, rebuilt: 0 }));
    // Attacks on the buildings of somebody with an ally, and whether the ally came within 14 tiles of the place in time.
    const help = { attacks: 0, came: 0, open: new Map() };
    // What must not happen while the barrier stands.
    const truce = own?.ceasefire ? { crossed: 0, damage: 0, hits: 0, shots: 0, army: [], idleWorkers: 0, stuck: 0 } : null;
    let most = 0, slow = 0, sum = 0, error = null, moved = new Map();
    const costs = [];
    try {
      while (sim.winner === null && sim.tick < 24 * 60 * LIMIT_MIN) {
        const t0 = performance.now();
        for (const b of bots) b.update(sim);
        const shut = sim.truce;
        sim.step();
        const ms = performance.now() - t0;
        sum += ms; costs.push(ms); if (ms > slow) slow = ms;
        for (const e of sim.events) {
          if (e.e === 'complete' && BUILDINGS[sim.buildings.get(e.id)?.type]?.role === 'ultimate') side[e.owner].ultimateBuilt ??= at();
          if (e.e === 'ultimate') side[e.owner].casts.push(at());
          if (e.e === 'power') side[e.owner].powers.push(at());
          if (e.e === 'branch' && e.ready) side[e.owner].branch ??= at();
          if (e.e === 'fallen') side[e.owner].out = at();
          if (e.e === 'homeless') side[e.owner][e.until === null ? 'rebuilt' : 'homeless']++;
          if (e.e === 'attacked' && e.building && own?.teams && !help.open.has(e.owner)) { help.open.set(e.owner, { x: e.x, y: e.y, at: at(), came: false }); help.attacks++; }
          if (e.e === 'trained' && UNITS[e.unit].role !== 'worker') { side[e.owner].trained++; if (UNITS[e.unit].role !== 'line') { side[e.owner].highTrained++; side[e.owner].high ??= at(); } }
          if (shut && sim.truce && truce) { if (e.e === 'hit') { truce.hits++; truce.damage += e.amount; } if (e.e === 'shot' || e.e === 'beam' || e.e === 'arc' || e.e === 'spike') truce.shots++; }
        }
        if (sim.truce) for (const u of sim.units.values()) { const b = sim.truce.bounds[u.owner]; if (u.x < b.x0 || u.x > b.x1 || u.y < b.y0 || u.y > b.y1) truce.crossed++; }
        if (sim.truce && sim.tick === sim.truce.until - 24) for (const p of sim.players) {
          const all = [...sim.units.values()].filter((u) => u.owner === p.id), men = all.filter((u) => UNITS[u.type].role !== 'worker'), gate = bots[p.id].gate(sim);
          const there = men.filter((u) => Math.hypot(u.x - gate.x, u.y - gate.y) < 16 * 32), mx = there.reduce((n, u) => n + u.x, 0) / there.length, my = there.reduce((n, u) => n + u.y, 0) / there.length;
          truce.army.push({ men: men.length, home: men.length - there.length, spread: there.length ? +(there.reduce((n, u) => n + Math.hypot(u.x - mx, u.y - my), 0) / there.length / 32).toFixed(1) : null, high: men.filter((u) => UNITS[u.type].role !== 'line').length, bandwidth: sim.bandwidthUsed(p.id), ready: men.filter((u) => Math.hypot(u.x - gate.x, u.y - gate.y) < 12 * 32).length, halls: [...sim.buildings.values()].filter((o) => o.owner === p.id && o.done && BUILDINGS[o.type].role === 'hall').length, data: Math.round(p.data), compute: Math.round(p.compute), workers: all.length - men.length });
        }
        if (sim.tick % 24 === 0) for (const [who, a] of help.open) {
          if (!a.came && [...sim.units.values()].some((u) => u.owner !== who && !sim.foes(u.owner, who) && UNITS[u.type].role !== 'worker' && Math.hypot(u.x - a.x, u.y - a.y) < 14 * 32)) { a.came = true; help.came++; }
          if (at() - a.at > 75) help.open.delete(who);
        }
        if (sim.truce && sim.tick % 24 === 0) for (const s of side.keys()) if (sim.bandwidthUsed(s) >= sim.maxBandwidth - 2) side[s].full ??= at();
        if (sim.tick % 24 === 0) { most = Math.max(most, sim.units.size); for (const s of side.keys()) side[s].most = Math.max(side[s].most, sim.bandwidthUsed(s)); }
      }
    } catch (e) { error = String(e?.stack ?? e).slice(0, 600); }
    costs.sort((a, b) => a - b);
    sim.players.forEach((p, i) => Object.assign(side[i], { lost: p.stats.unitsLost, mined: p.stats.mined, damage: Math.round(p.stats.damage) }));
    process.send({ mode, map, seed, factions, winner: typeof sim.winner === 'number' ? factions[sim.winner] : sim.winner ?? 'undecided', seat: sim.winner, team: typeof sim.winner === 'number' ? sim.teams[sim.winner] : null, seconds: at(), most, ms: { mean: +(sum / sim.tick).toFixed(3), p99: +costs[Math.floor(costs.length * 0.99)]?.toFixed(2), max: +slow.toFixed(2) }, help: own?.teams ? { attacks: help.attacks, came: help.came } : null, truce, sides: side, error });
  }
  await vite.close();
}

const quantile = (s, q) => { const i = (s.length - 1) * q, a = Math.floor(i); return s[a] + (s[Math.ceil(i)] - s[a]) * (i - a); };
const spread = (list) => { const s = list.filter((n) => n !== null && n !== undefined).sort((a, b) => a - b); return s.length ? { n: s.length, min: s[0], median: Math.round(quantile(s, 0.5)), max: s.at(-1), mean: Math.round(s.reduce((a, b) => a + b) / s.length) } : null; };
const pct = (k, n) => `${k}/${n} (${Math.round((100 * k) / Math.max(1, n))} %)`;

function summarise(list) {
  const sides = list.flatMap((m) => m.sides), until = 180;
  const sum = (f) => sides.reduce((n, s) => n + f(s), 0), truces = list.map((m) => m.truce).filter(Boolean), army = truces.flatMap((t) => t.army);
  return {
    matches: list.length, errors: list.filter((m) => m.error).length, undecided: list.filter((m) => m.winner === 'undecided').length, draws: list.filter((m) => m.winner === 'draw').length, seconds: spread(list.map((m) => m.seconds)),
    wins: Object.fromEntries(FACTIONS.map((f) => { const of = list.filter((m) => m.factions.includes(f)); return [f, pct(of.filter((m) => (m.team === null ? false : m.factions.some((g, i) => g === f && (m.mode.startsWith('teams') ? TEAMS[i] : i) === m.team))).length, of.length)]; })),
    seats: [0, 1, 2, 3].map((i) => list.filter((m) => m.seat === i).length),
    high: { first: spread(sides.map((s) => s.high)), share: `${Math.round((100 * sum((s) => s.highTrained)) / Math.max(1, sum((s) => s.trained)))} %`, perMatch: +(sum((s) => s.highTrained) / list.length).toFixed(1), within: pct(sides.filter((s) => s.high !== null && s.high <= until).length, sides.length) },
    branch: { first: spread(sides.map((s) => s.branch)), within: pct(sides.filter((s) => s.branch !== null && s.branch <= until).length, sides.length), all: pct(sides.filter((s) => s.branch !== null).length, sides.length) },
    ultimate: { built: pct(sides.filter((s) => s.ultimateBuilt !== null).length, sides.length), builtAt: spread(sides.map((s) => s.ultimateBuilt)), cast: pct(sides.filter((s) => s.casts.length).length, sides.length), firstCast: spread(sides.map((s) => s.casts[0] ?? null)), castsPerMatch: +(sum((s) => s.casts.length) / list.length).toFixed(1), within: pct(sides.filter((s) => s.casts[0] <= until).length, sides.length), firstPower: spread(sides.map((s) => s.powers[0] ?? null)), powersPerMatch: +(sum((s) => s.powers.length) / list.length).toFixed(1) },
    fallen: spread(sides.map((s) => s.out)), firstFallen: spread(list.map((m) => { const o = m.sides.map((s) => s.out).filter((n) => n !== null); return o.length ? Math.min(...o) : null; })), homeless: sum((s) => s.homeless), rebuilt: sum((s) => s.rebuilt),
    ...(list[0]?.help ? { help: pct(list.reduce((n, m) => n + m.help.came, 0), list.reduce((n, m) => n + m.help.attacks, 0)) } : {}), mostUnits: spread(list.map((m) => m.most)),
    ms: { mean: +(list.reduce((n, m) => n + m.ms.mean, 0) / list.length).toFixed(2), p99: Math.max(...list.map((m) => m.ms.p99)), max: Math.max(...list.map((m) => m.ms.max)) },
    ...(truces.length ? { truce: { crossed: truces.reduce((n, t) => n + t.crossed, 0), hits: truces.reduce((n, t) => n + t.hits, 0), damage: truces.reduce((n, t) => n + t.damage, 0), shots: truces.reduce((n, t) => n + t.shots, 0), men: spread(army.map((a) => a.men)), full: spread(sides.map((s) => s.full)), atHome: spread(army.map((a) => a.home)), spread: spread(army.map((a) => a.spread)), high: spread(army.map((a) => a.high)), bandwidth: spread(army.map((a) => a.bandwidth)), readyAtBarrier: `${Math.round((100 * army.reduce((n, a) => n + a.ready, 0)) / Math.max(1, army.reduce((n, a) => n + a.men, 0)))} %`, halls: spread(army.map((a) => a.halls)), data: spread(army.map((a) => a.data)), compute: spread(army.map((a) => a.compute)), workers: spread(army.map((a) => a.workers)) } } : {}),
  };
}

if (process.send) process.once('message', (jobs) => { void work(jobs).then(() => process.disconnect()); });
else {
  const [out = 'modes', count = '24', only, classic] = process.argv.slice(2), modes = only ? only.split(',') : Object.keys(MODES), jobs = [];
  for (const mode of modes) for (let i = 0; i < +count; i++) jobs.push({ mode, ...MODES[mode](i), seed: 501 + i, branches: classic !== 'classic' });
  const n = Math.max(1, Math.min(jobs.length, cpus().length - 2)), matches = [];
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url));
    child.on('message', (m) => { matches.push(m); });
    child.on('exit', (code) => (code ? fail(new Error(`worker ${i} ended with ${code}`)) : done()));
    child.send(jobs.filter((_, k) => k % n === i));
  })));
  const key = (m) => `${String(Object.keys(MODES).indexOf(m.mode)).padStart(2, '0')}-${m.seed}`;
  matches.sort((a, b) => (key(a) < key(b) ? -1 : 1));
  const summary = Object.fromEntries(modes.map((m) => [m, summarise(matches.filter((x) => x.mode === m))]));
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/matches.jsonl`, matches.map((m) => JSON.stringify(m)).join('\n') + '\n');
  writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 1) + '\n');
  for (const [m, s] of Object.entries(summary)) console.log(m, JSON.stringify(s));
}
