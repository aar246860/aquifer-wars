"""Cuts the three typefaces of the game down to the characters it uses, gives them names of their own, and writes them as WOFF2.

    python scripts/fonts.py <GenYoMin2TW-B.otf> <NotoSansTC[wght].ttf> <Oxanium[wght].ttf>

Needs fontTools and brotli. The sources and their licences are in THIRD_PARTY_NOTICES.md. Run it again after the wording of the game has changed;
tests/fonts.test.ts names every character that is missing.
"""
import glob, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets', 'fonts')
# GenYoMin leaves this field empty; the words are those of the licence file that comes with it.
COPYRIGHT = "Copyright 2014-2019 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'. Modified by But Ko (GenYoMin2 TW), cut down for AQUIFER WARS."
ASCII = ''.join(map(chr, range(0x20, 0x7f)))


ARC = ('src/campaign/bureaucracy/**/*.ts*', 'src/campaign/bureaucracy/ink/*.ink')


def read(*patterns, without=()):
    """The text of the sources without their comments, which are never on the screen."""
    text = ''
    on = lambda p: {os.path.normpath(f) for f in glob.glob(os.path.join(ROOT, p), recursive=True)}
    left = set().union(*map(on, without))
    for p in patterns:
        for f in sorted(on(p) - left):
            t = open(f, encoding='utf-8').read()
            text += re.sub(r'(?m)(^|\s)//.*$', '', re.sub(r'/\*.*?\*/', '', t, flags=re.S)) + '\n'
    return text


def far(text):
    return {c for c in text if ord(c) > 0x7e}


def headings(own=False):
    """With `own` those of the second campaign, which brings its own file. Else whatever may stand in a heading: names of sides, units and buildings, titles of missions and lessons, and what the screens say in theirs."""
    if own:  # Its letters, stamps, boards and closing words.
        found = re.findall(r"(?:\b(?:board|stamp)\((?:g, )?|<(?:h[123]|b)>\{|\b(?:name|title|who|victory)\s*[:=]\s*)t\('([^']*)'", read(ARC[0]))
        found += re.findall(r'^(?:- )?(.*?)\s*#\s*(?:doc|seal|note)\b', read(ARC[1]), flags=re.M)
        found += re.findall(r"ending === 'a' \? t\('([^']*)'\) : t\('([^']*)'\)", read(ARC[0]))
        return far(''.join(''.join(f) for f in found))
    named = read('src/data/*.ts', 'src/campaign/**/*.ts*', 'src/ui/tutorial.ts', 'src/ui/shell/faces.ts', 'src/ui/game.ts', 'src/render/worldRenderer.ts', without=ARC)
    screens = read('src/ui/**/*.ts*', 'src/campaign/ui/*.tsx', 'src/data/*.ts')
    found = re.findall(r'''\b(?:name|title|who|victory)\s*[:=]\s*\{?(?:t\()?(?:'([^']*)'|"([^"]*)"|`([^`]*)`)''', named)
    found += re.findall(r'<h[12][^>]*>(.*?)</h[12]>', screens, flags=re.S)
    found += re.findall(r'(?:TRIUMPH|HEADLINE|FACTION_NAME|SIDE)\b[^=\n]*=\s*([{\[].*?[}\]])', screens, flags=re.S)
    found += re.findall(r'className="plate[^"]*"[^\n]*?<b>([^\n]*?)</b>', screens)
    # The corridor calls out what happens in the serif, with the names of its heroes.
    found += re.findall(r"\b(?:name: |tell\(.*?|<h[12][^>]*>.*?)t\('([^']*)'", read('src/modes/corridor/words.ts', 'src/modes/corridor/ui/*.tsx'))
    found += [far(read('src/modes/corridor/ui/Field.tsx', 'src/modes/corridor/ui/Choose.tsx'))]
    # Put together while the game runs: "第 1 關", "戰後".
    return far(''.join(''.join(f) for f in found) + '第關　戰後')


def cut(source, chars, family, axes=None, features=('kern', 'liga', 'palt', 'tnum', 'lnum')):
    font = TTFont(source)
    o = subset.Options()
    o.layout_features, o.name_IDs, o.hinting, o.notdef_outline, o.drop_tables = list(features), [0, 13, 14], False, True, o.drop_tables + ['VORG', 'vhea', 'vmtx', 'BASE', 'MVAR', 'DSIG']
    s = subset.Subsetter(o)
    s.populate(text=ASCII + ''.join(sorted(chars)))
    missing = {c for c in chars if ord(c) not in font.getBestCmap()}
    s.subset(font)
    if axes:
        font = instancer.instantiateVariableFont(font, axes)
    # The licence keeps the names of the originals for the originals.
    name = font['name']
    name.names = [n for n in name.names if n.nameID in (0, 13, 14) and n.platformID == 3]
    plain = family.replace(' ', '')
    for i, v in ((1, family), (2, 'Regular'), (3, f'{plain};subset'), (4, family), (6, plain)):
        name.setName(v, i, 3, 1, 0x409)
    if not name.getDebugName(0): name.setName(COPYRIGHT, 0, 3, 1, 0x409)
    if 'CFF ' in font:
        cff = font['CFF '].cff
        cff.fontNames = [plain]
        for key in ('FullName', 'FamilyName'):
            if hasattr(cff.topDictIndex[0], key): setattr(cff.topDictIndex[0], key, family)
    return font, missing


def save(font, name):
    font.flavor = 'woff2'
    path = os.path.join(OUT, name)
    font.save(path)
    return os.path.getsize(path)


def main(serif, sans, digits):
    os.makedirs(OUT, exist_ok=True)
    everything = read('src/**/*.ts', 'src/**/*.tsx', 'index.html', without=ARC)
    # The story has a vocabulary of its own; its characters come in a second file that a browser fetches only when one of them is shown.
    core = far(read('src/ui/**/*.ts*', 'src/data/*.ts', 'src/engine/*.ts', 'src/ai/*.ts', 'src/map/**/*.ts', 'src/render/**/*.ts', 'src/campaign/ui/*.tsx', 'index.html')) | set('審')  # In the greeting of the first leader on the select screen (src/comms/lines.ts).
    story = far(everything) - core
    # So does the second campaign.
    arc = far(read(*ARC)) - core - story
    plain = headings()
    grand = headings(own=True) - plain
    total, faces = 0, []
    for source, chars, family, file, axes in (
        (serif, plain, 'Aquifer Serif', 'aquifer-serif.woff2', None),
        (serif, grand, 'Aquifer Serif Arc', 'aquifer-serif-arc.woff2', None),
        (sans, core, 'Aquifer Sans', 'aquifer-sans.woff2', {'wght': (400, 700)}),
        (sans, story, 'Aquifer Sans Story', 'aquifer-sans-story.woff2', {'wght': (400, 700)}),
        (sans, arc, 'Aquifer Sans Arc', 'aquifer-sans-arc.woff2', {'wght': (400, 700)}),
        (digits, far('×±−–—·…'), 'Aquifer Digits', 'aquifer-digits.woff2', {'wght': (400, 800)}),
    ):
        font, missing = cut(source, chars, family, axes)
        size = save(font, file)
        total += size
        print(f'{file}: {len(chars)} characters beside ASCII, {size:,} bytes{", not in the source: " + "".join(sorted(missing)) if missing else ""}')
        weights = '{} {}'.format(*axes['wght']) if axes else '400 900'
        ranges = f' unicode-range: {", ".join(f"U+{ord(c):X}" for c in sorted(chars))};' if chars in (story, arc, grand) else ''
        faces.append(f'@font-face {{ font-family: "{re.sub(" (Story|Arc)$", "", family)}"; src: url("../../assets/fonts/{file}") format("woff2"); font-weight: {weights}; font-display: swap;{ranges} }}')
    with open('src/ui/fonts.css', 'w', encoding='utf-8', newline='\n') as out:
        out.write('/* Written by scripts/fonts.py: the typefaces, cut down to the characters of the game. The second and the third file of the sans and the second of the serif are fetched only where the two campaigns speak. */\n' + '\n'.join(faces) + '\n')
    print(f'{total:,} bytes together')


if __name__ == '__main__':
    main(*sys.argv[1:])
