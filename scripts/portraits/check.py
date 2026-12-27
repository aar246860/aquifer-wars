"""Looks for what may break when the figures move: python scripts/portraits/check.py <folder of frames.mjs> [sheet.jpg]

frames.mjs tells for every pixel which place of the painting it shows, so that nothing has to be guessed. For every frame (464 x 496):
  long   share of the figure on which strokes are pulled to more than LONG times their length
  torn   the same for THREAD times: where a figure comes apart its skin becomes threads, because the mesh has no holes
  tear   pixels of the largest such place in one piece
  gap    pixels of the largest opening inside the figure where the painting has no background
  blur   fine strokes that are left, 1 = as painted (Laplacian, after taking out the light)
  jump   the furthest that a place of the painting moves between two frames, in pixels, beyond what its surroundings (31 x 31) do
Writes scripts/portraits/motion.json and one sheet: at rest, and the worst frame for long, tear and jump, with the places in red.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage

from stretch import load

W, H = 464, 496
MOODS = ('IDLE', 'SELECT', 'MOVE', 'ATTACK', 'ANNOYED', 'WARNING', 'ULTIMATE')
LONG, THREAD = 1.8, 4.0
LIMIT = {'long': 0.04, 'torn': 0.004, 'tear': 60, 'gap': 12, 'blur': 0.7, 'jump': 8}
disc = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r))


def frames(folder, unit, mood, size):
    colour, cover, place = (cv2.imread(f'{folder}/{unit}-{mood}-{k}.png') for k in 'cap')
    for y in range(0, colour.shape[0], H):
        for x in range(0, colour.shape[1], W):
            cut = np.s_[y:y + H, x:x + W]
            if cover[cut].any():
                v, m, u = (place[cut][..., i].astype(np.int32) for i in range(3))
                uv = np.dstack([(u << 4) | (m >> 4), ((m & 15) << 8) | v]).astype(np.float32) / 4095 * size
                yield colour[cut], cover[cut][..., 0], uv


def detail(colour, mask):
    grey = cv2.cvtColor(colour, cv2.COLOR_BGR2GRAY).astype(np.float32)
    even = grey / (cv2.GaussianBlur(grey, (0, 0), 10) + 12)
    return float(np.abs(cv2.Laplacian(cv2.GaussianBlur(even, (0, 0), 0.8), cv2.CV_32F))[cv2.erode(mask.astype(np.uint8), disc(15)) > 0].mean())


def measure(uv, mask, scale, alpha):
    """Stretch at every pixel, where it becomes threads, and openings."""
    smooth = np.dstack([ndimage.median_filter(uv[..., i], 5) for i in (0, 1)]).astype(np.float32)
    # Places of the painting per pixel, along and across: J is small where the paint is pulled.
    dx, dy = ((np.roll(smooth, -2, a) - np.roll(smooth, 2, a)) / 4 / scale for a in (1, 0))
    e, f, g = (dx ** 2).sum(2), (dx * dy).sum(2), (dy ** 2).sum(2)
    least = np.sqrt(np.maximum((e + g) / 2 - np.sqrt(((e - g) / 2) ** 2 + f ** 2), 0))
    inner = cv2.erode(mask.astype(np.uint8), disc(9)) > 0
    step = np.maximum(np.abs(dx).max(2), np.abs(dy).max(2)) > 2.5
    long = inner & ~cv2.dilate(step.astype(np.uint8), disc(5)).astype(bool) & (least < 1 / LONG)
    long = cv2.morphologyEx(long.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    # Up to the outline, going on beyond it as it ends there.
    out = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    full = np.dstack([ndimage.median_filter(uv[..., i][out[0], out[1]], 5) for i in (0, 1)]).astype(np.float32)
    dx, dy = ((np.roll(full, -2, a) - np.roll(full, 2, a)) / 4 / scale for a in (1, 0))
    e, f, g = (dx ** 2).sum(2), (dx * dy).sum(2), (dy ** 2).sum(2)
    least = np.sqrt(np.maximum((e + g) / 2 - np.sqrt(((e - g) / 2) ** 2 + f ** 2), 0))
    torn = (cv2.erode(mask.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & (least < 1 / THREAD) & cv2.erode((least < 1 / LONG).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    n, label, facts, _ = cv2.connectedComponentsWithStats((~mask).astype(np.uint8), connectivity=4)
    gap, where = 0, np.zeros(mask.shape, bool)
    for i in range(1, n):
        x, y, w, h, area = facts[i]
        if x > 0 and y > 0 and x + w < W and y + h < H and area > gap:
            # The paint on both sides of a natural opening has background between it.
            rim = cv2.dilate((label == i).astype(np.uint8), disc(7)).astype(bool) & mask
            spots = cv2.convexHull(uv[rim].astype(np.float32))
            between = cv2.fillConvexPoly(np.zeros(alpha.shape, np.uint8), spots.astype(np.int32), 1) > 0
            if (alpha[between] < 60).sum() < 0.25 * area * scale ** 2:
                gap, where = int(area), label == i
    return long, torn, gap, where


def check(job):
    folder, unit, size, alpha = job
    colour, a, uv = next(frames(folder, unit, 'REST', size))
    rest = uv[..., 0] > 0.2
    # Pixels of the painting to one of the picture.
    scale = float(np.median(np.abs(np.roll(uv[..., 0], -2, 1) - np.roll(uv[..., 0], 2, 1))[cv2.erode(rest.astype(np.uint8), disc(9)) > 0])) / 4
    fine = detail(colour, rest)
    out, worst = {}, {k: (-1.0, '', colour) for k in ('long', 'tear', 'jump')}
    red = lambda c, m: np.where(cv2.dilate(m.astype(np.uint8), disc(3))[..., None] > 0, (0, 0, 255), c).astype(np.uint8)
    for mood in MOODS:
        now, before = {'long': 0.0, 'torn': 0.0, 'tear': 0.0, 'gap': 0, 'blur': 9.0, 'jump': 0.0}, None
        for i, (c, a, uv) in enumerate(frames(folder, unit, mood, size)):
            mask = uv[..., 0] > 0.2
            long, torn, gap, _ = measure(uv, mask, scale, alpha)
            found = {'long': (long.sum() / mask.sum(), long), 'torn': (torn.sum() / mask.sum(), torn), 'tear': (float(cv2.connectedComponentsWithStats(torn.astype(np.uint8))[2][1:, 4].max(initial=0)), torn), 'jump': (0.0, long)}
            now['gap'], now['blur'] = max(now['gap'], gap), min(now['blur'], detail(c, mask) / fine)
            # Where every fourth place of the painting stands now, and where it stood.
            at = np.full((size[1] // 4 + 2, size[0] // 4 + 2, 2), np.nan, np.float32)
            ys, xs = np.nonzero(cv2.erode(mask.astype(np.uint8), disc(3)))
            at[(uv[ys, xs, 1] / 4).astype(int), (uv[ys, xs, 0] / 4).astype(int)] = np.stack([xs, ys], 1)
            if before is not None:
                way = at - before
                ok = ~np.isnan(way[..., 0])
                full, part = cv2.blur(np.where(ok[..., None], way, 0), (9, 9)), cv2.blur(ok.astype(np.float32), (9, 9))
                odd = np.where(ok & (part > 0.3), np.hypot(*(way - full / np.maximum(part, 1e-3)[..., None]).transpose(2, 0, 1)), 0)
                # One lonely sample is noise of the grid.
                odd = cv2.medianBlur(odd.astype(np.float32), 3)
                y, x = np.unravel_index(odd.argmax(), odd.shape)
                spot = np.zeros(mask.shape, np.uint8)
                if odd.max() > 0 and ok[y, x]:
                    cv2.circle(spot, tuple(int(v) for v in at[y, x]), 9, 1, 2)
                found['jump'] = (float(odd.max()), spot > 0)
            before = at
            for k, (size_, where) in found.items():
                now[k] = max(now[k], float(size_))
                if k in worst and size_ > worst[k][0]:
                    worst[k] = (float(size_), f'{mood} {i / 30:.2f}s', red(c, where))
        out[mood] = {k: round(float(v), 3) for k, v in now.items()}
    return unit, out, colour, worst


def painting(unit):
    import io
    import struct

    from PIL import Image
    raw = Path(f'assets/busts/{unit}.bust').read_bytes()
    p = Image.open(io.BytesIO(raw[4 + struct.unpack('<I', raw[:4])[0]:])).convert('RGBA')
    return p.size, np.asarray(p)[..., 3]


if __name__ == '__main__':
    folder, sheet = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'artifacts/portraits-motion.jpg'
    order = [u for u in json.loads(Path('scripts/portraits/figures.json').read_text('utf-8')) if Path(f'{folder}/{u}-REST-p.png').exists()]
    with ProcessPoolExecutor(8) as pool:
        done = list(pool.map(check, [(folder, u, *painting(u)) for u in order]))
    report, w, h, wide = {}, 232, 248, 4 * 238 + 20
    picture = np.full(((h + 6) * ((len(done) + 1) // 2), 2 * wide, 3), (26, 23, 20), np.uint8)
    for n, (unit, out, rest, worst) in enumerate(done):
        reach = load(unit)[0]['reach']
        report[unit] = {'reach': reach, 'moods': out}
        most = {k: (min if k == 'blur' else max)(r[k] for r in out.values()) for k in LIMIT}
        bad = [f'{m} {k} {v}' for m, r in out.items() for k, v in r.items() if (v < LIMIT[k] if k == 'blur' else v > LIMIT[k])]
        print(f'{unit:10s}', most, '  LOOK AT ' + '; '.join(bad) if bad else '')
        x0, y0 = n % 2 * wide, n // 2 * (h + 6)
        for i, (what, text) in enumerate([(rest, f'{unit} at rest')] + [(worst[k][2], f'{k} {100 * worst[k][0]:.1f}% {worst[k][1]}' if k == 'long' else f'{k} {worst[k][0]:.0f}px {worst[k][1]}') for k in ('long', 'tear', 'jump')]):
            x = x0 + i * (w + 6)
            picture[y0:y0 + h, x:x + w] = cv2.resize(what, (w, h), interpolation=cv2.INTER_AREA)
            cv2.putText(picture, text, (x + 4, y0 + h - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (240, 240, 240), 1, cv2.LINE_AA)
    cv2.imwrite(sheet, picture, [cv2.IMWRITE_JPEG_QUALITY, 88])
    Path('scripts/portraits/motion.json').write_text(json.dumps(report) + '\n', 'utf-8', newline='\n')
