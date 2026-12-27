"""The drawings in the air behind the figures. All of them are what they claim to be: solutions, meshes, networks, covariances."""
import cv2
import numpy as np

F = np.float32
S = 8  # Points are given in eighths of a pixel, so that lines are smooth.


def pen(img, pts, weight, value):
    cv2.polylines(img, [np.round(np.asarray(pts) * S).astype(np.int32).reshape(-1, 1, 2)], False, float(value), max(1, int(round(weight))), cv2.LINE_AA, 3)


def motif(q, x, y):
    from paint import blur, colour, field, step
    from scipy.special import exp1
    u, w, h, s = q.u, q.w, q.h, q.scale
    g = np.zeros((h, w), F)
    if u['motif'] == 'theis':
        # Heads round two pumped wells, s = Q / 4πT · (W(u1) + 0.6 W(u2)), as a caustic: bright on the contours.
        X, Y = x / w, y / w
        r1, r2 = (X - 0.90) ** 2 + (Y - 0.30) ** 2 + 1e-5, (X - 0.02) ** 2 + (Y - 1.02) ** 2 + 1e-5
        z = (exp1(r1 * 1.1) + 0.6 * exp1(r2 * 1.1)) * 2.2
        f = np.abs((z + 0.5) % 1 - 0.5)
        e = np.hypot(cv2.Sobel(z.astype(F), cv2.CV_32F, 1, 0), cv2.Sobel(z.astype(F), cv2.CV_32F, 0, 1)) / 8 + 1e-6
        g = np.exp(-(f / e / (1.0 * s)) ** 2) * 0.5 + 0.5 * np.exp(-(f / 0.10) ** 2) * 0.35
        g *= step(np.minimum(r1, r2), 0.002, 0.03) * np.clip(0.55 + 0.5 * field(h, w, 130 * s, 31, 3), 0.05, 1.2)
    fade = step(np.hypot(x / w - 0.5, y / w - 0.62), 0.75, 0.25) * 0.6 + 0.4
    light = (g * fade)[..., None] * colour(u['lines']) * u.get('linePower', 0.25)
    return g, light.astype(F)
