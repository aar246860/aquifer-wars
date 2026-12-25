/**
 * One sheet with a few figures, for whoever is sculpting: node scripts/busts/look.mjs <port> <out.jpg> <names, by comma> [moods, by comma]
 * Needs the dev server on that port and a graphics card. In every row: the figure in each mood, and small, as in the console.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [port, out, names, moods = 'IDLE,SELECT,ATTACK,WARNING'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
await page.goto(`http://localhost:${port}/?debug&scenario=portraits-preview`);
await page.waitForFunction(() => window.__BUSTS__?.ready, null, { timeout: 60_000 });
const url = await page.evaluate(async ([units, moods]) => {
  const stage = window.__BUSTS__, face = document.createElement('canvas').getContext('2d'), sheet = document.createElement('canvas').getContext('2d'), [w, h] = [464, 496];
  sheet.canvas.width = (w + 8) * moods.length + 124; sheet.canvas.height = (h + 8) * units.length;
  sheet.fillStyle = '#14171A'; sheet.fillRect(0, 0, 9999, 9999); sheet.imageSmoothingQuality = 'high';
  for (const [row, u] of units.entries()) {
    await stage.shelf.want(u);
    moods.forEach((m, i) => {
      face.canvas.width = w; face.canvas.height = h;
      if (!stage.pose(u, m, m === 'IDLE' ? 1 : 0.45, face)) throw new Error(`${u} could not be drawn: ${stage.shelf.problem}`);
      sheet.drawImage(face.canvas, i * (w + 8), row * (h + 8));
      face.canvas.width = 232; face.canvas.height = 248;
      stage.pose(u, m, m === 'IDLE' ? 1 : 0.45, face);
      if (i < 4) sheet.drawImage(face.canvas, moods.length * (w + 8), row * (h + 8) + i * 125, 116, 124);
    });
  }
  return sheet.canvas.toDataURL('image/jpeg', 0.9);
}, [names.split(','), moods.split(',')]);
writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
