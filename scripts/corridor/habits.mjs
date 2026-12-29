/**
 * Habits of the computer players, counted without a picture: node scripts/corridor/habits.mjs [wits,wits]
 * Turns back and forth and why, how many get out of a marked place in time, and what a side does when nobody of the other is left.
 */
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const { World } = await server.ssrLoadModule('/src/modes/corridor/sim/world.ts');
const { Minds } = await server.ssrLoadModule('/src/modes/corridor/sim/ai.ts');
const { WHO } = await server.ssrLoadModule('/src/modes/corridor/sim/roster.ts');
const wits = (process.argv[2] ?? '0.75,0.75').split(',').map(Number), MOOD = ['push', 'fight', 'retreat', 'drink', 'regroup'];
const sets = ['eos zhou lin null pinn mist', 'lurker mesh shen tide zhou eos', 'null mist pinn lin lurker mesh', 'tide eos lurker zhou shen null', 'mesh lin zhou mist null tide', 'pinn lin tide eos lurker shen'].map((s) => s.split(' ').map((k) => WHO[k]));
const idle = {}, why = {}, moods = {}; let minutes = 0, turns = 0, big = 0, in0 = 0, still = 0, hopeless = 0, free = 0, walls = 0, seconds = 0, flips = 0;
for (const set of sets) for (const seed of [3, 11, 27]) {
  const w = new World(seed, set), m = new Minds(w, -1, wits), q = Array.from({ length: 6 }, () => ({ dir: 0, x: 0, t: 0, mood: 0, moodT: 0 })), caught = new Map();
  while (w.winner < 0 && w.t < 900) {
    m.step(); w.step(); seconds += 1 / 60;
    for (let i = 0; i < 6; i++) {
      const u = w.units[i], p = q[i], mind = m.minds[i]; if (!u.live) { p.dir = 0; continue; } minutes += 1 / 3600;
      if (mind.mood !== p.mood) { if (w.t - p.moodT < 0.35) { flips++; const k = `${MOOD[p.mood]}>${MOOD[mind.mood]}`; moods[k] = (moods[k] ?? 0) + 1; } p.mood = mind.mood; p.moodT = w.t; }
      const dx = u.x - u.px, dir = Math.abs(dx) > 0.5 && u.push <= 0 ? Math.sign(dx) : 0;
      if (dir && dir !== p.dir) { if (p.dir) { turns++; if (w.t - p.t < 0.5) { big++; const k = mind.dodge > 0 ? 'dodge' : MOOD[mind.mood] + (u.shot > 0 ? ' far' : ' near'); why[k] = (why[k] ?? 0) + 1; } } p.dir = dir; p.t = w.t; }
      if (!w.standing(1 - u.team)) { free += 1 / 60; if (u.peace < 1.6 && w.units[u.prey]?.kind >= 3) walls += 1 / 60; else { const f = w.front(1 - u.team), d = Math.hypot(u.x - f.x, u.y - f.y), k = `${MOOD[mind.mood]} ${u.hp / u.max < 0.35 ? 'hurt ' : ''}${d < u.reach + 60 ? 'near' : d < 500 ? 'on the way' : 'far'}`; idle[k] = +((idle[k] ?? 0) + 1 / 60).toFixed(3); } }
    }
    for (const z of w.zones) {
      if (z.live && z.delay > 0 && z.first >= 0.35 && z.fx.team < 2) { for (let i = 0; i < 6; i++) { const u = w.units[i]; if (!u.live || u.team === z.fx.team || !w.inside(z, u.x, u.y, u.r)) continue; const k = z, c = caught.get(k); if (!c || c.t > z.delay + 0.02 || c.t === undefined) { if (!c || !c.who.has(i)) { const s = c ?? { who: new Map(), t: z.delay }; s.who.set(i, (z.r + u.r - Math.hypot(u.x - z.x, u.y - z.y)) > u.speed * z.delay); caught.set(k, s); } } } }
      else if (caught.has(z)) { for (const [i, far] of caught.get(z).who) { in0++; const u = w.units[i]; if (u.live && w.inside(z, u.x, u.y, u.r)) { still++; if (far) hopeless++; } } caught.delete(z); }
    }
  }
}
console.log(JSON.stringify({ wits, minutes: +(seconds / 60 / 18).toFixed(2), turnsPerHeroMinute: +(turns / minutes).toFixed(1), quickTurns: +(big / minutes).toFixed(1), moodFlips: +(flips / minutes).toFixed(2), caught: in0, stillInside: `${((100 * still) / in0).toFixed(0)}%`, ofThoseTooFarIn: `${((100 * hopeless) / still).toFixed(0)}%`, aloneOnTheField: `${free.toFixed(0)} s`, atTheWalls: `${((100 * walls) / free).toFixed(0)}%` }));
console.log('quick turns', why, '\nquick changes of mind', moods, '\nalone and not at the walls, s', idle);
await server.close();
