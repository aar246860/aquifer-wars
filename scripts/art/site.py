"""Pictures of the leaders for the codex of the website: python scripts/art/site.py <folder public/media of the site> [folder of the plates]

aquifer-codex/leader/<faction>.webp, -480.webp    the tall plate, 960 x 1200 and 480 x 600, for the banner
aquifer-codex/film/stage-<faction>.webp           the wide plate, 1800 x 1296, behind the words about a side
aquifer-codex/bust/<hall>.webp, -480.webp         the head alone, 928 x 992 and 480 x 513
aquifer-wars/codex-cast-1280.webp, -768.webp      the four side by side, for the way to the codex
"""
import os
import sys

from PIL import Image, ImageDraw

WHO = {'eos': ('analyticals', 'axiom', (.43, .36)), 'korr': ('numerics', 'command', (.50, .36)), 'null': ('agents', 'datalake', (.43, .37)), 'mist': ('stochastics', 'prior', (.52, .36))}
to, src = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'artifacts/art'


def save(im, path, size, quality=82):
    path = os.path.join(to, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.resize(size, Image.LANCZOS).save(path, quality=quality, method=6)
    print(path, os.path.getsize(path) // 1024, 'KB')


cast = Image.new('RGB', (2560, 1440), '#05090c')
for i, (name, (faction, hall, (x, y))) in enumerate(WHO.items()):
    tall, wide = (Image.open(f'{src}/{name}{t}.png').convert('RGB') for t in ('', '-wide'))
    w, h = tall.size
    save(tall, f'aquifer-codex/leader/{faction}.webp', (960, 1200))
    save(tall, f'aquifer-codex/leader/{faction}-480.webp', (480, 600))
    save(wide, f'aquifer-codex/film/stage-{faction}.webp', (1800, 1296))
    k = .74 * w
    at = min(max(x * w - k / 2, 0), w - k), max(y * h - k * .53, 0)
    head = tall.crop((round(at[0]), round(at[1]), round(at[0] + k), round(at[1] + k * 992 / 928)))
    save(head, f'aquifer-codex/bust/{hall}.webp', (928, 992))
    save(head, f'aquifer-codex/bust/{hall}-480.webp', (480, 513))
    # Four panels that lean, as in the game.
    lean, step = 150, (2560 + 150) / 4
    pw = round(step + lean)
    tile = tall.resize((round(1440 * w / h), 1440), Image.LANCZOS)
    left = min(max(round(x * tile.width - pw / 2), 0), tile.width - pw)
    tile = tile.crop((left, 0, left + pw, 1440))
    mask = Image.new('L', (pw * 2, 2880), 0)
    ImageDraw.Draw(mask).polygon([(lean * 2, 0), (pw * 2 - 8, 0), (round(step) * 2 - 8, 2880), (0, 2880)], fill=255)
    cast.paste(tile, (round(i * step) - lean, 0), mask.resize((pw, 1440), Image.LANCZOS))
save(cast, 'aquifer-wars/codex-cast-1280.webp', (1280, 720))
save(cast, 'aquifer-wars/codex-cast-768.webp', (768, 432))
