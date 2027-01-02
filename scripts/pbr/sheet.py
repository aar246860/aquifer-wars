# Lays pictures of shots.mjs side by side: python scripts/pbr/sheet.py <folder> <out.png> <px of one> <name,name,...> [finish,finish] [blur]
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
folder, out, size, names = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4].split(',')
kinds = (sys.argv[5] if len(sys.argv) > 5 else 'off,full').split(','); blur = float(sys.argv[6]) if len(sys.argv) > 6 else 0
SAID = {'off': 'Base', 'lite': 'Stylized PBR (lite)', 'full': 'Stylized PBR', 'before': 'main 789d60e'}
font = ImageFont.truetype('arial.ttf', 20); rows = []
for n in names:
    row = []
    for k in kinds:
        i = Image.open(f'{folder}/{n}_{k}.png').convert('RGB'); i = i.resize((size, round(i.height * size / i.width)), Image.LANCZOS)
        if blur: i = i.filter(ImageFilter.GaussianBlur(blur))
        row.append(i)
    rows.append((n, row))
across = max(1, 4 // len(kinds)) if rows[0][1][0].width == rows[0][1][0].height else 1
blocks = [rows[i:i + across] for i in range(0, len(rows), across)]
W = across * len(kinds) * (size + 4) + (across - 1) * 12; H = sum(b[0][1][0].height + 4 for b in blocks) + 30
sheet = Image.new('RGB', (W, H), (16, 18, 22)); d = ImageDraw.Draw(sheet); y = 30
for a in range(across):
    for j, k in enumerate(kinds): d.text((a * (len(kinds) * (size + 4) + 12) + j * (size + 4) + 8, 4), SAID.get(k, k), font=font, fill=(235, 235, 235))
for b in blocks:
    for a, (n, row) in enumerate(b):
        for j, i in enumerate(row): sheet.paste(i, (a * (len(kinds) * (size + 4) + 12) + j * (size + 4), y))
    y += b[0][1][0].height + 4
sheet.save(out)
