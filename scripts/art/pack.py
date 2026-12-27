"""Makes the files of the game from the painted plates: python scripts/art/pack.py [folder]

assets/leaders/<faction>.webp       1200 x 1500, the whole plate
assets/leaders/<faction>-back.webp   600 x 750, what is behind the figure
assets/leaders/<faction>-maps.webp   600 x 2250, grey: near, inside, shine, one below the other
assets/shell/beta/leader-<faction>.webp  the small picture of the single file version
"""
import os
import sys

from PIL import Image

NAMES = {'eos': 'analyticals', 'korr': 'numerics', 'null': 'agents', 'mist': 'stochastics'}
src = sys.argv[1] if len(sys.argv) > 1 else 'artifacts/art'
os.makedirs('assets/leaders', exist_ok=True)
for name, faction in NAMES.items():
    plate = Image.open(f'{src}/{name}.png').convert('RGB')
    plate.resize((1200, 1500), Image.LANCZOS).save(f'assets/leaders/{faction}.webp', quality=84, method=6)
    Image.open(f'{src}/{name}-back.png').convert('RGB').resize((600, 750), Image.LANCZOS).save(f'assets/leaders/{faction}-back.webp', quality=80, method=6)
    maps = Image.new('L', (600, 2250))
    for i, tag in enumerate(('near', 'inside', 'shine')):
        maps.paste(Image.open(f'{src}/{name}-{tag}.png').resize((600, 750), Image.LANCZOS), (0, i * 750))
    maps.convert('RGB').save(f'assets/leaders/{faction}-maps.webp', quality=88, method=6)
    os.makedirs('assets/shell/beta', exist_ok=True)
    plate.resize((480, 600), Image.LANCZOS).save(f'assets/shell/beta/leader-{faction}.webp', quality=74, method=6)
    print(faction, [os.path.getsize(f'assets/leaders/{faction}{t}.webp') // 1024 for t in ('', '-back', '-maps')], 'KB')
