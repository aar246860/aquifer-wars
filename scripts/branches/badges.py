"""The changed units for the cards: photographs of the models with a rim light in the colour of the side, 256 px, see-through ground.

node scripts/branches/studio.mjs artifacts/visual/badges karst+fdm,... 28 45 6, then python scripts/branches/badges.py
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from light import lit, maps, tone  # noqa: E402

UNIT = {'lagging': 'tide', 'metamaterial': 'mirror', 'fdm': 'karst', 'meshless': 'upwind', 'attention': 'graph', 'pinn': 'pinn', 'kriging': 'lurker', 'ensemble': 'swarm'}
#: The guard of the physics-informed shines blue-green on the field, and not lime like the rest of its side.
OWN = {'pinn': (0.06, 0.5, 0.3)}
RIM = {'analyticals': (0.1, 1.0, 1.0), 'numerics': (1.3, 0.42, 0.08), 'agents': (0.5, 1.1, 0.12), 'stochastics': (0.7, 0.25, 1.4)}
SUBJECTS = json.loads((Path(__file__).parent / 'subjects.json').read_text('utf-8'))
FOLDER, SIZE = Path('artifacts/visual/badges'), 256

for name, unit in UNIT.items():
    if not (FOLDER / f'{unit}+{name}@45.diffuse.png').exists():
        continue
    color, cover, _, glow = lit(maps(FOLDER, f'{unit}+{name}', 45), OWN.get(name, RIM[SUBJECTS[name]['faction']]), glow=0.85, bloom=0.5)
    ys, xs = np.nonzero(cover > 0.05); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    side = int(max(x1 - x0, y1 - y0) * 1.1); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    # What glows beside the model lies over the card: premultiplied light becomes cover.
    halo = np.clip(glow.max(-1) * 0.9, 0, 0.85); alpha = np.clip(cover + (1 - cover) * halo, 0, 1)
    rgb = tone(color * 0.82 + glow).astype(np.float32) / np.maximum(alpha, 1e-3)[..., None]
    out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    pad = side; out = cv2.copyMakeBorder(out, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
    a, b = cy + pad - side // 2, cx + pad - side // 2; out = cv2.resize(out[a:a + side, b:b + side], (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    path = Path('assets/branches') / f'unit-{name}.webp'; Image.fromarray(cv2.cvtColor(out, cv2.COLOR_BGRA2RGBA)).save(path, quality=86, method=6); print(path, path.stat().st_size // 1024, 'KB')
