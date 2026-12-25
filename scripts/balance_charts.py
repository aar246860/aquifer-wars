"""Figures for BALANCE_BASELINE.md, from the raw matches of scripts/balance.mjs.

    python scripts/balance_charts.py [folder]      (default: balance)

Blue marks: the 95 % Wilson interval leaves out 50 %. Grey marks: it does not. Factions are told apart by name, never by colour.
"""
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'balance')
MATCHES = [json.loads(line) for line in (OUT / 'matches.jsonl').read_text(encoding='utf-8').splitlines() if line.strip()]
SUMMARY = json.loads((OUT / 'summary.json').read_text(encoding='utf-8'))
FACTIONS = ['analyticals', 'numerics', 'agents', 'stochastics']
NAME = {'analyticals': '解析解派', 'numerics': '數值解派', 'agents': 'AI / SciML 派', 'stochastics': '序率隨機派'}
MAP = {'standard': '標準對稱場', 'river': '河川補注走廊', 'fault': '高異質斷層帶'}
PAIRS = [(a, b) for i, a in enumerate(FACTIONS) for b in FACTIONS[i + 1:]]
INK, MUTED, GRID, BLUE, GREY = '#202D3A', '#536575', '#DCE3E8', '#24669F', '#8A98A5'
LIMIT = 45

plt.rcParams.update({
    'font.family': ['Microsoft JhengHei', 'sans-serif'], 'font.size': 11, 'text.color': INK, 'axes.labelcolor': MUTED,
    'xtick.color': MUTED, 'ytick.color': INK, 'axes.edgecolor': GRID, 'axes.spines.top': False, 'axes.spines.right': False,
    'axes.spines.left': False, 'axes.unicode_minus': False, 'figure.facecolor': 'white', 'savefig.dpi': 180,
})


def canvas(height, title, note, **grid):
    """A 10 inch wide figure whose title block keeps its size whatever the height."""
    fig, axes = plt.subplots(figsize=(10, height), **grid)
    fig.text(0.03, 1 - 0.22 / height, title, fontsize=16, fontweight='bold', va='top')
    fig.text(0.03, 1 - 0.62 / height, note, fontsize=10.5, color=MUTED, va='top')
    return fig, axes


def foot(fig, text):
    fig.text(0.03, 0.14 / fig.get_figheight(), text, fontsize=9.5, color=MUTED, va='bottom', linespacing=1.5)


def save(fig, name):
    (OUT / 'figures').mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT / 'figures' / f'{name}.png')
    plt.close(fig)


def clean(ax):
    ax.grid(axis='x', color=GRID, lw=0.8)
    ax.set_axisbelow(True)
    ax.tick_params(length=0, pad=6)


def pct(x):
    """Half up: 62.5 % is 63 %, not the 62 % of Python's own rounding."""
    return f'{int(x * 100 + 0.5 + 1e-9)}%'


def clear(s):
    return s['ci'][0] > 0.5 or s['ci'][1] < 0.5


def interval(ax, s, y, size=8):
    color = BLUE if clear(s) else GREY
    ax.plot(s['ci'], [y, y], color=color, lw=2.2, solid_capstyle='round', zorder=3)
    ax.plot(s['rate'], y, 'o', ms=size, color=color, mec='white', mew=1.2, zorder=4)


def pairings():
    """One row per pairing, seen from the side that won more, the most lopsided first."""
    rows = []
    for a, b in PAIRS:
        if SUMMARY['factions'][a]['against'][b]['wins'] < SUMMARY['factions'][b]['against'][a]['wins']:
            a, b = b, a
        rows.append((SUMMARY['factions'][a]['against'][b], SUMMARY['factions'][b]['against'][a]['wins'], a, b))
    rows.sort(key=lambda r: -r[0]['rate'])
    n = sum(clear(r[0]) for r in rows)
    fig, ax = canvas(4.7, f'{len(rows)} 組對陣中有 {n} 組明顯偏向一方', '占優一方的勝率與 95% Wilson 信賴區間，由懸殊到接近排列')
    fig.subplots_adjust(left=0.17, right=0.62, top=0.74, bottom=0.2)
    t = ax.get_yaxis_transform()
    for y, (s, lost, a, b) in enumerate(rows):
        interval(ax, s, y, 9)
        ax.text(-0.04, y, NAME[a], ha='right', va='center', transform=t, fontweight='bold')
        ax.text(1.05, y, NAME[b], va='center', transform=t)
        ax.text(1.44, y, pct(s['rate']), ha='right', va='center', transform=t, fontweight='bold')
        rest = s['n'] - s['wins'] - lost
        ax.text(1.49, y, f"{s['wins']} 勝 {lost} 敗" + (f' {rest} 未分' if rest else ''), va='center', transform=t, color=MUTED, fontsize=10)
    for x, text, ha in ((-0.04, '占優', 'right'), (1.05, '對手', 'left'), (1.44, '勝率', 'right'), (1.49, '戰績', 'left')):
        ax.text(x, -0.85, text, ha=ha, va='center', transform=t, color=MUTED, fontsize=9.5)
    ax.axvline(0.5, color=MUTED, lw=1.2, zorder=1)
    ax.set(xlim=(0.25, 1), ylim=(len(rows) - 0.5, -0.5), yticks=[])
    ax.set_xticks([0.25, 0.5, 0.75, 1], ['25%', '50% 均勢', '75%', '100%'])
    clean(ax)
    foot(fig, f'每組 {rows[0][0]["n"]} 場，先後手各半。藍色：區間不含 50%；灰色：區間含 50%，看不出誰占優。未分勝負的場次計入分母。')
    save(fig, '1-pairings')


def breakdown():
    """Four panels on one set of row labels; the dashed line is the faction's own overall rate."""
    fig, axes = canvas(4.6, '各派在不同地圖與先後手的勝率', '點為勝率，橫線為 95% Wilson 信賴區間；直實線為均勢 50%，直虛線為該派總勝率', nrows=1, ncols=4, sharex=True, sharey=True)
    fig.subplots_adjust(left=0.145, right=0.975, top=0.68, bottom=0.2, wspace=0.14)
    ys = [0, 1, 2, 3.5, 4.5]
    for ax, f in zip(axes, FACTIONS):
        d = SUMMARY['factions'][f]
        ax.axvline(0.5, color=MUTED, lw=1.2, zorder=1)
        ax.axvline(d['total']['rate'], color=INK, lw=1, ls=(0, (3, 3)), zorder=1)
        for y, s in zip(ys, [d['maps'][k] for k in MAP] + d['seats']):
            interval(ax, s, y)
            ax.text(s['rate'], y - 0.27, pct(s['rate']), ha='center', va='bottom', fontsize=9.5, color=INK if clear(s) else MUTED,
                    bbox={'facecolor': 'white', 'edgecolor': 'none', 'pad': 0.6}, zorder=2)
        ax.set(xlim=(0, 1), ylim=(5, -0.75))
        ax.set_yticks(ys, [*MAP.values(), '先手', '後手'])
        ax.set_xticks([0, 0.5, 1], ['0%', '50%', '100%'])
        ax.set_title(NAME[f], fontsize=12, fontweight='bold', loc='left', pad=24)
        ax.text(0, 1.03, f"總勝率 {pct(d['total']['rate'])}", transform=ax.transAxes, fontsize=10, color=MUTED, va='bottom')
        clean(ax)
        for label, where in zip(ax.get_xticklabels(), ('left', 'center', 'right')):
            label.set_ha(where)
    d = SUMMARY['factions'][FACTIONS[0]]
    foot(fig, f"每派每張地圖 {d['maps']['standard']['n']} 場，先手、後手各 {d['seats'][0]['n']} 場。藍色：區間不含 50%；灰色：區間含 50%。")
    save(fig, '2-map-and-seat')


def swarm(values, width, step):
    """Vertical offsets that keep equal dots apart: the nearest free place to the middle line."""
    placed = {}
    for i in sorted(range(len(values)), key=lambda i: i * 29 % len(values)):
        v, k = values[i], 0
        while True:
            off = ((k + 1) // 2) * step * (1 if k % 2 else -1)
            if all(abs(v - u) >= width or abs(off - o) >= step * 0.99 for u, o in placed.values()):
                break
            k += 1
        placed[i] = (v, off)
    return [placed[i][1] for i in range(len(values))]


def length():
    """Every match as a dot, median and quartiles on top, the longest pairing first."""
    rows = sorted(((SUMMARY['factions'][a]['against'][b]['seconds'], a, b) for a, b in PAIRS), key=lambda r: -r[0]['median'])
    fig, ax = canvas(6.4, f"半數對局在 {SUMMARY['seconds']['median'] / 60:.1f} 分鐘內結束", '每點一場；粗線為四分位距，白圈與左側數字為中位數（分鐘）')
    fig.subplots_adjust(left=0.31, right=0.965, top=0.83, bottom=0.17)
    t = ax.get_yaxis_transform()
    for y, (s, a, b) in enumerate(rows):
        games = sorted((m for m in MATCHES if set(m['factions']) == {a, b}), key=lambda m: m['seconds'])
        done = [m['seconds'] / 60 for m in games if m['winner'] != 'undecided']
        offsets = swarm(done, 0.34, 0.062)
        squeeze = min(1, 0.4 / max(map(abs, offsets)))
        ax.scatter(done, [y + o * squeeze for o in offsets], s=15, color=BLUE, alpha=0.45, lw=0, zorder=2)
        for m in games:
            if m['winner'] == 'undecided':
                ax.plot(m['seconds'] / 60, y, 'x', ms=9, mew=2, color=INK, zorder=5)
                ax.text(m['seconds'] / 60 - 0.9, y, '未分勝負', ha='right', va='center', fontsize=10)
        ax.plot([s['q1'] / 60, s['q3'] / 60], [y, y], color=INK, lw=3, solid_capstyle='butt', zorder=3)
        ax.plot(s['median'] / 60, y, 'o', ms=8, mfc='white', mec=INK, mew=1.8, zorder=4)
        ax.text(-0.13, y, f'{NAME[a]} 對 {NAME[b]}', ha='right', va='center', transform=t)
        ax.text(-0.025, y, f"{s['median'] / 60:.1f}", ha='right', va='center', transform=t, fontweight='bold')
    longest, hung = SUMMARY['seconds']['max'] / 60, SUMMARY['undecided'] > 0
    end = LIMIT if longest > LIMIT - 10 else 5 * (int(longest // 5) + 1)
    if end == LIMIT:
        ax.axvline(LIMIT, color=MUTED, lw=1.2, ls=(0, (3, 3)), zorder=1)
    ax.set(xlim=(0, end * 1.033), ylim=(len(rows) - 0.45, -0.55), yticks=[], xlabel='對局長度（分鐘）')
    ax.set_xticks(range(0, end + 1, 5), [*map(str, range(0, end, 5)), '45 上限' if end == LIMIT else str(end)])
    clean(ax)
    foot(fig, f"每組 {rows[0][0]['n']} 場。點的上下位移只為避免重疊。" + ('未分勝負的場次以上限時間計入中位數與四分位距。' if hung else f'沒有未分勝負的場次，單場上限為 {LIMIT} 分鐘。'))
    save(fig, '3-match-length')


def ultimate():
    """Built and cast on one row, so that the gap between them (built, never cast) can be seen."""
    ult = {f: SUMMARY['factions'][f]['ultimate'] for f in FACTIONS}
    fig, (left, right) = canvas(4.7, '終極建築建成與王牌施放', '白圈：建成終極建築；實心方塊：首次施放王牌', nrows=1, ncols=2)
    fig.subplots_adjust(left=0.145, right=0.965, top=0.72, bottom=0.25, wspace=0.12)
    hollow = {'marker': 'o', 'ms': 9, 'mfc': 'white', 'mec': BLUE, 'mew': 2}
    solid = {'marker': 's', 'ms': 8, 'mfc': BLUE, 'mec': 'white', 'mew': 1}
    for y, f in enumerate(FACTIONS):
        u = ult[f]
        built, cast = u['built'] / u['n'], u['cast'] / u['n']
        left.plot([cast, built], [y, y], color='#AABCCD', lw=3, zorder=2)
        left.plot(built, y, zorder=4, **hollow)
        left.plot(cast, y, zorder=3, **solid)
        left.text(built + 0.035, y, pct(built), va='center', fontsize=10.5)
        left.text(cast - 0.035, y, pct(cast), va='center', ha='right', fontsize=10.5)
        for key, dy, style in (('builtAt', -0.17, hollow), ('firstCast', 0.17, solid)):
            s = u[key]
            if s:
                right.plot([s['q1'] / 60, s['q3'] / 60], [y + dy, y + dy], color='#AABCCD', lw=4, solid_capstyle='butt', zorder=2)
                right.plot(s['median'] / 60, y + dy, zorder=3, **style)
                right.text(max(s['q3'] / 60, s['median'] / 60 + 0.08) + 0.08, y + dy, f"{s['median'] / 60:.1f}", va='center', fontsize=10.5)
    for ax in (left, right):
        ax.set_ylim(3.5, -0.5)
        for y in (0.5, 1.5, 2.5):
            ax.axhline(y, color=GRID, lw=0.8)
        clean(ax)
    left.set_yticks(range(4), [NAME[f] for f in FACTIONS])
    right.set_yticks([])
    left.set_xlim(0, 1)
    left.set_xticks([0, 0.25, 0.5, 0.75, 1], ['0%', '25%', '50%', '75%', '100%'])
    left.set_title('占該派全部對局的比例', fontsize=11, fontweight='bold', loc='left', pad=8)
    right.set_xlim(5, 10)
    right.set_xticks([5, 6, 7, 8, 9, 10])
    right.set_title('發生時間的中位數與四分位距（分鐘）', fontsize=11, fontweight='bold', loc='left', pad=8)
    foot(fig, f"每派 {ult[FACTIONS[0]]['n']} 場。左圖兩點之間的連線是「建成但整場沒施放」的對局。\n右圖只計有發生的對局，橫軸由第 5 分鐘起。")
    save(fig, '4-ultimates')


if __name__ == '__main__':
    pairings()
    breakdown()
    length()
    ultimate()
