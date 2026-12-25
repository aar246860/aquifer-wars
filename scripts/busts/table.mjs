/**
 * Pictures of the sculpted portraits: every figure in every mood, one sheet for each faction, and one with all sixteen at the size of the console.
 *   node scripts/busts/table.mjs [folder with ref-<name>.jpg]        needs the dev server and a graphics card
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [refs = ''] = process.argv.slice(2);
const CAST = {
  analyticals: ['probe', 'theis', 'mirror', 'axiom'], numerics: ['rover', 'upwind', 'mesh', 'command'],
  agents: ['crawler', 'blackbox', 'pinn', 'datalake'], stochastics: ['seed', 'swarm', 'lurker', 'prior'],
};
const OWN = { analyticals: 'fracture', numerics: 'heat', agents: 'ood', stochastics: 'exposed' };
/** Seconds after the mood began. */
const MOODS = [['IDLE', '待機', 1], ['SELECT', '選取', 0.9], ['MOVE', '移動', 0.35], ['ATTACK', '攻擊', 0.4], ['ANNOYED', '不耐煩', 0.55], ['WARNING', '警告', 0.35], ['ULTIMATE', '王牌', 0.7]];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(`http://localhost:${process.env.AW_PORT ?? 5188}/?debug&scenario=portraits-preview`);
await page.waitForFunction(() => window.__BUSTS__?.ready, null, { timeout: 60_000 });
const picture = (u) => { const f = `${refs}/ref-${u}.jpg`; return refs && existsSync(f) ? `data:image/jpeg;base64,${readFileSync(f).toString('base64')}` : null; };
const sheet = (rows, moods, size, small) => page.evaluate(async ({ rows, moods, size: [w, h], small }) => {
  const stage = window.__BUSTS__, gap = 8, foot = small ? 132 : 0, withRef = rows.some((r) => r.ref), first = withRef ? 1 : 0, face = document.createElement('canvas').getContext('2d'), out = document.createElement('canvas').getContext('2d');
  out.canvas.width = (w + gap) * (moods.length + first) + gap; out.canvas.height = (h + foot + gap) * rows.length + 40 + gap;
  out.fillStyle = '#14171A'; out.fillRect(0, 0, out.canvas.width, out.canvas.height); out.imageSmoothingQuality = 'high'; out.fillStyle = '#F2EFE9'; out.font = '700 22px Bahnschrift, "Microsoft JhengHei UI"';
  [...(withRef ? ['參考圖'] : []), ...moods.map((m) => m[1])].forEach((t, i) => out.fillText(t, gap + i * (w + gap), 28));
  for (const [row, { unit, own, ref }] of rows.entries()) {
    const y = 40 + row * (h + foot + gap);
    if (ref) { const p = await createImageBitmap(await (await fetch(ref)).blob()), k = Math.max(w / p.width, h / p.height); out.save(); out.beginPath(); out.rect(gap, y, w, h); out.clip(); out.drawImage(p, gap + (w - p.width * k) / 2, y + (h - p.height * k) / 2, p.width * k, p.height * k); out.restore(); }
    await stage.shelf.want(unit);
    moods.forEach(([m, , age], i) => {
      const x = gap + (i + first) * (w + gap), o = { trouble: m === 'WARNING' ? own : undefined };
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
for (const [f, units] of Object.entries(CAST)) save(`portraits-table-${f}`, await sheet(units.map((unit) => ({ unit, own: OWN[f], ref: picture(unit) })), MOODS, [348, 372], true));
save('portraits-table-all', await sheet(Object.entries(CAST).flatMap(([f, units]) => units.map((unit) => ({ unit, own: OWN[f] }))), MOODS, [174, 186], false));
await browser.close();
