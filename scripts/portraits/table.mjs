/**
 * Pictures of the painted portraits: every figure in every mood, one sheet for each faction, and one with all twenty at the size of the console.
 *   node scripts/portraits/table.mjs [ids]        needs the dev server and a graphics card
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const only = process.argv.slice(2);
const CAST = {
  analyticals: ['probe', 'theis', 'mirror', 'tide', 'axiom'], numerics: ['rover', 'upwind', 'mesh', 'karst', 'command'],
  agents: ['crawler', 'blackbox', 'pinn', 'graph', 'datalake'], stochastics: ['seed', 'swarm', 'lurker', 'braid', 'prior'],
};
const OWN = { analyticals: 'fracture', numerics: 'heat', agents: 'ood', stochastics: 'exposed' };
/** Seconds after the mood began. */
const MOODS = [['IDLE', '待機', 1], ['SELECT', '選取', 0.9], ['MOVE', '移動', 0.35], ['ATTACK', '攻擊', 0.4], ['ANNOYED', '不耐煩', 0.55], ['WARNING', '警告', 0.35], ['ULTIMATE', '王牌', 0.7]];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5188}/?debug&scenario=portraits-preview`);
await page.waitForFunction(() => window.__BUSTS__?.ready, null, { timeout: 60_000 });
const sheet = (rows, moods, size, small) => page.evaluate(async ({ rows, moods, size: [w, h], small }) => {
  const stage = window.__BUSTS__, gap = 8, foot = small ? 132 : 0, face = document.createElement('canvas').getContext('2d'), out = document.createElement('canvas').getContext('2d');
  out.canvas.width = (w + gap) * moods.length + gap; out.canvas.height = (h + foot + gap) * rows.length + 40 + gap;
  out.fillStyle = '#14171A'; out.fillRect(0, 0, out.canvas.width, out.canvas.height); out.imageSmoothingQuality = 'high'; out.fillStyle = '#F2EFE9'; out.font = '700 22px "Noto Sans TC", sans-serif';
  moods.map((m) => m[1]).forEach((t, i) => out.fillText(t, gap + i * (w + gap), 28));
  for (const [row, { unit, own }] of rows.entries()) {
    const y = 40 + row * (h + foot + gap);
    await stage.shelf.want(unit);
    moods.forEach(([m, , age], i) => {
      const x = gap + i * (w + gap), o = { trouble: m === 'WARNING' ? own : undefined };
      const draw = (dw, dh, tx, ty, drawn = false) => {
        face.canvas.width = Math.max(232, dw); face.canvas.height = Math.max(248, dh);
        if (stage.pose(unit, m, age, face, { ...o, drawn }) === drawn) throw new Error(`${unit} ${m}`);
        out.drawImage(face.canvas, tx, ty, dw, dh);
      };
      draw(w, h, x, y);
      // As large as in the console, and beside it the drawn portrait that takes over without a graphics card.
      if (small) { draw(116, 124, x, y + h + 6); draw(116, 124, x + 124, y + h + 6, true); }
    });
  }
  stage.release();
  return out.canvas.toDataURL('image/jpeg', 0.92);
}, { rows, moods, size, small });
const save = (name, url) => writeFileSync(`artifacts/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
if (only.length) save('portraits-table-only', await sheet(only.map((unit) => ({ unit, own: OWN[Object.keys(CAST).find((f) => CAST[f].includes(unit))] })), MOODS, [348, 372], false));
else {
  for (const [f, units] of Object.entries(CAST)) save(`portraits-table-${f}`, await sheet(units.map((unit) => ({ unit, own: OWN[f] })), MOODS, [348, 372], true));
  save('portraits-table-all', await sheet(Object.entries(CAST).flatMap(([f, units]) => units.map((unit) => ({ unit, own: OWN[f] }))), MOODS, [174, 186], false));
}
await browser.close();
