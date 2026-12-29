// Who makes garbage during a match, by function: node scripts/corridor/garbage.mjs [seconds]
import { chromium } from 'playwright';
const seconds = Number(process.argv[2] ?? 10), browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), cdp = await page.context().newCDPSession(page);
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&unlock&picks=eos,zhou,mesh,null,pinn,mist`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 60000 });
await page.evaluate(() => { const m = window.__CORRIDOR__; while (m.world.t < 60) { m.minds.step(); m.world.step(); } }); await page.waitForTimeout(1500);
const from = await page.evaluate(() => window.__CORRIDOR__.frames);
await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
await page.waitForTimeout(seconds * 1000);
const { profile } = await cdp.send('HeapProfiler.stopSampling'), frames = (await page.evaluate(() => window.__CORRIDOR__.frames)) - from, sum = new Map(); let all = 0;
const walk = (n, up) => { const f = n.callFrame, name = `${f.functionName || '(anonymous)'} ${f.url.split('/').slice(-2).join('/').split('?')[0]}:${f.lineNumber + 1}`; if (n.selfSize) { const key = f.url ? name : `${name} < ${up}`; sum.set(key, (sum.get(key) ?? 0) + n.selfSize); all += n.selfSize; } for (const c of n.children) walk(c, f.url ? name : up); };
walk(profile.head, ''); console.log(`${frames} frames, ${Math.round(all / frames)} bytes each`);
for (const [k, v] of [...sum].sort((a, b) => b[1] - a[1]).slice(0, 28)) console.log(String(Math.round(v / frames)).padStart(7), k);
await browser.close();
