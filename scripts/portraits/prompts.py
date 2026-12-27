"""Reference sheets of the portraits.

python scripts/portraits/prompts.py                 writes docs/portrait_gen_prompts.md
python scripts/portraits/prompts.py generate [ids]  has the sheets that are missing drawn by the image tool of the Codex command line,
                                                    into assets/art-ref/portraits/<id>.png. AW_CODEX_MODEL names the model that calls it.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent
SUBJECTS = json.loads((HERE / 'subjects.json').read_text('utf-8'))
SHEETS = Path('assets/art-ref/portraits')
FACTIONS = {'analyticals': '理論解析解派', 'numerics': '數值解派', 'agents': 'AI / SciML 派', 'stochastics': '序率隨機派'}

TEMPLATE = """Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: {subject}.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck."""

ORDER = """Use the built-in image_gen tool exactly once with the specification below, passed on verbatim. Do not draw it with code, do not use the CLI or API fallback, do not run shell commands and do not touch any file: the picture is collected from the generated_images folder afterwards. If image_gen fails, reply only "IMAGEGEN_UNAVAILABLE: <reason>".

"""


def prompt(name: str) -> str:
    return TEMPLATE.format(subject=SUBJECTS[name]['subject'])


def draw(name: str) -> str:
    target = SHEETS / f'{name}.png'
    if target.exists():
        return f'{name}: there already'
    codex = shutil.which('codex.cmd') or shutil.which('codex')
    with tempfile.TemporaryDirectory() as empty:
        run = subprocess.run([codex, 'exec', '-m', os.environ.get('AW_CODEX_MODEL', 'gpt-6-luna'), '-c', 'model_reasoning_effort=low', '--skip-git-repo-check', '-s', 'read-only', '-C', empty, '--json', '-'],
                             input=ORDER + prompt(name), capture_output=True, text=True, encoding='utf-8', timeout=900)
    thread, said = None, ''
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
    SHEETS.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(found[-1], target)
    return f'{name}: {target.stat().st_size // 1024} KB'


def document() -> None:
    out = ['# 頭像參考圖的生圖 Prompt', '', '由 `python scripts/portraits/prompts.py` 產生；角色描述在 `scripts/portraits/subjects.json`。參考圖存於 `assets/art-ref/portraits/<代號>.png`（只留在本機，不進 Git），要重畫某張就刪掉它，再執行 `python scripts/portraits/prompts.py generate <代號>`。', '']
    for faction, title in FACTIONS.items():
        out += [f'## {title}', '']
        for name, s in SUBJECTS.items():
            if s['faction'] == faction:
                out += [f"### {s['name']}（`{name}`）", '', '```text', prompt(name), '```', '']
    Path('docs/portrait_gen_prompts.md').write_text('\n'.join(out), 'utf-8', newline='\n')


if __name__ == '__main__':
    document()
    if sys.argv[1:2] == ['generate']:
        with ThreadPoolExecutor(4) as pool:
            for answer in pool.map(draw, sys.argv[2:] or list(SUBJECTS)):
                print(answer, flush=True)
