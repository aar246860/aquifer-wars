"""Bakes the portraits: python scripts/portraits/bake.py [ids]

From the reference sheet of a figure comes a solid (sheet.py). Seen from where the quarter view was painted its near side is measured as a
relief, and that view is the paint on it. Writes assets/busts/<id>.bust: length of the mesh (4 bytes), the mesh (gzip, read by
src/comms/bust/file.ts), the paint (WebP: opacity below one half is the outline, above it what glows).
"""
import gzip
import io
import json
import struct
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

from sheet import FIGURES, Sheet, distance
from stretch import pulled

OUT = Path('assets/busts')
SUBJECTS = json.loads((Path(__file__).parent / 'subjects.json').read_text('utf-8'))
STEP = 5.0
"""Pixels between two corners of the relief, and how far it goes on beyond the outline, which is cut from the paint."""
MESH, SWELL = 5, 9
"""Hue of what glows, in degrees, and how far from it still counts."""
GLOW = {'analyticals': (184, 26), 'numerics': (34, 20), 'agents': (162, 28), 'stochastics': (274, 26)}


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def solid(s):
    """The solid, given a little slack where the other views leave less than the quarter view shows."""
    ys, zs, xs = s.grid(STEP)
    a, b = np.cos(s.angle), np.sin(s.angle)
    _, other, quarter = s._solid(STEP, s.angle, s.shift)
    mask = s.view['quarter']['mask']
    n = mask.shape[1] // int(STEP) + 1
    u = np.clip(((xs[None] * a + zs[:, None] * b + s.shift) / STEP).round().astype(int), 0, n - 1)
    # For every place of the quarter view: how much slack it takes until something of the solid stands there.
    need = np.full((len(ys), n), -1e3, np.float32)
    for j in range(len(ys)):
        np.maximum.at(need[j], u.ravel(), other[j].ravel())
    seen = ndimage.map_coordinates(mask.astype(np.float32), np.meshgrid(ys + s.pad, np.arange(n) * STEP, indexing='ij'), order=1, mode='constant') > 0.3
    slack = np.where(seen, np.clip(9 - need, 0, 90), 0)
    slack = ndimage.gaussian_filter(ndimage.grey_dilation(slack, 3), 1.2)
    slack = np.maximum(slack, np.where(seen, np.clip(5 - need, 0, 90), 0))
    big = cv2.resize(slack.astype(np.float32), (mask.shape[1], int(len(ys) * STEP)), interpolation=cv2.INTER_LINEAR)
    rows = np.zeros(mask.shape, np.float32)
    first = int(s.pad + ys[0])
    part = big[:mask.shape[0] - first]
    rows[first:first + len(part)] = part
    field, other, quarter = s._solid(STEP, s.angle, s.shift, rows)
    # The far side was not painted at an angle. It is taken to be like the near one, where that is no more than the front view shows.
    um = -xs[None] * a + zs[:, None] * b + s.shift
    twin = ndimage.map_coordinates(s.view['quarter']['far'], np.stack([np.broadcast_to((ys + s.pad)[:, None, None], field.shape), np.broadcast_to(um[None], field.shape)]), order=1, mode='nearest')
    far = smooth(0, 60, xs)[None, None]
    field = np.minimum(field, twin + 30 + 200 * (1 - far))
    return ndimage.gaussian_filter(np.clip(field, -60, 60), 0.8), (ys, zs, xs)


def shape(s):
    """The near side of the solid as a sheet without holes: corners in pixels (x, y, z), normals, triangles."""
    field, (ys, zs, xs) = solid(s)
    mask = s.view['quarter']['mask']
    a, b = np.cos(s.angle), np.sin(s.angle)
    cols, rows = np.arange(0, mask.shape[1], MESH), np.arange(s.pad - SWELL, s.pad + s.high + 1, MESH)
    u, y = np.meshgrid(cols - s.shift, rows - s.pad)
    # From the camera inwards until the solid begins. To the right of the picture is (a, b) in x and z, towards the camera (-b, a).
    far = np.hypot(np.abs(xs).max(), np.abs(zs).max())
    depth = np.full(u.shape, np.nan)
    for t in np.arange(far, -far, -2.0):
        x, z = u * a - t * b, u * b + t * a
        hit = np.isnan(depth) & (ndimage.map_coordinates(field, [(y - ys[0]) / STEP, (z - zs[0]) / STEP, (x - xs[0]) / STEP], order=1, mode='constant', cval=-60) > 0)
        depth[hit] = t
    seen = ~np.isnan(depth) & (mask[rows.clip(0, mask.shape[0] - 1)][:, cols] > 0)
    near = ndimage.distance_transform_edt(~seen, return_distances=False, return_indices=True)
    depth = ndimage.median_filter(depth[near[0], near[1]], 5)
    # What floats by itself is a flat piece.
    count, part, facts, _ = cv2.connectedComponentsWithStats((mask > 0).astype(np.uint8))
    part = part[rows.clip(0, mask.shape[0] - 1)][:, cols]
    for i in range(1, count):
        mine = part == i
        if mine.sum() > 12 and facts[i, cv2.CC_STAT_AREA] < 0.15 * (mask > 0).sum():
            flat = np.linalg.lstsq(np.stack([u[mine], y[mine], np.ones(mine.sum())], 1), depth[mine], rcond=None)[0]
            around = ndimage.binary_dilation(mine, iterations=4) & ((part == 0) | mine)
            depth[around] = (flat[0] * u + flat[1] * y + flat[2])[around]
    # Steps in the relief become slopes: the paint stretches a little there when a head turns, and nothing tears.
    depth = ndimage.gaussian_filter(depth, 1.1)
    du, dy = (ndimage.gaussian_filter(np.gradient(depth, MESH, axis=i), 1.2) for i in (1, 0))
    place = np.stack([u * a - depth * b, y, u * b + depth * a], -1)
    normal = np.stack([-du * a - b, -dy, -du * b + a], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    there = cv2.dilate(mask.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * SWELL + 1,) * 2))
    there = np.pad(there, ((0, MESH), (0, MESH)))
    cell = np.zeros((len(rows) - 1, len(cols) - 1), bool)
    for i in range(0, MESH + 1):
        for j in range(0, MESH + 1):
            cell |= there[np.minimum(rows[:-1] + i, len(there) - 1)][:, cols[:-1] + j] > 0
    j, i = np.nonzero(cell)
    n = len(cols)
    c = j * n + i
    t = np.stack([np.stack([c, c + n, c + 1], 1), np.stack([c + 1, c + n, c + n + 1], 1)], 1).reshape(-1, 3)
    return place.reshape(-1, 3), normal.reshape(-1, 3), t


def tidy(p, n, w, t):
    """Corners in the order in which the triangles need them; the others go."""
    order = np.full(len(p), -1)
    _, first = np.unique(t.ravel(), return_index=True)
    names = t.ravel()[np.sort(first)]
    order[names] = np.arange(len(names))
    return p[names], n[names], w[names], order[t]


def paint(s, faction):
    hue, reach = GLOW[faction]
    lamps = [(hue, reach, *GLOWING[faction])] + s.set.get('glow', [])
    v = s.view['quarter']
    image, mask = v['image'], v['mask']
    # Beyond the outline the paint goes on, so that nothing of the background is ever mixed in.
    inner = distance(mask) > 1.6
    near = ndimage.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    colour = image[near[0], near[1]]
    far = distance(cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.1) > 0.5) - 0.4
    cover = np.clip(far / 3 + 0.5, 0, 1)
    hsv = cv2.cvtColor(cv2.GaussianBlur(colour, (0, 0), 0.7).astype(np.float32) / 255, cv2.COLOR_BGR2HSV)
    glow = np.zeros(mask.shape)
    for hue, reach, low, bright in lamps:
        off = np.abs((hsv[..., 0] - hue + 180) % 360 - 180)
        glow = np.maximum(glow, smooth(reach, reach * 0.55, off) * smooth(0.45, 0.68, hsv[..., 1]) * smooth(low, bright, hsv[..., 2]))
    white = smooth(0.9, 0.98, hsv[..., 2]) * smooth(0.05, 0.6, cv2.GaussianBlur(glow, (0, 0), 6))
    glow = cv2.GaussianBlur(np.maximum(glow, white).astype(np.float32), (0, 0), 0.8) * (cover > 0.99)
    glow[glow < 0.06] = 0
    v['glow'] = glow
    alpha = np.where(cover < 1, cover * 0.5, 0.5 + 0.5 * glow)
    return np.dstack([cv2.cvtColor(colour, cv2.COLOR_BGR2RGB), (alpha * 255).round().astype(np.uint8)])[:s.high + 2 * s.pad]


def reach(figure, most):
    """How far the head may turn to the left, to the right and down before more than PULLED of the picture is stretched. Thin things that stick out bend earlier: `most`."""
    furthest = lambda angles, turned: round(float(max([a for a in angles if pulled(figure, *turned(a))[0] < PULLED], default=angles[0])), 2)
    sides = np.arange(0.12, most + 0.01, 0.02)
    return [-furthest(sides, lambda a: (-a,)), furthest(sides, lambda a: (a,)), furthest(np.arange(0.08, 0.31, 0.02), lambda a: (0, a))]


PULLED = 0.025
GLOWING = {'analyticals': (0.5, 0.72), 'numerics': (0.78, 0.92), 'agents': (0.36, 0.6), 'stochastics': (0.62, 0.85)}


def bake(name):
    s = Sheet(name)
    faction, k = SUBJECTS[name]['faction'], s.high
    picture = paint(s, faction)
    p, n, t = shape(s)
    down = p[:, 1] / k
    a, b = s.set['head']
    head = 1 - smooth(a, b, down)
    # Chimneys and crystals behind a head belong to the back.
    across = (p[:, 0] * np.cos(s.angle) + p[:, 2] * np.sin(s.angle) + s.shift - s.pad) / k
    for spot in s.set.get('still', []):
        head[[cv2.pointPolygonTest(np.float32(spot), (float(x), float(y)), False) >= 0 for x, y in zip(across, down)]] = 0
    # Shoulders beside a head: the way over is spread out.
    for spot in s.set.get('soft', []):
        head *= [smooth(0, 0.06, -cv2.pointPolygonTest(np.float32(spot), (float(x), float(y)), True)) for x, y in zip(across, down)]
    jaw = np.zeros(len(p))
    if 'jaw' in s.set:
        mouth, chin, wide = s.set['jaw']
        front_z = np.percentile(p[(down > mouth - 0.1) & (down < mouth), 2], 99)
        jaw = smooth(mouth - 0.008, mouth + 0.02, down) * smooth(front_z - 0.22 * k, front_z - 0.08 * k, p[:, 2]) * smooth(wide / 2 * 1.25, wide / 2 * 0.8, np.abs(p[:, 0]) / k)
    w = np.stack([head, jaw], 1)
    p, n, w, t = tidy(p, n, w, t)
    # Units: the bust is 40 high, y up, the crown at 0.
    unit = 40 / k
    place = p * [unit, -unit, unit]
    normal = n * [1, -1, 1]
    high, wide = picture.shape[:2]
    # u = x a + z b + c; v = y d + e.
    view = [np.cos(s.angle) / unit / wide, np.sin(s.angle) / unit / wide, (s.shift + 0.5) / wide]
    qm = s.view['quarter']['mask']
    top, foot = s.set['frame']
    cols = np.nonzero(qm[s.pad:s.pad + int(k * s.set['head'][0])])[1]
    body = np.nonzero(qm.any(0))[0]
    middle = 0.7 * np.median(cols) + 0.3 * (body[0] + body[-1]) / 2 + s.set.get('aside', 0) * k
    header = {'corners': len(p), 'triangles': len(t), 'lo': place.min(0).tolist(), 'hi': place.max(0).tolist(), 'turn': s.angle,
              'view': view, 'rows': [-1 / unit / high, (s.pad + 0.5) / high], 'look': [(middle - s.shift) * unit, -(top + foot) / 2 * 40], 'tall': (foot - top) * 40,
              'ease': s.set.get('ease', 1), 'neck': [0, -40 * (s.set['head'][0] * 0.6 + s.set['head'][1] * 0.4), 0], 'jaw': [0, -40 * (s.set['jaw'][0] - 0.03), float(np.percentile(place[:, 2], 60))] if 'jaw' in s.set else None}
    header['reach'] = reach((header, place, w[:, 0], t), s.set.get('reach', 0.42))
    lo, hi = place.min(0), place.max(0)
    planes = []

    def words(v):
        d = np.diff(np.concatenate([[0], v.astype(np.int64)]))
        z = np.where(d < 0, -2 * d - 1, 2 * d)
        planes.extend([(z & 255).astype(np.uint8).tobytes(), (z >> 8).astype(np.uint8).tobytes()])

    def small(v):
        planes.append((np.diff(np.concatenate([[0], v.astype(np.int64)])) & 255).astype(np.uint8).tobytes())
    for i in range(3):
        words(np.round((place[:, i] - lo[i]) / (hi[i] - lo[i]) * 16383))
    for i in range(3):
        small(np.round(normal[:, i] * 127))
    for i in range(2):
        small(np.round(np.clip(w[:, i], 0, 1) * 255))
    # Each corner is named by its distance from the newest one.
    flat, back, newest = t.ravel(), [], 0
    for i in flat:
        back.append(newest - i)
        newest = max(newest, i + 1)
    back = np.array(back)
    planes.extend([(back & 255).astype(np.uint8).tobytes(), (back >> 8).astype(np.uint8).tobytes()])
    head_bytes = json.dumps(header, separators=(',', ':')).encode()
    mesh = gzip.compress(struct.pack('<I', len(head_bytes)) + head_bytes + b''.join(planes), 9, mtime=0)
    webp = io.BytesIO()
    Image.fromarray(picture, 'RGBA').save(webp, 'WEBP', quality=93, alpha_quality=95, method=6, exact=True)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{name}.bust').write_bytes(struct.pack('<I', len(mesh)) + mesh + webp.getvalue())
    report = {'id': name, 'turn': round(float(np.degrees(s.angle)), 1), 'iou': {key: round(float(v), 4) for key, v in s.overlap.items()}, 'drift': s.drift, 'reach': header['reach'], 'corners': len(p), 'triangles': len(t), 'mesh_kb': len(mesh) // 1024, 'paint_kb': len(webp.getvalue()) // 1024, 'paint': [wide, high], 'glow': round(float(s.view['quarter']['glow'][qm].mean()), 4)}
    return report


if __name__ == '__main__':
    names = sys.argv[1:] or list(FIGURES)
    kept = Path('scripts/portraits/calibration.json')
    known = json.loads(kept.read_text('utf-8')) if kept.exists() else {}
    with ProcessPoolExecutor(4) as pool:
        for r in pool.map(bake, names):
            known[r['id']] = r
            print(r, flush=True)
    kept.write_text(json.dumps({n: known[n] for n in FIGURES if n in known}, indent=1, ensure_ascii=False) + '\n', 'utf-8', newline='\n')
