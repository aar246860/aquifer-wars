// Who makes rubbish while the picture is drawn, by function: node scripts/pbr/garbage.mjs <home of a dev server> [off|lite|full]
import { fight, launch, look, open, stageFight } from './arena.mjs';
const [home, metal = 'full'] = process.argv.slice(2), sides = ['analyticals', 'numerics'], browser = await launch(), page = await open(browser, { home, metal, sides }), cdp = await page.context().newCDPSession(page), N = 300;
await stageFight(page, sides); await fight(page); await look(page, 20, 25, 1);
await page.evaluate(async () => { const g = window.__AW__; g.tickFrame = g.live; g.paused = false; g.last = performance.now(); await new Promise((d) => setTimeout(d, 2500)); g.tickFrame = () => {}; });
await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
await page.evaluate((n) => { const g = window.__AW__; for (let i = 0; i < n; i++) g.renderer.render(g.g, g.sim, g.view(), g.fx, 0.5, 1 / 60); }, N);
const { profile } = await cdp.send('HeapProfiler.stopSampling'), sum = new Map(); let all = 0;
const walk = (n, up) => { const f = n.callFrame, name = f.url ? `${f.functionName || '(anonymous)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}` : `${f.functionName || '(native)'} < ${up}`; if (n.selfSize) { sum.set(name, (sum.get(name) ?? 0) + n.selfSize); all += n.selfSize; } n.children.forEach((c) => walk(c, f.url ? name : up)); };
walk(profile.head, ''); console.log(`${Math.round(all / N)} bytes a picture`);
for (const [k, v] of [...sum].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log(String(Math.round(v / N)).padStart(8), k);
await browser.close();
