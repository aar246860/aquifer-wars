"""Makes the files of the game from the painted plates: python scripts/art/pack.py [folder]

assets/leaders/<faction>.webp       1500 x 1320, the figure in its place (<figure>-stage.png)
assets/leaders/<faction>-back.webp   750 x 660, what is behind the figure
assets/leaders/<faction>-maps.webp   750 x 1980, grey: near, inside, shine, one below the other
assets/shell/beta/leader-<faction>.webp  the small picture of the single file version
"""
import os
import sys

from PIL import Image

NAMES = {'eos': 'analyticals', 'korr': 'numerics', 'null': 'agents', 'mist': 'stochastics'}
src = sys.argv[1] if len(sys.argv) > 1 else 'artifacts/art'
os.makedirs('assets/leaders', exist_ok=True)
for name, faction in NAMES.items():
    plate = Image.open(f'{src}/{name}-stage.png').convert('RGB')
    plate.resize((1500, 1320), Image.LANCZOS).save(f'assets/leaders/{faction}.webp', quality=84, method=6)
    Image.open(f'{src}/{name}-stage-back.png').convert('RGB').resize((750, 660), Image.LANCZOS).save(f'assets/leaders/{faction}-back.webp', quality=80, method=6)
    maps = Image.new('L', (750, 1980))
    for i, tag in enumerate(('near', 'inside', 'shine')):
        maps.paste(Image.open(f'{src}/{name}-stage-{tag}.png').resize((750, 660), Image.LANCZOS), (0, i * 660))
    maps.convert('RGB').save(f'assets/leaders/{faction}-maps.webp', quality=88, method=6)
    os.makedirs('assets/shell/beta', exist_ok=True)
    # Small panels: the upright middle.
    w, h = plate.size
    plate.crop((round(w / 2 - 0.4 * h), 0, round(w / 2 + 0.4 * h), h)).resize((480, 600), Image.LANCZOS).save(f'assets/shell/beta/leader-{faction}.webp', quality=74, method=6)
    print(faction, [os.path.getsize(f'assets/leaders/{faction}{t}.webp') // 1024 for t in ('', '-back', '-maps')], 'KB')
