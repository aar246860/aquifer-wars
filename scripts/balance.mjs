// Computer against computer, for balancing: every pairing of two different factions, both seats, every map.
//   node scripts/balance.mjs [seeds] [folder] [pde2d]     e.g.  node scripts/balance.mjs 101-108,201-208,301-308 balance
// With `pde2d` the same matches are played on the computed aquifer.
// Writes matches.jsonl (one line per match) and summary.json. The simulation is only read, never changed.
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const FACTIONS = ['analyticals', 'numerics', 'agents', 'stochastics'], MAPS = ['standard', 'river', 'fault'];
/** The second computer draws from a seed of its own, far from every match seed. (The matches used for tuning had +100, which reaches into 101-104.) */
const SECOND_SEED = 1000;
const LIMIT_MIN = 45;

/** 95 % interval of a share, after Wilson. */
const wilson = (k, n, z = 1.96) => {
  if (n === 0) return [0, 1];
  const p = k / n, d = 1 + (z * z) / n, m = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (m - h) / d), Math.min(1, (m + h) / d)];
};
const quantile = (sorted, q) => { const i = (sorted.length - 1) * q, a = Math.floor(i); return sorted[a] + (sorted[Math.ceil(i)] - sorted[a]) * (i - a); };
const spread = (list) => {
  if (list.length === 0) return null;
  const s = [...list].sort((a, b) => a - b);
  return { n: s.length, min: s[0], q1: Math.round(quantile(s, 0.25)), median: Math.round(quantile(s, 0.5)), q3: Math.round(quantile(s, 0.75)), max: s.at(-1), mean: Math.round(s.reduce((a, b) => a + b) / s.length) };
};
const share = (list, won) => { const k = list.filter(won).length, n = list.length; return { wins: k, n, rate: k / n, ci: wilson(k, n) }; };

async function work(jobs) {
  const vite = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  const { Sim } = await vite.ssrLoadModule('/src/engine/sim.ts'), { createAi } = await vite.ssrLoadModule('/src/ai/index.ts');
  const { BUILDINGS } = await vite.ssrLoadModule('/src/data/index.ts');
  for (const { map, factions, seed, physics } of jobs) {
    const sim = new Sim({ seed, factions, map, physics }), bots = [createAi(factions[0], 0, seed), createAi(factions[1], 1, seed + SECOND_SEED)];
    const at = () => Math.round(sim.tick / 24), built = [null, null], casts = [[], []];
    while (sim.winner === null && sim.tick < 24 * 60 * LIMIT_MIN) {
      for (const b of bots) b.update(sim);
      sim.step();
      for (const e of sim.events) {
        if (e.e === 'complete' && BUILDINGS[sim.buildings.get(e.id)?.type]?.role === 'ultimate') built[e.owner] ??= at();
        if (e.e === 'ultimate') casts[e.owner].push(at());
      }
    }
    process.send({ map, seed, factions, winner: sim.winner === 0 || sim.winner === 1 ? factions[sim.winner] : sim.winner ?? 'undecided', seconds: at(), sides: sim.players.map((p, i) => ({ faction: factions[i], ultimateBuilt: built[i], casts: casts[i], trained: p.stats.trained, lost: p.stats.unitsLost, mined: p.stats.mined, damage: Math.round(p.stats.damage) })) });
  }
  await vite.close();
}

function summarise(matches) {
  const of = (f) => matches.filter((m) => m.factions.includes(f)), won = (f) => (m) => m.winner === f, side = (f) => (m) => m.sides[m.factions.indexOf(f)];
  const table = (f, list) => share(list, won(f));
  return {
    matches: matches.length, undecided: matches.filter((m) => m.winner === 'undecided').length, draws: matches.filter((m) => m.winner === 'draw').length,
    seconds: spread(matches.map((m) => m.seconds)),
    factions: Object.fromEntries(FACTIONS.map((f) => {
      const all = of(f), sides = all.map(side(f)), built = sides.filter((s) => s.ultimateBuilt !== null), casting = sides.filter((s) => s.casts.length > 0);
      const didCast = all.filter((m) => side(f)(m).casts.length > 0), didNot = all.filter((m) => side(f)(m).casts.length === 0);
      return [f, {
        total: table(f, all),
        against: Object.fromEntries(FACTIONS.filter((o) => o !== f).map((o) => [o, { ...table(f, all.filter((m) => m.factions.includes(o))), seconds: spread(all.filter((m) => m.factions.includes(o)).map((m) => m.seconds)) }])),
        maps: Object.fromEntries(MAPS.map((k) => [k, table(f, all.filter((m) => m.map === k))])),
        seats: [0, 1].map((i) => table(f, all.filter((m) => m.factions[i] === f))),
        seconds: spread(all.map((m) => m.seconds)), secondsWon: spread(all.filter(won(f)).map((m) => m.seconds)), secondsLost: spread(all.filter((m) => m.winner !== f).map((m) => m.seconds)),
        ultimate: { built: built.length, builtAt: spread(built.map((s) => s.ultimateBuilt)), cast: casting.length, casts: sides.reduce((a, s) => a + s.casts.length, 0), firstCast: spread(casting.map((s) => s.casts[0])), n: all.length, wonWithCast: table(f, didCast), wonWithout: table(f, didNot) },
      }];
    })),
    maps: Object.fromEntries(MAPS.map((k) => [k, spread(matches.filter((m) => m.map === k).map((m) => m.seconds))])),
    firstSeat: share(matches, (m) => m.winner === m.factions[0]),
  };
}

if (process.send) process.once('message', (jobs) => { void work(jobs).then(() => process.disconnect()); });
else {
  const [seeds = '101-108,201-208,301-308', out = 'balance', physics] = process.argv.slice(2), batches = seeds.split(',').map((r) => { const [from, to = from] = r.split('-').map(Number); return [from, to]; }), jobs = [];
  for (const [from, to] of batches) for (let seed = from; seed <= to; seed++) for (const map of MAPS) for (const a of FACTIONS) for (const b of FACTIONS) if (a !== b) jobs.push({ map, factions: [a, b], seed, physics });
  const n = Math.max(1, Math.min(jobs.length, cpus().length - 2)), matches = [];
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url));
    child.on('message', (m) => { matches.push(m); if (matches.length % 96 === 0) console.log(`${matches.length}/${jobs.length}`); });
    child.on('exit', (code) => (code ? fail(new Error(`worker ${i} ended with ${code}`)) : done()));
    child.send(jobs.filter((_, k) => k % n === i));
  })));
  if (matches.length !== jobs.length) throw new Error(`${matches.length} of ${jobs.length} matches came back`);
  const key = (m) => [String(m.seed).padStart(6, '0'), MAPS.indexOf(m.map), FACTIONS.indexOf(m.factions[0]), FACTIONS.indexOf(m.factions[1])].join();
  matches.sort((a, b) => (key(a) < key(b) ? -1 : 1));
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/matches.jsonl`, matches.map((m) => JSON.stringify(m)).join('\n') + '\n');
  writeFileSync(`${out}/summary.json`, JSON.stringify({ seeds: batches, secondSeed: SECOND_SEED, ...summarise(matches), batches: batches.map(([from, to]) => summarise(matches.filter((m) => m.seed >= from && m.seed <= to))) }, null, 1) + '\n');
  console.log(`${matches.length} matches -> ${out}/matches.jsonl, ${out}/summary.json`);
}
