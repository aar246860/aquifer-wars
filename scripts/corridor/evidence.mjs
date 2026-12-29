// Pictures for the report: a fight at 200 %, frames one after another, and the test with a blur of 5 px. node scripts/corridor/evidence.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), D = 'artifacts/corridor/evidence'; const { mkdirSync, writeFileSync } = await import('node:fs'); mkdirSync(D, { recursive: true });
const url = `http://localhost:${process.env.AW_PORT ?? 5217}/?corridor&debug&unlock&picks=zhou,lin,mist,mesh,pinn,tide&seed=8`;
for (const [w, h, hand, dpr] of [[1440, 900, false, 2], [1180, 820, true, 2], [844, 390, true, 3]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: hand, isMobile: hand, deviceScaleFactor: dpr }), page = await context.newPage(); page.on('pageerror', (e) => console.log(e.message));
  const t0 = Date.now(); await page.goto(w === 1180 ? url.replace('seed=8', 'seed=5') : url); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 90000 }); console.log(w, 'opens in', Date.now() - t0, 'ms');
  // To the thickest fight of the first five minutes, watched from the player's place.
  const best = await page.evaluate((w) => { const m = window.__CORRIDOR__, v = m.world, mind = m.minds; mind.human = -1; let best = 0; while (v.t < 330 && v.winner < 0) { mind.step(); v.step(); const near = v.units.slice(0, 6).filter((u) => u.live && Math.hypot(u.x - v.units[0].x, u.y - v.units[0].y) < 330).length, hot = v.zones.filter((z) => z.live && z.fx.damage > 0).length; if (v.t > 130 && v.units[0].live && near >= (w === 1180 ? 5 : 6) && hot >= (w === 1180 ? 2 : 3)) { best = v.t; break; } } mind.human = -1; m.view.start(v, 0); return best; }, w);
  await page.waitForTimeout(500); await page.screenshot({ path: `${D}/fight-${w}x${h}.png` }); console.log(w, 'fight at', best.toFixed(1));
  if (w === 1440) {
    await page.screenshot({ path: `${D}/fight-200.png`, clip: { x: 360, y: 180, width: 720, height: 450 } });
    // One picture for every frame, stepped by hand: a hero casts its last skill among the others.
    const frames = await page.evaluate(async () => {
      const m = window.__CORRIDOR__, v = m.world, c = m.stage.canvas; cancelAnimationFrame(m.run); m.run = 1; const u = v.units[0], out = [];
      for (const p of v.units.slice(0, 6)) { p.live = true; p.hp = p.max; p.energy = 100; p.away = p.stun = p.root = 0; } u.x = u.px = 1000; u.y = u.py = 740; [[930, 700], [920, 790], [1085, 720], [1060, 800], [1120, 770]].forEach(([x, y], i) => { const p = v.units[i + 1]; p.x = p.px = x; p.y = p.py = y; }); for (const z of v.zones) z.live = false; u.level = 8; u.cd.fill(0);
      for (let i = 0; i < 50; i++) m.view.draw(1, 1 / 60, true); v.ask(u, 3, 1080, 750); const k = c.width / m.view.w;
      for (let i = 0; i < 48; i++) { v.step(); m.view.draw(1, 1 / 60, false); if (i >= 32 && i < 48) { const o = document.createElement('canvas'), s = 330 * k; o.width = 480; o.height = 360; o.getContext('2d').drawImage(c, (1020 - m.stage.view[0]) * k - s / 2, (740 - m.stage.view[1]) * k - s * 0.375, s, s * 0.75, 0, 0, 480, 360); out.push(o); } }
      const all = document.createElement('canvas'); all.width = 1920; all.height = 1440; out.forEach((o, i) => { const g = all.getContext('2d'); g.drawImage(o, (i % 4) * 480, (i >> 2) * 360); g.fillStyle = '#fff'; g.font = '20px sans-serif'; g.fillText(`${33 + i}`, (i % 4) * 480 + 8, (i >> 2) * 360 + 24); }); return all.toDataURL();
    });
    writeFileSync(`${D}/frames.png`, Buffer.from(frames.split(',')[1], 'base64'));
  }
  await context.close();
}
await browser.close();
