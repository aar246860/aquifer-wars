// Plays the first minute by hand, as a person would: walks, aims, casts, is caught by a tower. Prints what has happened and keeps pictures.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&picks=eos,zhou,mesh,null,pinn,mist`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 60000 });
const say = (name, v) => console.log(name, JSON.stringify(v)), shot = (n) => page.screenshot({ path: `artifacts/corridor/hands-${n}.png` });
const me = () => page.evaluate(() => { const m = window.__CORRIDOR__, u = m.world.units[m.me]; return { t: +m.world.t.toFixed(2), x: Math.round(u.x), y: Math.round(u.y), hp: Math.round(u.hp), cd: [...u.cd].map((v) => +v.toFixed(1)), slot: u.slot }; });
const a = await me(); await page.keyboard.down('d'); await page.waitForTimeout(1000); const b = await me(); await page.keyboard.up('d'); await page.waitForTimeout(200); const c = await me();
say('walk east 1 s', { a, b, stopsWithin: c.x - b.x });
// Delay from the key to the first px: counted in pictures.
say('frames from key to motion', await page.evaluate(async () => { const m = window.__CORRIDOR__, u = m.world.units[m.me], x = u.x, f = m.frames; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true })); while (u.x === x) await new Promise(requestAnimationFrame); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' })); return m.frames - f; }));
// To the middle, an enemy hero put before the hero, no computer for it.
await page.evaluate(() => { const m = window.__CORRIDOR__, w = m.world, u = w.units[m.me]; m.minds.step = () => { for (let i = 0; i < 6; i++) if (i !== m.me) { w.units[i].mx = w.units[i].my = 0; w.units[i].want = -1; } }; u.x = u.px = 900; u.y = u.py = 800; const p = w.units[3]; p.x = p.px = 1080; p.y = p.py = 800; });
await page.waitForTimeout(700);
const place = async (i) => page.evaluate((n) => { const m = window.__CORRIDOR__, u = m.world.units[n], v = m.stage.view; return { x: ((u.x - v[0]) / v[2]) * innerWidth, y: ((u.y - v[1]) / v[3]) * innerHeight }; }, i);
let p = await place(3); await page.mouse.move(p.x, p.y); await page.keyboard.down('q'); await page.waitForTimeout(180); await shot('aim');
const hp = await page.evaluate(() => window.__CORRIDOR__.world.units[3].hp); await page.keyboard.up('q');
for (let i = 0; i < 8; i++) { await page.waitForTimeout(30); await shot(`q${i}`); }
await page.waitForTimeout(500); say('Q hits', { before: hp, after: await page.evaluate(() => window.__CORRIDOR__.world.units[3].hp), me: await me() });
p = await place(3); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up(); say('strikes', await page.evaluate(() => window.__CORRIDOR__.world.units[3].hp));
await page.keyboard.down('r'); await page.waitForTimeout(150); await shot('aim-r'); await page.evaluate(() => { const m = window.__CORRIDOR__; m.world.units[m.me].level = 6; }); await page.keyboard.up('r'); for (let i = 0; i < 10; i++) { await page.waitForTimeout(60); await shot(`r${i}`); }
say('after R', { foe: await page.evaluate(() => { const u = window.__CORRIDOR__.world.units[3]; return { hp: u.hp, stun: u.stun, x: u.x }; }), me: await me() });
// Into the reach of the outer enemy tower, small ones absent; then a blow against the hero beside it.
await page.evaluate(() => { const m = window.__CORRIDOR__, w = m.world, u = w.units[m.me], t = w.units.find((q) => q.kind === 3 && q.team === 1 && q.x < 1500); for (let i = 6; i < 22; i++) w.units[i].live = false; const own = w.units[6]; own.live = true; own.kind = 1; own.team = 0; own.hp = own.max = 9000; own.x = own.px = t.x - 150; own.y = own.py = t.y; u.x = u.px = t.x - 190; u.y = u.py = t.y + 10; u.hp = u.max; const p = w.units[3]; p.live = true; p.hp = p.max; p.x = p.px = t.x - 60; p.y = p.py = t.y + 50; });
await page.evaluate(() => { const m = window.__CORRIDOR__; m.world.units[m.me].want = -1; }); await page.waitForTimeout(900); const lock = () => page.evaluate(() => { const m = window.__CORRIDOR__, t = m.world.units.find((q) => q.kind === 3 && q.team === 1 && q.x < 1500); return { lock: t.lock, t: +m.world.t.toFixed(2) }; });
say('tower aims at', await lock()); p = await place(3); await page.mouse.move(p.x, p.y); await page.mouse.down(); let after = await lock(); for (let i = 0; i < 40 && after.lock !== 0; i++) { await page.waitForTimeout(25); after = await lock(); } say('after a blow at its hero', after); await shot('lock'); await page.mouse.up();
await browser.close();
