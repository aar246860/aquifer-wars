"""One sheet for a pair of branches: python scripts/branches/sheet.py <folder> <out.jpg> <unit,unit+a|unit,unit+b|hall,hall+a,hall+b>
Each thing from the height of the match, close at 45 degrees, as a black shape, and blurred by 5 px at the size it has in the match."""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from light import maps, scene

COLS, CELL = ('battle 55', 'close 45', 'shape', 'blur 5 px'), 400


def fit(img: np.ndarray, size: int = CELL, inter=cv2.INTER_AREA) -> np.ndarray:
    return cv2.resize(img, (size, size), interpolation=inter)


def shape(m: dict[str, np.ndarray]) -> np.ndarray:
    return np.repeat((255 * (1 - (m['diffuse'][..., 3] > 0.4)))[..., None], 3, 2).astype(np.uint8)


def measure(a: dict, b: dict) -> dict[str, float]:
    """How far two shapes and two blurred pictures lie apart."""
    x, y = (m['diffuse'][..., 3] > 0.4 for m in (a, b))
    k = 240
    p, q = (cv2.cvtColor(cv2.GaussianBlur(fit(scene(m), k), (0, 0), 5), cv2.COLOR_BGR2LAB).astype(float) for m in (a, b))
    there = fit((x | y).astype(np.uint8) * 255, k) > 60
    return {'overlap': round(float((x & y).sum() / (x | y).sum()), 3), 'colour': round(float(np.linalg.norm(p - q, axis=2)[there].mean()), 1)}


def parts(m: dict) -> int:
    """Pieces that touch nothing in this picture."""
    n, _, s, _ = cv2.connectedComponentsWithStats((m['diffuse'][..., 3] > 0.4).astype(np.uint8), connectivity=8)
    return int((s[1:, cv2.CC_STAT_AREA] > 30).sum())


if __name__ == '__main__':
    folder, out, groups = Path(sys.argv[1]), sys.argv[2], [g.split(',') for g in sys.argv[3].split('|')]
    rows, report = [], {}
    for names in groups:
        top = {n: maps(folder, n, 55) for n in names}
        for n in names:
            m = top[n]
            # The size it has on the screen at the usual zoom, then blurred, then shown large.
            small = m['diffuse'].shape[0] * 2 // 3 if m['diffuse'].shape[0] < 500 else m['diffuse'].shape[0] // 2
            row = [fit(scene(m)), fit(scene(maps(folder, n, 45))), fit(shape(m)), fit(cv2.GaussianBlur(fit(scene(m), small), (0, 0), 5), inter=cv2.INTER_CUBIC)]
            strip = np.concatenate(row, 1)
            cv2.rectangle(strip, (0, 0), (len(n) * 15 + 20, 34), (18, 14, 10), -1)
            cv2.putText(strip, n, (10, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (235, 240, 245), 2, cv2.LINE_AA); rows.append(strip)
            report[n] = {'pieces': parts(m)}
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                report[f'{a} / {b}'] = measure(top[a], top[b])
    head = np.full((40, CELL * 4, 3), (18, 14, 10), np.uint8)
    for i, c in enumerate(COLS): cv2.putText(head, c, (i * CELL + 12, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (150, 200, 235), 2, cv2.LINE_AA)
    cv2.imwrite(out, np.concatenate([head, *rows], 0), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print(json.dumps(report, indent=1))
