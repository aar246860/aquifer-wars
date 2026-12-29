// Close pictures of the figures, as the turntable of the choice screen draws them: node scripts/corridor/look.mjs <server> <hero,hero> <out folder> [front|all|face|blow]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [server, who, out, what = 'all'] = process.argv.slice(2), IDS = ['eos', 'zhou', 'null', 'mist', 'lin', 'shen', 'mesh', 'pinn', 'lurker', 'tide'];
// The way it looks, height of the viewer, distance, middle, walking speed, blow: seconds after it has begun.
const VIEWS = {
  all: [{ yaw: -0.5 }, { yaw: -1.7 }, { yaw: 2.6 }, { yaw: 0.6, tall: 0.96, aim: 30 }, { yaw: -0.9, v: 130, t: 1.13 }].map((v) => ({ near: 1.75, ...v })), front: [{ yaw: -0.5, near: 1.8 }], face: [{ yaw: -0.45, near: 4.4, aim: 53 }, { yaw: 0.75, near: 4.4, aim: 53 }],
  blow: [[-1, 0.09], [-1, 0.16], [-1, 0.24], [3, 0.3], [3, 0.62]].map(([slot, t]) => ({ yaw: -0.85, near: 1.4, slot, t })),
}[what];
mkdirSync(out, { recursive: true }); const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] }), W = 420, H = 560;
const page = await browser.newPage({ viewport: { width: W * VIEWS.length, height: H } }); page.on('pageerror', (e) => console.error(e.stack)); page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
await page.route('**/look.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><style>body{margin:0;display:flex;background:#1a2127}img{display:block}</style>' })); await page.goto(`${server}/look.html`);
for (const id of who === 'ten' ? IDS : who.split(',')) {
  await page.evaluate(async ([h, views, w, hh]) => {
    document.body.replaceChildren(); const { Turntable } = await import('/src/modes/corridor/gl/turntable.ts'), t = new Turntable(); t.canvas.width = w * 2; t.canvas.height = hh * 2; t.spin = false; await t.show(h);
    for (const v of views) {
      t.yaw = v.yaw; t.tall = v.tall ?? 0.2; t.near = v.near ?? 1; t.aim = v.aim ?? 36; t.walk(v.v ?? 0); t.act = 0; t.actor.reset(); t.draw(); for (let i = 0; i < 60; i++) t.step(1 / 60); if (v.slot !== undefined) t.strike(v.slot); for (let i = 0; i < (v.t ?? 0) * 60; i++) t.step(1 / 60);
      t.draw(); const i = new Image(); i.src = t.canvas.toDataURL(); await i.decode(); i.width = w; document.body.append(i);
    }
    t.close();
  }, [IDS.indexOf(id), VIEWS, W, H]);
  await page.screenshot({ path: `${out}/${id}_${what}.png` }); console.log(id);
}
await browser.close();
