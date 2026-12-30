// Can a team fight still be read with half-closed eyes? Six heroes between small ones, every skill in turn, the great ones too: node scripts/corridor/blur.mjs [folder] [px]
// Each row: the picture as it is, and the same with a blur of 5 px of the screen.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const D = `artifacts/corridor/${process.argv[2] ?? 'after'}`, px = Number(process.argv[3] ?? 5); mkdirSync(D, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [name, picks, seed] of [['a', 'zhou,lin,mist,null,pinn,eos', 8], ['b', 'eos,zhou,mesh,null,lurker,tide', 5]]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', (e) => console.log(e.message));
  await page.goto(`http://localhost:${process.env.AW_PORT ?? 5217}/?corridor&debug&unlock&picks=${picks}&seed=${seed}`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 90000 });
  const url = await page.evaluate((px) => {
    const m = window.__CORRIDOR__, v = m.world, c = m.stage.canvas; m.stop(); m.run = 1; m.minds.human = -1;
    while (v.t < 45) { m.minds.step(); v.step(); }
    const at = [[880, 730], [830, 800], [870, 870], [1130, 740], [1180, 810], [1120, 860]];
    for (let i = 0; i < 6; i++) { const u = v.units[i]; while (u.level < 6) v.learn(u, 50); u.live = true; u.hp = u.max; u.energy = 100; u.cd.fill(0); u.away = u.stun = u.root = u.push = 0; [u.x, u.y] = at[i]; u.px = u.x; u.py = u.y; }
    let k = 0; for (let i = 6; i < 22; i++) { const u = v.units[i]; if (u.live) { u.x = u.px = 1024 + (u.team ? 1 : -1) * (30 + (k * 23) % 60); u.y = u.py = 730 + ((k++ * 37) % 150); } }
    for (let i = 0; i < 40; i++) m.view.draw(1, 1 / 60, true);
    const all = document.createElement('canvas'), W = 960, H = 600, g = (all.width = W * 2, all.height = H * 4, all.getContext('2d')); let row = 0;
    for (let f = 0; f < 150 && row < 4; f++) {
      if (f % 9 === 0) { const i = (f / 9) % 6, u = v.units[i], q = v.units[(i + 3) % 6]; u.energy = 100; u.cd.fill(0); v.ask(u, f < 54 ? 3 : (f / 9) % 3, q.x, q.y, 0.3); }
      for (let i = 0; i < 6; i++) { const u = v.units[i]; if (u.live) u.hp = Math.max(u.hp, u.max * 0.35); }
      m.minds.step(); v.step(); m.view.draw(1, 1 / 60, false);
      if (f === 34 || f === 62 || f === 90 || f === 130) { const z = c.width / 1440; g.filter = 'none'; g.drawImage(c, 240 * z, 100 * z, 960 * z, 600 * z, 0, row * H, W, H); g.filter = `blur(${px}px)`; g.drawImage(c, 240 * z, 100 * z, 960 * z, 600 * z, W, row * H, W, H); g.filter = 'none'; row++; }
    }
    return all.toDataURL('image/jpeg', 0.9);
  }, px);
  writeFileSync(`${D}/blur-${name}.jpg`, Buffer.from(url.split(',')[1], 'base64')); await page.close();
}
await browser.close();
