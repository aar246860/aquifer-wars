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
    X, Y, W, L, T = (x - q.left) / q.span, (y - q.top) / q.span, q.span, q.left, q.top
    if u['motif'] == 'theis':
        # Heads round two pumped wells, s = Q / 4πT · (W(u1) + 0.6 W(u2)), as a caustic: bright on the contours.
        r1, r2 = (X - 0.90) ** 2 + (Y - 0.30) ** 2 + 1e-5, (X - 0.02) ** 2 + (Y - 1.02) ** 2 + 1e-5
        z = (exp1(r1 * 1.1) + 0.6 * exp1(r2 * 1.1)) * 2.2
        f = np.abs((z + 0.5) % 1 - 0.5)
        e = np.hypot(cv2.Sobel(z.astype(F), cv2.CV_32F, 1, 0), cv2.Sobel(z.astype(F), cv2.CV_32F, 0, 1)) / 8 + 1e-6
        g = np.exp(-(f / e / (1.0 * s)) ** 2) * 0.5 + 0.5 * np.exp(-(f / 0.10) ** 2) * 0.35
        g *= step(np.minimum(r1, r2), 0.002, 0.03) * np.clip(0.55 + 0.5 * field(h, w, 130 * s, 31, 3), 0.05, 1.2)
    if u['motif'] == 'mesh':
        # A quadtree refined toward a well, seen in perspective like a wall behind the figure.
        def cells(cx, cy, size, level):
            wx, wy = 0.20, 0.36
            dx, dy = max(cx - wx, 0, wx - cx - size), max(cy - wy, 0, wy - cy - size)
            if level < 7 and np.hypot(dx, dy) < size * 0.9:
                for i in (0, 1):
                    for j in (0, 1):
                        yield from cells(cx + i * size / 2, cy + j * size / 2, size / 2, level + 1)
            else:
                yield cx, cy, size, level
        for i in range(-3, 6):
            for j in range(-1, 5):
                for cx, cy, size, level in cells(i * 0.4, j * 0.4, 0.4, 1):
                    at = lambda a, b: (L + (a + 0.10 * (b - 0.5)) * W, T + (b + 0.16 * (a - 0.5)) * W)
                    pen(g, [at(cx, cy), at(cx + size, cy), at(cx + size, cy + size), at(cx, cy + size), at(cx, cy)], (2.4 - 0.22 * level) * s, 0.35 + 0.09 * level)
        g *= np.clip(0.55 + 0.55 * field(h, w, 130 * s, 31, 3), 0.05, 1.2)
    if u['motif'] == 'network':
        # Layers of a network, every cell tied to all of the next layer; weights from a fixed draw.
        rng = np.random.default_rng(4)
        layers = [[(0.04 + 0.23 * i + 0.02 * np.sin(j * 2), 0.06 + (j + 0.5) * 1.12 / n) for j in range(n)] for i, n in enumerate((5, 8, 9, 7, 4))]
        for a, b in zip(layers, layers[1:]):
            for p1 in a:
                for p2 in b:
                    v = abs(rng.normal())
                    if v > 0.7:
                        pen(g, [(L + p1[0] * W, T + p1[1] * W), (L + p2[0] * W, T + p2[1] * W)], (0.5 + 0.9 * v) * s, 0.10 + 0.22 * v)
        for layer in layers:
            for cx, cy in layer:
                cv2.circle(g, (int((L + cx * W) * S), int((T + cy * W) * S)), int(7 * s * S), 0.9, max(1, int(2 * s)), cv2.LINE_AA, 3)
        g *= np.clip(0.55 + 0.55 * field(h, w, 130 * s, 31, 3), 0.05, 1.2)
    if u['motif'] == 'variogram':
        # Spherical model with the scattered pairs it was fitted to, and contours of one draw of the field.
        z = field(h, w, 210 * s, 41, 3)
        f = np.abs((z * 2.6 + 0.5) % 1 - 0.5)
        e = np.hypot(cv2.Sobel(z, cv2.CV_32F, 1, 0), cv2.Sobel(z, cv2.CV_32F, 0, 1)) / 8 * 2.6 + 1e-6
        g = np.exp(-(f / e / (0.9 * s)) ** 2) * 0.40
        lag = np.linspace(0, 1.25, 120)
        model = np.where(lag < 0.8, 1.5 * lag / 0.8 - 0.5 * (lag / 0.8) ** 3, 1)
        at = lambda l, m: (L + (-0.42 + l * 0.42) * W, T + (0.52 - m * 0.34) * W)
        pen(g, [at(l, m) for l, m in zip(lag, model)], 4 * s, 1.0)
        rng = np.random.default_rng(8)
        for l in np.linspace(0.06, 1.2, 22):
            cx, cy = at(l, np.interp(l, lag, model) + rng.normal(0, 0.07))
            cv2.circle(g, (int(cx * S), int(cy * S)), int(6 * s * S), 0.9, -1, cv2.LINE_AA, 3)
        g *= np.clip(0.55 + 0.55 * field(h, w, 130 * s, 31, 3), 0.05, 1.2)
    fade = step(np.hypot(X - 0.5, Y - 0.62), 0.75, 0.25) * 0.6 + 0.4
    light = (g * fade)[..., None] * colour(u['lines']) * u.get('linePower', 0.25)
    return g, light.astype(F)
