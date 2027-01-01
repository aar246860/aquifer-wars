"""The eight pictures of the second stage.

python scripts/branches/prompts.py                 writes docs/branch_art_prompts.md
python scripts/branches/prompts.py generate [ids]  has the missing ones drawn by the image tool of the Codex command line, with the sheets and the
                                                   plate of the same faction as references, into assets/art-ref/branches/<id>.png (kept on the machine only).
                                                   AW_SHEETS: folder with the portrait sheets. AW_CODEX_MODEL: the model that calls the tool.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
SUBJECTS = json.loads((HERE / 'subjects.json').read_text('utf-8'))
OUT = Path('assets/art-ref/branches')
SHEETS = Path(os.environ.get('AW_SHEETS', 'assets/art-ref/portraits'))

TEMPLATE = """Create one wide 16:9 hero key-art illustration of a single character for a dark cinematic hydrogeology strategy game.
- Style reference (CRITICAL): the attached pictures show characters of the same faction from the same game. Match their painting style, line weight, plane breakdown, materials and palette exactly, as if the same artist had painted this one. Do not copy their layout; do not draw a turnaround sheet.
- Character: {subject}.
- Setting: {scene}.
- Mood and shapes: {mood}.
- Camera and composition (CRITICAL): 16:9 landscape, chest-up to waist-up, slightly low camera angle for heroic tension, face turned a little to the side. The head is in the middle or slightly left of the middle. The complete head with everything on it (crown, crest, horns, masts, halo) lies fully inside the picture, and at least 14% of the picture height above its highest point is empty dark background. Nothing important touches any edge.
- The lowest quarter of the picture falls off smoothly into near-black, without detail, so that a caption can be laid over it.
- Art style: razor-sharp 2.5D graphic painterly dark sci-fi, bold angular planes, clean 2-3 step hard-edge cel shading, no soft airbrushed gradients on the character, cool midnight-slate shadows, vivid faction rim light, subtle weathered impasto grit.
- NO text, NO letters, NO numbers, NO labels, NO logo, NO frame, NO border, NO watermark, NO interface."""

MEND = """Edit the FIRST attached picture and change only one thing. {mend}.
- Everything else stays exactly as it is in the first picture: face, crown, robe, light, background, composition, framing, colours, brushwork and the 16:9 format.
- The other attached pictures only show the painting style.
- NO text, NO letters, NO numbers, NO labels, NO logo, NO frame, NO border, NO watermark, NO interface."""

ORDER = """Use the built-in image_gen tool exactly once with the specification below, passed on verbatim, and with the attached pictures as reference images. Do not draw it with code, do not use the CLI or API fallback, do not run shell commands and do not touch any file: the picture is collected from the generated images folder afterwards. Then answer with the single word done.

"""


def prompt(name: str) -> str:
    return TEMPLATE.format(**{k: SUBJECTS[name][k] for k in ('subject', 'scene', 'mood')})


def draw(name: str, mend: bool = False) -> str:
    target = OUT / f'{name}.png'
    if target.exists() and not mend:
        return f'{name}: there already'
    s, codex = SUBJECTS[name], shutil.which('codex.cmd') or shutil.which('codex')
    with tempfile.TemporaryDirectory() as empty:
        plate = Path(empty) / 'plate.png'
        Image.open(f"assets/leaders/{s['faction']}.webp").convert('RGB').save(plate)
        refs = [plate, (SHEETS / f"{s['leader']}.png").resolve(), (SHEETS / f"{s['mate']}.png").resolve()]
        if mend:
            shutil.copyfile(target, OUT / f'{name}-before.png')
            refs.insert(0, (OUT / f'{name}-before.png').resolve())
        run = subprocess.run([codex, 'exec', '-m', os.environ.get('AW_CODEX_MODEL', 'gpt-6-luna'), '-c', 'model_reasoning_effort=low', '--skip-git-repo-check', '-s', 'read-only', '-C', empty,
                              *[a for r in refs for a in ('-i', str(r))], '--json', '-'],
                             input=ORDER + (MEND.format(mend=s['mend']) if mend else prompt(name)), capture_output=True, text=True, encoding='utf-8', timeout=900)
    thread, said = None, run.stderr[-300:]
    for line in run.stdout.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        thread = event.get('thread_id', thread)
        said = event.get('item', {}).get('text') or event.get('message') or said
    found = sorted((Path.home() / '.codex' / 'generated_images' / str(thread)).glob('*.png'))
    if not found:
        return f'{name}: FAILED {said[:300]}'
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(found[-1], target)
    return f'{name}: {Image.open(target).size}, {target.stat().st_size // 1024} KB'


def document() -> None:
    out = ['# 分支立繪的生圖 Prompt', '', '由 `python scripts/branches/prompts.py` 產生；描述在 `scripts/branches/subjects.json`。原圖存於 `assets/art-ref/branches/<代號>.png`（只留在本機，不進 Git）。',
           '每張附三張參考圖：同派選角立繪 `assets/leaders/<派系>.webp`、同派領袖與同派單位的四視圖 `assets/art-ref/portraits/<代號>.png`。', '']
    for name, s in SUBJECTS.items():
        out += [f'## `{name}`（參考 `{s["faction"]}.webp`、`{s["leader"]}.png`、`{s["mate"]}.png`）', '', '```text', prompt(name), '```', '']
    Path('docs/branch_art_prompts.md').write_text('\n'.join(out), 'utf-8', newline='\n')


if __name__ == '__main__':
    document()
    if sys.argv[1:2] == ['mend']:
        for n in sys.argv[2:]:
            print(draw(n, True), flush=True)
    elif sys.argv[1:2] == ['generate']:
        with ThreadPoolExecutor(3) as pool:
            for answer in pool.map(draw, sys.argv[2:] or list(SUBJECTS)):
                print(answer, flush=True)
