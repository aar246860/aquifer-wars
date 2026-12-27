"""How far the paint is pulled when a head turns: the share of the figure on which a stroke gets longer than LONG times what was painted."""
import gzip
import json
import struct
from pathlib import Path

import numpy as np

LONG = 1.8


def load(name):
    raw = Path(f'assets/busts/{name}.bust').read_bytes()
    size = struct.unpack('<I', raw[:4])[0]
    mesh = gzip.decompress(raw[4:4 + size])
    n = struct.unpack('<I', mesh[:4])[0]
    head = json.loads(mesh[4:4 + n])
    data, at, corners = np.frombuffer(mesh, np.uint8, offset=4 + n).astype(np.int64), 0, head['corners']

    def take(count):
        nonlocal at
        at += count
        return data[at - count:at]
    place = []
    for i in range(3):
        z = take(corners) + (take(corners) << 8)
        place.append(np.cumsum(np.where(z & 1, -((z + 1) >> 1), z >> 1)) / 16383 * (head['hi'][i] - head['lo'][i]) + head['lo'][i])
    take(3 * corners)
    share = [(np.cumsum(take(corners)) & 255) / 255 for _ in range(2)]
    back = take(3 * head['triangles']) + (take(3 * head['triangles']) << 8)
    index, newest = np.empty(len(back), int), 0
    for i, b in enumerate(back):
        index[i] = newest - b
        newest = max(newest, index[i] + 1)
    return head, np.stack(place, 1), share[0], index.reshape(-1, 3)


def turn(yaw, pitch=0.0):
    (cy, sy), (cx, sx) = ((np.cos(v), np.sin(v)) for v in (yaw, pitch))
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])


def pulled(figure, yaw, pitch=0.0):
    """Share of the picture that is stretched, and the share that has turned over (seen from behind)."""
    head, p, share, t = figure
    e, neck = head['ease'], np.array(head['neck'])
    moved = (p - neck) @ turn(yaw * e, pitch * e).T + neck
    q = (p * (1 - share[:, None]) + moved * share[:, None]) @ turn(head['turn']).T
    r = p @ turn(head['turn']).T
    # From the paint (what is seen at rest) to where it is now.
    A = np.stack([r[t[:, 1], :2] - r[t[:, 0], :2], r[t[:, 2], :2] - r[t[:, 0], :2]], 2)
    B = np.stack([q[t[:, 1], :2] - q[t[:, 0], :2], q[t[:, 2], :2] - q[t[:, 0], :2]], 2)
    J = B @ np.linalg.inv(A + 1e-9 * np.eye(2))
    area = np.linalg.det(B) / 2 * np.sign(np.linalg.det(A))
    long = np.linalg.svd(J, compute_uv=False)[:, 0]
    front = area > 0
    total = np.abs(area).sum()
    return area[front & (long > LONG)].sum() / total, -area[~front].sum() / total


if __name__ == '__main__':
    names = [f.stem for f in sorted(Path('assets/busts').glob('*.bust'))]
    angles = (-0.5, -0.4, -0.3, -0.2, 0.2, 0.3, 0.4)
    print(f"{'':10s}" + ''.join(f'{a:+8.1f}' for a in angles) + '   (% of the picture stretched beyond', LONG, ')')
    for n in names:
        f = load(n)
        print(f'{n:10s}' + ''.join(f'{100 * pulled(f, a)[0]:8.1f}' for a in angles) + f"   pitch .25 {100 * pulled(f, 0, 0.25)[0]:.1f}")
