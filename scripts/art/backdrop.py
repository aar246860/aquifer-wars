"""What stands behind a figure: air, one shaft of light and the figure of its school. Each returns linear light, what glows, and the sweep of the brush."""
import cv2
import numpy as np

F = np.float32


def backdrop(q):
    from paint import blur, colour, field, step
    u, w, h, s = q.u, q.w, q.h, q.scale
    y, x = np.mgrid[0:h, 0:w].astype(F)
    cx, cy = u.get('heart', [0.45, 0.42])
    d = np.hypot(x / w - cx, (y / w - cy) * 0.92)
    cloud = field(h, w, 330 * s, 21, 4)
    low, mid, high = colour(u['low']), colour(u['mid']), colour(u['high'])
    a = step(1 - d + cloud * 0.10, 0.28, 0.86)[..., None]
    b = step(1 - d + cloud * 0.13, 0.66, 0.99)[..., None]
    out = low * (1 - a) + mid * a
    out = out * (1 - b) + high * b
    # Shaft from above, with the smoke that makes it visible.
    lean = (x / w - u.get('shaft', 0.2) - 0.34 * (y / h))
    beam = np.exp(-(lean / 0.10) ** 2) + 0.55 * np.exp(-((lean - 0.21) / 0.045) ** 2)
    smoke = np.clip(0.55 + 0.45 * field(h, w, 150 * s, 23, 4), 0, 1.4)
    out = out + high * (beam * smoke * (1 - 0.75 * y / h))[..., None] * u.get('beam', 0.6)
    glow = np.zeros((h, w, 3), F)
    from motifs import motif
    lines, light = motif(q, x, y)
    out = out + light
    glow = glow + light * 0.5
    sweep = (0.9 + 0.7 * field(h, w, 420 * s, 25, 2)).astype(F)
    return out.astype(F), glow, sweep
