// Small pictures of the ten heroes for the choice, the head of the screen and the cards: assets/heroes/faces/<id>.webp, cut from the
// portraits that the game has already. Needs a dev server (AW_PORT) and a graphics card: node scripts/corridor/faces.mjs
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5207}/?debug&scenario=portraits-preview`); await page.waitForTimeout(3000);
const made = await page.evaluate(async () => {
  const W = 348, H = 372, out = {}, canvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, keep = (id, c) => { out[id] = c.toDataURL('image/webp', 0.86); };
  // The four leaders: the head and shoulders of their plates.
  for (const [id, f, x, y, s] of [['eos', 'analyticals', 0.13, 0.0, 0.92], ['zhou', 'numerics', 0.185, 0.02, 0.8], ['null', 'agents', 0.17, 0.02, 0.8], ['mist', 'stochastics', 0.2, 0.0, 0.8]]) {
    const img = new Image(); img.src = `/assets/leaders/${f}.webp`; await img.decode(); const h = img.height * s, w = (h * W) / H, c = canvas(), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, img.width * x, img.height * y, w, h, 0, 0, W, H); keep(id, c);
  }
  const { shelf } = await import('/src/comms/bust/shelf.ts'), { Performer } = await import('/src/comms/bust/performer.ts'), { drawObserver } = await import('/src/campaign/ui/veil.ts');
  for (const [id, bust, faction] of [['lin', 'theis', 'analyticals'], ['mesh', 'mesh', 'numerics'], ['pinn', 'pinn', 'agents'], ['lurker', 'lurker', 'stochastics'], ['tide', 'tide', 'analyticals']]) {
    await shelf.want(bust); const c = canvas(), g = c.getContext('2d'), act = new Performer(3).step({ time: 8, mood: 'IDLE', faction, talking: false, opened: 9, age: 8, answered: 9, converged: false, foe: false, trouble: null, caption: '', line: '', name: '', subject: bust, rank: 'line' }, null, true), big = document.createElement('canvas'); big.width = 464; big.height = 496;
    if (!shelf.draw(big.getContext('2d'), bust, act, 464, 496)) { out[id] = 'no'; continue; }
    g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, W, H);
    if (id === 'lin') { const light = g.createLinearGradient(0, 0, W, H); light.addColorStop(0, '#5BF0E2'); light.addColorStop(0.55, '#000000'); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3; g.fillStyle = light; g.fillRect(0, 0, W, H); }
    keep(id, c);
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H; drawObserver(c.getContext('2d'), 1, false); keep('shen', c);
  return out;
});
for (const [id, url] of Object.entries(made)) { if (url === 'no') { console.log(id, 'could not be drawn'); continue; } const b = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`assets/heroes/faces/${id}.webp`, b); console.log(id, b.length); }
await browser.close();
