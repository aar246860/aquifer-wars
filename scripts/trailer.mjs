/**
 * Films the trailer in the real game, frame by frame, and mixes its sound. Nothing in src/ is changed or built.
 *   node scripts/trailer.mjs [reels|landscape] [--lang en|zh]      both films and their covers, into artifacts/
 *     --sound            mix the sound again and put it under the films that are there
 *     --stills 1.2,30    only pictures of these seconds, into artifacts/trailer/
 *     --from 9 --to 14   films only the shots in between again, the others stay as they were (English only)
 *     --draft            on the graphics card, which is faster (English only)
 * The page gets a clock and dice of its own, so the same shot always comes out the same. Needs ffmpeg.
 * The Chinese film shows the drawn picture, as it was made; the English one the lit picture, with sprites baked for its size:
 *   node scripts/stage2/bake.mjs "" "" artifacts/trailer/atlas 3
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { MIXER, OVERLAY_EN, STYLE_EN } from './trailer.page.mjs';
import { blow, drop, riser } from './trailer.sound.mjs';

const args = process.argv.slice(2).flatMap((a) => (a.startsWith('--') ? a.split('=') : [a])), flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] ?? ''; };
const EN = flag('--lang') === 'en';
const { CALL, CAPTIONS, COLOR, COVER_AT, DUCK, FLASHES, FORMATS, INTROS, LABELS = {}, LENGTH, MADE = [], MUSIC, SAFE, SHOTS, TAGLINE, TITLE } = await import(EN ? './trailer.shots.en.mjs' : './trailer.shots.mjs');
const named = Object.keys(FORMATS).filter((f) => args.includes(f)), formats = named.length > 0 ? named : Object.keys(FORMATS);
const STEPS = 60, RATE = 48000, WORK = EN ? 'artifacts/trailer/en' : 'artifacts/trailer', ATLAS = 'artifacts/trailer/atlas', GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
/** Seconds that are played out before a shot, so that shots in flight, fire and smoke are there. */
const WARM = 1;
mkdirSync(WORK, { recursive: true });

// ---- in the page ---------------------------------------------------------------------------------

/** Before anything else runs: time, dice and frames come from here once `own` is set. */
const CLOCK = () => {
  let t = 0, s = 1, n = 0;
  const waiting = new Map(), real = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
  const film = window.__film = {
    own: false,
    seed: (v) => { s = v; },
    step: (ms) => { t += ms; const now = [...waiting.values()]; waiting.clear(); for (const f of now) f(t); },
    painted: () => new Promise((done) => { real(() => real(done)); }),
  };
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  performance.now = () => t;
  window.requestAnimationFrame = (f) => { if (!film.own) return real(() => f(t)); waiting.set(--n, f); return n; };
  window.cancelAnimationFrame = (i) => { if (!waiting.delete(i)) cancel(i); };
};

/** Sets the scene and runs it up to the first frame. Returns the tick at which the event comes, or the one it has reached. */
const PREPARE = async ({ shot, zoom }) => {
  const g = window.__AW__, film = window.__film, TICKS = 24;
  film.own = true;
  await film.painted();
  film.seed(7);
  g.frame = 0; g.acc = 0; g.phase = 'playing';
  const issue = (c) => g.sim.issue({ player: 0, ...c });
  if (shot.match) {
    const { createAi } = await import('/src/ai/index.ts'), { faction, opponent, seed } = shot.match;
    const both = [createAi(faction, 0, seed + 100), createAi(opponent, 1, seed)], step = g.sim.step.bind(g.sim);
    g.ai = null;
    g.sim.step = () => { for (const a of both) a.update(g.sim); step(); };
  } else if (shot.stage === 'pumping') {
    g.ai = null;
    const wells = [[2, 40], [3, 42], [6, 43]].map(([x, y]) => g.sim.wells.find((w) => w.tx === x && w.ty === y));
    g.sim.spawnBuilding(0, 'axiom', 8, 37, true);
    for (const w of wells) for (let i = 0; i < 5; i++) { const u = g.sim.spawnUnit(0, 'probe', w.x + 40, w.y - 40 + i * 14); issue({ c: 'gather', units: [u.id], target: w.id }); }
    film.wells = wells;
  } else if (shot.stage === 'finale') {
    // Everybody against everybody, for the title.
    g.ai = null;
    const put = (owner, type, n, x, y, dx, dy) => { for (let i = 0; i < n; i++) { const u = g.sim.spawnUnit(owner, type, x * 32 + (i % 3) * dx, y * 32 + Math.floor(i / 3) * dy); u.facing = u.turret = owner ? Math.PI : 0; issue({ c: 'amove', player: owner, units: [u.id], x: (owner ? 17 : 25) * 32, y: u.y }); } };
    put(0, 'theis', 9, 15.2, 22.8, 40, 34); put(0, 'mirror', 1, 13.9, 23.2, 0, 0); put(0, 'mirror', 1, 13.9, 25.2, 0, 0); put(0, 'blackbox', 6, 15.6, 26.4, 44, 42); put(0, 'pinn', 1, 14.2, 27.2, 0, 0);
    put(1, 'mesh', 3, 24.4, 22.8, 62, 0); put(1, 'upwind', 9, 21.8, 24, 36, 32); put(1, 'swarm', 12, 21.6, 27, 32, 26); put(1, 'lurker', 2, 25.6, 27.6, 60, 0);
  }
  if (shot.cast) {
    // The launch belongs to the simulation: it comes at its tick, whether that is seen or not.
    const launch = g.sim.tick + Math.round(shot.castAt * TICKS), step = g.sim.step.bind(g.sim);
    g.sim.step = () => { if (g.sim.tick === launch) issue({ c: 'ultimate', x: shot.cast[0], y: shot.cast[1] }); step(); };
  }
  // What happens, and when on the film: picture and sound must tell the same.
  const last = g.sim.step.bind(g.sim);
  film.log = [];
  g.sim.step = () => { last(); if (film.at !== undefined) for (const e of g.sim.events) film.log.push(`${e.e} ${film.at.toFixed(2)}`); };
  const run = (n) => { for (let i = 0; i < n; i++) g.sim.step(); };
  if (shot.first === undefined) {
    if (!shot.on) return g.sim.tick;
    const late = g.sim.tick + TICKS * 200;
    do { if (g.sim.tick > late) throw new Error(`no ${shot.on[0]}`); run(1); } while (!g.sim.events.some((e) => e.e === shot.on[0]));
    return g.sim.tick;
  }
  // `exact`: with the part of a tick that is left over, so that picture and sound agree wherever each of them begins.
  const begin = shot.first - TICKS * shot.warm * (shot.speed ?? 1), whole = shot.exact ? Math.floor(begin + 1e-6) : Math.round(begin);
  run(Math.max(0, whole - g.sim.tick));
  if (shot.exact) g.acc = (Math.max(0, begin - whole) + 0.001) / TICKS;
  const fog = g.sim.fog[0];
  fog.beginUpdate = () => { fog.version++; };
  fog.state.fill(2);
  // Two more factions have come. Opening waits for frames, which only real time gives.
  if (g.stageMode === 'force' && shot.stage === 'finale') { g.closeStage(); film.own = false; await g.openStage(); film.own = true; await film.painted(); film.seed(7); }
  if (g.stageMode === 'force' && !g.stage) throw new Error('no lit picture');
  Object.defineProperty(g.camera, 'most', { get: () => 9 });
  g.camera.chosen = zoom / g.camera.standard;
  g.camera.now = zoom;
  return g.sim.tick;
};

/** The words, the face and the gauges over the picture, for one moment of the film. */
const OVERLAY = ({ upright, bottom, captions, intros, color, flashes }) => {
  const layer = document.createElement('div');
  layer.id = 'words';
  document.body.append(layer);
  const add = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; layer.append(e); return e; };
  const line = (c, cls, tint) => { const e = add(cls, `<b>${c.zh}</b><i>${c.en}</i>`); e.style.setProperty('--c', color[tint]); return { ...c, e }; };
  const words = [...captions.map((c) => line(c, `cap${c.voice ? ' voice' : ''}`, c.voice ?? c.of ?? 'plain')), ...intros.map((c) => line(c, 'name', c.faction))];
  const flash = add('flash', ''), face = document.querySelector('.comms'), gauges = [];
  const smooth = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
  document.documentElement.dataset.shape = upright ? 'upright' : 'wide';
  window.__film.paint = (t) => {
    const during = (c) => t >= c.from - 1e-6 && t < c.to - 1e-6;
    for (const w of words) {
      w.e.style.display = during(w) ? '' : 'none';
      w.e.style.opacity = smooth((t - w.from) / 0.18 + 0.15) * smooth((w.to - t) / 0.12);
      w.e.style.transform = `translateX(${Math.round((1 - smooth((t - w.from) / 0.22 + 0.1)) * -28)}px)`;
    }
    const who = intros.find(during);
    face.style.display = who ? 'block' : 'none';
    if (who) face.style.borderColor = color[who.faction];
    flash.style.opacity = Math.max(0, ...flashes.map((f) => (t >= f - 1e-6 ? 0.55 * Math.exp(-(t - f) / 0.07) : 0)));
    const g = window.__AW__, zoom = g.camera.now;
    for (const [i, w] of (window.__film.wells ?? []).entries()) {
      const e = gauges[i] ??= add('gauge', '<u></u><span></span>'), level = Math.max(0, w.head);
      e.style.left = `${Math.round((w.x - g.camX) * zoom)}px`; e.style.top = `${Math.round((w.y - g.camY) * zoom)}px`;
      e.style.visibility = e.offsetTop + e.offsetHeight > bottom ? 'hidden' : '';
      e.lastChild.textContent = `水位 ${Math.round(level)}`;
      e.firstChild.style.width = `${level}%`;
      e.style.setProperty('--w', level > 60 ? '#58C7F2' : level > 35 ? '#F2C14E' : '#FF6B4A');
    }
  };
};

const FONTS = '"Bahnschrift","Microsoft JhengHei",sans-serif';
const STYLE = `
  .topbar, .console > :not(.comms), .field > :not(canvas) { display: none !important; }
  .shell { grid-template-rows: 0 minmax(0, 1fr) 0 !important; } .shell > .field { grid-row: 2; } .console { display: contents !important; }
  .comms { position: fixed !important; box-sizing: content-box; width: auto !important; height: auto !important; padding: 0 !important; border: 4px solid; box-shadow: 0 8px 32px #000a; z-index: 5; display: none; }
  .comms canvas { width: 348px !important; height: 372px !important; } .comms .caption { display: none !important; }
  #words { position: fixed; inset: 0; z-index: 9; pointer-events: none; overflow: hidden; font-family: ${FONTS}; color: #fff; }
  #words i { display: block; font-style: normal; } #words b { display: block; font-weight: 700; }
  .cap, .name { position: absolute; white-space: nowrap; background: #0a0e12d9; border-left: 8px solid var(--c); padding: 14px 28px 16px 22px; }
  .cap b { font-size: 58px; line-height: 1.25; } .cap i { font-size: 32px; line-height: 1.3; color: #c9d3d8; letter-spacing: .5px; }
  .voice b { font-size: 50px; } .voice i { font-size: 30px; }
  .name b { font-size: 70px; line-height: 1.2; color: var(--c); } .name i { font-size: 36px; line-height: 1.3; color: #dfe6e9; }
  .flash { position: absolute; inset: 0; background: #fff; }
  .gauge { position: absolute; width: 150px; margin: -104px 0 0 -75px; padding: 4px 0 8px; background: #0a0e12cc; text-align: center; font-size: 26px; font-weight: 700; color: var(--w); }
  .gauge u { position: absolute; left: 0; bottom: 0; height: 6px; background: var(--w); }
  [data-shape=upright] .cap { left: 65px; top: 290px; } [data-shape=upright] .voice { left: 429px; top: 536px; } [data-shape=upright] .name { left: 429px; top: 290px; } [data-shape=upright] .comms { left: 65px; top: 290px; }
  [data-shape=wide] .cap { left: 96px; bottom: 96px; } [data-shape=wide] .voice { left: 460px; bottom: 96px; } [data-shape=wide] .name { left: 460px; bottom: 316px; } [data-shape=wide] .comms { left: 96px; bottom: 96px; }
`;

// ---- filming -------------------------------------------------------------------------------------

const lerp = (from, to, k) => from + (to - from) * k;
/** What the game would hear of a recording (Audio.hear in src/audio/audio.ts), sixty times a second. It moves the mouth. */
function hearing(x) {
  const N = 1024, HZ = RATE / N, TOP = 180, window = Float64Array.from({ length: N }, (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / N) + 0.08 * Math.cos((4 * Math.PI * i) / N));
  const smooth = new Float64Array(TOP), bins = new Float64Array(TOP), out = [], clamp = (v) => Math.min(1, Math.max(0, v));
  const band = (from, to) => { const a = Math.max(1, Math.round(from / HZ)), b = Math.min(TOP, Math.max(a + 1, Math.round(to / HZ))); let sum = 0; for (let i = a; i < b; i++) sum += bins[i]; return sum / (b - a); };
  for (let end = 0; end < x.length / 2; end += RATE / STEPS) {
    for (let k = 1; k < TOP; k++) {
      let re = 0, im = 0;
      for (let i = 0; i < N; i++) { const o = end - N + i; if (o < 0) continue; const v = (x[2 * o] + x[2 * o + 1]) * 0.325 * window[i], a = (2 * Math.PI * ((k * i) % N)) / N; re += v * Math.cos(a); im -= v * Math.sin(a); }
      smooth[k] = 0.35 * smooth[k] + (0.65 * Math.hypot(re, im)) / N;
      bins[k] = clamp((20 * Math.log10(smooth[k] + 1e-12) + 75) / 57);
    }
    const low = clamp((band(200, 900) - 0.22) * 1.9), high = clamp((band(1500, 6000) - 0.12) * 2.2);
    out.push({ low, high, level: Math.max(low, high * 0.6), bars: Array.from({ length: 16 }, (_, i) => clamp((band(140 * 1.27 ** i, 140 * 1.27 ** (i + 1)) - 0.15) * 1.6)) });
  }
  return out;
}
/** The voice at a moment of the film, or null while nobody speaks. */
const voiceAt = (intro, t) => (t >= intro.begins - 0.02 && t <= intro.ends ? intro.heard[Math.round((t - intro.at) * STEPS)] ?? null : null);

async function open(browser, base, shot, size, lit = false) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { console.error(`page: ${e.message}`); process.exitCode = 1; });
  await page.addInitScript(CLOCK);
  // Sprites for this film are finer than those of the game.
  if (lit && existsSync(ATLAS)) await page.route(/assets\/stage2\/\w+\.(json|webp|avif)/, (route) => {
    const { pathname, search } = new URL(route.request().url()), name = pathname.split('/').at(-1);
    if (/[?&]url/.test(search)) return route.continue();
    const body = readFileSync(`${ATLAS}/${name}`);
    return route.fulfill(name.endsWith('json') ? { contentType: 'text/javascript', body: `export default ${body}` } : { contentType: `image/${name.split('.')[1]}`, body });
  });
  await page.goto(`${base}/?debug&stage2=${lit ? 'force' : 'off'}&${shot.url}`);
  await page.waitForFunction(() => window.__AW__?.canvas && document.querySelector('.comms canvas'), null, { polling: 50 });
  if (lit) await page.waitForFunction(() => window.__AW__.stage, null, { polling: 50, timeout: 180_000 });
  return page;
}

/** `pre` seconds of the scene are wanted before the shot begins. A `blind` page is only listened to. */
async function scene(browser, base, shot, upright, pre = 0, blind = false) {
  // The sculpted portraits want a graphics card.
  const intro = blind ? undefined : INTROS.find((i) => i.from === shot.from), f = upright ? FORMATS.reels : FORMATS.landscape, page = await open(intro ? faces : browser, base, shot, { width: f.w, height: f.h }, EN && !blind);
  await page.addStyleTag({ content: EN ? STYLE + STYLE_EN : STYLE });
  await page.evaluate(() => document.fonts.ready);
  // The game measures its canvas on a real frame.
  await page.waitForTimeout(800);
  if (intro) await page.evaluate(async (i) => {
    // The face of that unit, moved by the clock of the film and by the recording.
    const talk = window.__film.talk = { t: 0, voice: null }, g = window.__AW__, shelf = window.__SHELF__, who = i.subject;
    await shelf.want(who);
    if (!shelf.has(who)) throw new Error(`no sculpted portrait: ${shelf.problem}`);
    g.audio.hear = () => talk.voice;
    // It is not on the page yet, and nobody asks for its size again in time.
    Object.defineProperty(g.face, 'size', { get: () => ({ w: 348, h: 372 }), set: () => {} });
    g.comms.view = () => ({ mood: 'IDLE', faction: i.faction, rank: i.rank, subject: i.subject, foe: false, trouble: null, caption: '', line: '', name: '', talking: !!talk.voice, time: talk.t + 4, age: 9, answered: 9, opened: talk.t, converged: false });
  }, { faction: intro.faction, rank: intro.rank, subject: intro.subject });
  await page.evaluate(PREPARE, { shot: { ...shot, exact: EN, first: shot.first - pre * 24 * (shot.speed ?? 1) }, zoom: shot.zoom[upright ? 0 : 1] });
  await page.evaluate(EN ? OVERLAY_EN : OVERLAY, { upright, bottom: upright ? SAFE.bottom : Infinity, captions: CAPTIONS, intros: INTROS.map(({ x, heard, ...i }) => i), color: COLOR, flashes: FLASHES, call: CALL, labels: LABELS, title: shot.title ? { plate: PLATE, from: shot.from, to: shot.to } : null });
  const path = shot.see[upright ? 0 : 1], a = path[0], b = path[1] ?? a, ms = (1000 / STEPS) * (shot.speed ?? 1);
  const look = (t) => { const k = (t - shot.from) / (shot.to - shot.from); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; };
  await page.evaluate(([x, y, ms, n]) => { for (let i = 0; i < n; i++) { window.__AW__.centerOn(x, y); window.__film.step(ms); } window.__film.seed(11); }, [...a, ms, Math.round(shot.warm * STEPS)]);
  /** Moves the game by a sixtieth of a second and paints the words for that moment. */
  const advance = (t, show) => page.evaluate(async ([x, y, ms, t, show, talk]) => {
    window.__AW__.centerOn(x, y);
    if (talk) Object.assign(window.__film.talk, talk);
    window.__film.at = t;
    window.__film.step(ms);
    window.__film.paint(t);
    if (talk && show && document.querySelector('.comms canvas').dataset.look !== 'sculpted') throw new Error('the portrait is not the sculpted one');
    if (show) await window.__film.painted();
  }, [...look(t), ms, t, show, intro ? { t: t - shot.from, voice: voiceAt(intro, t) } : null]);
  return { page, advance, look, ms };
}

/** Finds the tick at which every shot begins; those tied to an event need a rehearsal. */
async function rehearse(browser, base) {
  await Promise.all(SHOTS.filter((s) => !s.end).map(async (shot) => {
    // A staged battle cannot be run back to before it began.
    shot.warm = EN && shot.start !== undefined && !shot.match ? Math.min(WARM, Math.max(0.1, shot.start / (shot.speed ?? 1) - Math.max(shot.lead ?? 0, (shot.mix?.time ?? 0) / 2) - 0.05)) : WARM;
    const page = await open(browser, base, shot, { width: 640, height: 480 }), tick = await page.evaluate(PREPARE, { shot, zoom: 1 });
    await page.close();
    // Staged battles have already run for a moment when they open.
    shot.first = shot.on ? tick - Math.round((shot.on[1] - shot.from) * (shot.speed ?? 1) * 24) : tick + Math.round(shot.start * 24);
  }));
}

// ---- the end card --------------------------------------------------------------------------------

/** The scene of the cover picture, drawn anew in the size of the film. Kept, because it takes half a minute. */
async function backdrop(w, h) {
  const file = `${WORK}/backdrop-${w}x${h}.png`, glsl = new URL('./cover.glsl', import.meta.url);
  if (!existsSync(file) || statSync(file).mtimeMs < statSync(glsl).mtimeMs) {
    const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<style>body{margin:0;background:#07090b}canvas{position:absolute;inset:0;width:${w}px;height:${h}px}.glow{filter:brightness(.62) contrast(2.6) blur(${Math.round(w / 75)}px);mix-blend-mode:screen;opacity:.34}</style><canvas id="scene"></canvas><canvas id="glow" class="glow"></canvas>`);
    await page.evaluate(async ([text, w, h]) => {
      const canvas = document.querySelector('#scene'), gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
      canvas.width = w; canvas.height = h;
      const program = gl.createProgram();
      for (const [kind, code] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, text]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, code); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program); gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.viewport(0, 0, w, h); gl.uniform2f(gl.getUniformLocation(program, 'size'), w, h); gl.enable(gl.SCISSOR_TEST);
      // Small tiles: one long draw call would make the driver give up.
      for (let y = 0; y < h; y += 90) for (let x = 0; x < w; x += 120) {
        gl.scissor(x, y, 120, 90); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        await new Promise((done) => { setTimeout(done); });
      }
      const glow = document.querySelector('#glow'); glow.width = w / 4; glow.height = h / 4;
      glow.getContext('2d').drawImage(canvas, 0, 0, w / 4, h / 4);
    }, [readFileSync(glsl, 'utf8'), w * 2, h * 2]);
    await page.screenshot({ path: file });
    await browser.close();
  }
  return `data:image/png;base64,${readFileSync(file).toString('base64')}`;
}

/** The name plate of the cover. */
const PLATE = `<svg viewBox="222 452 756 156"><defs>
  <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#272d33"/><stop offset=".5" stop-color="#171b20"/><stop offset="1" stop-color="#0e1114"/></linearGradient>
  <linearGradient id="edge"><stop offset="0" stop-color="#2fe0cf"/><stop offset=".3" stop-color="#56636b"/><stop offset=".7" stop-color="#6b5d54"/><stop offset="1" stop-color="#ff7a24"/></linearGradient>
  <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".52" stop-color="#dfe4e6"/><stop offset=".54" stop-color="#b9c1c5"/><stop offset="1" stop-color="#eef1f2"/></linearGradient></defs>
  <path d="M238 456H962L974 480V580L962 604H238L226 580V480Z" fill="url(#plate)" stroke="url(#edge)" stroke-width="3"/>
  <text x="600" y="${TAGLINE ? 541 : 566}" text-anchor="middle" textLength="${TAGLINE ? 640 : 690}" font-family="Bahnschrift" font-weight="700" font-size="${TAGLINE ? 92 : 102}" fill="url(#steel)">${TITLE}</text>
  <text x="600" y="587" text-anchor="middle" font-family="Microsoft JhengHei" font-weight="700" font-size="32" letter-spacing="3" fill="#e9edee">${TAGLINE ?? ''}</text></svg>`;

async function endCard(browser, upright, shot) {
  const f = upright ? FORMATS.reels : FORMATS.landscape, wide = await backdrop(1920, 1080), tall = upright ? await backdrop(1080, 1920) : null;
  const page = await browser.newPage({ viewport: { width: f.w, height: f.h } });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; width: ${f.w}px; height: ${f.h}px; overflow: hidden; background: linear-gradient(90deg, #15272b, #26201c); position: relative; font-family: ${FONTS}; }
    img, #beam, #white, #black { position: absolute; } #beam, #white, #black { inset: 0; } #white { background: #fff; } #black { background: #000; }
    #tall { inset: 0; filter: brightness(.42) blur(14px); -webkit-mask: linear-gradient(transparent 22%, #000 45%); }
    #wide { ${upright ? 'left: 0; top: 300px; width: 1080px; height: 607px; -webkit-mask: linear-gradient(transparent, #000 14%, #000 74%, transparent 97%);' : 'inset: 0; width: 1920px; height: 1080px;'} }
    #beam { background: radial-gradient(ellipse ${upright ? '26% 34% at 50% 32%' : '15% 62% at 50% 30%'}, #d8fbff, #d8fbff66 40%, #d8fbff1c 72%, transparent); mix-blend-mode: screen; }
    #title { position: absolute; ${upright ? 'left: 95px; top: 868px; width: 855px;' : 'left: 495px; top: 748px; width: 930px;'} } svg { display: block; width: 100%; filter: drop-shadow(0 10px 24px #000c); overflow: visible; }
    #call { position: absolute; ${upright ? 'left: 95px; right: 130px; top: 1110px; font-size: 48px;' : 'left: 0; right: 0; top: 984px; font-size: 44px;'} text-align: center; color: #F4CD5C; font-weight: 700; letter-spacing: 1px; text-shadow: 0 2px 10px #000, 0 0 4px #000; white-space: nowrap; }
  </style>${tall ? `<img id="tall" src="${tall}">` : ''}<img id="wide" src="${wide}"><div id="beam"></div><div id="title">${PLATE}</div><div id="call">${CALL}</div><div id="white"></div><div id="black"></div>`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  const advance = (t, show) => page.evaluate(async ([t, from, to, show, last]) => {
    const smooth = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); }, $ = (id) => document.getElementById(id).style, s = t - from;
    $('wide').transform = `scale(${1 + 0.035 * (s / (to - from))})`;
    $('title').transform = `scale(${1.22 - 0.22 * smooth(s / 0.24)})`;
    $('title').opacity = smooth(s / 0.12);
    $('call').opacity = smooth((s - 1.2) / 0.25);
    $('beam').opacity = 0.12 + 0.75 * (t >= last - 1e-6 ? Math.exp(-(t - last) / 0.45) : 0);
    $('white').opacity = 0.55 * Math.exp(-s / 0.07);
    $('black').opacity = smooth((t - (to - 0.35)) / 0.33);
    if (show) await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
  }, [t, shot.from, shot.to, show, FLASHES.at(-1)]);
  return { page, advance };
}

/** Compares the events of a shot with those of its sound. */
async function agree(page, shot, name) {
  // Sound and transitions begin before the cut and end after it; what lies in between has to agree.
  const log = (await page.evaluate(() => window.__film.log)).filter((e) => { const t = Number(e.split(' ')[1]); return t > shot.from + 0.011 && t < shot.to - 0.011; }), heard = shot.log ??= log, off = log.findIndex((e, i) => e !== heard[i]);
  if (off >= 0 || log.length !== heard.length) throw new Error(`${name}, shot at ${shot.from} s: "${log[off]}" is heard as "${heard[off]}"`);
  return log;
}

/** On the upright film every word and face has to stay clear of what Instagram lays over it. Returns how far they reach. */
const reach = { top: Infinity, right: 0, bottom: 0 }, seen = { frames: 0, lines: 0 };
async function clear(page, t) {
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.cap, .name, .kin, .said, .comms, .gauge, #title, #call, .plate, .ask')].flatMap((e) => (e.matches('.kin') ? [e.querySelector('.row')] : [e])).filter((e) => e.offsetWidth > 0 && getComputedStyle(e).visibility !== 'hidden').map((e) => { const range = document.createRange(); range.selectNodeContents(e); const { top, right, bottom } = (e.id === 'call' || e.className === 'ask' ? range : e).getBoundingClientRect(); return { what: e.id || e.className || e.textContent, top, right, bottom, seen: Number(getComputedStyle(e).opacity) }; }));
  for (const b of boxes) {
    if (b.seen < 0.02 || (b.what === 'title' || b.what === 'plate') && t < 38.7) continue;
    if (b.top < SAFE.top || b.right > SAFE.right || b.bottom > SAFE.bottom) throw new Error(`${t.toFixed(2)} s: ${JSON.stringify(b)} is outside the safe area`);
    reach.top = Math.min(reach.top, b.top); reach.right = Math.max(reach.right, b.right); reach.bottom = Math.max(reach.bottom, b.bottom);
  }
}

/** Every line of the English film is there as a whole in every frame, or not at all: no piece of it moves, fades or is cut off by itself, and
 *  none stands while two shots are `torn` into each other. Returns how many lines were seen. */
async function whole(page, t, torn) {
  const lines = await page.evaluate(() => [...document.querySelectorAll('.kin, .said, .plate, .ask')].filter((e) => e.offsetWidth > 0 && Number(getComputedStyle(e).opacity) > 0).map((e) => {
    const inside = [...e.querySelectorAll('*')].filter((x) => x.localName !== 'u'), box = (e.querySelector('.row') ?? e).getBoundingClientRect(), style = getComputedStyle(e), wide = new DOMMatrix(style.transform).a;
    const loose = inside.some((x) => { const s = getComputedStyle(x); return x.style.opacity !== '' || x.style.transform !== '' || s.clipPath !== 'none' || s.maskImage !== 'none' || (s.overflow !== 'visible' && x.localName !== 'svg'); });
    return { text: e.textContent.trim(), loose: loose || style.clipPath !== 'none' || inside.some((x) => x.localName === 'b'), wide, off: box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight };
  }));
  for (const l of lines) if (torn || l.loose || l.off || l.wide < 0.9599 || l.wide > 1.0301) throw new Error(`${t.toFixed(2)} s: "${l.text}" is not whole: ${JSON.stringify({ ...l, torn })}`);
  return lines.length;
}

const picture = (page, type) => page.screenshot(type === 'png' ? { type } : { type, quality: 100 });

/** A JPEG has the colours of a photograph, a film wants those of a television. */
const TO_FILM = 'scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p,setsar=1';

async function film(browser, base, name) {
  const f = FORMATS[name], upright = name === 'reels', every = STEPS / f.fps;
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(f.fps), '-c:v', 'mjpeg', '-i', '-', '-vf', TO_FILM,
    '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-crf', '16', '-maxrate', f.rate, '-bufsize', `${2 * Number.parseInt(f.rate, 10)}M`, '-g', String(f.fps * 2),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', `${WORK}/${f.file}.video.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const ended = once(ff, 'close');
  let frames = 0;
  for (const shot of SHOTS) {
    const { page, advance } = shot.end ? await endCard(browser, upright, shot) : await scene(browser, base, shot, upright);
    for (let i = Math.round(shot.from * STEPS); i < Math.round(shot.to * STEPS); i++) {
      const show = i % every === 0;
      await advance(i / STEPS, show);
      if (!show) continue;
      if (upright) await clear(page, i / STEPS);
      if (!ff.stdin.write(await picture(page, 'jpeg'))) await once(ff.stdin, 'drain');
      frames++;
    }
    if (!shot.end) await agree(page, shot, name);
    await page.close();
    console.log(`${name} ${shot.to.toFixed(1)} s`);
  }
  ff.stdin.end();
  const [code] = await ended;
  if (code !== 0 || frames !== Math.round(LENGTH * f.fps)) throw new Error(`${name}: ffmpeg ${code}, ${frames} frames`);
}

/** Runs jobs side by side, a few at a time. */
async function pool(n, jobs) { const left = [...jobs]; await Promise.all(Array.from({ length: n }, async () => { while (left.length > 0) await left.shift()(); })); }

/** The English film: every shot goes into a folder of pictures, transitions are laid over them, and one run of ffmpeg makes the film. */
async function shoot(browser, base, name) {
  const f = FORMATS[name], upright = name === 'reels', every = STEPS / f.fps, only = [Number(flag('--from') ?? 0), Number(flag('--to') ?? LENGTH)], folder = (i) => `${WORK}/frames/${name}/${String(i).padStart(2, '0')}`, file = (i, step) => `${folder(i)}/${String(step).padStart(5, '0')}.jpg`;
  const half = (s) => (s?.mix ? Math.round((s.mix.time / 2) * f.fps) * every : 0), wanted = SHOTS.map((s, i) => ({ s, i })).filter(({ s }) => s.to > only[0] + 1e-6 && s.from < only[1] - 1e-6);
  await pool(flag('--draft') === null ? 4 : 3, wanted.map(({ s, i }) => async () => {
    rmSync(folder(i), { recursive: true, force: true }); mkdirSync(folder(i), { recursive: true });
    const pre = half(s), post = half(SHOTS[i + 1]), { page, advance } = await scene(browser, base, s, upright, pre / STEPS);
    for (let k = Math.round(s.from * STEPS) - pre; k < Math.round(s.to * STEPS) + post; k++) {
      const show = k % every === 0;
      await advance(k / STEPS, show);
      if (!show) continue;
      if (upright) await clear(page, k / STEPS);
      seen.lines += await whole(page, k / STEPS, k < Math.round(s.from * STEPS) + pre && pre > 0 || k >= Math.round(s.to * STEPS) - post && post > 0); seen.frames++;
      writeFileSync(file(i, k), await picture(page, 'jpeg'));
    }
    await agree(page, s, name);
    const foreign = await page.evaluate(() => window.__film.foreign);
    if (foreign) console.log(`${name}, shot at ${s.from} s: left out "${foreign}"`);
    await page.close();
    console.log(`${name} ${s.from.toFixed(1)}-${s.to.toFixed(1)} s`);
  }));
  const all = `${WORK}/frames/${name}/all`, final = (k) => `${all}/${String(k / every).padStart(5, '0')}.jpg`;
  rmSync(all, { recursive: true, force: true }); mkdirSync(all, { recursive: true });
  for (const [i, s] of SHOTS.entries()) {
    const cut = Math.round(s.from * STEPS), h = half(s);
    for (let k = cut + h; k < Math.round(s.to * STEPS) - half(SHOTS[i + 1]); k += every) copyFileSync(file(i, k), final(k));
    if (h === 0) continue;
    const page = await browser.newPage({ viewport: { width: f.w, height: f.h } }), src = (n, k) => `data:image/jpeg;base64,${readFileSync(file(n, k)).toString('base64')}`;
    await page.setContent('<style>body{margin:0}canvas{display:block}</style><canvas></canvas>');
    await page.evaluate(MIXER, [readFileSync(new URL(`./transitions/${s.mix.file}.glsl`, import.meta.url), 'utf8'), s.mix.set, f.w, f.h]);
    for (let k = cut - h; k < cut + h; k += every) { await page.evaluate(([pair, q]) => window.lay(pair, q), [[src(i - 1, k), src(i, k)], (k - cut + h + every / 2) / (2 * h)]); writeFileSync(final(k), await picture(page, 'jpeg')); }
    await page.close();
  }
  const frames = readdirSync(all).length;
  if (frames !== Math.round(LENGTH * f.fps)) throw new Error(`${name}: ${frames} frames`);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(f.fps), '-c:v', 'mjpeg', '-i', `${all}/%05d.jpg`, '-vf', TO_FILM, '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-crf', '17', '-maxrate', f.rate, '-bufsize', `${2 * Number.parseInt(f.rate, 10)}M`, '-g', String(f.fps * 2),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', `${WORK}/${f.file}.video.mp4`]);
}

async function stills(browser, base, name, times, path) {
  const upright = name === 'reels';
  await pool(EN ? 3 : SHOTS.length, SHOTS.map((shot) => async () => {
    const mine = new Map(times.filter((t) => t >= shot.from - 1e-6 && t < shot.to - 1e-6).map((t) => [Math.round(t * STEPS), t]));
    if (mine.size === 0) return;
    const { page, advance } = shot.end ? await endCard(browser, upright, shot) : await scene(browser, base, shot, upright);
    for (let i = Math.round(shot.from * STEPS); i <= Math.max(...mine.keys()); i++) {
      await advance(i / STEPS, mine.has(i));
      if (mine.has(i) && upright) await clear(page, i / STEPS);
      if (mine.has(i)) writeFileSync(path(mine.get(i)), await picture(page, 'png'));
    }
    await page.close();
  }));
}

// ---- sound ---------------------------------------------------------------------------------------

const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
const decode = (file) => floats(execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-ac', '2', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 2 ** 28 }));
const db = (v) => 10 ** (v / 20);
const ease = (k) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** Root mean square of the loudest 0.4 s. */
function loudest(x) {
  const n = Math.round(0.4 * RATE) * 2, hop = Math.round(0.05 * RATE) * 2;
  let best = 0;
  for (let o = 0; o === 0 || o + n <= x.length; o += hop) { let s = 0; const end = Math.min(x.length, o + n); for (let i = o; i < end; i++) s += x[i] * x[i]; best = Math.max(best, s / n); }
  return Math.sqrt(best);
}

const highest = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-5);

/** The game's own sounds of a shot. The audio clock halts at every frame until the game has moved on. */
async function noises(browser, base, shot) {
  const lead = shot.lead ?? 0, start = shot.from - lead, { page, look, ms } = await scene(browser, base, shot, false, lead, true), n = Math.round((shot.to - start) * STEPS), TAIL = 0.6;
  const text = await page.evaluate(async ({ at, from, steps, rate, seconds, ms }) => {
    const g = window.__AW__, a = g.audio, ctx = new OfflineAudioContext(2, Math.round(seconds * rate), rate), resume = ctx.resume.bind(ctx);
    Object.defineProperty(ctx, 'state', { get: () => 'running' });
    window.AudioContext = function () { return ctx; };
    // Voices and music come from the mix; radio beeps and the base alarm mean nothing without the interface.
    a.clips.load = async () => {}; a.baseAlarm = () => {};
    a.unlock(); a.setMusic(false); a.setVoice(false);
    a.buses.ui.disconnect();
    a.master.gain.cancelScheduledValues(0); a.master.gain.value = 0.5;
    const move = (i) => { window.__film.at = from + i / steps; g.centerOn(...at[i]); window.__film.step(ms); };
    move(0);
    for (let i = 1; i < at.length; i++) void ctx.suspend(i / steps).then(() => { move(i); void resume(); });
    const sound = await ctx.startRendering(), l = sound.getChannelData(0), r = sound.getChannelData(1), both = new Float32Array(l.length * 2);
    for (let i = 0; i < l.length; i++) { both[2 * i] = l[i]; both[2 * i + 1] = r[i]; }
    const bytes = new Uint8Array(both.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  }, { at: Array.from({ length: n }, (_, i) => look(start + i / STEPS)), from: start, steps: STEPS, rate: RATE, seconds: shot.to - start + TAIL, ms });
  const log = await agree(page, shot, 'sound'), seen = ['ultimate', 'wave', 'subside', 'compact', 'landed'].map((k) => log.find((e) => e.startsWith(`${k} `))).filter(Boolean);
  if (seen.length > 0) console.log(`shot at ${shot.from} s: ${seen.join(', ')}`);
  await page.close();
  const x = floats(Buffer.from(text, 'base64'));
  // What rings on after the cut fades under the next shot.
  const cut = n * (RATE / STEPS), tail = x.length / 2 - cut;
  for (let i = 0; i < tail; i++) { const k = (1 - i / tail) ** 2; x[2 * (cut + i)] *= k; x[2 * (cut + i) + 1] *= k; }
  for (let i = 0; lead > 0 && i < 0.06 * RATE; i++) { x[2 * i] *= i / (0.06 * RATE); x[2 * i + 1] *= i / (0.06 * RATE); }
  return x;
}

/** Reads the recordings: when each begins and ends, and how loud it is from one hundredth of a second to the next. */
function listen() {
  for (const intro of INTROS) {
    const x = decode(`assets/voice/${intro.faction}/${intro.line}.mp3`), hop = (RATE / 100) * 2, level = [];
    for (let o = 0; o + hop <= x.length; o += hop) { let s = 0; for (let i = o; i < o + hop; i++) s += x[i] * x[i]; level.push(Math.sqrt(s / hop)); }
    const heard = (v) => v > 0.012;
    if (EN) intro.at = intro.from - intro.lead - level.findIndex(heard) / 100;
    Object.assign(intro, { x, heard: hearing(x), begins: intro.at + level.findIndex(heard) / 100, ends: intro.at + (level.findLastIndex(heard) + 1) / 100 });
    if (intro.ends > intro.to) throw new Error(`${intro.faction} goes on talking after the cut`);
  }
}

async function mix(browser, base) {
  const n = Math.round(LENGTH * RATE), music = decode(MUSIC), voice = new Float32Array(n * 2), sounds = new Float32Array(n * 2), out = new Float32Array(n * 2), under = new Float32Array(n), down = new Float32Array(n);
  if (music.length / 2 < n) throw new Error('the music is shorter than the film');
  const put = (to, x, at, gain) => { const o = Math.round(at * RATE) * 2; for (let i = 0; i < x.length && o + i < to.length; i++) to[o + i] += x[i] * gain; };
  for (const intro of INTROS) {
    put(voice, intro.x, intro.at, db(-13 + (intro.up ?? 0)) / loudest(intro.x));
    if (!EN) for (let i = 0; i < n; i++) {
      const t = i / RATE, p = ease((t - intro.begins + DUCK.attack) / DUCK.attack) * ease((intro.ends + DUCK.release - t) / DUCK.release);
      under[i] += p * DUCK[intro.faction]; down[i] = Math.max(down[i], p);
    }
    console.log(`voice ${intro.faction} ${intro.begins.toFixed(2)}-${intro.ends.toFixed(2)} s`);
  }
  const live = SHOTS.filter((s) => !s.end), tracks = await Promise.all(live.map((s) => noises(browser, base, s)));
  live.forEach((s, i) => {
    const level = loudest(tracks[i]), gain = Math.min(db(24), db(s.loud) / Math.max(level, 1e-5), 0.55 / highest(tracks[i]));
    console.log(`sounds from ${s.from} s: ${(20 * Math.log10(level + 1e-9)).toFixed(1)} dB, raised by ${(20 * Math.log10(gain)).toFixed(1)} dB`);
    put(sounds, tracks[i], s.from - (s.lead ?? 0), gain);
  });
  const save = (name, x) => { writeFileSync(`${WORK}/${name}.f32`, Buffer.from(x.buffer, 0, n * 8)); return ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', `${WORK}/${name}.f32`]; };
  // A hiss or a hard consonant is held a little, so that the limiter at the end has next to nothing to do.
  voice.set(floats(execFileSync('ffmpeg', ['-loglevel', 'error', ...save('stem-voice', voice), '-af', 'alimiter=limit=0.9:attack=3:release=60:level=false:latency=true', '-f', 'f32le', '-'], { maxBuffer: 2 ** 28 })).subarray(0, n * 2));
  if (EN) {
    duck(save, voice, music.subarray(0, n * 2), n, 'music'); duck(save, voice, sounds, n, 'sounds');
    for (const m of MADE) {
      const [kind, at] = Object.entries(m)[0], x = { riser, drop, blow }[kind](RATE), gain = db(m.db) / highest(x), o = Math.round((kind === 'riser' ? at - x.length / RATE : at) * RATE);
      for (let i = 0; i < x.length && o + i < n; i++) for (const k of [0, 1]) sounds[2 * (o + i) + k] += x[i] * gain;
    }
    // The last of it fades with the picture.
    for (let i = 0; i < n * 2; i++) out[i] = (music[i] + sounds[i] + voice[i]) * Math.min(1, (n * 2 - i) / (0.6 * RATE));
  } else for (let i = 0; i < n; i++) for (const k of [2 * i, 2 * i + 1]) { sounds[k] *= db(DUCK.sounds * down[i]); music[k] *= db(under[i]); out[k] = music[k] + sounds[k] + voice[k]; }
  save('stem-music', music); save('stem-voice', voice); save('stem-sounds', sounds);
  // To the usual -14 LUFS. Peaks are held on four times the samples, so that none hides between two of them.
  const input = save('mix', out), chain = (gain) => `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=${db(EN ? -2.4 : -1.6).toFixed(4)}:attack=4:release=80:level=false:latency=true,aresample=${RATE}`;
  let gain = -14 - loudness(input, 'anull').loud;
  for (let i = 0; i < 3; i++) gain += -14 - loudness(input, chain(gain)).loud;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...input, '-af', chain(gain), '-c:a', 'pcm_s24le', `${WORK}/mix.wav`]);
  if (EN) {
    // Second opinion: what loudnorm measures, and the last tenths it asks for, in one straight line.
    const told = JSON.parse(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', `${WORK}/mix.wav`, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/\{[^}]+\}/)[0]);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', `${WORK}/mix.wav`, '-af', `loudnorm=I=-14:TP=-1:LRA=${Math.max(11, Math.ceil(told.input_lra))}:linear=true:measured_I=${told.input_i}:measured_TP=${told.input_tp}:measured_LRA=${told.input_lra}:measured_thresh=${told.input_thresh}:offset=${told.target_offset},aresample=${RATE}`, '-c:a', 'pcm_s24le', `${WORK}/mix2.wav`]);
    renameSync(`${WORK}/mix2.wav`, `${WORK}/mix.wav`);
  }
  const { loud, peak } = loudness(['-i', `${WORK}/mix.wav`], 'anull');
  console.log(`mix ${loud} LUFS, peak ${peak} dBTP, raised by ${gain.toFixed(1)} dB`);
}
/** The voice triggers a compressor on another track, in place. Its threshold is set until the track loses as much as it should. */
function duck(save, voice, track, n, name) {
  // A key of one level from the first word to the last: soft words push the music down like loud ones, and it does not come up between them.
  const key = new Float32Array(n * 2), spoken = (i) => Math.abs(voice[2 * i]) + Math.abs(voice[2 * i + 1]) > 0.02;
  for (const s of INTROS) {
    let a = Math.round((s.begins - 0.1) * RATE), b = Math.round((s.ends + 0.1) * RATE);
    while (a < b && !spoken(a)) a++;
    while (b > a && !spoken(b)) b--;
    for (let i = a; i < b; i++) key[2 * i] = key[2 * i + 1] = 0.7 * Math.sin((i / RATE) * 2 * Math.PI * 1000);
  }
  const a = save('duck-track', track), b = save('duck-key', key), run = (threshold) => floats(execFileSync('ffmpeg', ['-loglevel', 'error', ...a, ...b, '-filter_complex', `[0][1]sidechaincompress=threshold=${threshold.toFixed(5)}:ratio=${DUCK.ratio}:attack=${DUCK.attack}:release=${DUCK.release}:detection=rms:knee=1`, '-f', 'f32le', '-'], { maxBuffer: 2 ** 28 }));
  const lost = (x) => INTROS.map((s) => { let p = 1e-9, q = 1e-9; for (let i = Math.round((s.begins + 0.35) * RATE) * 2; i < Math.round((s.ends - 0.1) * RATE) * 2; i++) { p += track[i] ** 2; q += x[i] ** 2; } return 10 * Math.log10(q / p); });
  let low = 0.01, high = 0.6, x;
  for (let k = 0; k < 9; k++) { const mid = Math.sqrt(low * high); x = run(mid); if (lost(x).reduce((s, v) => s + v, 0) / INTROS.length < DUCK.depth) low = mid; else high = mid; }
  console.log(`${name} under the voices: ${lost(x).map((v) => `${v.toFixed(1)} dB`).join(', ')}`);
  track.set(x.subarray(0, track.length));
}
function loudness(input, chain) {
  const text = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...input, '-af', `${chain},ebur128=framelog=quiet:peak=true`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  return { loud: Number([...text.matchAll(/I:\s+(-?[\d.]+)/g)].at(-1)[1]), peak: Number([...text.matchAll(/Peak:\s+(-?[\d.]+)/g)].at(-1)[1]) };
}

/** Picture and sound together, written aside first, so that a film is never half finished. */
function join(name) {
  const file = `artifacts/${FORMATS[name].file}.mp4`, part = `${WORK}/${name}.part.mp4`;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', `${WORK}/${FORMATS[name].file}.video.mp4`, '-i', `${WORK}/mix.wav`, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(LENGTH), '-movflags', '+faststart', part]);
  renameSync(part, file);
  console.log(`${file} ${(statSync(file).size / 1e6).toFixed(1)} MB`);
}

// ---- all of it -----------------------------------------------------------------------------------

const began = Date.now(), wanted = flag('--stills');
// A server of its own: whatever else is running stays as it is, and a change to a file cannot reload the page.
const server = await createServer({ logLevel: 'error', cacheDir: `${tmpdir()}/aquifer-trailer-vite`, server: { port: 5300, strictPort: false, hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, ''), browser = await chromium.launch(EN && flag('--draft') !== null ? { args: GPU } : {}), faces = await chromium.launch({ args: GPU });
try {
  listen();
  await rehearse(browser, base);
  if (wanted !== null) for (const name of formats) await stills(browser, base, name, wanted.split(',').map(Number), (t) => `${WORK}/${name}-${t.toFixed(2).padStart(5, '0')}.png`);
  else {
    await mix(browser, base);
    if (flag('--sound') === null) {
      if (EN) for (const name of formats) await shoot(browser, base, name); else await Promise.all(formats.map((name) => film(browser, base, name)));
      for (const name of formats) await stills(browser, base, name, [COVER_AT], () => `artifacts/${FORMATS[name].cover ?? `trailer-cover-${name === 'reels' ? '9x16' : '16x9'}`}.png`);
    }
    for (const name of formats) join(name);
  }
} finally {
  await browser.close();
  await faces.close();
  await server.close();
}
if (seen.frames > 0) console.log(`${seen.frames} frames looked at, ${seen.lines} lines of words in them, every one whole`);
if (reach.bottom > 0) console.log(`words and faces of the upright film: from ${reach.top.toFixed(0)} down to ${reach.bottom.toFixed(0)} px, right edge ${reach.right.toFixed(0)} px`);
console.log(`${((Date.now() - began) / 1000).toFixed(0)} s`);
