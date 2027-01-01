// Times 600 frames in a row in the busiest minutes of the four chapters, on the graphics card, with the bots of the tests playing.
//   node scripts/bureaucracy/speed.mjs [http://localhost:5250] [slowdown of the processor, 1 or 4] [WxH]
import { chromium } from '@playwright/test';
const [home = 'http://localhost:5250', slow = '1', size = '1440x900'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const MEMORY = { audit_logs_collected: 3, boomerang_triggered: true, overload_compliance: 90, ally_trust: 2, registry_access: true, anvil_stays: false, objections: 0 };
const SCENES = [
  ['levy', 'levyPlan(true)', "s.chart.in('running.exchange.vacant')", 13, 34],
  ['exemption', 'exemptionPlan()', "s.chart.in('running.tap.recording') && d.now > 30", 40, 11],
  ['boomerang', 'boomerangPlan()', "s.chart.in('running.audit.sweeping.exposing')", 26, 15],
  ['backbone', 'backbonePlan({ publish: true })', "s.chart.in('running.story.redline') && d.now > 50", 24, 22],
  ['backbone', 'backbonePlan({ publish: true })', "s.chart.in('running.story.recast') ", 42, 35],
];
for (const [id, plan, when, tx, ty] of SCENES) {
  // A new browser for every scene: nothing is warm, and Chrome's own look at the graphics card, two minutes after its start (190 ms), falls outside.
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width, height } });
  await page.addInitScript((m) => localStorage.setItem('aquifer-wars/bureaucracy/1', JSON.stringify({ level: 'standard', won: ['levy', 'exemption', 'boomerang'], starts: { 1: { ink: '', memory: m }, 2: { ink: '', memory: m }, 3: { ink: '', memory: m } }, endings: {} })), MEMORY);
  await page.goto(`${home}/?debug&arc=${id}`);
  await page.getByTestId('sign-0').click(); await page.getByTestId('letter-on').click(); await page.getByTestId('talk').waitFor();
  // Whoever speaks in the briefing room is on the card from then on, as for everybody who reads a line of it.
  while (await page.getByTestId('talk').count()) { await page.getByTestId('talk-next').click(); await page.waitForTimeout(450); }
  await page.getByTestId('launch').click();
  await page.waitForFunction(() => !window.__AW__.getSnapshot().loading);
  // The first seconds of any battle compile the programs of the card in a browser that has never seen the game, in the six missions too. They are played, not measured.
  await page.waitForTimeout(12_000);
  const got = await page.evaluate(async ([src, what, x, y]) => {
    const plans = await import('/tests/arcPlay.ts'), { Hands } = await import('/tests/campaignPlay.ts'), g = window.__AW__, d = g.campaign.director, s = d.play.stage, { sim } = g, h = new Hands(sim), step = sim.step.bind(sim);
    const act = new Function(...Object.keys(plans), `return ${src}`)(...Object.values(plans)), test = new Function('s', 'd', `return ${what}`);
    sim.step = () => { if (sim.tick % 24 === 12 && d.outcome === 'running' && !d.shot) { const own = s.own(); act({ d, s, play: d.play, h, troops: own.filter((u) => u.type !== 'probe' && u.type !== 'mirror'), workers: own.filter((u) => u.type === 'probe'), cars: own.filter((u) => u.type === 'mirror') }); } step(); };
    while (d.outcome === 'running' && !test(s, d)) { if (d.shot) d.skipShots(); g.fastForward(1); }
    if (d.shot) d.skipShots();
    g.centerOn(x * 32, y * 32);
    return `${d.outcome} ${d.now.toFixed(0)} s, ${sim.units.size} units`;
  }, [plan, when, tx, ty]);
  // The lit picture is opened behind the curtain in play; here the battle was wound forward past that.
  await page.waitForFunction(() => !!window.__AW__.stage, undefined, { timeout: 60_000 }).catch(() => console.log('no lit picture'));
  await page.waitForTimeout(3000);
  if (Number(slow) > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
  await page.waitForTimeout(1000);
  const [t, long] = await page.evaluate(() => new Promise((done) => { const all = [], long = [], d = window.__AW__.campaign.director; let last = 0; const f = (now) => { if (last) { all.push(now - last); if (now - last > 50) long.push(`${(now - last).toFixed(0)} ms at ${d.now.toFixed(1)} s${d.shot ? ' in a shot' : ''}${d.radio.onAir ? `, ${d.radio.onAir.line.who} speaking` : ''}`); } last = now; if (all.length < 600) requestAnimationFrame(f); else done([all, long]); }; requestAnimationFrame(f); }));
  const sorted = [...t].sort((a, b) => a - b), at = (q) => sorted[Math.min(599, Math.floor(600 * q))].toFixed(1);
  console.log(`${id.padEnd(10)} ${got}: ${(600000 / t.reduce((a, b) => a + b, 0)).toFixed(1)} fps, p95 ${at(0.95)} ms, p99 ${at(0.99)} ms, longest ${sorted[599].toFixed(1)} ms, over 50 ms: ${t.filter((x) => x > 50).length}${long.length ? ` (${long.join('; ')})` : ''}`);
  await browser.close();
}
