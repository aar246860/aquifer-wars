"""Where a figure stands: vault, foundry, chasm of machines, karst cave. Flat shapes in some depths, each further one paler, for the brush to lay again."""
import cv2
import numpy as np

F = np.float32


def place(q, x, y, out, low, mid, high):
    """Returns the background with its architecture, and what of it glows. Places are given in parts of the upright plate round the figure."""
    from paint import blur, colour, field, step
    u, w, h, s = q.u, q.w, q.h, q.scale
    side = lambda v: q.left + v * q.span
    rise = lambda v: q.top + v * 1.25 * q.span
    glow = np.zeros_like(out)

    def shape(points, soft=1.2):
        m = np.zeros((h, w), F)
        cv2.fillPoly(m, [np.round(np.array([(side(a) * 8, rise(b) * 8) for a, b in points])).astype(np.int32)], 1.0, cv2.LINE_AA, 3)
        return blur(m, soft * s)

    def lay(mask, c, much=1.0):
        nonlocal out
        a = (mask * much)[..., None]
        out = out * (1 - a) + np.asarray(c, F) * a

    kind, rng = u.get('place'), np.random.default_rng(12)
    if kind == 'vault':
        # Ribs of a dome round its eye; the light falls through the eye.
        cx, cy = side(0.76), rise(0.20)
        r, a = np.hypot(x - cx, (y - cy) * 1.15) / (1.25 * q.span), np.arctan2((y - cy) * 1.15, x - cx)
        seg = np.abs((a / np.pi * 8) % 1 - 0.5)
        rib = step(seg, 0.36, 0.38) * step(r, 0.075, 0.08)
        lay(rib, mid * 0.30 + low * 0.5, 0.85)
        lay(step(seg, 0.335, 0.345) * step(seg, 0.38, 0.37) * step(r, 0.075, 0.08), high * 0.9, 0.6 * 1)
        for k, R in enumerate((0.08, 0.20, 0.36, 0.56)):
            wide = 0.007 + 0.004 * k
            lay(step(np.abs(r - R), wide, wide * 0.8), low * 0.6 + mid * 0.25, 0.9)
            lay(step(np.abs(r - R + wide), 0.0022, 0.0014), high * 1.5, 0.7)
        eye = step(r, 0.075, 0.066)
        lay(eye, high * 1.05 + colour(u['lines']) * 0.05)
        # The eye is an iris of eight leaves, half shut.
        leaf = np.abs(((a + 9.0 * r / 0.075 * 0.12) / np.pi * 4) % 1 - 0.5)
        lay(eye * step(leaf, 0.455, 0.475), low + mid * 0.6, 0.85)
        lay(eye * step(((a + 9.0 * r / 0.075 * 0.12) / np.pi * 4) % 1, 0.52, 0.50), high * 0.7, 0.55)
        lay(step(r, 0.030, 0.027), high * 1.7 + colour(u['lines']) * 0.25)
    if kind == 'foundry':
        # Girders overhead, a stream of iron into the pit, two mouths of furnaces.
        for a, b, t, c in ((-0.30, 0.02, 0.030, 0.55), (0.62, -0.06, 0.022, 0.8)):
            lay(shape([(a, b), (a + 1.1, b + 0.22), (a + 1.1, b + 0.22 + t * 1.6), (a, b + t * 1.6)]), low * 0.8 + mid * 0.2, 0.95)
            for k in range(14):
                p = a + 0.08 * k
                yy = b + 0.2 * (p - a) + t * 1.6
                lay(shape([(p, yy - 0.002), (p + 0.010, yy), (p + 0.050, yy + 0.052), (p + 0.040, yy + 0.052)]), low * 0.8 + mid * 0.2, 0.9)
            lay(shape([(a, b + t * 1.6 + 0.052), (a + 1.1, b + 0.272 + t * 1.6), (a + 1.1, b + 0.285 + t * 1.6), (a, b + t * 1.6 + 0.065)]), low * 0.8 + mid * 0.2, 0.95)
        molten = np.array([1.6, 0.42, 0.05], F)
        for cx, cy, r in ((0.90, 0.36, 0.085), (0.02, 0.40, 0.055)):
            arch = [(cx + r * np.cos(t), cy - 1.0 * r * np.sin(t)) for t in np.linspace(0, np.pi, 24)] + [(cx - r, cy + 1.3 * r), (cx + r, cy + 1.3 * r)]
            big = [(cx + 1.35 * (a - cx), cy + 1.3 * (b - cy) - 0.006) for a, b in arch]
            lay(shape(big), low * 0.9 + mid * 0.35, 1)
            m = shape(arch, 2) * np.clip(0.75 + 0.35 * field(h, w, 40 * s, 71, 3), 0.25, 1.2)
            lay(np.clip(m, 0, 1), molten * 0.62)
            glow += (m[..., None] * molten) * 0.22
            for k in range(4):
                bx = cx - r + r * 2 * (k + 0.5) / 4
                lay(shape([(bx - 0.004, cy - r), (bx + 0.004, cy - r), (bx + 0.004, cy + 1.3 * r), (bx - 0.004, cy + 1.3 * r)]), low, 0.9)
    if kind == 'chasm':
        # Racks on both sides of a gap that runs away from the eye; lamps in rows.
        vx, vy = 0.80, 0.30
        for sgn in (-1, 1):
            for k in range(7):
                near = 1.0 / (0.55 + 0.42 * k)
                a, b = vx + sgn * 0.075 * near * 2.2, vx + sgn * 0.075 * near * 3.1
                top, foot = vy - 0.42 * near, vy + 0.60 * near
                pale = 0.10 + 0.09 * k
                lay(shape([(a, top), (b, top - 0.05 * near), (b, foot), (a, foot)]), low * (1 - pale) + mid * pale * 0.9, 0.93)
                lay(shape([(a, top), (a + sgn * 0.008 * near, top - 0.002), (a + sgn * 0.008 * near, foot), (a, foot)]), high * (0.35 + 0.05 * k), 0.8)
                for i in range(26):
                    if rng.random() < 0.38:
                        c, yy, l = a + (b - a) * rng.uniform(0.2, 0.7), top + (foot - top) * (i + 0.5) / 26, (b - a) * rng.uniform(0.08, 0.26)
                        m = shape([(c, yy), (c + l, yy), (c + l, yy + 0.0035 * near), (c, yy + 0.0035 * near)], 0.6)
                        lay(m, colour(u['lines']) * 0.55, 0.9)
                        glow += m[..., None] * colour(u['lines']) * 0.10
    if kind == 'karst':
        # Teeth of a cave, hanging and standing, in two depths.
        for depth, (n, long, pale) in enumerate(((17, 0.22, 0.62), (9, 0.40, 0.16))):
            c = low * (1 - pale) + high * pale
            lay(shape([(-3, -2), (4, -2), (4, 0.0), *[(1.9 - 0.045 * i, rng.uniform(-0.012, 0.045) * (1 if i % 2 else 0.2)) for i in range(60)], (-3, -0.012)]), c, 0.92)
            for k in range(n):
                a = -0.55 + 2.1 * (k + rng.uniform(0.2, 0.8)) / n
                far = abs(a - 0.36)
                if depth and far < 0.50:
                    continue
                wide, tip = (0.055 if depth else 0.030) * rng.uniform(0.7, 1.3), (0.10 + long * rng.uniform(0.35, 1.0)) * min(1.0, 0.45 + far)
                for sign, root in ((1, -0.02), (-1, 1.30)) if depth and a < 0.2 else ((1, -0.02),):
                    # What drips from the roof has grown a stump on the floor.
                    long_ = tip if sign > 0 else tip * 0.55 + 0.28
                    knee = root + sign * long_ * 0.35
                    lay(shape([(a - wide, root), (a + wide, root), (a + wide * 0.42, knee), (a + wide * 0.05, root + sign * long_), (a - wide * 0.45, knee)], 1.4 - 0.5 * depth), c, 0.92)
                    lay(shape([(a - wide, root), (a - wide * 0.45, root), (a - wide * 0.10, knee), (a + wide * 0.05, root + sign * long_), (a - wide * 0.45, knee)], 0.8), c + high * (0.42 if depth else 0.25), 0.8)
    return out, glow
