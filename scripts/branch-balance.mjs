// Computer against computer with the second stage: all 8 x 8 branches against each other.
//   node scripts/branch-balance.mjs [seeds] [folder] [quick]     e.g.  node scripts/branch-balance.mjs 501-504 balance/branches
// Every seed is played on three maps. In a pairing of two different branches both orders are played, so the seats are swapped;
// a branch against itself is played from one seat only and tells nothing but which seat is better.
// `quick`, for tuning, leaves out the mirrors and the repeats.
// Every eleventh match is played twice, and its fingerprints have to agree. Writes matches.jsonl and summary.json.
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const MAPS = ['standard', 'river', 'fault'], SECOND_SEED = 1000, LIMIT_MIN = 60;
const BRANCHES = ['lagging', 'metamaterial', 'fdm', 'meshless', 'attention', 'pinn', 'kriging', 'ensemble'];
const FACTION = { lagging: 'analyticals', metamaterial: 'analyticals', fdm: 'numerics', meshless: 'numerics', attention: 'agents', pinn: 'agents', kriging: 'stochastics', ensemble: 'stochastics' };

async function work(jobs) {
  const vite = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  const { Sim } = await vite.ssrLoadModule('/src/engine/sim.ts'), { createAi, STANDARD_AI } = await vite.ssrLoadModule('/src/ai/index.ts');
  const play = ({ map, pair, seed }) => {
    const factions = pair.map((b) => FACTION[b]), sim = new Sim({ seed, factions, map, branches: true });
    const bots = [0, 1].map((p) => createAi(factions[p], p, seed + p * SECOND_SEED, { ...STANDARD_AI, branch: pair[p] }));
    const at = () => Math.round(sim.tick / 24), ready = [null, null], powers = [0, 0], casts = [0, 0];
    let phantoms = 0, broken = 0;
    while (sim.winner === null && sim.tick < 24 * 60 * LIMIT_MIN) {
      for (const b of bots) b.update(sim);
      sim.step();
      for (const e of sim.events) {
        if (e.e === 'branch' && e.ready) ready[e.owner] = at();
        if (e.e === 'power') powers[e.owner]++;
        if (e.e === 'ultimate') casts[e.owner]++;
      }
      phantoms = Math.max(phantoms, sim.traits.stages[0].phantoms, sim.traits.stages[1].phantoms);
      if (sim.tick % 24 === 0) for (const u of sim.units.values()) if (![u.x, u.y, u.hp, u.shield, u.facing].every(Number.isFinite)) broken++;
    }
    return { match: { map, seed, pair, winner: sim.winner === 0 || sim.winner === 1 ? sim.winner : sim.winner ?? 'undecided', seconds: at(), ready, powers, casts, phantoms, broken, trained: sim.players.map((p) => p.stats.trained), damage: sim.players.map((p) => Math.round(p.stats.damage)) }, print: createHash('sha256').update(sim.fingerprint()).digest('hex') };
  };
  for (const job of jobs) {
    const { match, print } = play(job);
    process.send({ ...match, print: print.slice(0, 16), again: job.twice ? play(job).print === print : null });
  }
  await vite.close();
}

function summarise(matches) {
  const cross = matches.filter((m) => m.pair[0] !== m.pair[1]);
  const won = (list, b) => list.reduce((n, m) => n + (typeof m.winner === 'number' ? (m.pair[m.winner] === b ? 1 : 0) : 0.5), 0);
  // Wilson: where the true rate lies in 19 of 20 cases, going by this many matches.
  const range = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, m = (p + z * z / (2 * n)) / d, w = (z / d) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n)); return [m - w, m + w].map((x) => Math.round(x * 1000) / 1000); };
  const rate = (list, b) => ({ wins: won(list, b), n: list.length, rate: list.length ? won(list, b) / list.length : null, ...(list.length && { range: range(won(list, b), list.length) }) });
  /** Matches in which both sides got to play their branch. */
  const both = (list) => list.filter((m) => m.ready.every((t) => t !== null));
  const of = (b) => cross.filter((m) => m.pair.includes(b));
  const table = Object.fromEntries(BRANCHES.map((a) => [a, Object.fromEntries(BRANCHES.map((b) => {
    if (a !== b) return [b, rate(of(a).filter((m) => m.pair.includes(b)), a)];
    const same = matches.filter((m) => m.pair[0] === a && m.pair[1] === a);
    return [b, { firstSeat: same.filter((m) => m.winner === 0).length, n: same.length }];
  }))]));
  const mean = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null), side = (m, b) => m.pair.indexOf(b);
  const pairs = BRANCHES.flatMap((a) => BRANCHES.filter((b) => b !== a).map((b) => ({ a, b, ...table[a][b] }))).sort((x, y) => y.rate - x.rate);
  const total = Object.fromEntries(BRANCHES.map((b) => [b, { ...rate(of(b), b), maps: Object.fromEntries(MAPS.map((k) => [k, rate(of(b).filter((m) => m.map === k), b).rate])), seconds: mean(of(b).map((m) => m.seconds)), readyAt: mean(of(b).map((m) => m.ready[side(m, b)]).filter((s) => s !== null)), bothReady: rate(both(of(b)), b), seats: [0, 1].map((k) => rate(of(b).filter((m) => side(m, b) === k), b).rate), neverReady: of(b).filter((m) => m.ready[side(m, b)] === null).length, powers: mean(of(b).map((m) => m.powers[side(m, b)] * 100)) / 100 }]));
  return {
    matches: matches.length, cross: cross.length, undecided: matches.filter((m) => m.winner === 'undecided').length, draws: matches.filter((m) => m.winner === 'draw').length,
    notFinite: matches.reduce((n, m) => n + m.broken, 0), replayed: matches.filter((m) => m.again !== null).length, drifted: matches.filter((m) => m.again === false).length, mostPhantoms: Math.max(...matches.map((m) => m.phantoms)),
    bothReady: both(cross).length, firstSeatCross: cross.filter((m) => m.winner === 0).length / cross.length,
    firstSeat: matches.filter((m) => m.winner === 0).length / matches.length, seconds: mean(matches.map((m) => m.seconds)), longest: Math.max(...matches.map((m) => m.seconds)),
    total, table, highest: pairs[0], lowest: pairs.at(-1), over70: pairs.filter((p) => p.rate > 0.7).map((p) => `${p.a}:${p.b} ${Math.round(p.rate * 100)}%`),
    within: BRANCHES.every((b) => total[b].rate >= 0.45 && total[b].rate <= 0.55) && pairs[0].rate <= 0.7,
  };
}

if (process.send) process.once('message', (jobs) => { void work(jobs).then(() => process.disconnect()); });
else {
  const [seeds = '501-504', out = 'balance/branches', quick] = process.argv.slice(2), jobs = [];
  for (const part of seeds.split(',')) { const [from, to = from] = part.split('-').map(Number); for (let seed = from; seed <= to; seed++) for (const map of MAPS) for (const a of BRANCHES) for (const b of BRANCHES) if (!quick || a !== b) jobs.push({ map, pair: [a, b], seed, twice: !quick && jobs.length % 11 === 0 }); }
  const n = Math.max(1, Math.min(jobs.length, cpus().length - 2)), matches = [], queue = jobs.map((_, i) => i);
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url));
    child.on('message', (m) => { matches.push(m); if (matches.length % 96 === 0) console.log(`${matches.length}/${jobs.length}`); });
    child.on('exit', (code) => (code ? fail(new Error(`worker ${i} ended with ${code}`)) : done()));
    child.send(queue.filter((k) => k % n === i).map((k) => jobs[k]));
  })));
  if (matches.length !== jobs.length) throw new Error(`${matches.length} of ${jobs.length} matches came back`);
  const key = (m) => [String(m.seed).padStart(6, '0'), MAPS.indexOf(m.map), BRANCHES.indexOf(m.pair[0]), BRANCHES.indexOf(m.pair[1])].join();
  matches.sort((a, b) => (key(a) < key(b) ? -1 : 1));
  const s = { seeds, secondSeed: SECOND_SEED, ...summarise(matches) };
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/matches.jsonl`, matches.map((m) => JSON.stringify(m)).join('\n') + '\n');
  writeFileSync(`${out}/summary.json`, JSON.stringify(s, null, 1) + '\n');
  const pc = (r) => (r === null ? '  - ' : `${String(Math.round(r * 100)).padStart(3)}%`);
  console.log(['', ...BRANCHES].map((b) => b.slice(0, 9).padEnd(10)).join(''));
  for (const a of BRANCHES) console.log(a.padEnd(13) + BRANCHES.map((b) => (a === b ? '  . ' : pc(s.table[a][b].rate)).padEnd(10)).join('') + ` total ${pc(s.total[a].rate)}  ready ${s.total[a].readyAt}s never ${s.total[a].neverReady}  powers ${s.total[a].powers}  both ready ${pc(s.total[a].bothReady.rate)} (${s.total[a].bothReady.n})  range ${s.total[a].range.map(pc).join('-')}  seats ${s.total[a].seats.map(pc).join(' ')}  maps ${MAPS.map((k) => pc(s.total[a].maps[k])).join(' ')}`);
  console.log(`${s.matches} matches, undecided ${s.undecided}, draws ${s.draws}, not finite ${s.notFinite}, replayed ${s.replayed}, drifted ${s.drifted}, first seat ${pc(s.firstSeat)}, mean ${s.seconds}s, longest ${s.longest}s, phantoms ${s.mostPhantoms}, over 70%: ${s.over70.join(', ') || 'none'}, within: ${s.within}`);
}
