// Frames one after another, stepped by hand on the real card: node scripts/corridor/film.mjs [folder]
// Each strip is one hero: an attack on the move, called off by walking away, and a skill that lands. Every cell is 1/60 s after the one before.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const D = `artifacts/corridor/${process.argv[2] ?? 'film'}`; mkdirSync(D, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
// hero, what happens, distance of the foe, first cell, cells, width of a cell in px of the world, the skill, and px from the hero to the middle of the cell
const SCENES = [
  ['lin', 'walk', 400, 0, 40, 190], ['zhou', 'walk', 400, 0, 40, 190], ['zhou', 'attack', 36, 2, 20, 190], ['zhou', 'skill', 90, 4, 40, 400, 3], ['zhou', 'anvil', 150, 3, 20, 300, 2], ['null', 'attack', 46, 2, 20, 190], ['null', 'cone', 110, 0, 30, 330, 2],
  ['lin', 'attack', 190, 6, 20, 330], ['lin', 'skill', 210, 0, 40, 330, 0], ['mist', 'skill', 170, 4, 30, 330, 0], ['eos', 'great', 200, 66, 20, 440, 3],
  ['zhou', 'nearattack', 46, 1, 20, 150, -1, 14], ['zhou', 'nearhook', 90, 1, 30, 190, 0, 40], ['lin', 'nearattack', 190, 1, 20, 150, -1, 14], ['lin', 'nearshot', 210, 1, 30, 170, 0, 24],
];
const only = process.argv[3]?.split(',');
for (const [hero, what, far, first, cells, wide, slot, aside] of SCENES) {
  if (only && !only.includes(`${hero}-${what}`)) continue;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }); page.on('pageerror', (e) => console.log(e.message));
  const rest = ['pinn', 'eos', 'mesh', 'tide', 'lurker'].filter((h) => h !== hero).slice(0, 3), foe = hero === 'lin' ? 'zhou' : 'lin';
  await page.goto(`http://localhost:${process.env.AW_PORT ?? 5217}/?corridor&debug&unlock&picks=${[hero, rest[0], rest[1], foe, rest[2], hero === 'null' ? 'zhou' : 'null'].join(',')}&seed=4`);
  await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 90000 });
  const png = await page.evaluate(({ what, far, first, cells, wide, slot, aside }) => {
    const blowing = what.endsWith('attack'), m = window.__CORRIDOR__, v = m.world, c = m.stage.canvas; m.stop(); m.run = 1; const u = v.units[0], p = v.units[3], T = [];
    for (let i = 0; i < 22; i++) if (i !== 0 && i !== 3) { const q = v.units[i]; if (i < 6) { q.x = q.px = i < 3 ? 130 : 1910; q.free = false; } else q.live = false; }
    v.wave = 1e9; v.spring.fill(1e9); u.free = p.free = false; u.level = 8; u.energy = 100; u.cd.fill(0); u.a = 0; u.hp = u.max; p.hp = p.max = 2400; p.mx = p.my = 0; u.x = u.px = 1024 - (blowing ? 40 : 0) - 60; u.y = u.py = 800; p.x = p.px = 964 + far; p.y = p.py = 800; p.face = Math.PI; u.face = 0; u.wait = 0;
    const one = (dt = 1 / 60) => { v.step(); m.view.draw(1, dt, false); };
    for (let i = 0; i < 90; i++) { if (blowing) { u.x = 924; u.y = 800; } one(); }
    const mid = aside !== undefined ? 0 : what === 'walk' ? 1000 : blowing ? 964 + far * 0.45 : 964 + far * 0.55, k = c.width / m.view.w, S = 380, all = document.createElement('canvas'), H = Math.round(S * 0.8); all.width = S * 10; all.height = H * Math.ceil(cells / 10); const g = all.getContext('2d');
    let blow = -1; const heard = []; const add = v.news.add.bind(v.news);
    v.news.add = (kind, ...r) => { if (kind === 3 || kind === 25 || kind === 20 || kind === 4 || kind === 15 || kind === 14 || kind === 1 || kind === 26) heard.push([f, kind]); add(kind, ...r); };
    var f = 0;
    if (blowing) { u.mx = 1; u.free = true; } else if (what !== 'walk') v.ask(u, slot, p.x, p.y);
    for (f = 0; f < first + cells; f++) {
      // Off, to a stop, and off again the other way: 14, 10 and 16 pictures.
      if (what === 'walk') u.mx = f < 14 ? 1 : f < 24 ? 0 : -1;
      if (blowing) { if (u.swing <= 0 && u.wait > 0) { if (blow < 0) blow = f; if (what === 'attack') { u.mx = -1; u.my = -0.35; } else { u.mx = 0; u.my = 0; } } }
      one(); T.push([f, +u.x.toFixed(1), u.pose, +(u.hold * 60).toFixed(0), +(p.hold * 60).toFixed(0)]);
      if (f < first) continue; const i = f - first, s = wide * k;
      g.drawImage(c, ((aside === undefined ? mid : u.x + aside) - m.stage.view[0]) * k - s / 2, (786 - m.stage.view[1]) * k - s * 0.4, s, s * 0.8, (i % 10) * S, Math.floor(i / 10) * H, S, H); g.strokeStyle = '#000'; g.lineWidth = 4; g.strokeRect((i % 10) * S, Math.floor(i / 10) * H, S, H); g.fillStyle = '#fff'; g.font = '24px sans-serif'; g.fillText(`${f}`, (i % 10) * S + 10, Math.floor(i / 10) * H + 30);
    }
    return { url: all.toDataURL('image/jpeg', 0.92), T, heard };
  }, { what, far, first, cells, wide, slot, aside });
  writeFileSync(`${D}/${hero}-${what}.jpg`, Buffer.from(png.url.split(',')[1], 'base64')); console.log(hero, what, 'x', png.T.map((t) => t[1]).join(' '), '| held', png.T.map((t) => `${t[3]}${t[4]}`).join(' '), '| news', JSON.stringify(png.heard)); await page.close();
}
await browser.close();
