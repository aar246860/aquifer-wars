/** What the recorder of the English film runs inside its pages: the words over the picture, and the transitions between two of them. */

/** One line of words at a time, every letter thrown in on a spring that overshoots, like the recoil of a gun; faces, gauges, and the title. */
export const OVERLAY_EN = ({ upright, bottom, captions, intros, color, flashes, title, call, labels }) => {
  const layer = document.createElement('div'), clamp = (k) => Math.max(0, Math.min(1, k)), smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
  layer.id = 'words'; document.body.append(layer);
  document.documentElement.classList.add('en'); document.documentElement.dataset.shape = upright ? 'upright' : 'wide';
  const add = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; layer.append(e); return e; };
  const spring = (t) => (t <= 0 ? 0 : t < 0.12 ? 1.08 * (1 - (1 - t / 0.12) ** 3) : t < 0.25 ? 1.08 - 0.08 * smooth((t - 0.12) / 0.13) : 1);
  const spell = (e, text, widest, most) => {
    const row = document.createElement('span'); row.className = 'row'; e.append(row);
    for (const word of text.split(' ')) { const w = document.createElement('span'); w.className = 'word'; for (const l of word) { const s = document.createElement('b'); s.textContent = l; w.append(s); } row.append(w); }
    e.style.fontSize = '100px'; e.style.fontSize = `${Math.min(most, Math.floor((widest / 1.04 / row.offsetWidth) * 100))}px`;
    const bar = document.createElement('u'); e.append(bar);
    return { letters: [...row.querySelectorAll('b')], bar };
  };
  const line = (c, cls, tint, widest, most) => { const e = add(cls); e.style.setProperty('--c', color[tint]); return { ...c, e, ...spell(e, c.text, widest, most) }; };
  const words = [...captions.map((c) => line(c, `kin${c.low ? ' low' : ''}`, c.of ?? 'plain', upright ? 880 : 1500, upright ? 150 : 132)), ...intros.map((c) => line({ ...c, from: c.show + 0.1 }, 'kin tag', c.faction, upright ? 880 : 1100, upright ? 150 : 120))];
  const said = intros.map((c) => { const e = add('said', c.said); e.style.setProperty('--c', color[c.faction]); return { ...c, e, from: c.show + 0.25 }; });
  const scrim = title ? add('scrim') : null, plate = title ? add('plate', title.plate) : null, ask = title ? add('ask', call) : null, flash = add('flash'), night = title ? add('night') : null, face = document.querySelector('.comms'), gauges = [];
  // Labels on the battlefield are written on canvases. What is not in the list and not in English is left out, and reported.
  const proto = CanvasRenderingContext2D.prototype, say = (s) => labels[s] ?? (/[　-鿿＀-￯]/.test(s) ? ((window.__film.foreign = s), '') : s);
  for (const k of ['fillText', 'strokeText', 'measureText']) { const real = proto[k]; proto[k] = function (s, ...r) { return real.call(this, say(String(s)), ...r); }; }
  window.__film.paint = (t) => {
    const during = (c) => t >= c.from - 1e-6 && t < c.to - 1e-6;
    for (const w of words) {
      const on = during(w); w.e.style.display = on ? '' : 'none'; if (!on) continue;
      const out = clamp((w.to - t) / 0.1);
      w.e.style.opacity = out; w.e.style.transform = `translateX(${Math.round((out - 1) * 36)}px)`;
      w.letters.forEach((l, i) => { const at = t - w.from - i / 60, s = spring(at); l.style.transform = `translateY(${(1 - s) * 55}%) scale(${0.4 + 0.6 * s})`; l.style.opacity = clamp(at / 0.04); });
      w.bar.style.transform = `scaleX(${spring((t - w.from) * 0.8) / 1.08})`;
    }
    for (const s of said) { s.e.style.display = during(s) ? '' : 'none'; s.e.style.opacity = smooth((t - s.from) / 0.12) * clamp((s.to - t) / 0.1); }
    const who = intros.find((c) => t >= c.show - 1e-6 && t < c.to - 1e-6);
    face.style.display = who ? 'block' : 'none';
    if (who) { const s = spring(t - who.show); face.style.borderColor = color[who.faction]; face.style.transform = `scale(${0.7 + 0.3 * s})`; face.style.opacity = clamp((t - who.show) / 0.05) * clamp((who.to - t) / 0.1); }
    // White for two frames of the upright film, then gone.
    flash.style.opacity = Math.max(0, ...flashes.map((f) => { const s = t - f; return s < -1e-6 ? 0 : (s < 1 / 15 - 1e-6 ? 0.8 : 0.5 * Math.exp(-(s - 1 / 15) / 0.06)) * (f === title?.from ? 1 : 0.5); }));
    if (title) {
      const s = t - title.from, last = t - flashes.at(-1), pulse = last >= 0 ? Math.exp(-last / 0.22) : 0, a = spring(s - 1.2);
      plate.style.transform = `scale(${s < 0.12 ? 1.5 - 0.56 * (1 - (1 - s / 0.12) ** 3) : 0.94 + 0.06 * smooth((s - 0.12) / 0.13) + 0.03 * pulse})`; plate.style.opacity = clamp(s / 0.05);
      ask.style.transform = `scale(${0.6 + 0.4 * a})`; ask.style.opacity = clamp((s - 1.2) / 0.06);
      scrim.style.opacity = 1 - 0.35 * pulse; night.style.opacity = smooth((t - (title.to - 0.35)) / 0.33);
    }
    const g = window.__AW__, zoom = g.camera.now;
    for (const [i, w] of (window.__film.wells ?? []).entries()) {
      const e = gauges[i] ??= add('gauge', '<u></u><span></span>'), level = Math.max(0, w.head);
      e.style.left = `${Math.round((w.x - g.camX) * zoom)}px`; e.style.top = `${Math.round((w.y - g.camY) * zoom)}px`;
      e.style.visibility = e.offsetTop + e.offsetHeight > bottom ? 'hidden' : '';
      e.lastChild.textContent = `WATER ${Math.round(level)}%`; e.firstChild.style.width = `${level}%`;
      e.style.setProperty('--w', level > 60 ? '#58C7F2' : level > 35 ? '#F2C14E' : '#FF6B4A');
    }
  };
};

export const STYLE_EN = `
  .kin, .said { position: absolute; white-space: nowrap; color: #fff; } .kin { font-weight: 700; font-stretch: 85%; line-height: 1.08; transform-origin: 0 50%; text-shadow: 0 0 6px #000, 0 4px 14px #000d, 0 0 34px #000b; }
  .kin .row { display: inline-flex; gap: .26em; padding: 0 .03em; } .kin .word { display: inline-flex; } #words .kin b { display: inline-block; transform-origin: 50% 90%; }
  .kin u { display: block; height: .085em; margin-top: .07em; background: var(--c); transform-origin: 0 50%; box-shadow: 0 0 18px #000a; } .kin.tag { color: var(--c); }
  .said { font-size: 44px; font-weight: 600; line-height: 1.2; white-space: normal; background: #0a0e12d0; border-left: 6px solid var(--c); padding: 12px 22px 14px 18px; }
  .scrim, .night { position: absolute; inset: 0; } .night { background: #000; } .plate, .ask { position: absolute; } .plate svg { display: block; width: 100%; overflow: visible; filter: drop-shadow(0 12px 30px #000d); }
  .ask { text-align: center; white-space: nowrap; font-weight: 700; color: #F4CD5C; letter-spacing: 1px; text-shadow: 0 0 8px #000, 0 3px 14px #000; }
  [data-shape=upright] .kin { left: 65px; top: 290px; font-stretch: 75%; } [data-shape=upright] .plate { left: 85px; top: 830px; width: 845px; } [data-shape=upright] .ask { left: 65px; width: 885px; top: 1090px; font-size: 41px; }
  [data-shape=wide] .kin { left: 110px; top: 100px; } [data-shape=wide] .kin.low { left: auto; right: 110px; top: auto; bottom: 120px; } [data-shape=wide] .kin.tag { left: 500px; top: auto; bottom: 330px; } [data-shape=wide] .plate { left: 460px; top: 650px; width: 1000px; } [data-shape=wide] .ask { left: 0; right: 0; top: 912px; font-size: 48px; }
  [data-shape=upright] .scrim { background: linear-gradient(#0000 33%, #05080ac0 46%, #05080ac0 61%, #05080a55 80%); } [data-shape=wide] .scrim { background: linear-gradient(#0000 46%, #05080a99 64%, #05080ae0 88%); }
  .en .comms { transform-origin: 0 100%; } .en[data-shape=upright] .comms { top: 446px !important; transform-origin: 0 0; } .en[data-shape=upright] .said { left: 443px; top: 446px; width: 440px; } .en[data-shape=wide] .said { left: 500px; bottom: 210px; }
`;

/** Prepares a page that lays two pictures over each other with a file of gl-transitions. */
export const MIXER = ([glsl, set, w, h]) => {
  const canvas = document.querySelector('canvas'); canvas.width = w; canvas.height = h;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, alpha: false }), program = gl.createProgram();
  const vertex = '#version 300 es\nin vec2 p; out vec2 at; void main() { at = p * .5 + .5; gl_Position = vec4(p, 0, 1); }';
  const pixel = `#version 300 es\nprecision highp float; in vec2 at; out vec4 o; uniform sampler2D A, B; uniform float progress, ratio;\nvec4 getFromColor(vec2 uv) { return texture(A, uv); } vec4 getToColor(vec2 uv) { return texture(B, uv); }\n${glsl}\nvoid main() { o = vec4(transition(at).rgb, 1.); }`;
  for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]]) { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s); }
  gl.linkProgram(program); gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p'), place = (n) => gl.getUniformLocation(program, n); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  // Settings that are not given keep the values named in the file.
  for (const [, name, value] of glsl.matchAll(/uniform \w+ (\w+); *\/\/ *= *([^;\n]+)/g)) { const v = [set[name] ?? value.replace(/vec\d/, '').match(/-?[\d.]+/g).map(Number)].flat(); gl[`uniform${v.length}fv`](place(name), v); }
  gl.uniform1f(place('ratio'), w / h);
  const textures = ['A', 'B'].map((n, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(place(n), i); return t; });
  window.lay = async (pair, k) => {
    for (const [i, src] of pair.entries()) { const image = new Image(); image.src = src; await image.decode(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, textures[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); }
    gl.uniform1f(place('progress'), k); gl.drawArrays(gl.TRIANGLES, 0, 3);
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
  };
};
