# Is brass still brass? Color of everything yellow in Base, in each finish: python scripts/pbr/brass.py <folder> <name,name>
import colorsys, sys
import numpy as np
from PIL import Image
folder, names = sys.argv[1], sys.argv[2].split(',')
for n in names:
    base = np.asarray(Image.open(f'{folder}/{n}_off.png').convert('RGB')).astype(float) / 255
    hi, lo = base.max(2), base.min(2); warm = (hi - lo > .22 * hi) & (hi > .5) & (base[..., 0] == hi) & (base[..., 2] == lo) & (base[..., 1] > .72 * hi)
    for k in ('off', 'lite', 'full'):
        try: p = (np.asarray(Image.open(f'{folder}/{n}_{k}.png').convert('RGB')).astype(float) / 255)[warm]
        except FileNotFoundError: continue
        h, l = p.max(1), p.min(1); print(f'{n:20} {k:5} px {warm.sum():6} saturation {100 * ((h - l) / np.maximum(h, .001)).mean():5.1f}  brightness {100 * h.mean():5.1f}  rgb {(255 * p.mean(0)).round().astype(int)}')
