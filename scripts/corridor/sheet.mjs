// All forty skills on contact sheets: for each skill four moments, stepped by hand. node scripts/corridor/sheet.mjs [team: 0 own, 1 hostile]
import { chromium } from 'playwright';
const foe = process.argv[2] === '1', ids = ['eos', 'zhou', 'null', 'mist', 'lin', 'shen', 'mesh', 'pinn', 'lurker', 'tide'], fill = ['zhou', 'lin', 'mesh', 'eos', 'null', 'pinn', 'tide'];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 900, height: 620 } });
page.on('pageerror', (e) => console.log('page error', e.message));
for (const id of ids) {
  const rest = fill.filter((f) => f !== id).slice(0, 5), six = foe ? [rest[0], rest[1], rest[2], id, rest[3], rest[4]] : [id, ...rest];
  await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?corridor&debug&unlock&picks=${six}`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 60000 });
  await page.evaluate(() => { const m = window.__CORRIDOR__; cancelAnimationFrame(m.run); m.run = 1; m.sound?.hush?.(); document.querySelectorAll('.cw-play > *:not(canvas), .cw-hud').forEach((e) => { if (!e.querySelector?.('canvas')) e.style.visibility = 'hidden'; }); });
  const strips = [];
  for (let slot = 0; slot < 4; slot++) {
    const shots = await page.evaluate(async ({ slot, foe }) => {
      const m = window.__CORRIDOR__, w = m.world, c = m.stage.canvas, u = w.units[foe ? 3 : 0], out = [];
      const set = () => { for (let i = 0; i < w.units.length; i++) { const p = w.units[i]; if (i >= 6 && i < 22) p.live = false; if (i < 6) { p.live = true; p.hp = p.max * 0.7; p.energy = 100; p.mx = p.my = 0; p.away = p.veil = p.push = p.stun = p.air = p.root = p.slow = 0; p.next = -1; p.slot = -1; p.level = 8; p.free = false; p.want = -1; const own = p.team === u.team, n = i % 3; p.x = p.px = p === u ? 1000 : own ? 930 - n * 20 : 1150 + n * 22; p.y = p.py = p === u ? 790 : own ? 700 + n * 80 : 700 + n * 80; p.face = own ? 0 : Math.PI; p.pose = 0; } } for (const z of w.zones) z.live = false; for (const s of w.shots) s.live = false; };
      for (let i = 0; i < 80; i++) { set(); w.step(); m.view.draw(1, 1 / 60, true); }
      u.cd.fill(0); w.ask(u, slot, 1160, 780);
      const at = [8, 26, 44, 74]; let k = 0;
      for (let i = 0; i <= 74; i++) { w.step(); m.view.draw(1, 1 / 60, false); m.minds; if (i === at[k]) { k++; const o = document.createElement('canvas'); o.width = 450; o.height = 310; o.getContext('2d').drawImage(c, 0, 0, 450, 310); out.push(o); } }
      const all = document.createElement('canvas'); all.width = 1800; all.height = 310; out.forEach((o, i) => all.getContext('2d').drawImage(o, i * 450, 0)); return all.toDataURL('image/png');
    }, { slot, foe });
    strips.push(shots);
  }
  const blank = await browser.newPage({ viewport: { width: 1800, height: 1240 } }); await blank.setContent(`<body style="margin:0">${strips.map((s) => `<img src="${s}" style="display:block">`).join('')}`); await blank.waitForTimeout(150); await blank.screenshot({ path: `artifacts/corridor/sheet-${foe ? 'foe-' : ''}${id}.png` }); await blank.close(); console.log(id);
}
await browser.close();
