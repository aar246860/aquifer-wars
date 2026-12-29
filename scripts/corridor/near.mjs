// The match as it is played, looked at closely: node scripts/corridor/near.mjs <server> <hero,hero> <out folder> [zoom]
// Two heroes at rest, walking and in the middle of a blow, cut out of the real picture of the real stage.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [server, who, out, zoom = '1'] = process.argv.slice(2), ALL = ['zhou', 'lin', 'null', 'eos', 'pinn', 'mist', 'mesh', 'shen', 'lurker', 'tide'];
mkdirSync(out, { recursive: true }); const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const hero of who === 'ten' ? ALL : who.split(',')) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }); page.on('pageerror', (e) => console.error(e.stack)); page.on('console', (m) => { if (m.type() !== 'info' && m.type() !== 'debug') console.error(m.text()); });
  await page.goto(`${server}/?corridor&debug&unlock&picks=${[hero, ...ALL.filter((h) => h !== hero)].slice(0, 6).join(',')}&seed=4`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 90000 });
  const url = await page.evaluate((zoom) => {
    const m = window.__CORRIDOR__, v = m.world, c = m.stage.canvas, all = document.createElement('canvas'), S = 560; m.stop(); all.width = S * 4; all.height = S; const g = all.getContext('2d'), u = v.units[0];
    if (zoom !== 1) { const fit = m.view.fit.bind(m.view); m.view.fit = (a, b, s) => { fit(a, b, s); m.view.w /= zoom; m.view.h /= zoom; }; m.fit(); }
    for (let i = 1; i < 22; i++) { const q = v.units[i]; if (i < 6) { q.x = q.px = i < 3 ? 130 : 1910; q.free = false; } else q.live = false; } v.wave = 1e9; v.spring.fill(1e9); u.free = false; u.mx = u.my = 0; u.cd.fill(0); u.level = 8;
    const one = () => { v.step(); m.view.draw(1, 1 / 60, false); };
    const cut = (i) => { const k = c.width / m.view.w, s = 150 * k; g.drawImage(c, (u.x - m.stage.view[0]) * k - s / 2, (u.y - 18 - m.stage.view[1]) * k - s / 2, s, s, i * S, 0, S, S); };
    u.x = u.px = 800; u.y = u.py = 800; u.face = 0.6; for (let i = 0; i < 90; i++) one(); cut(0);
    u.free = true; u.mx = 1; for (let i = 0; i < 50; i++) one(); cut(1); u.mx = -0.6; u.my = 0.8; for (let i = 0; i < 40; i++) one(); cut(2); u.mx = u.my = 0; for (let i = 0; i < 20; i++) one(); v.ask(u, 0, u.x + 120, u.y + 40); for (let i = 0; i < 12; i++) one(); cut(3);
    return [all.toDataURL('image/png'), c.toDataURL('image/jpeg', 0.9), m.stage.error, m.stage.draws];
  }, Number(zoom));
  writeFileSync(`${out}/${hero}.png`, Buffer.from(url[0].split(',')[1], 'base64')); writeFileSync(`${out}/${hero}_all.jpg`, Buffer.from(url[1].split(',')[1], 'base64')); console.log(hero, 'gl error', url[2], 'draws', url[3]); await page.close();
}
await browser.close();
