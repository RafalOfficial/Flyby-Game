"""Integrate transmittance and sunlight through a procedural cumulus layer.
RGB -> optical coverage, scattered sunlight, veiling cirrus. Time of day is applied in GLSL.
"""

import numpy as np
from numba import njit, prange
import math
from course import root
from PIL import Image

rng = np.random.default_rng(515)
noise = rng.uniform(-1, 1, size=(64, 64, 64)).astype(np.float32)


@njit(inline="always")
def mix(a, b, t):
    return a + (b - a) * t


@njit
def n(x, y, z):
    i, j, k = math.floor(x), math.floor(y), math.floor(z)
    a, b, c = x - i, y - j, z - k
    a *= a * (3 - 2 * a)
    b *= b * (3 - 2 * b)
    c *= c * (3 - 2 * c)
    s = 0.0
    for m in range(2):
        l = (k + m) & 63
        s += (c if m else 1 - c) * mix(
            mix(noise[l, j & 63, i & 63], noise[l, j & 63, (i + 1) & 63], a),
            mix(
                noise[l, (j + 1) & 63, i & 63], noise[l, (j + 1) & 63, (i + 1) & 63], a
            ),
            b,
        )
    return s


@njit
def density(x, y, h, it):
    profile = abs(h - 0.35)
    d = 0.57 * n(x * 0.61 + 4, y * 0.61 + 27, h * 0.67 + 12) + 0.43 * n(
        x * 1.6 + 37, y * 1.6 + 2, h * 1.9
    )
    d += 0.13 - profile * 0.91 - 0.13 * abs(x * 0.007)
    if d < -0.46:
        return 0.0
    d += 0.16 * n(x * 3.1, y * 3.1, h * 4)
    if d < -0.19:
        return 0.0
    for i in range(it):
        x, y, h = x * 1.64 + y * 1.293 + 7.0, -x * 1.293 + y * 1.64 - 3.0, h * 2.08
        d -= 0.185 * (0.53**i) * abs(n(x * 3.0, y * 3.0, h * 4.0))
    return max(0.0, min(1.0, d * 3.8)) * min(1.0, h * 2.0)


@njit(parallel=True)
def bake(w):
    out = np.zeros((w // 4, w, 3), np.uint8)
    for j in prange(w // 4):
        alt = (j + 0.5) / w * math.tau
        for i in range(w):
            az = ((i + 0.5) / w - 0.5) * math.tau
            u, v = math.sin(az), math.cos(az)
            z = max(0.047, math.sin(alt))
            extent = math.cos(alt) / z
            c = 0.0
            light = 0.0
            cx = extent * u * 4.0
            cy = extent * v * 4.0
            cir = 0.0
            for f in range(6):
                cir += (0.57**f) * n(cx * 0.51, cy * 2.0, 48.0)
                cx, cy = cx * 2.08 + cy * 0.19 + 2.0, cy * 2.08 - cx * 0.19 + 4.0
            if alt > 0.037:
                size = 0.026 * z + 0.0023
                h = size * (0.5 + 0.47 * n(i * 8.351, j * 4.5, 2.1))
                while h < 1.17 and c < 0.999:
                    x = (1.68 + h) * extent * u + 2.2
                    y = (1.68 + h) * extent * v + 1.6
                    d = density(x, y, h, 5)
                    if d > 0.0001:
                        depth = 0.0
                        a = 0.023
                        for k in range(5):
                            depth += (
                                density(x - 0.86 * a, y + 0.51 * a, h + 0.73 * a, 2) * a
                            )
                            a *= 2.16
                        sun = math.exp(-depth * 4.9) * 0.86 + 0.44 * h + 0.085
                        part = (1.0 - c) * (1.0 - math.exp(-d * size * 17.0 / z))
                        light += sun * part
                        c += part
                    h += size
            out[j, i, 0] = min(255, int(c * 255))
            out[j, i, 1] = min(255, int(light * 221))
            out[j, i, 2] = min(255, max(0, int(135 + cir * 116)))
    return out


if __name__ == "__main__":
    tex = bake(4096)
    Image.fromarray(tex).save(root / "public" / "cumulus.webp", quality=94)
    if (root / "qa").exists():
        preview = tex[:480, 1330:2766].astype(np.float32)
        a, b, c = preview.transpose(2, 0, 1) / 255.0
        rgb = (
            (1 - a[..., None]) * [71, 152, 221]
            + a[..., None] * [114, 134, 170]
            + b[..., None] * [168, 145, 111]
        )
        Image.fromarray(np.uint8(np.clip(rgb, 0, 255))[::-1]).save(
            root / "qa" / "sky.png"
        )
