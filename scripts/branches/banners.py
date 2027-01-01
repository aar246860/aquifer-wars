"""The pictures on the cards of the second stage: checks what was drawn and packs it.

python scripts/branches/banners.py [ids]   assets/art-ref/branches/<id>.png -> assets/branches/<id>.webp, report in artifacts/visual/banners.json
What fails has to be drawn again (delete the file, then prompts.py generate <id>), twice at most.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).parent
SUBJECTS = json.loads((HERE / 'subjects.json').read_text('utf-8'))
RAW, OUT = Path('assets/art-ref/branches'), Path('assets/branches')
#: Size of the pictures in the game and the room that stays free above the highest thing on the head.
SIZE, ROOM = (1120, 630), 0.125
#: Row of the top of the head and of whatever else of the figure stands highest, as shares of the picture; measured by hand on the drawing.
TOPS = json.loads((HERE / 'tops.json').read_text('utf-8'))


def lab(img: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)


def settle(img: np.ndarray, top: float, high: float) -> tuple[np.ndarray, int]:
    """Moves the picture down until the head has its room. The lowest quarter is dark anyway; above, the sky goes on."""
    h = img.shape[0]; by = max(0, round((ROOM - top) * h), round((0.075 - high) * h))
    if not by:
        return img, 0
    # Above the drawing there is only dark air, and what shines in it dies away before it gets there: nothing may run into the new part and stop.
    rows = img[:by].reshape(-1, 3); air = np.median(rows[rows.sum(1) <= np.median(rows.sum(1))], 0)
    wide = cv2.GaussianBlur(img[:by], (0, 0), 90).astype(np.float32); ground = np.minimum(wide.mean(0, keepdims=True), air * 1.25 + 4)
    fade = round(min(high * h * 0.9, by * 1.6)); k = np.linspace(0, 1, max(fade, 1))[:, None, None]; k = k * k * (3 - 2 * k)
    below = img[:-by].astype(np.float32); below[:fade] = ground * (1 - k) + below[:fade] * k
    grain = np.random.default_rng(7).normal(0, 1.1, (by, img.shape[1], 1))
    out = np.clip(np.concatenate([np.repeat(ground, by, 0) + grain, below], 0), 0, 255).astype(np.uint8)
    return out, by


def letters(gray: np.ndarray) -> int:
    """Rows of small, equally tall, evenly spaced, hard-edged spots, as writing is."""
    _, hard = cv2.threshold(cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, np.ones((15, 15), np.uint8)), 90, 255, cv2.THRESH_BINARY)
    _, _, s, c = cv2.connectedComponentsWithStats(hard)
    small = [(x, y, w, h) for x, y, w, h, a in s[1:] if 8 <= h <= 28 and 3 <= w <= 28 and a > 0.25 * w * h]
    best = 0
    for x, y, w, h in small:
        row = [q for q in small if abs(q[1] + q[3] - y - h) <= 2 and abs(q[3] - h) <= 3 and abs(q[0] - x) < 260]
        best = max(best, len(row))
    return best


def check(name: str, img: np.ndarray, ref: np.ndarray, top: float, high: float, added: int) -> dict:
    h, w = img.shape[:2]; L, R = lab(img), lab(ref); g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    # A border is pale and long; a beam that leaves the picture is coloured and short.
    def border(strip: np.ndarray) -> float:
        q = strip.reshape(-1, 3).astype(int)
        return float(((q.min(1) > 185) & (q.max(1) - q.min(1) < 40)).mean())
    edges = [img[:6], img[-6:], img[:, :6], img[:, -6:]]
    lit = lambda q: q[q[..., 0] > 22]
    spread = lambda q: float(np.percentile(q[..., 0], 97) - np.percentile(q[..., 0], 8))
    def hue(q: np.ndarray) -> float:
        c = q[np.hypot(q[..., 1], q[..., 2]) > 28]; return float(np.degrees(np.arctan2(c[:, 2].mean(), c[:, 1].mean())))
    a, b = hue(L), hue(R)
    r = {
        'head room': round(top, 3), 'highest thing': round(high, 3),
        'top edge, brightest': int(g[:4, int(w * 0.15):int(w * 0.85)].max()), 'bottom quarter, mean L': round(float(L[int(h * 0.86):, :, 0].mean()), 1),
        'white border': round(max(border(e) for e in edges), 3), 'letters in a row': letters(g),
        'contrast / leader': [round(spread(L), 1), round(spread(R), 1)], 'hue of the light / leader': [round(a), round(b)],
        'mean L / leader': [round(float(lit(L)[:, 0].mean()), 1), round(float(lit(R)[:, 0].mean()), 1)],
    }
    # The part above the drawing is dark and even: no smears.
    r['added part, brightest over its mean'] = round(float(g[:added].max() - g[:added].mean()), 1) if added else 0
    bad = []
    if r['added part, brightest over its mean'] > 24: bad.append('smear at the top')
    if top < 0.12: bad.append('head room')
    if high < 0.02: bad.append('something touches the top')
    if r['top edge, brightest'] > 120: bad.append('cut at the top')
    if r['bottom quarter, mean L'] > 14: bad.append('bottom too bright')
    if r['white border'] > 0.04: bad.append('white border')
    if r['letters in a row'] >= 7: bad.append('writing?')
    if spread(L) < spread(R) * 0.7: bad.append('flat')
    if min(abs(a - b), 360 - abs(a - b)) > 75: bad.append('colour')
    r['bad'] = bad
    return r


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); report = {}
    for name in sys.argv[1:] or [n for n in SUBJECTS if (RAW / f'{n}.png').exists()]:
        img = cv2.imread(str(RAW / f'{name}.png')); ref = cv2.cvtColor(np.array(Image.open(f"assets/leaders/{SUBJECTS[name]['faction']}.webp").convert('RGB')), cv2.COLOR_RGB2BGR)
        head, high = TOPS[name]; moved, by = settle(img, head, high); k = by / img.shape[0]
        report[name] = check(name, moved, ref, head + k, high + k, by); report[name]['moved'] = by
        small = cv2.resize(moved, SIZE, interpolation=cv2.INTER_AREA)
        Image.fromarray(cv2.cvtColor(small, cv2.COLOR_BGR2RGB)).save(OUT / f'{name}.webp', quality=84, method=6)
        report[name]['KB'] = (OUT / f'{name}.webp').stat().st_size // 1024
        print(name, json.dumps(report[name]))
    print('all', sum(p.stat().st_size for p in OUT.glob('*.webp')) // 1024, 'KB')
    Path('artifacts/visual/banners.json').write_text(json.dumps(report, indent=1), 'utf-8')
