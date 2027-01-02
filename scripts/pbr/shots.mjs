// The same moments with one finish of the metal, as single pictures; sheet.py lays them side by side.
// node scripts/pbr/shots.mjs <home> <folder> [off|lite|full,...] [near,wide,phone,corridor]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fight, launch, look, open, picture, run, stageFight } from './arena.mjs';

const [home, out, metals = 'off,full', which = 'near,wide,phone'] = process.argv.slice(2), browser = await launch(), PAIRS = [['analyticals', 'numerics'], ['agents', 'stochastics']];
mkdirSync(out, { recursive: true });
/** Cuts a square of `size` px of the world around a place. */
const near = async (page, x, y, size, file) => {
  await look(page, x / 32, y / 32, 2.2);
  const whole = (await picture(page)).toString('base64');
  const cut = await page.evaluate(async ([data, wx, wy, s]) => {
    const g = window.__AW__, v = g.view(), i = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), k = i.width / v.w, c = Object.assign(document.createElement('canvas'), { width: 560, height: 560 }), q = c.getContext('2d'); q.imageSmoothingQuality = 'high';
    q.drawImage(i, (wx - s / 2 - v.camX) * k, (wy - s / 2 - v.camY) * k, s * k, s * k, 0, 0, 560, 560); return c.toDataURL();
  }, [whole, x, y, size]);
  writeFileSync(file, Buffer.from(cut.split(',')[1], 'base64'));
};
for (const metal of metals.split(',')) for (const sides of PAIRS) {
  if (which.includes('near')) {
    const page = await open(browser, { home, metal, sides }), spots = await stageFight(page, sides, [20, 25]);
    await page.evaluate(() => { const s = window.__AW__.sim; for (const u of [...s.units.values()]) s.units.delete(u.id); });
    const units = await page.evaluate((two) => {
      const s = window.__AW__.sim, KINDS = { analyticals: ['theis', 'mirror', 'tide', 'probe'], numerics: ['upwind', 'mesh', 'karst', 'rover'], agents: ['blackbox', 'pinn', 'graph', 'crawler'], stochastics: ['swarm', 'lurker', 'braid', 'seed'] };
      return two.flatMap((f, o) => KINDS[f].map((type, i) => { const u = s.spawnUnit(o, type, (o ? 22.6 : 17.4) * 32, (21 + i * 3.1) * 32); u.facing = u.pfacing = u.turret = u.pturret = o ? 2.6 : 0.5; s.issue({ c: 'hold', player: o, units: [u.id] }); return [type, u.x, u.y]; }));
    }, sides);
    // Nobody shoots: the sides have not moved yet.
    await page.evaluate(() => { const g = window.__AW__; g.renderer.bars = () => []; g.stage.update(1 / 24); });
    for (const [type, [[x, y]]] of Object.entries(spots)) await near(page, x, y - 10, 190, `${out}/near_${type}_${metal}.png`);
    for (const [type, x, y] of units) await near(page, x, y - 6, 92, `${out}/near_${type}_${metal}.png`);
    await page.context().close();
  }
  if (which.includes('wide')) {
    const page = await open(browser, { home, metal, sides }); await stageFight(page, sides); await fight(page); await look(page, 20, 25, 1); await run(page, 40);
    writeFileSync(`${out}/wide_${sides[0]}_${metal}.png`, await picture(page)); await page.evaluate(() => { const g = window.__AW__; g.paused = false; g.publish(); g.drawMinimap?.(g.last); });
    await page.waitForTimeout(200); await page.screenshot({ path: `${out}/screen_${sides[0]}_${metal}.png` }); await page.context().close();
  }
  if (which.includes('phone')) {
    const page = await open(browser, { home, metal, sides, size: [844, 390], dpr: 3, touch: true }); await stageFight(page, sides); await fight(page); await look(page, 20, 25, 0.9); await run(page, 40);
    await page.waitForTimeout(200); await page.screenshot({ path: `${out}/phone_${sides[0]}_${metal}.png` }); await page.context().close();
  }
}
if (which.includes('corridor')) for (const metal of metals.split(',')) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await page.addInitScript(() => { let d = 7; Math.random = () => ((d = (Math.imul(d, 1664525) + 1013904223) >>> 0) / 4294967296); });
  await page.goto(`${home}/?corridor&debug&unlock&picks=eos,zhou,mesh,null,pinn,mist&metal=${metal}`); await page.waitForFunction(() => window.__CORRIDOR__?.frames > 3, null, { timeout: 90_000 });
  // Both sides' stones, drawn from where a hero would stand before them.
  for (const [name, team, i] of [['core', 0, 0], ['tower', 0, 2], ['core', 1, 0], ['tower', 1, 2]]) {
    await page.evaluate(([t, n]) => { const m = window.__CORRIDOR__, w = m.world; m.paused = true; const s = w.units.filter((u) => u.id >= 22 && u.team === t)[n], me = w.units[m.me]; me.x = me.px = s.x + (t ? -60 : 60); me.y = me.py = s.y + 70; for (let k = 0; k < 60; k++) m.view.draw(1, 1 / 60, false); }, [team, i]);
    await page.waitForTimeout(600); await page.screenshot({ path: `${out}/corridor_${name}${team}_${metal}.png` });
  }
  await page.context().close();
}
await browser.close();
