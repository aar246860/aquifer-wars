"""Lights what studio.mjs has photographed, the way the match does: low sun from the upper left, a cool sky, and the light a thing gives off itself."""
from pathlib import Path

import cv2
import numpy as np

SUN = np.array([-0.55, -0.55, 0.85]) / np.linalg.norm([0.55, 0.55, 0.85])
lin = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
srgb = lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * np.clip(v, 0, None) ** (1 / 2.4) - 0.055)


def maps(folder: Path, name: str, tilt: int) -> dict[str, np.ndarray]:
    return {k: cv2.imread(str(folder / f'{name}@{tilt}.{k}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255 for k in ('diffuse', 'normal', 'emissive', 'shadow')}


def lit(m: dict[str, np.ndarray], rim: tuple[float, float, float] | None = None, glow: float = 1.5, bloom: float = 1.0) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Linear BGR, cover and the shade on the ground."""
    color, cover = lin(m['diffuse'][..., :3]), m['diffuse'][..., 3]
    x, y, metal = (m['normal'][..., 2] * 255 - 128) / 127, (m['normal'][..., 1] * 255 - 128) / 127, m['normal'][..., 0]
    z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1))
    sun = np.clip(x * SUN[0] + y * SUN[1] + z * SUN[2], 0, 1) * m['shadow'][..., 0]
    half = SUN + np.array([0, 0.57, 0.82]); half /= np.linalg.norm(half)
    shine = np.clip(x * half[0] + y * half[1] + z * half[2], 0, 1) ** 26 * m['shadow'][..., 0]
    light = sun[..., None] * np.array([2.0, 2.45, 2.9]) + (0.55 + 0.45 * z)[..., None] * np.array([0.95, 0.72, 0.56])
    out = color * light + shine[..., None] * (0.12 + 0.9 * metal[..., None] * color) * np.array([2.0, 2.3, 2.6])
    if rim is not None:
        # A second lamp behind and below, in the colour of the faction.
        back = np.clip(0.75 * x + 0.5 * y - 0.25 * z, 0, 1) ** 1.5
        out += back[..., None] * np.array(rim)[::-1] * 0.9
    e = lin(m['emissive'][..., :3]) * glow
    out += e
    if bloom:
        s = max(1.0, out.shape[0] / 90)
        out_glow = cv2.GaussianBlur(e.astype(np.float32), (0, 0), s) * 0.5 + cv2.GaussianBlur(e.astype(np.float32), (0, 0), s * 3) * 0.35
        return out * cover[..., None], cover, m['shadow'][..., 2], out_glow * bloom
    return out * cover[..., None], cover, m['shadow'][..., 2], np.zeros_like(out)


def tone(v: np.ndarray) -> np.ndarray:
    v = np.clip(v, 0, None); v = v * (1 + v / 9) / (1 + v * 0.62)
    return (np.clip(srgb(v), 0, 1) * 255).astype(np.uint8)


def scene(m: dict[str, np.ndarray], ground: tuple[float, float, float] = (0.075, 0.095, 0.115), rim=None) -> np.ndarray:
    """On bare ground of the match (given as BGR, linear)."""
    out, cover, shade, glow = lit(m, rim)
    bed = np.ones_like(out) * np.array(ground) * 1.9 * (1 - 0.72 * shade[..., None])
    return tone(bed * (1 - cover[..., None]) + out + glow)
