// What one picture costs with each finish: pages side by side, measured in turns, so that whatever else the machine does hits all of them alike.
// node scripts/pbr/cost.mjs <home before> <home after> [w>x<h] [density] [rounds]
import { fight, launch, look, open, run, stageFight } from './arena.mjs';
const [before, after, size = '1440x900', dpr = '1', rounds = '12'] = process.argv.slice(2), sides = ['analyticals', 'numerics'], browser = await launch(), pages = [];
for (const [name, home, metal] of [['before', before, 'full'], ['off', after, 'off'], ['lite', after, 'lite'], ['full', after, 'full']]) { const page = await open(browser, { home, metal, sides, size: size.split('x').map(Number), dpr: Number(dpr), light: false }); await stageFight(page, sides); await fight(page); await look(page, 20, 25, 1); await run(page, 40); pages.push({ name, page, all: [], js: [], card: [] }); }
for (let r = 0; r < Number(rounds); r++) for (const p of pages) {
  await p.page.bringToFront();
  const t = await p.page.evaluate(() => { const g = window.__AW__, all = [], js = []; for (let i = 0; i < 40; i++) { const a = performance.now(); g.renderer.render(g.g, g.sim, g.view(), g.fx, 0.5, 0); const b = performance.now(); g.stage.compositor.finish(); all.push(performance.now() - a); js.push(b - a); } return [all.slice(8), js.slice(8)]; });
  p.all.push(...t[0]); p.js.push(...t[1]);
  // The card's own clock, where the browser lends it: nothing that the processor does is in it.
  p.card.push(...await p.page.evaluate(async () => {
    const g = window.__AW__, gl = g.stage.compositor.gl, x = gl.getExtension('EXT_disjoint_timer_query_webgl2'), out = []; if (!x) return out;
    for (let i = 0; i < 12; i++) { const q = gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, q); g.renderer.render(g.g, g.sim, g.view(), g.fx, 0.5, 0); gl.endQuery(x.TIME_ELAPSED_EXT); while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await new Promise((d) => setTimeout(d, 2)); if (!gl.getParameter(x.GPU_DISJOINT_EXT)) out.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
    return out.slice(2);
  }));
}
const q = (a, k) => Math.round([...a].sort((x, y) => x - y)[Math.floor(a.length * k)] * 100) / 100;
for (const p of pages) console.log(size, dpr, p.name.padEnd(7), 'whole ms p10/p50/p95', q(p.all, 0.1), q(p.all, 0.5), q(p.all, 0.95), ' page only p50', q(p.js, 0.5), ' card p10/p50/p95', p.card.length ? [q(p.card, 0.1), q(p.card, 0.5), q(p.card, 0.95)].join(' ') : 'no clock');
await browser.close();
