"""Bake the archipelago and directional occlusion. No external geographic data needed."""

import math, gzip
import numpy as np
from scipy import ndimage as ndi
from numba import njit, prange
from PIL import Image
from course import root, spine

W, H, STEP = 2049, 3585, 8
OX, OY = 8192, 4096
rng = np.random.default_rng(77)
values = rng.random((512, 512)).astype(np.float32) * 2 - 1


@njit(inline="always")
def mix(a, b, x):
    return a + (b - a) * x


@njit(inline="always")
def ease(a, b, x):
    f = max(0.0, min(1.0, (x - a) / (b - a)))
    return f * f * (3 - 2 * f)


@njit
def N(x, y):
    i, j = math.floor(x), math.floor(y)
    u, v = x - i, y - j
    u *= u * (3 - 2 * u)
    v *= v * (3 - 2 * v)
    return mix(
        mix(values[i & 511, j & 511], values[(i + 1) & 511, j & 511], u),
        mix(values[i & 511, (j + 1) & 511], values[(i + 1) & 511, (j + 1) & 511], u),
        v,
    )


@njit
def ridge(x, y):
    amp = 1.0
    r = 0.0
    weight = 1.0
    for i in range(9):
        a = 1.0 - abs(N(x, y))
        a = a * a * weight
        r += a * amp
        weight = min(1.0, a * 1.65 + 0.24)
        amp *= 0.52
        x, y = x * 1.64 + y * 1.2 + 92.0, -x * 1.2 + y * 1.64
    return r


@njit
def hill(x, y, a, b, w, h):
    return math.exp(-(((x - a) / w) ** 2) - ((y - b) / h) ** 2)


@njit(parallel=True)
def generate(d, altitudes, widths):
    heights = np.empty((H, W), np.float32)
    for j in prange(H):
        y = j * STEP - OY
        for i in range(W):
            x = i * STEP - OX
            base, width = altitudes[j, i], widths[j, i]
            g = (
                N(x / 175 + 71, y / 175 - 22)
                + 0.54 * N(y / 84, x / 84)
                + 0.26 * N(x / 38, y / 38)
                + 0.11 * N(y / 19, x / 19)
            )
            u = (
                x
                + 345 * N(x / 1160 - 3, y / 1160)
                + 69 * N(y / 274 + 1, x / 274)
                + 16 * g
            )
            v = (
                y
                + 311 * N(x / 1092 + 3, y / 1092)
                + 78 * N(y / 303 + 3, x / 303)
                + 14 * g
            )
            f = N(u / 685, v / 685) + 0.5 * N(v / 311, u / 311 + 49) + 0.23 * g
            r = ridge(u / 1380 - 45, v / 1380 + 116)
            # Windward cliffs, two broken capes and a chain of interior ridges.
            alpine = ease(3900.0, 9000.0, v) * ease(15700.0, 11200.0, v)
            land = ease(-650.0, 4650.0, v) * ease(20750.0, 14000.0, v)
            rim = ease(0.0, 1700.0, min(8190 - abs(x), y + 4096, 24576 - y))
            insular = ease(7800.0, 3200.0, abs(u))
            m = land * (0.46 + 0.54 * insular)
            h = -294.0 + 185.0 * f + N(u / 2550, v / 2550) * 193 + 125 * r
            h += m * (345 + 270 * r + alpine * (382 + 581 * r) + f * 181)
            h += hill(u, v, -2400, 2450, 1310, 1640) * (410 + 475 * r)
            h += hill(u, v, 2700, 3150, 1370, 1810) * (401 + 352 * r)
            h += hill(u, v, -370, 4070, 1370, 1060) * (137 + 253 * r)
            h += (
                hill(u, v, 1980, 8950, 1290, 1340) * 457
                + hill(u, v, -1500, 10320, 1830, 1350) * 428
            )
            h += hill(u, v, -2840, 16500, 1100, 2230) * (289 + 303 * r)
            h += hill(u, v, 2150, 16920, 1120, 1640) * (363 + 385 * r)
            h += hill(u, v, -200, 18690, 780, 870) * (196 + 172 * r)
            h -= ease(4700.0, 7200.0, abs(u)) * 580.0
            # Carve the traversable watershed. Its radius and shoulder change along the course.
            dist = d[j, i]
            edge = max(0.0, dist - width * 0.46 + f * 124.0 + 34.0 * g)
            floor = base - 237.0 - alpine * 117.0 - land * 44.0
            floor += (82 * f + g * 30) * ease(0.0, 0.9, land)
            floor += (0.34 + 0.64 * land) * (edge**1.17) * (0.28 + 0.33 * r)
            h = min(h, floor)
            if y < 4500 and abs(x) < 2400:
                outer = h
                # The start, lighthouse island, town shelf and the ends of the strait bridge.
                h = min(
                    h,
                    -73.0
                    + max(0.0, abs(x) - 426) * (0.64 + 0.3 * r)
                    + f * 72
                    + g * 13
                    + max(0.0, y - 1450) * 0.92,
                )
                h = min(
                    h,
                    -49.0
                    + max(0.0, abs(x - 80) - 307) * 0.99
                    + f * 17
                    + max(0.0, y - 1550) * 0.78,
                )
                h = max(
                    h, -132 + hill(x + 28 * g, y, -363, 509, 292, 320) * 186 + 14 * g
                )
                h = max(
                    h, -126 + hill(x + 28 * g, y, 550, 537, 372, 414) * 169 + 14 * g
                )
                h = max(
                    h, -207 + hill(x + 69 * g, y, -867, 1180, 668, 629) * 337 + 22 * g
                )
                h = max(
                    h, -226 + hill(x + 96 * g, y, 1130, 1260, 619, 729) * 435 + 42 * g
                )
                h = max(
                    h, -72 + hill(x + 34 * g, y, -300, 1764, 265, 280) * 151 + 8 * g
                )
                h = max(
                    h, -111 + hill(x + 39 * g, y, 1068, 1873, 438, 412) * 166 + 16 * g
                )
                h = max(
                    h, -103 + hill(x + 28 * g, y, 19, 3214, 425, 355) * 205 + 35 * g
                )
                # Clear apron before the water.
                h = min(
                    h, -75 + max(0.0, abs(x) - 164) * 0.86 + max(0.0, y - 205) * 0.65
                )
                h = mix(
                    outer,
                    h,
                    ease(2400.0, 1850.0, abs(x))
                    * ease(4500.0, 3450.0, y)
                    * ease(-1300.0, 0.0, y),
                )
            if y > 13500:
                outer = h
                h = max(h, -46 + hill(x + 25 * g, y, 95, 17014, 552, 379) * 138 + g * 8)
                h = max(
                    h, -116 + hill(x + 22 * g, y, -1760, 18670, 636, 643) * 191 + g * 12
                )
                h = max(
                    h, -75 + hill(x + 57 * g, y, -477, 19699, 516, 565) * 111 + g * 18
                )
                h = max(
                    h,
                    -145 + hill(x + 38 * g, y, -2691, 20567, 846, 1420) * 314 + g * 29,
                )
                h = mix(
                    outer,
                    h,
                    ease(13500.0, 15850.0, y)
                    * ease(5600.0, 3350.0, abs(x))
                    * ease(24500.0, 22000.0, y),
                )
            h = mix(-98.0, h, rim)
            # Keep usable clearance even where a satellite island lies near a bend.
            h = mix(h, min(h, base - 137.0 + g * 18 + f * 18), ease(285.0, 130.0, dist))
            # Wide, gradually shelving beaches.
            if h < 0:
                h = max(-97.0, h * 0.46)
            heights[j, i] = h
    return heights


@njit(parallel=True)
def shadow(z):
    result = np.empty(z.shape, np.float32)
    for j in prange(H):
        for i in range(W):
            h = max(z[j, i], 0.0)
            light = 1.0
            step = 2.0
            while step < 510:
                a = int(i - 0.862 * step + 0.5)
                b = int(j + 0.507 * step + 0.5)
                if a < 0 or b >= H:
                    break
                diff = (z[b, a] - h) / (step * STEP)
                light = min(light, ease(0.858, 0.606, diff))
                if light <= 0:
                    break
                step += 1.0 + 0.081 * step
            result[j, i] = light
    return result


@njit
def wear(z, repose):
    # Slope-limited erosion. Vary the angle of repose by lithology.
    h, w = z.shape
    for passno in range(3):
        direction = 1 if passno % 2 == 0 else -1
        for j in range(1, h - 1):
            y = j if direction == 1 else h - 1 - j
            for i in range(1, w - 1):
                x = i if direction == 1 else w - 1 - i
                r = repose[y, x] * STEP
                z[y, x] = min(
                    z[y, x],
                    min(z[y - direction, x], z[y, x - direction]) + r,
                    min(
                        z[y - direction, x - direction], z[y - direction, x + direction]
                    )
                    + r * 1.414,
                )
    return z


def shape(raw):
    s = np.arange(H, dtype=np.float32)[:, None] * STEP - OY
    x = np.arange(W, dtype=np.float32)[None, :] * STEP - OX
    # A long wavelength mountain spine surrounded by older foothills and sea stacks.
    mountain = np.exp(-(((s - 9900) / 3620.0) ** 4))
    high = ndi.gaussian_filter(raw, 3.8)
    broad = ndi.uniform_filter(ndi.uniform_filter(raw, 39), 25)
    gain = 0.48 + 0.485 * mountain
    h = gain * (broad * 0.51 + high * 0.31 + raw * 0.18)
    coast = np.clip((raw + 26) / 94.0, 0, 1)
    h = h * coast + ((0.6 * raw + 0.4 * high) * (0.8 + 0.2 * mountain)) * (1 - coast)
    # Draw back the wall above the central gorge so peaks frame the next pass.
    h -= np.maximum(0, h - 990.0) * 0.37 * np.exp(-((x / 2450.0) ** 4))
    repose = (
        0.38
        + 0.66 * mountain
        + 0.00032 * np.maximum(0, h)
        + np.clip((raw - broad) / 270.0, -0.17, 0.55)
    )
    h = wear(h, repose)
    h = ndi.gaussian_filter(h, 1.08) * 0.83 + 0.17 * h
    # Fine erosion returns a little detail to otherwise planar steep slopes.
    h += np.clip(raw - ndi.uniform_filter(raw, 9), -53.0, 53.0) * 0.058
    return h


def bake():
    path = np.full((H, W), -1, dtype=np.int32)
    pix = np.round((spine[:, :2] + [OX, OY]) / STEP).astype(int)
    path[pix[:, 1], pix[:, 0]] = np.arange(len(spine))
    d, idx = ndi.distance_transform_edt(path < 0, return_indices=True)
    along = path[tuple(idx)]
    del idx, path
    alt = ndi.uniform_filter(spine[along, 2].astype(np.float32), size=53)
    widths = ndi.uniform_filter(spine[along, 3].astype(np.float32), size=53)
    z = shape(generate((d * STEP).astype(np.float32), alt, widths))
    del along, d
    print("Elevation range", z.min(), z.max(), flush=True)
    ao = np.ones_like(z)
    for size, amount in [(2, 0.19), (8, 0.18), (32, 0.16)]:
        blur = ndi.uniform_filter(z, size=size * 2 + 1)
        ao -= np.clip((blur - z) / (STEP * size * 0.34), -0.21, 1) * amount
    sun = shadow(z)
    lighting = np.clip(ao * (0.49 + 0.51 * sun), 0.0, 1.0)
    # Row-wise prediction keeps the file small, preserving 25 cm precision.
    elevation = np.rint(z * 4).astype("<i2")
    delta = np.diff(elevation, axis=1, prepend=np.zeros((H, 1), dtype="<i2"))
    delta = np.concatenate(
        (delta.view(np.uint8)[:, 0::2], delta.view(np.uint8)[:, 1::2])
    )
    (root / "public" / "islands.bin").write_bytes(
        gzip.compress(delta.tobytes(), 6, mtime=0)
    )
    im = Image.fromarray(np.uint8(lighting * 255))
    im.save(root / "public" / "sun.webp", quality=89)
    if (root / "qa").exists():
        np.save(root / "qa" / "height.npy", z)
        # Inspect the topographic data, with hill shading.
        south, east = np.gradient(z, STEP)
        shade = (
            0.45
            + 0.56
            * (0.72 + east * 0.862 - south * 0.507)
            / np.sqrt(1 + east**2 + south**2)
        ) * lighting
        colors = np.array(
            [
                [20, 67, 92],
                [43, 159, 165],
                [225, 195, 146],
                [105, 142, 63],
                [76, 122, 57],
                [68, 102, 72],
                [140, 127, 99],
                [212, 215, 220],
                [255, 255, 255],
            ]
        )
        c = np.stack(
            [
                np.interp(z, [-97, -1, 0, 20, 180, 450, 1000, 1450, 2180], a)
                for a in colors.T
            ],
            axis=-1,
        )
        rgb = np.uint8(np.clip(c * np.where(z < 0, 1, shade)[:, :, None], 0, 255))
        rgb[pix[:, 1], pix[:, 0]] = [248, 110, 33]
        Image.fromarray(rgb[::-1]).resize((768, 1344)).save(root / "qa" / "survey.png")
        Image.fromarray(rgb[420:970, 700:1350][::-1]).save(root / "qa" / "strait.png")


if __name__ == "__main__":
    bake()
