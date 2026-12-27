"""Measures a reference sheet with OpenCV and finds the solid that all of its views agree on.

Everything is turned so that the figure looks to the right of the picture. Coordinates of the figure, in pixels of the sheet: x to the
left hand of the figure as seen from the front (to the right of the picture), y down from the crown, z out of its face.
  front    u = x          quarter  u = x cos t + z sin t + c          side  u = z
"""
import json
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage

HERE = Path(__file__).parent
FIGURES = json.loads((HERE / 'figures.json').read_text('utf-8'))
SHEETS = Path('assets/art-ref/portraits')
VIEWS = ('front', 'quarter', 'side')


def silhouettes(image):
    """The background is one even colour: whatever is not that is the figure. Returns a mask with the numbers 1 to 4, from left to right."""
    h, w = image.shape[:2]
    rim = np.concatenate([image[:12].reshape(-1, 3), image[-12:].reshape(-1, 3), image[:, :3].reshape(-1, 3)])
    ground = np.median(rim, 0)
    soft = cv2.GaussianBlur(image, (0, 0), 1.2).astype(np.float32) - ground
    # Shadows are as dark as the background but not as blue: the hue counts as much as the brightness.
    far = np.abs(soft).sum(2) + 1.5 * np.abs(soft[..., 0] - soft[..., 2])
    mask = cv2.morphologyEx((far > 24).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # Between two views lies the widest gap near a quarter of the sheet. Something thin may reach over it, so whole pieces are sorted.
    fill, cuts = mask.sum(0), [0]
    for quarter in (1, 2, 3):
        at = np.arange(int(w * (quarter / 4 - 0.075)), int(w * (quarter / 4 + 0.075)))
        runs, count = ndimage.label(fill[at] == fill[at].min())
        run = at[runs == np.argmax(np.bincount(runs)[1:]) + 1]
        cuts.append(int(run[len(run) // 2]))
    n, label, stats, middle = cv2.connectedComponentsWithStats(mask, connectivity=8)
    if (stats[1:, cv2.CC_STAT_WIDTH] > 0.33 * w).any():
        mask[:, cuts[1:]] = 0
        n, label, stats, middle = cv2.connectedComponentsWithStats(mask, connectivity=8)
    out = np.zeros((h, w), np.uint8)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 25:
            out[label == i] = np.searchsorted(cuts, middle[i][0], 'right')
    # Dark places inside a figure are filled, also those that are open only where the bust is cut off below. Where the plain
    # background shows through it stays open.
    for i in (1, 2, 3, 4):
        one = out == i
        ys, xs = np.nonzero(one)
        foot = ys.max()
        line = np.nonzero(one[foot - 2:foot + 1].any(0))[0]
        closed = one.copy()
        closed[foot, line[0]:line[-1] + 1] = True
        holes, spots, facts, _ = cv2.connectedComponentsWithStats((~closed).astype(np.uint8), connectivity=4)
        for j in range(1, holes):
            inside = spots == j
            if spots[0, 0] != j and (facts[j, cv2.CC_STAT_AREA] < 150 or np.median(far[inside]) > 8.5):
                out[inside] = i
        if (closed & ~one).any() and (out[foot - 1] == i).any():
            out[foot][(out[foot - 1] == i)] = i
    return out


def distance(mask):
    """Pixels to the outline, positive inside."""
    m = mask.astype(np.uint8)
    return cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)


class Sheet:
    def __init__(self, name):
        self.name, self.set = name, FIGURES[name]
        image = cv2.imread(str(SHEETS / f'{name}.png'))
        label = silhouettes(image)
        flips = {'front': self.set['turn'] == 'L', 'quarter': self.set['turn'] == 'L', 'side': self.set['side'] == 'L'}
        self.view, tops, feet = {}, {}, {}
        for i, key in enumerate(('front', 'quarter', 'side', 'back')):
            ys, xs = np.nonzero(label == i + 1)
            tops[key], feet[key] = int(ys.min()), int(ys.max()) + 1
        # The views stand on the same rows of the sheet; how well they do is noted.
        self.high = feet['quarter'] - tops['quarter']
        self.drift = {k: (tops[k] - tops['quarter'], feet[k] - feet['quarter']) for k in tops}
        pad, crown = 24, tops['quarter']
        chest = crown + int(self.high * self.set['head'][1])
        for key in VIEWS:
            mask = label == VIEWS.index(key) + 1
            # Slits of shadow between plates are part of the figure, wide ones only below the head.
            m = mask.astype(np.uint8)
            fine, broad = (cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r))) for r in (7, 17))
            broad[:chest] = 0
            mask = (fine | broad) > 0
            xs = np.nonzero(mask.any(0))[0]
            left, wide = xs[0], xs[-1] + 1 - xs[0]
            to = np.float32([[1, 0, pad - left], [0, 1, pad - crown]])
            size = (wide + 2 * pad, self.high + 2 * pad)
            colour = cv2.warpAffine(image, to, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            m = cv2.warpAffine(mask.astype(np.uint8), to, size, flags=cv2.INTER_NEAREST) > 0
            if flips[key]:
                colour, m = colour[:, ::-1].copy(), m[:, ::-1].copy()
            # Shadows as dark as the background, and crumbs too thin to stand, outlined by hand in heights of the figure.
            for name, full in (('patch', 1), ('cut', 0)) if key == 'quarter' else ():
                for spot in self.set.get(name, []):
                    m = cv2.fillPoly(m.astype(np.uint8), [np.round(np.array(spot) * self.high + pad).astype(np.int32)], full) > 0
            self.view[key] = {'image': colour, 'mask': m, 'far': distance(m)}
        self.pad = pad
        self.middle = {k: self._axis(k) for k in ('front', 'side')}
        self._turn()

    def _axis(self, key):
        """Middle of the head, from the upper half of the outline."""
        m = self.view[key]['mask'][self.pad:self.pad + int(self.high * self.set['head'][0])]
        xs = np.nonzero(m.any(0))[0]
        rows = np.nonzero(m)[1]
        return float(0.5 * np.median(rows) + 0.5 * (xs[0] + xs[-1]) / 2)

    def _solid(self, step, angle, shift, slack=None):
        """The solid as distances on a grid [y, z, x] with that many pixels to a cell."""
        ys, zs, xs = self.grid(step)
        f, s, q = (self.view[k]['far'] for k in ('front', 'side', 'quarter'))
        at = lambda far, u: ndimage.map_coordinates(far, np.meshgrid(ys + self.pad, u, indexing='ij'), order=1, mode='nearest')
        front, side = at(f, xs + self.middle['front']), at(s, zs + self.middle['side'])
        u = xs[None, :] * np.cos(angle) + zs[:, None] * np.sin(angle) + shift
        quarter = at(q, u.ravel()).reshape(len(ys), len(zs), len(xs))
        if slack is None:
            other = np.minimum(front[:, None, :], side[:, :, None])
        else:
            loose = ndimage.map_coordinates(slack, np.stack([np.broadcast_to((ys + self.pad)[:, None, None], quarter.shape), np.broadcast_to(u[None], quarter.shape)]), order=1, mode='nearest')
            other = np.minimum(front[:, None, :], side[:, :, None]) + loose
        return np.minimum(other, quarter), other, quarter

    def grid(self, step):
        f, s = self.view['front']['mask'], self.view['side']['mask']
        far = 40
        return (np.arange(-2 * step, self.high + 2 * step, step, dtype=np.float32),
                np.arange(-self.middle['side'] - far, s.shape[1] - self.middle['side'] + far, step, dtype=np.float32),
                np.arange(-self.middle['front'] - far, f.shape[1] - self.middle['front'] + far, step, dtype=np.float32))

    def agreement(self, angle, shift, step=8):
        """Overlap of the outlines of the solid with those of the sheet, for front, quarter and side."""
        solid = self._solid(step, angle, shift)[0] > 0
        ys, zs, xs = self.grid(step)
        out = {}
        for key, seen, u in (('front', solid.any(1), xs + self.middle['front']), ('side', solid.any(2), zs + self.middle['side'])):
            want = ndimage.map_coordinates(self.view[key]['mask'].astype(np.float32), np.meshgrid(ys + self.pad, u, indexing='ij'), order=1, mode='constant') > 0.5
            out[key] = (seen & want).sum() / max(1, (seen | want).sum())
        wide = self.view['quarter']['mask'].shape[1]
        u = ((xs[None, :] * np.cos(angle) + zs[:, None] * np.sin(angle) + shift) / step).astype(int)
        n = wide // step + 1
        seen = np.zeros((len(ys), n), bool)
        ok = (u >= 0) & (u < n)
        for j in range(len(ys)):
            seen[j][u[solid[j] & ok]] = True
        want = ndimage.map_coordinates(self.view['quarter']['mask'].astype(np.float32), np.meshgrid(ys + self.pad, (np.arange(n) + 0.5) * step, indexing='ij'), order=1, mode='constant') > 0.5
        out['quarter'] = (seen & want).sum() / max(1, (seen | want).sum())
        return out

    def _turn(self):
        """Nobody paints exactly 45 degrees: the angle and the place of the axis that make the views agree best."""
        middle = self._axis('quarter')
        best = (-1, 0.7, middle)
        for angles, shifts, step in ((np.radians(np.arange(32, 60, 5)), np.arange(-60, 61, 15), 14), (None, None, 8)):
            if angles is None:
                angles, shifts = best[1] + np.radians(np.arange(-4, 5, 2)), best[2] - middle + np.arange(-10, 11, 5)
                best = (-1, *best[1:])
            for a in angles:
                for s in shifts:
                    score = np.mean(list(self.agreement(a, middle + s, step).values()))
                    if score > best[0]:
                        best = (score, float(a), float(middle + s))
        self.angle, self.shift = best[1], best[2]
        self.overlap = self.agreement(self.angle, self.shift, 5)


if __name__ == '__main__':
    import sys
    for name in sys.argv[1:] or FIGURES:
        s = Sheet(name)
        print(f"{name:9s} high {s.high} turn {np.degrees(s.angle):4.0f} IoU front {s.overlap['front']:.3f} quarter {s.overlap['quarter']:.3f} side {s.overlap['side']:.3f}  drift {s.drift}", flush=True)
