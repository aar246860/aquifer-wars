"""Second half of the portrait pipeline: python scripts/art/paint.py <figure> [folder]

sculpt.mjs leaves what a painter has to know about every point. Here it is painted:
  light()   the lamps in two or three hard steps, shadows pushed to the opposite temperature, metal in bands, a lamp in the scene
  strokes() the plate laid again from nothing with brush strokes, broad ones first, along the form, small ones only where they matter
  ink()     contours of changing weight, lost in the dark and found again in the light
  finish()  impasto, bloom, grain, grade
Writes <figure>.png; with --layers also <figure>-back.png (what is behind) and three grey maps: -near, -inside, -shine.
"""
import json
import sys

import cv2
import numpy as np
from numba import njit
from backdrop import backdrop

F = np.float32


def step(x, a, b):
    t = np.clip((x - a) / (b - a + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def blur(x, s):
    return cv2.GaussianBlur(x, (0, 0), s) if s > 0 else x


def field(h, w, scale, seed, octaves=4):
    """Soft noise between about -1 and 1; scale: size of its largest spots in pixels."""
    rng, out, a = np.random.default_rng(seed), np.zeros((h, w), F), 1.0
    for _ in range(octaves):
        g = rng.standard_normal((int(h / scale) + 3, int(w / scale) + 3)).astype(F)
        out += a * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
        a *= 0.5
        scale = max(2, scale / 2)
    return out / 1.4


def srgb(c):
    c = np.clip(c, 0, None)
    return np.where(c < 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def linear(c):
    c = np.asarray(c, F)
    return np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def colour(text):
    return linear([int(text[i:i + 2], 16) / 255 for i in (1, 3, 5)])


class Plate:
    def __init__(self, name, folder):
        meta = json.load(open(f'{folder}/{name}.meta.json', encoding='utf8'))
        w, h, s = self.w, self.h, self.set = meta['w'], meta['h'], meta['set']
        g = np.nan_to_num(np.fromfile(f'{folder}/{name}.f32', F).reshape(5, h, w, 4), nan=0, posinf=0, neginf=0)
        self.n, self.t = unit(g[0, ..., :3]), g[0, ..., 3]
        self.hit = (self.t > 0)
        self.albedo, self.id = g[1, ..., :3], np.rint(g[1, ..., 3]).astype(np.int32)
        self.see, self.bend = g[2, ..., :3], g[2, ..., 3]
        self.glow, self.gloss = g[3, ..., :3], g[3, ..., 3]
        self.soft, self.metal, self.ao = unit(g[4, ..., :3]), g[4, ..., 3] >= 2, np.mod(g[4, ..., 3], 2)
        self.u, self.scale, self.marks = s['paint'], h / 1500, meta['marks']
        zoom, shift = s['zoom'], s.get('shift', [0, 0])
        # The upright plate round the figure, by which everything behind it is placed.
        self.span = w * zoom / s['upright']
        self.left, self.top = (w - self.span) / 2 + shift[0] * w / 2, h / 2 - shift[1] * w / 2 - 0.625 * self.span
        y, x = np.mgrid[0:h, 0:w].astype(F)
        ux, uy = (x + 0.5 - w / 2) / w * 2 - shift[0], (h / 2 - y - 0.5) / w * 2 - shift[1]
        ray = unit(np.asarray(meta['ahead'], F) * zoom + ux[..., None] * np.asarray(meta['right'], F) + uy[..., None] * np.asarray(meta['up'], F))
        self.ray, self.p = ray, np.asarray(s['eye'], F) + ray * self.t[..., None]
        self.right, self.up = np.asarray(meta['right'], F), np.asarray(meta['up'], F)
        # Anti-aliased edge of the figure.
        self.alpha = np.clip(blur(self.hit.astype(F), 0.8 * self.scale), 0, 1)


def light(q):
    """The figure in linear light, and a map of how much each place matters."""
    u, h, w = q.u, q.h, q.w
    lamps = [unit(np.asarray(v, F)) for v in q.set['lamps']]
    key, cool, warm, rim = colour(u['key']) * u.get('keyPower', 1), colour(u['shade']), colour(u['bounce']) * u.get('bouncePower', 1), colour(u['rim']) * u.get('rimPower', 1)
    # The border of the light is not drawn with a ruler: it wanders a little, and is hard in one place and soft in another.
    wander, width = field(h, w, 70 * q.scale, 3) * 0.045, 0.02 + 0.09 * step(field(h, w, 160 * q.scale, 5, 2), 0.1, 1.2)
    n = unit(q.n * 0.65 + q.soft * 0.35)
    skinny = np.isin(q.id, [1, 8])
    n = np.where(skinny[..., None], unit(q.n * 0.45 + q.soft * 0.55), n)
    # Thin locks shade themselves in ripples: there the shadow is taken broader.
    see = step(np.where(q.id == 3, blur(q.see[..., 0], 9 * q.scale), blur(q.see[..., 0], 2.4 * q.scale)), 0.34, 0.58)
    see = merged(see, q)
    # The first lamp is far away, or it stands in the scene (keyAt).
    sun = lamps[0] if 'keyAt' not in q.set else unit(np.asarray(q.set['keyAt'], F) - q.p)
    k = np.clip((n * sun).sum(-1), -1, 1) * see + wander
    a, b, c = step(k, 0.17 - width, 0.17 + width), step(k, 0.50 - width, 0.50 + width), step(k, 0.80 - width, 0.80 + width)
    # The lamp is hooded: it finds the head and leaves the rest to the dark.
    hood = u.get('hood')
    if hood:
        off = np.linalg.norm(q.p - np.asarray(hood['at'], F), axis=-1) + wander * 4
        a, b, c = a * (hood['rest'] + (1 - hood['rest']) * step(off, hood['to'], hood['from'])), b * step(off, hood['to'], hood['from']), c * step(off, hood['to'] * 0.9, hood['from'] * 0.8)
    lit = (0.50 * a + 0.32 * b + 0.26 * c) * np.where(skinny, u.get('keySkin', 1), 1)
    # What the shadow gets: sky from above, the ground of the side from below, both in one step each.
    ao = step(q.ao, 0.10, 0.85)
    sky, under = step(n[..., 1] + wander, -0.05, 0.12), step(-n[..., 1] * 0.9 + n[..., 0] * u.get('under', 0.3) + wander, 0.25, 0.42)
    base = q.albedo
    # Metal is worn where it sticks out: bright, broken strips along the edges.
    worn = step(blur(np.where(q.metal, q.bend, 0), 1.2 * q.scale) * (1 + 0.8 * field(h, w, 26 * q.scale, 13, 3)), 0.06, 0.09) * q.metal
    base = base + worn[..., None] * (0.30 + base * 0.8) * u.get('worn', 0.6)
    grey = base.mean(-1, keepdims=True)
    deep = np.clip(grey + (base - grey) * 1.35, 0, None)
    flesh = np.array(u.get('flesh', [0.36, 0.23, 0.27]), F)
    cool = np.where(skinny[..., None], cool * 0.35 + flesh * 0.65, cool)
    dark = deep * cool * (0.16 + 0.22 * sky[..., None]) * (0.25 + 0.75 * ao[..., None]) * u.get('shadePower', 4.0)
    dark += deep * warm * (under * (0.35 + 0.65 * ao))[..., None] * 0.5
    out = dark * (1 - 0.6 * a[..., None]) + base * key * lit[..., None]
    # Skin: at the border of the light blood shines through.
    edge = np.clip(1 - np.abs(k - 0.17) / 0.16, 0, 1) * see * skinny
    out += edge[..., None] * base * np.array([0.62, 0.10, 0.03], F) * u.get('blood', 0.8)
    # Lamp in the scene.
    for lamp in u.get('spots', []):
        d = np.asarray(lamp['at'], F) - q.p
        r = np.linalg.norm(d, axis=-1)
        kk = np.clip((n * (d / (r[..., None] + 1e-6))).sum(-1), 0, 1)
        fall = lamp['power'] / (0.35 + r * r)
        vis = step(q.see[..., 2], 0.15, 0.5) if lamp.get('shadow', True) else 1
        s = (0.55 * step(kk + wander, 0.16, 0.24) + 0.45 * step(kk + wander, 0.55, 0.63)) * fall * vis * (0.4 + 0.6 * ao)
        out += (base * 0.9 + 0.03) * colour(lamp['colour']) * np.minimum(s, lamp.get('most', 2.2))[..., None]
    # Metal shows a room of bands: dark ground, bright horizon, dull sky, one window.
    r = q.ray - 2 * (q.ray * n).sum(-1, keepdims=True) * n
    side, high = r @ q.right, r @ q.up
    v = high + 0.22 * side + wander * 0.35 + 0.05 * field(h, w, 260 * q.scale, 17, 2)
    room = 0.04 + 0.14 * step(v, -0.55, -0.48) + 1.05 * step(v, 0.13, 0.17) - 0.95 * step(v, 0.25, 0.30) + 0.45 * step(v, 0.66, 0.72)
    room = room * (0.14 + 0.86 * a) * (0.25 + 0.75 * ao)
    shine = base * (key * 0.8 + 0.12) * room[..., None] * 1.7 + deep * cool * 0.35 * (1 - a[..., None]) + deep * warm * under[..., None] * 0.55
    out = np.where(q.metal[..., None], out * 0.42 + shine, out)
    # Highlights are shapes, not a haze.
    half = unit(sun - q.ray)
    s = np.clip((n * half).sum(-1), 0, 1) * see
    gloss = np.clip(q.gloss, 0, 1)
    spot = step(s ** (8 + 90 * gloss ** 2), 0.50, 0.62) * gloss ** 1.5
    out += (key * 0.75 + base * 0.5) * spot[..., None] * np.where(q.metal, u.get('metalSpot', 1.5), np.where(skinny, 0.32, 0.5))[..., None]
    # Light from behind, cut hard, along one side only.
    facing = np.clip(-(q.n * q.ray).sum(-1), 0, 1)
    back = np.clip(q.n @ lamps[1], 0, 1) * step(q.see[..., 1], 0.2, 0.5)
    r1 = step(back * (1 - facing) ** u.get('rimEdge', 0.8) + wander * 0.5, 0.20, 0.27)
    # It belongs to the head; further out it only whispers.
    if hood:
        r1 = r1 * (0.30 + 0.70 * step(off, hood['to'] * 0.95, hood['from'] * 1.05))
    out += (base * 0.8 + 0.10) * rim * r1[..., None]
    out += q.glow
    # Air between the eye and what lies further back.
    air = step(q.t, u['near'], u['farther'])[..., None] * u.get('haze', 0.5)
    out = out * (1 - air) + colour(u['air']) * air * 0.6
    out = np.where(q.hit[..., None], out, 0)
    focus = np.zeros((h, w), F)
    y, x = np.mgrid[0:h, 0:w].astype(F)
    for (name, (cx, cy)) in q.marks.items():
        reach = u.get('focus', {}).get(name, 0)
        if reach:
            focus = np.maximum(focus, np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (reach * q.span) ** 2) ** 1.5))
    return out.astype(F), focus, r1


def merged(see, q):
    """A painter leaves out a shadow that is only a speck, and a speck of light in a shadow."""
    small = (0.034 * q.span) ** 2
    for dark in (True, False):
        m = ((see < 0.5) if dark else (see >= 0.5)) & q.hit
        n, at, stats, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), connectivity=8)
        speck = stats[:, cv2.CC_STAT_AREA] < small
        speck[0] = False
        if speck.any():
            cover = blur(cv2.dilate(speck[at].astype(F), np.ones((3, 3), np.uint8), iterations=max(1, round(4 * q.scale))), 1.0 * q.scale)
            see = np.maximum(see, cover) if dark else np.minimum(see, 1 - cover)
    return see.astype(F)


def flow(img, q, ground):
    """Direction in which a brush would be pulled at each place: along edges and furrows, elsewhere across the slope of the form."""
    g = blur(np.sqrt(np.clip(img, 0, 4)).mean(-1), 1.0 * q.scale)
    gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
    nx, ny = q.soft @ q.right, -(q.soft @ q.up)
    nx, ny = np.where(q.hit, nx, 0) * 0.05, np.where(q.hit, ny, 0) * 0.05
    a, b, c = gx * gx + nx * nx, gx * gy + nx * ny, gy * gy + ny * ny
    s = 5 * q.scale
    a, b, c = blur(a, s), blur(b, s), blur(c, s)
    angle = 0.5 * np.arctan2(2 * b, a - c) + np.pi / 2
    calm = step(np.sqrt((a - c) ** 2 + 4 * b * b), 2e-6, 4e-5)
    # Where nothing leads the brush it follows the sweep of the background.
    fx, fy = np.cos(2 * angle) * calm + np.cos(2 * ground) * (1 - calm), np.sin(2 * angle) * calm + np.sin(2 * ground) * (1 - calm)
    return (0.5 * np.arctan2(fy, fx)).astype(F)


@njit(cache=True, fastmath=True)
def lay(canvas, height, ref, angle, region, xs, ys, radius, length, tone, seeds, limit, bristle, body):
    """Lays strokes on the canvas. Each follows the flow both ways from its middle and ends where the colour is another one."""
    h, w = region.shape
    px, py = np.zeros(64, np.float32), np.zeros(64, np.float32)
    for k in range(xs.shape[0]):
        x0, y0, r = xs[k], ys[k], radius[k]
        ix, iy = int(x0), int(y0)
        c0, c1, c2 = ref[iy, ix, 0], ref[iy, ix, 1], ref[iy, ix, 2]
        zone, pace, half = region[iy, ix], max(1.0, r * 0.7), int(length[k] / max(1.0, r * 0.7) / 2)
        half = min(half, 30)
        n = 0
        # First one way, turned round, then the other.
        for way in (-1, 1):
            x, y, lx, ly = x0, y0, 0.0, 0.0
            if way == 1:
                for i in range(n // 2):
                    px[i], px[n - 1 - i] = px[n - 1 - i], px[i]
                    py[i], py[n - 1 - i] = py[n - 1 - i], py[i]
                px[n], py[n] = x0, y0
                n += 1
            for i in range(half):
                a = angle[min(h - 1, max(0, int(y))), min(w - 1, max(0, int(x)))]
                dx, dy = np.cos(a), np.sin(a)
                if i == 0:
                    if dx < 0:
                        dx, dy = -dx, -dy
                    dx, dy = dx * way, dy * way
                elif dx * lx + dy * ly < 0:
                    dx, dy = -dx, -dy
                if i > 0:
                    dx, dy = 0.6 * dx + 0.4 * lx, 0.6 * dy + 0.4 * ly
                    m = np.sqrt(dx * dx + dy * dy) + 1e-6
                    dx, dy = dx / m, dy / m
                x, y = x + dx * pace, y + dy * pace
                jx, jy = int(x), int(y)
                if jx < 0 or jy < 0 or jx >= w or jy >= h or region[jy, jx] != zone:
                    break
                e = abs(ref[jy, jx, 0] - c0) + abs(ref[jy, jx, 1] - c1) + abs(ref[jy, jx, 2] - c2)
                if e > limit:
                    break
                px[n], py[n] = x, y
                n += 1
                lx, ly = dx, dy
        x1, x2, y1, y2 = w, 0, h, 0
        for i in range(n):
            x1, x2, y1, y2 = min(x1, int(px[i] - r - 1)), max(x2, int(px[i] + r + 2)), min(y1, int(py[i] - r - 1)), max(y2, int(py[i] + r + 2))
        x1, y1, x2, y2 = max(0, x1), max(0, y1), min(w, x2), min(h, y2)
        c0, c1, c2 = c0 * tone[k, 0], c1 * tone[k, 1], c2 * tone[k, 2]
        s, bw = seeds[k], bristle.shape[1]
        for yy in range(y1, y2):
            for xx in range(x1, x2):
                best, along, across = 1e9, 0.0, 0.0
                if n == 1:
                    dx, dy = xx - px[0], yy - py[0]
                    best = dx * dx + dy * dy
                    across = dy
                for i in range(n - 1):
                    ex, ey, dx, dy = px[i + 1] - px[i], py[i + 1] - py[i], xx - px[i], yy - py[i]
                    m = ex * ex + ey * ey + 1e-6
                    t = min(1.0, max(0.0, (dx * ex + dy * ey) / m))
                    ax, ay = dx - ex * t, dy - ey * t
                    d = ax * ax + ay * ay
                    if d < best:
                        best, along, across = d, i + t, (ex * dy - ey * dx) / np.sqrt(m)
                d = np.sqrt(best)
                if d >= r:
                    continue
                v = along / max(1, n - 1)
                hair = bristle[(s + int(along * 3)) % bristle.shape[0], int((across / r * 0.5 + 0.5) * (bw - 1)) % bw]
                # Full where the brush is set down, dry and in threads where it leaves.
                load = 1.0 - v * 0.75
                q = min(1.0, max(0.0, (r - d) / max(1.0, r * 0.22)))
                q = q * min(1.0, max(0.0, (load + hair * 0.95 - 0.42) * 3.0)) * body
                if region[yy, xx] != zone:
                    q *= 0.0
                canvas[yy, xx, 0] += (c0 * (0.94 + 0.12 * hair) - canvas[yy, xx, 0]) * q
                canvas[yy, xx, 1] += (c1 * (0.94 + 0.12 * hair) - canvas[yy, xx, 1]) * q
                canvas[yy, xx, 2] += (c2 * (0.94 + 0.12 * hair) - canvas[yy, xx, 2]) * q
                height[yy, xx] += ((hair - 0.3) * (0.5 + 0.5 * load) + 0.5 * (d / r) ** 4 - height[yy, xx]) * q


def strokes(ref, q, angle, region, focus, seed=1):
    """Paints ref (in display values, 0 to 1) from an empty canvas. Returns the canvas and how thick the paint lies."""
    h, w, s, rng = q.h, q.w, q.scale, np.random.default_rng(seed)
    canvas, height = blur(ref, 26 * s).copy(), np.zeros((h, w), F)
    b = rng.random((256, 64)).astype(F)
    bristle = blur(b, 0.8) * 0.5 + blur(rng.random((256, 64)).astype(F), 2.0)[:, :] * 0.5
    bristle = np.repeat(bristle.mean(0, keepdims=True), 256, 0) * 0.65 + bristle * 0.35
    bristle = (bristle - bristle.min()) / (bristle.max() - bristle.min())
    weight = q.u.get('brush', 1.0)
    for r, gap, long, thresh, body in [(34, 0.75, 9, 0.0, 0.95), (18, 0.62, 9, 0.02, 0.92), (9.5, 0.60, 10, 0.028, 0.92), (5, 0.62, 11, 0.035, 0.9), (2.7, 0.75, 12, 0.045, 0.9), (1.5, 0.9, 12, 0.055, 0.85)]:
        rr = max(1.0, r * s * weight if r > 3 else r * s)
        grid = max(1.0, rr * gap)
        gy, gx = np.mgrid[0:h:grid, 0:w:grid]
        x, y = (gx + rng.uniform(-0.5, 0.5, gx.shape) * grid).ravel(), (gy + rng.uniform(-0.5, 0.5, gx.shape) * grid).ravel()
        x, y = np.clip(x, 0, w - 1).astype(F), np.clip(y, 0, h - 1).astype(F)
        ix, iy = x.astype(int), y.astype(int)
        aim = blur(ref, rr * 0.35)
        off = blur(np.abs(aim - canvas).sum(-1), rr * 0.5)[iy, ix]
        # Fine brushes come out only near what the eye should find, and where an edge would be lost without them.
        f = focus[iy, ix]
        need = thresh * (1.9 - 1.5 * f) if r < 12 else thresh
        keep = off > need
        if r < 4:
            keep &= (rng.random(off.shape) < 0.30 + 0.9 * f + off * 2.2)
        x, y, ix, iy = x[keep], y[keep], ix[keep], iy[keep]
        order = rng.permutation(len(x))
        x, y, ix, iy = x[order], y[order], ix[order], iy[order]
        m = len(x)
        lum, chroma = 1 + rng.normal(0, 0.050, m) * (0.5 if r < 6 else 1), rng.normal(0, 0.030, m)
        tone = np.stack([lum * (1 + chroma), lum, lum * (1 - chroma)], 1).astype(F)
        rad = (rr * rng.uniform(0.7, 1.25, m)).astype(F)
        lay(canvas, height, aim, angle, region, x, y, rad, (rad * long * rng.uniform(0.6, 1.3, m)).astype(F), tone, rng.integers(0, 200, m), 0.16 if r > 12 else 0.11, bristle, body)
    return np.clip(canvas, 0, 1), height


def ink(q, img, rim):
    """Lines where one thing ends before another; heavy in the shadow, gone where light runs over the edge."""
    s, t = q.scale, np.where(q.hit, q.t, q.t.max() + 3).astype(F)
    k = np.ones((3, 3), np.uint8)
    jump = step((cv2.dilate(t, k) - t) / 1.0, 0.05, 0.16)
    crease = np.zeros_like(t)
    for i in range(3):
        crease = np.maximum(crease, cv2.dilate(q.n[..., i], k) - cv2.erode(q.n[..., i], k))
    # On skin a turn of the form is told by the light alone.
    crease = step(crease, 0.75, 1.25) * q.hit * 0.55 * np.where(q.id == 1, 0.12, 1)
    ids = np.where(q.id == 8, 1, q.id).astype(F)
    seam = (cv2.dilate(ids, k) != cv2.erode(ids, k)).astype(F) * 0.55
    raw = np.maximum(np.maximum(jump, crease), seam)
    size = blur(raw, 0.9 * s) * 1.5
    fat = blur(cv2.dilate(raw, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(3 * s) | 1,) * 2)), 0.8 * s)
    lum = blur(img.mean(-1), 6 * s)
    press = np.clip(0.55 + field(q.h, q.w, 60 * s, 11, 2) * 0.45, 0, 1)
    line = np.where(lum < 0.30, fat, size) * press * (1 - 0.9 * blur(rim, 2 * s))
    return np.clip(line, 0, 1) * q.u.get('ink', 0.8)


def eyes(q, img):
    """Last touches by hand: the small light in each eye."""
    for x, y, r, c in q.u.get('sparks', []):
        cx, cy, rr = x * q.w, y * q.w, r * q.w
        yy, xx = np.mgrid[0:q.h, 0:q.w].astype(F)
        d = np.maximum(np.abs(xx - cx + 0.3 * (yy - cy)), np.abs(yy - cy)) / rr
        a = step(1 - d, 0, 0.35)[..., None]
        img = img * (1 - a) + srgb(colour(c)) * a
    return img


def finish(img, height, q, glow, seed=9):
    """Paint has a body, light a halo, and a print a grain."""
    s = q.scale
    rich = blur(height, 0.6 * s)
    relief = (cv2.Sobel(rich, cv2.CV_32F, 1, 0) * 0.6 + cv2.Sobel(rich, cv2.CV_32F, 0, 1)) * q.u.get('impasto', 0.035)
    img = img * (1 + np.clip(relief, -0.10, 0.12)[..., None])
    lin = linear(np.clip(img, 0, 1))
    hot = glow + np.clip(lin - 0.62, 0, None) * 0.5
    for r, p in ((4, 0.22), (14, 0.20), (46, 0.20), (120, 0.14)):
        lin = lin + blur(hot, r * s) * p * q.u.get('bloom', 1.0)
    img = srgb(1 - np.exp(-lin * 1.12) + 0.10 * lin * np.exp(-lin))
    y, x = np.mgrid[0:q.h, 0:q.w].astype(F)
    v = ((x / q.w - 0.5) / 0.75) ** 2 + ((y / q.h - 0.46) / 0.80) ** 2
    img = img * (1 - 0.55 * step(v, 0.45, 1.5))[..., None]
    # Darks are pressed together, so that three values stay when the eyes are half closed.
    k = q.u.get('press', 0.55)
    img = img * (1 - k) + k * img * img * (3 - 2 * img)
    lum = img.mean(-1, keepdims=True)
    img = lum + (img - lum) * q.u.get('chroma', 1.12)
    img = img + (np.array([-0.012, 0.0, 0.016], F) * (1 - step(lum, 0, 0.45)))
    grain = blur(np.random.default_rng(seed).standard_normal((q.h, q.w)).astype(F), 0.6)
    return np.clip(img + grain[..., None] * 0.012, 0, 1)


def paint(name, folder, out, layers=False):
    q = Plate(name, folder)
    lit, focus, rim = light(q)
    back, glow, sweep = backdrop(q)
    a = q.alpha[..., None]
    tone = lambda c: srgb(1 - np.exp(-np.clip(c, 0, None) * 1.25))
    # The figure is spread a little over its own edge, so that no dark seam is painted in.
    whole = np.where(q.hit[..., None], lit, back)
    ref = tone(whole).astype(F)
    region = np.where(q.hit, 1 + (q.id == 7) * 1 + (q.id == 2) * 2, 0).astype(np.int32)
    angle = flow(whole, q, sweep)
    canvas, height = strokes(ref, q, angle, region, focus)
    keep = (0.18 + 0.62 * focus)[..., None] * q.hit[..., None]
    canvas = canvas * (1 - keep) + ref * keep
    line = ink(q, canvas, rim)[..., None]
    canvas = canvas * (1 - line * (1 - np.asarray(srgb(colour(q.u['line'])), F) * 0.35)) if line is not None else canvas
    canvas = eyes(q, canvas)
    g = np.where(q.hit[..., None], q.glow * 0.8, glow)
    whole = finish(canvas.astype(F), height, q, g.astype(F))
    save(f'{out}/{name}.png', whole)
    if layers:
        # What is behind the figure, for the places it uncovers when it moves.
        behind, thick = strokes(tone(back).astype(F), q, flow(back, q, sweep), np.zeros_like(region), focus * 0, seed=2)
        save(f'{out}/{name}-back.png', finish(behind.astype(F), thick, q, glow))
        # Three maps in grey: how near, where the figure is (with its halo), what shines.
        near = np.where(q.hit, np.clip((u_far(q) - q.t) / 4.2, 0, 1), 0).astype(F)
        for _ in range(3):
            near = np.where(q.hit, near, cv2.dilate(near, np.ones((9, 9), np.uint8)))
        near = blur(near, 5 * q.scale)
        inside = np.maximum(q.alpha, np.clip(blur(cv2.dilate(q.hit.astype(F), np.ones((3, 3), np.uint8)), 22 * q.scale) * 1.5, 0, 1))
        shine = np.clip(blur(np.where(q.hit, q.glow.max(-1), 0).astype(F), 5 * q.scale), 0, 1)
        for tag, m in (('near', near), ('inside', inside), ('shine', shine)):
            cv2.imwrite(f'{out}/{name}-{tag}.png', (np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8))
    return q


def u_far(q):
    return q.u['farther'] - 0.3


def save(path, img):
    cv2.imwrite(path, (img[..., ::-1] * 255 + 0.5).astype(np.uint8))


if __name__ == '__main__':
    args = [v for v in sys.argv[1:] if not v.startswith('--')]
    paint(args[0], args[1] if len(args) > 1 else 'artifacts/art/g', args[2] if len(args) > 2 else 'artifacts/art', '--layers' in sys.argv)
