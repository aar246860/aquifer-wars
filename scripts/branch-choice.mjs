// Computer against computer with the second stage, each free to choose: what it takes, and what its whims (WHIM in src/ai/branches.ts) cost it.
//   node scripts/branch-choice.mjs [rounds] [folder]     e.g.  node scripts/branch-choice.mjs 48 balance/choice
// Every pairing of two different factions, both seats, three maps, and a seed of its own for every match, because the whim hangs on the seed alone. Each match is played without whims and, where a side has one, again with it.
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const FACTIONS = ['analyticals', 'numerics', 'agents', 'stochastics'], MAPS = ['standard', 'river', 'fault'], SECOND_SEED = 1000, LIMIT_MIN = 60, FIRST = 30001;

async function work(jobs) {
  const vite = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  const { Sim } = await vite.ssrLoadModule('/src/engine/sim.ts'), { createAi } = await vite.ssrLoadModule('/src/ai/index.ts');
  const make = ({ factions, seed }) => [0, 1].map((p) => createAi(factions[p], p, seed + p * SECOND_SEED));
  const play = (job, whims) => {
    const sim = new Sim({ seed: job.seed, factions: job.factions, map: job.map, branches: true }), bots = make(job);
    bots.forEach((b, p) => { b.pilot.whim = whims[p]; });
    while (sim.winner === null && sim.tick < 24 * 60 * LIMIT_MIN) { for (const b of bots) b.update(sim); sim.step(); }
    return { whims, winner: sim.winner ?? 'undecided', took: sim.traits.stages.map((s) => s.branch), seconds: Math.round(sim.tick / 24) };
  };
  for (const job of jobs) {
    const own = make(job).map((b) => b.pilot.whim), games = [play(job, [false, false])];
    if (own[0]) games.push(play(job, [true, false]));
    if (own[1]) games.push(play(job, [false, true]));
    if (own[0] && own[1]) games.push(play(job, [true, true]));
    process.send({ ...job, own, games });
  }
  await vite.close();
}

if (process.send) process.once('message', (jobs) => { void work(jobs).then(() => process.disconnect()); });
else {
  const [rounds = '48', out = 'balance/choice'] = process.argv.slice(2), jobs = [];
  for (let i = 0; i < Number(rounds); i++) for (const map of MAPS) for (const a of FACTIONS) for (const b of FACTIONS) if (a !== b) jobs.push({ seed: FIRST + jobs.length, map, factions: [a, b] });
  const n = Math.max(1, Math.min(jobs.length, cpus().length - 2)), rows = [];
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url));
    child.on('message', (m) => { rows.push(m); if (rows.length % 144 === 0) console.log(`${rows.length}/${jobs.length}`); });
    child.on('exit', (code) => (code ? fail(new Error(`worker ${i} ended with ${code}`)) : done()));
    child.send(jobs.filter((_, k) => k % n === i));
  })));
  if (rows.length !== jobs.length) throw new Error(`${rows.length} of ${jobs.length} came back`);
  rows.sort((a, b) => a.seed - b.seed);
  const won = (g, p) => (typeof g.winner === 'number' ? (g.winner === p ? 1 : 0) : 0.5), same = (a, b) => a.whims[0] === b[0] && a.whims[1] === b[1];
  const count = (list) => { const c = {}; for (const b of list) c[b ?? 'none'] = (c[b ?? 'none'] ?? 0) + 1; return c; };
  const sides = rows.flatMap((r) => [0, 1].map((p) => ({ r, p, f: r.factions[p], foe: r.factions[1 - p], took: r.games.find((g) => same(g, r.own)).took[p], before: r.games[0].took[p] })));
  const group = (by, what) => Object.fromEntries([...new Set(sides.map(by))].sort().map((k) => [k, count(sides.filter((s) => by(s) === k).map((s) => s[what]))]));
  // The same match with and without the whim of one side, the other side without any: the difference is what the whim does.
  const cost = (list) => {
    const d = list.filter((s) => s.r.own[s.p]).map((s) => { const w = s.r.games.find((g) => same(g, s.p === 0 ? [true, false] : [false, true])); return [won(s.r.games[0], s.p), won(w, s.p)]; }), m = d.length;
    const without = d.reduce((x, y) => x + y[0], 0) / m, withIt = d.reduce((x, y) => x + y[1], 0) / m, diff = withIt - without, sd = Math.sqrt(d.reduce((x, y) => x + (y[1] - y[0] - diff) ** 2, 0) / (m - 1));
    const se = sd / Math.sqrt(m), share = m / list.length;
    return { n: m, without, with: withIt, diff, range: [diff - 1.96 * se, diff + 1.96 * se], overall: diff * share, overallRange: [(diff - 1.96 * se) * share, (diff + 1.96 * se) * share] };
  };
  const final = rows.map((r) => r.games.find((g) => same(g, r.own))), by = (games, rs = rows) => Object.fromEntries(FACTIONS.map((f) => { let w = 0, k = 0; rs.forEach((r, i) => r.factions.forEach((x, p) => { if (x === f) { k++; w += won(games[i], p); } })); return [f, w / k]; }));
  const s = {
    seeds: `${FIRST}-${FIRST + jobs.length - 1}`, matches: rows.length, played: rows.reduce((x, r) => x + r.games.length, 0), undecided: rows.flatMap((r) => r.games).filter((g) => g.winner === 'undecided').length,
    faction: group((x) => x.f, 'took'), against: group((x) => `${x.f} vs ${x.foe}`, 'took'), map: group((x) => `${x.f} on ${x.r.map}`, 'took'), withoutWhims: group((x) => `${x.f} vs ${x.foe}`, 'before'),
    whim: { all: cost(sides), ...Object.fromEntries(FACTIONS.map((f) => [f, cost(sides.filter((x) => x.f === f))])) }, wins: { withoutWhims: by(rows.map((r) => r.games[0])), with: by(final) },
  };
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/matches.jsonl`, rows.map((m) => JSON.stringify(m)).join('\n') + '\n');
  writeFileSync(`${out}/summary.json`, JSON.stringify(s, null, 1) + '\n');
  console.log(JSON.stringify(s, null, 1));
}
