/**
 * Pictures of the stage of the factions, for whoever is sculpting: node scripts/stage-look.mjs <port> <out.jpg> [chosen] [seconds] [width] [height]
 * Needs the dev server on that port and a graphics card.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [port, out, chosen = 'numerics', seconds = '2', w = '1280', h = '540', close = ''] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 900)); });
page.on('pageerror', (e) => console.log(String(e).slice(0, 500)));
await page.goto(`http://localhost:${port}/package.json`);
const facts = await page.evaluate(async ([chosen, seconds, w, h, close]) => {
  document.body.style.cssText = 'margin:0;background:#000'; document.body.textContent = '';
  const { StageRenderer } = await import('/src/ui/shell/stage/renderer.ts'), stage = new StageRenderer();
  document.body.append(stage.canvas);
  stage.canvas.style.cssText = `position:absolute;${close ? `transform-origin:${close};transform:scale(2.2);` : ''}width:${w}px;height:${h}px`;
  stage.resize(w, h, close ? 2 : 1);
  stage.choose(chosen);
  await Promise.all(['analyticals', 'numerics', 'agents', 'stochastics'].map((f) => stage.add(f)));
  const start = performance.now(), took = [];
  await new Promise((done) => { let last = start; const loop = (now) => { stage.frame(now); took.push(now - last); last = now; if (now - start > seconds * 1000) done(); else requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
  took.sort((a, b) => a - b);
  window.STAGE = stage;
  return { memory: (stage.memory / 1e6).toFixed(1), triangles: stage.triangles, cost: stage.cost.toFixed(2), median: took[took.length >> 1].toFixed(1), p95: took[Math.floor(took.length * 0.95)].toFixed(1), size: [stage.canvas.width, stage.canvas.height], place: stage.place(chosen) };
}, [chosen, Number(seconds), Number(w), Number(h), close]);
console.log(JSON.stringify(facts));
writeFileSync(out, await page.screenshot({ type: 'jpeg', quality: 92 }));
await browser.close();
