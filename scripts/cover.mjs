// Cover picture for sharing, 1200 x 630. The scene is scripts/cover.glsl, drawn on the graphics card; no picture files.
//   node scripts/cover.mjs [file]     writes artifacts/cover.png
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const TAGLINE = '非平衡態地下水對決', out = process.argv[2] ?? 'artifacts/cover.png';
const W = 1200, H = 630;
const scene = readFileSync(new URL('./cover.glsl', import.meta.url), 'utf8');

const PAGE = `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; width: ${W}px; height: ${H}px; position: relative; overflow: hidden; background: #07090b; }
  canvas, svg { position: absolute; inset: 0; width: ${W}px; height: ${H}px; }
  .glow { filter: brightness(.62) contrast(2.6) blur(16px); mix-blend-mode: screen; opacity: .34; }
  text { text-anchor: middle; }
</style>
<canvas id="scene"></canvas><canvas id="glow" class="glow"></canvas>
<svg viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070a" stop-opacity="0"/><stop offset=".45" stop-color="#05070a" stop-opacity=".25"/><stop offset="1" stop-color="#05070a" stop-opacity=".5"/></linearGradient>
    <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#272d33"/><stop offset=".5" stop-color="#171b20"/><stop offset="1" stop-color="#0e1114"/></linearGradient>
    <linearGradient id="edge"><stop offset="0" stop-color="#2fe0cf"/><stop offset=".3" stop-color="#56636b"/><stop offset=".7" stop-color="#6b5d54"/><stop offset="1" stop-color="#ff7a24"/></linearGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".52" stop-color="#dfe4e6"/><stop offset=".54" stop-color="#b9c1c5"/><stop offset="1" stop-color="#eef1f2"/></linearGradient>
    <filter id="brushed" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".006 .9" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .5 0 0 0 -.17"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="bevel" x="-.05" y="-.2" width="1.1" height="1.5">
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.3" result="soft"/>
      <feSpecularLighting in="soft" surfaceScale="3" specularConstant=".9" specularExponent="22" lighting-color="#fff" result="shine"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting>
      <feComposite in="shine" in2="SourceAlpha" operator="in" result="shine"/>
      <feOffset in="SourceAlpha" dy="3" result="low"/><feGaussianBlur in="low" stdDeviation="2" result="low"/>
      <feMerge><feMergeNode in="low"/><feMergeNode in="SourceGraphic"/><feMergeNode in="shine"/></feMerge>
    </filter>
    <filter id="drop" x="-.1" y="-.2" width="1.2" height="1.6"><feDropShadow dy="8" stdDeviation="12" flood-color="#000" flood-opacity=".75"/></filter>
  </defs>
  <rect y="420" width="${W}" height="210" fill="url(#ground)"/>
  <g id="name"></g>
</svg>`;

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(PAGE);
await page.evaluate(async ([source, w, h]) => {
  const canvas = document.querySelector('#scene'), gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  canvas.width = w; canvas.height = h;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, source]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text); gl.compileShader(shader);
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
    await new Promise((done) => setTimeout(done));
  }
  const glow = document.querySelector('#glow'); glow.width = w / 4; glow.height = h / 4;
  glow.getContext('2d').drawImage(canvas, 0, 0, w / 4, h / 4);
}, [scene, W * 2, H * 2]);
await page.evaluate((words) => {
    const plate = 'M238 456H962L986 480V580L962 604H238L214 580V480Z', inner = 'M242 463H958L979 484V576L958 597H242L221 576V484Z';
    const bolt = (x, y, a) => `<circle cx="${x}" cy="${y}" r="7" fill="#0a0c0e"/><circle cx="${x}" cy="${y}" r="5.4" fill="#8b959b"/><path d="M-4 0H4" transform="translate(${x} ${y}) rotate(${a})" stroke="#1a1e22" stroke-width="1.8"/>`;
    document.querySelector('#name').innerHTML = `<path d="${plate}" fill="url(#plate)" stroke="url(#edge)" stroke-width="2.5" filter="url(#drop)"/><path d="${plate}" fill="#fff" filter="url(#brushed)" opacity=".22"/><path d="${inner}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="1.5"/>
      ${bolt(246, 488, 20)}${bolt(954, 488, 75)}${bolt(246, 572, -35)}${bolt(954, 572, 50)}
      <text x="600" y="541" textLength="640" lengthAdjust="spacing" font-family="Bahnschrift" font-weight="700" font-size="92" fill="url(#steel)" filter="url(#bevel)">AQUIFER WARS</text>
      <text x="600" y="585" font-family="Microsoft JhengHei" font-weight="700" font-size="32" letter-spacing="3" fill="#e9edee">${words}</text>`;
}, TAGLINE);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
