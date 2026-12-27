"""Leaders of the select screen: python scripts/portraits/plates.py [factions]

The quarter view of a leader is laid again in long strokes at three times its size, lit from behind, and put before the ground of its side
(assets/leaders/<faction>-back.webp, painted by scripts/art). Writes to assets/leaders/ and assets/shell/beta/:
  <faction>.webp        1500 x 1320, figure and ground
  <faction>-maps.webp    750 x 1980, grey: near, inside, shine, one below the other
  leader-<faction>.webp  480 x 600, the small picture of the single file version
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

from bake import MESH, SWELL, paint, shape, smooth
from sheet import Sheet

W, H = 1500, 1320
F = np.float32
"""Where the face is on the sheet (heights of the figure), where it goes on the plate, how high the figure is there, colour of the light behind."""
LEADERS = {
    'analyticals': {'id': 'axiom', 'face': (0.315, 0.455), 'to': (700, 606), 'high': 1200, 'rim': (0.30, 0.95, 1.0), 'bounce': (0.02, 0.16, 0.22)},
    'numerics': {'id': 'command', 'face': (0.50, 0.40), 'to': (735, 542), 'high': 1200, 'rim': (1.0, 0.50, 0.16), 'bounce': (0.55, 0.17, 0.03)},
    'agents': {'id': 'datalake', 'face': (0.46, 0.42), 'to': (700, 520), 'high': 1330, 'rim': (0.12, 0.5, 0.31), 'bounce': (0.02, 0.16, 0.08)},
    'stochastics': {'id': 'prior', 'face': (0.42, 0.30), 'to': (735, 440), 'high': 1420, 'rim': (0.72, 0.46, 1.0), 'bounce': (0.12, 0.05, 0.24)},
}


def blur(x, s):
    return cv2.GaussianBlur(x, (0, 0), s)


def tangent(grey, s):
    """Direction along the strokes: that of the nearest edge. Where nothing leads the brush it follows the edges further away."""
    gx, gy = cv2.Sobel(grey, cv2.CV_32F, 1, 0), cv2.Sobel(grey, cv2.CV_32F, 0, 1)
    strong = smooth(0.12, 0.4, np.hypot(gx, gy)).astype(F)
    gx, gy = gx * strong, gy * strong
    a, b, c = (sum(k * blur(q, r * s) for r, k in ((1, 1), (4, 0.02), (14, 1e-4), (40, 1e-6))) for q in (gx * gx, gx * gy, gy * gy))
    t = 0.5 * np.arctan2(2 * b, a - c) + np.pi / 2
    return np.cos(t).astype(F), np.sin(t).astype(F)


def drag(x, way, reach, spread):
    """Mean along the strokes."""
    h, w = x.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(F)
    total, weight = x.copy(), 1.0
    for sign in (-1, 1):
        px, py = xx.copy(), yy.copy()
        for i in range(1, reach + 1):
            dx, dy = (cv2.remap(q, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for q in way)
            px, py = px + sign * dx, py + sign * dy
            k = float(np.exp(-(i / spread) ** 2 / 2))
            total += k * cv2.remap(x, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            weight += k
    return total / weight


def facets(x, r, sharp=8):
    """Every place takes the colour of the calmest of eight wedges around it: flat patches with hard borders, as a flat brush leaves them."""
    y, z = np.mgrid[-r:r + 1, -r:r + 1].astype(F)
    turn, far = np.arctan2(y, z), np.hypot(y, z)
    top = bottom = 0
    for i in range(8):
        off = np.abs((turn - i * np.pi / 4 + np.pi) % (2 * np.pi) - np.pi)
        k = (np.exp(-(far / (0.55 * r)) ** 2 / 2) * np.clip(1.25 - off / (np.pi / 8), 0, 1) * (far <= r)).astype(F)
        k[r, r] = k.max()
        k /= k.sum()
        mean = cv2.filter2D(x, -1, k, borderType=cv2.BORDER_REPLICATE)
        rough = np.clip(cv2.filter2D(x * x, -1, k, borderType=cv2.BORDER_REPLICATE) - mean * mean, 0, None).sum(2)
        calm = 1 / (1e-3 + np.sqrt(rough.astype(np.float64))) ** sharp
        top, bottom = top + mean * calm[..., None], bottom + calm
    return (top / bottom[..., None]).astype(F)


def paint_large(small, k, size):
    """The painting at k times its size, laid again."""
    big = np.clip(cv2.resize(small, size, interpolation=cv2.INTER_LANCZOS4), 0, 1)
    way = tangent(big.mean(2), 3.0 * k / 2.5)
    x = drag(big, way, 5, 2.6)
    x = facets(x, max(3, round(1.7 * k)))
    x = drag(x, tangent(x.mean(2), 2.5), 3, 1.6)
    x = np.clip(x + 0.9 * (x - blur(x, 1.4)) + 0.35 * (x - blur(x, 5)), 0, 1)
    # Threads of the bristles, and here and there an edge where paint lies thick.
    noise = np.random.default_rng(4).standard_normal(x.shape[:2]).astype(F)
    hair = drag(blur(noise, 0.7), way, 16, 9)
    hair /= hair.std()
    body = drag(blur(np.random.default_rng(5).standard_normal(x.shape[:2]).astype(F), 2.2), way, 16, 10)
    body /= body.std()
    lum = x.mean(2, keepdims=True)
    return np.clip(x * (1 + 0.03 * hair[..., None] + 0.04 * body[..., None]) + 0.004 * hair[..., None] * smooth(0.05, 0.3, lum), 0, 1).astype(F)


def leader(faction):
    set_ = LEADERS[faction]
    s = Sheet(set_['id'])
    picture = paint(s, faction).astype(F) / 255
    k = set_['high'] / s.high
    size = (round(picture.shape[1] * k), round(picture.shape[0] * k))
    colour = paint_large(picture[..., :3], k, size)
    alpha = cv2.resize(picture[..., 3], size, interpolation=cv2.INTER_CUBIC)
    cover, shine = smooth(0.22, 0.31, blur(np.minimum(alpha, 0.5), 1.8 * k)), np.clip(alpha * 2 - 1, 0, 1)
    p, n, _ = shape(s)
    wide = len(np.arange(0, s.view['quarter']['mask'].shape[1], MESH))
    a, b = np.cos(s.angle), np.sin(s.angle)
    grid = lambda v: v.reshape(-1, wide).astype(F)
    to = np.float32([[MESH * k, 0, 0], [0, MESH * k, (s.pad - SWELL) * k]])
    spread = lambda v: cv2.warpAffine(grid(v), to, size, flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    depth = spread(-p[:, 0] * b + p[:, 2] * a) / s.high
    # Seen from the camera: to the right, up, towards it.
    nx, ny = spread(n[:, 0] * a + n[:, 2] * b), -spread(n[:, 1])

    # Onto the plate.
    x0, y0 = (set_['to'][i] - (set_['face'][i] * s.high + s.pad) * k for i in (0, 1))
    move = np.float32([[1, 0, x0], [0, 1, y0]])
    lay = lambda v, border=cv2.BORDER_CONSTANT: cv2.warpAffine(v.astype(F), move, (W, H), flags=cv2.INTER_LINEAR, borderMode=border)
    colour, cover, shine, depth, nx, ny = lay(colour, cv2.BORDER_REPLICATE), lay(cover), lay(shine), lay(depth, cv2.BORDER_REPLICATE), lay(nx, cv2.BORDER_REPLICATE), lay(ny, cv2.BORDER_REPLICATE)
    back = cv2.resize(np.asarray(Image.open(f'assets/leaders/{faction}-back.webp').convert('RGB'), F) / 255, (W, H), interpolation=cv2.INTER_CUBIC)
    line = lambda c: np.clip(c, 0, 1) ** 2.2
    lit, ground, rim, bounce = line(colour), line(back), np.array(set_['rim'], F), np.array(set_['bounce'], F)
    yy, xx = np.mgrid[0:H, 0:W].astype(F)
    stroke = blur(np.random.default_rng(7).standard_normal((H, W)).astype(F), 9)
    stroke = stroke / stroke.std() * 0.06
    # The main light finds the head and leaves the rest to the dark, in steps.
    off = np.hypot((xx - set_['to'][0] - 40) / 1.0, (yy - set_['to'][1]) / 1.15) / set_['high'] + stroke * 0.4
    lamp = 0.42 + 0.42 * smooth(0.58, 0.50, off) + 0.46 * smooth(0.36, 0.29, off)
    side = 0.80 + 0.32 * smooth(-0.12, 0.0, nx * 0.75 + ny * 0.55 + stroke)
    lit = lit * (1.35 * lamp * side)[..., None]
    grey = lit.mean(2, keepdims=True)
    lit += (line(colour) * 2.2 + 0.015) * bounce * (smooth(0.0, 0.35, -ny + stroke) * smooth(0.35, 0.95, yy / H))[..., None]
    # Hard light from behind along the outline: broad to the left, a hair to the right.
    shift = lambda dx, dy: cv2.warpAffine(cover, np.float32([[1, 0, dx], [0, 1, dy]]), (W, H), borderMode=cv2.BORDER_REPLICATE)
    uneven = 0.65 + 0.5 * smooth(-0.5, 0.9, stroke / 0.06)
    edge = np.clip(cover - shift(8, 6), 0, 1) * uneven + 0.55 * np.clip(cover - shift(-4, 3), 0, 1)
    lit += rim * (edge * (0.16 + 1.5 * np.sqrt(np.clip(grey[..., 0], 0, 1))))[..., None]
    lit += line(colour) * (shine * 1.6)[..., None]
    halo = blur((line(colour) * shine[..., None] * cover[..., None]).astype(F), 16) * 0.9 + blur((line(colour) * shine[..., None] * cover[..., None]).astype(F), 50) * 1.1
    # The bust goes down into the dark.
    foot = y0 + (s.high + s.pad) * k
    down = smooth(min(foot, H + 60) - 30, min(foot, H + 60) - 330, yy + stroke * 500)
    lit = lit * (0.12 + 0.88 * down)[..., None]
    inside = cover * smooth(foot - 6, foot - 90, yy + stroke * 300)
    # Behind the shoulders the ground is darker, so that the outline stands.
    ground = ground * (1 - 0.35 * blur(cover, 60))[..., None]
    out = ground * (1 - inside[..., None]) + lit * inside[..., None] + halo
    out = np.where(out > 0.7, 0.7 + 0.3 * (1 - np.exp(-(out - 0.7) / 0.3)), out)
    out = np.clip(out, 0, 1) ** (1 / 2.2)
    out = np.clip(out + np.random.default_rng(9).standard_normal((H, W, 1)).astype(F) * 0.006, 0, 1)
    plate = Image.fromarray((out * 255).round().astype(np.uint8))
    plate.save(f'assets/leaders/{faction}.webp', quality=84, method=6)

    seen = cover > 0.4
    lo, hi = np.percentile(depth[seen], [3, 99])
    near = np.where(seen, 0.32 + 0.6 * np.clip((depth - lo) / (hi - lo), 0, 1), 0).astype(F)
    where = ndimage.distance_transform_edt(~seen, return_distances=False, return_indices=True)
    reach = smooth(70, 20, ndimage.distance_transform_edt(~seen))
    near = blur((near[where[0], where[1]] * reach).astype(F), 9)
    maps = np.vstack([cv2.resize(v.astype(F), (W // 2, H // 2), interpolation=cv2.INTER_AREA) for v in (near, cv2.dilate(inside.astype(F), np.ones((3, 3))), shine * inside)])
    Image.fromarray((np.clip(maps, 0, 1) * 255).round().astype(np.uint8)).convert('RGB').save(f'assets/leaders/{faction}-maps.webp', quality=88, method=6)
    x = int(np.clip(set_['to'][0] - 0.4 * H, 0, W - 0.8 * H))
    plate.crop((x, 0, x + round(0.8 * H), H)).resize((480, 600), Image.LANCZOS).save(f'assets/shell/beta/leader-{faction}.webp', quality=76, method=6)
    print(faction, f'x{k:.2f}', 'face', [round(set_['to'][0] / W, 3), round(set_['to'][1] / H, 3)], [Path(f).stat().st_size // 1024 for f in (f'assets/leaders/{faction}.webp', f'assets/leaders/{faction}-maps.webp', f'assets/shell/beta/leader-{faction}.webp')], 'KB', flush=True)


if __name__ == '__main__':
    for name in sys.argv[1:] or LEADERS:
        leader(name)
