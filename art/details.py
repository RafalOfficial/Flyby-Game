"""Periodic material fields for rock / vegetation and open water."""

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from pathlib import Path

out = Path(__file__).resolve().parents[1] / "public"
rng = np.random.default_rng(9424)
N = 1024
y, x = np.indices((N, N)) / N


def field(n, sx=x, sy=y, ratio=1):
    g = rng.normal(size=(round(n * ratio), n))
    return ndi.map_coordinates(
        g, [sy * round(n * ratio), sx * n], order=3, mode="grid-wrap"
    )


def normalized(n, contrast=0.204):
    return np.clip(0.5 + contrast * (n - n.mean()) / n.std(), 0, 1)


def pack(name, values):
    tex = np.stack([normalized(n) for n in values], axis=2)
    Image.fromarray(np.uint8(tex * 255)).save(out / (name + ".webp"), quality=96)


warp = sum(field(4 * 2**i) * 0.023 / (2**i) for i in range(6))
rock = sum(
    abs(field(3 * 2**i, x + warp, y + warp * 0.45 + np.sin(x * 6.28) * 0.053, 2.4))
    * 2 ** (-i * 0.53)
    for i in range(8)
)
grass = sum(field(12 * 2**i) * 2 ** (-i * 0.29) for i in range(7))
crags = sum(field(4 * 2**i) * 2 ** (-i * 0.56) for i in range(8))
pack("mineral", [rock, grass, crags])
waves = sum(
    field(n, x + warp, y + warp * 0.44, 2.8) * n ** (-0.79)
    for n in [5, 9, 15, 28, 47, 82, 147, 221]
)
dy, dx = np.gradient(waves)
foam = sum(
    abs(field(n, x + warp * 1.7, y + warp)) * 0.79**i
    for i, n in enumerate([8, 15, 31, 63, 124, 212, 413])
)
pack("swell", [dx, dy, foam])
