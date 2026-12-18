"""Faro Alto and the small island airfield."""

from math import cos, sin, tau

from coastlib import (
    COPING,
    PAINT,
    STONE,
    black,
    brass,
    bright,
    bulb,
    chrome,
    cream,
    glass,
    ink,
    porcelain,
    rubber,
    shade,
    steel,
    stone,
    tail,
)
from motorpool import wheel
from terraces import Facade

pearl = (0xF6EFDA, COPING)
iron = 0x203649
red = 0xEF4E27
oxide = 0x9C3025
frost = 0xDDE8EB


def beacon(m, lod, index):
    n = [48, 28, 14][lod]

    def ring(z, r, R, h, color, smooth=True):
        m.rod((0, 0, z), (0, 0, z + h), r, color, R, n, smooth=smooth)

    def circle(z, r, size, c, count=n):
        m.rail(
            [(r * cos(i * tau / count), r * sin(i * tau / count), z) for i in range(count)],
            size,
            c,
            5,
            True,
        )

    m.lathe((0, 0, 0), (0, 0, 1), [(-8, 11.027), (1.267, 11.027), (1.77, 10.854), (2, 10.881)], stone, n)
    ring(1.86, 9.041, 9.041, 1.66, iron)
    ring(3.47, 8.936, 7.596, 0.727, iron)
    ring(4.09, 7.424, 4.14, 37.121, lambda j, i: pearl)
    for h in (15.14, 32.24):
        r = 7.445 - (h - 4.09) * 0.08847
        ring(h, r, r - 0.741, 8.436, (red, COPING))
    ring(40.65, 4.438, 6.513, 2.033, iron)
    ring(42.61, 6.653, 6.653, 0.624, iron)
    ring(43.212, 4.49, 4.49, 1.047, pearl)
    ring(44.221, 3.737, 3.737, 5.973, (0xFFCE68, 22))
    ring(50.081, 4.183, 4.633, 0.679, iron)
    ring(50.698, 4.69, 0.314, 5.883, (0xC53F2A, STONE))
    ring(56.433, 0.236, 0.119, 3.527, iron)
    if lod == 2:
        return
    top = 24 if not lod else 12
    for i in range(top):
        a = tau * i / top
        c, s = cos(a), sin(a)

        def where(r, z):
            return (r * c, r * s, z)

        if i % 2 == 0 or lod:
            m.rod(where(3.752, 44.043), where(3.752, 50.282), 0.136, cast, n=6)
            m.rod(where(4.661, 50.743), where(0.373, 56.783), 0.063, oxide, n=5)
            if not lod:
                m.rod(where(4.294, 39.131), where(6.246, 42.57), 0.138, iron, n=6)
        m.rod(where(6.429, 43.219), where(6.429, 45.088), 0.071, cast, n=5)
        if lod:
            continue
        m.rod(where(10.731, 2.01), where(10.731, 3.314), 0.072, iron, n=5)
        if i % 4 == 0:
            m.rod(where(6.39, 45.0), where(6.39, 45.298), 0.123, bulb, n=6)
            m.rod(where(10.73, 3.32), where(10.73, 3.54), 0.116, bulb, n=6)
    circle(45.13, 6.424, 0.099, cast)
    circle(44.244, 6.424, 0.056, cast)
    circle(50.476, 4.491, 0.116, 0x765D46)
    for i in range(7):
        a = -1.372 + i * 1.573
        c, s = cos(a), sin(a)
        h = 6.839 + 5.049 * i
        r = 7.398 - (h - 4.09) * 0.08847
        m.box((r * c, r * s, h), (0.456, 2.147, 3.436), pearl, (0, 0, a))
        m.box(((r + 0.202) * c, (r + 0.202) * s, h), (0.267, 1.724, 2.867), glass, (0, 0, a))
        if not lod:
            m.box(((r + 0.258) * c, (r + 0.258) * s, h - 1.742), (0.647, 2.447, 0.269), iron, (0, 0, a))
            for z in (-0.556, 0.44):
                m.box(
                    ((r + 0.329) * c, (r + 0.329) * s, h + z), (0.094, 1.743, 0.074), porcelain, (0, 0, a)
                )
            m.box(((r + 0.329) * c, (r + 0.329) * s, h), (0.083, 0.064, 2.84), cream, (0, 0, a))
    if not lod:
        circle(3.31, 10.731, 0.082, iron)
        circle(2.824, 10.731, 0.061, iron)
        for z in (44.371, 46.085, 48.311, 49.97):
            circle(z, 3.766, 0.054, cast)
        for z in (15.139, 23.57, 32.245, 40.664):
            circle(z, 7.433 - (z - 4.09) * 0.08847, 0.094, shade(red, 0.776))
        m.ball((0, 0, 56.912), (0.55, 0.55, 0.72), brass, 13, 6)
        for s in (-1, 1):
            m.rod((s * 0.44, 7.594, 3.59), (s * 0.44, 4.578, 41.82), 0.074, iron, n=6)
        for i in range(52):
            z = 4 + i * 0.735
            r = 7.578 - (z - 4.09) * 0.07881
            m.rod((-0.47, r, z), (0.47, r, z), 0.052, steel, n=6)
        for i in range(5):
            m.box((0, -8.055 - i * 0.474, 4.07 - i * 0.427), (3.112, 0.72, 0.477), pearl)


cast = 0x26373E


def tanker(m, lod, index):
    # Three axle airport service truck. The two rear pairs are twin tyres.
    color = (0xF7A637, PAINT)
    n = [22, 14, 9][lod]
    m.box((0, -0.013, 0.849), (2.604, 8.802, 0.689), 0x293443, cut=0.137)
    m.box((0, 3.012, 1.574), (2.926, 2.73, 1.605), color, cut=0.23 if not lod else 0)
    m.box((0, 3.122, 2.739), (2.879, 2.449, 1.166), glass, cut=0.2)
    m.box((0, 3.047, 3.385), (2.933, 2.729, 0.238), color, cut=0.223)
    for s in (-1, 1):
        for y in (-3.377, -1.873, 3.248):
            if lod == 2:
                m.rod((s * 1.12, y, 0.548), (s * 1.512, y, 0.548), 0.539, rubber, n=7)
            else:
                wheel(m, (s * 1.447, y, 0.548), 0.548, s, 2, lod)
            if not lod and y < 1.6:
                m.rod((s * 0.921, y, 0.55), (s * 1.257, y, 0.55), 0.546, rubber, n=16)
                m.box((s * 1.299, y - 0.661, 0.497), (0.509, 0.092, 0.872), rubber)
        if lod < 2:
            m.box((s * 1.435, 1.994, 2.747), (0.095, 0.426, 1.276), color)
            m.box((s * 1.35, 4.212, 2.747), (0.148, 0.188, 1.276), color, (0, 0, -s * 0.75))
            m.box((s * 1.371, 3.839, 2.719), (0.27, 0.096, 1.21), color)
            m.box((s * 1.307, 0.109, 0.777), (0.394, 2.197, 0.74), chrome)
    m.lathe(
        (0, 0, 2.368),
        (0, 1, 0),
        [
            (-4.213, 0.78),
            (-4.148, 1.045),
            (-4.017, 1.214),
            (-3.773, 1.317),
            (1.109, 1.317),
            (1.343, 1.24),
            (1.556, 1.108),
            (1.625, 0.671),
        ],
        0xF2F5EE,
        n,
    )
    for y in (-3.76, 0.819):
        m.rod((0, y, 2.368), (0, y + 0.336, 2.368), 1.324, red, n=n)
    if lod == 2:
        return
    m.box((0, 4.37, 0.822), (2.997, 0.248, 0.491), steel, cut=0.068)
    m.box((0, 4.375, 1.439), (1.783, 0.197, 0.772), ink, cut=0.036)
    for s in (-1, 1):
        m.box((s * 1.101, 4.372, 1.243), (0.511, 0.14, 0.319), bright)
        m.box((s * 1.111, -4.41, 0.917), (0.512, 0.121, 0.189), tail)
        m.box((s * 1.154, 3.947, 3.544), (0.268, 0.217, 0.138), bulb)
        m.box((s * 0.672, -1.421, 3.62), (0.375, 4.565, 0.131), steel)
    if lod:
        return
    for i in range(5):
        m.box((0, 4.476, 1.163 + i * 0.144), (1.78, 0.057, 0.046), chrome)
    m.box((0, 4.509, 0.87), (0.784, 0.048, 0.207), cream)
    m.box((0, 4.117, 3.65), (1.674, 0.44, 0.28), bulb, cut=0.091)
    m.box((0, 4.371, 2.81), (0.087, 0.054, 1.01), black)
    for s in (-1, 1):
        m.rod((s * 1.31, 4.033, 2.928), (s * 1.768, 4.011, 2.863), 0.041, ink)
        m.box((s * 1.737, 4.019, 2.627), (0.233, 0.133, 0.613), ink, cut=0.037)
        m.box((s * 1.733, 3.954, 2.627), (0.201, 0.092, 0.501), steel)
        m.box((s * 1.497, 3.293, 1.128), (0.127, 1.436, 0.161), ink)
        m.box((s * 1.498, 2.041, 1.861), (0.094, 0.348, 0.079), iron)
        m.box((s * 1.499, 1.997, 0.644), (0.256, 0.876, 0.131), chrome)
        m.box((s * 1.499, 1.997, 0.884), (0.256, 0.876, 0.131), chrome)
        m.rod((s * 1.37, -3.734, 1.297), (s * 1.37, 1.057, 1.297), 0.061, chrome)
        m.rod((s * 1.396, -3.683, 2.154), (s * 1.396, 1.044, 2.154), 0.088, red)
        for i in range(3):
            y = -3.041 + i * 1.676
            m.rod((0, y, 2.368), (0, y + 0.09, 2.368), 1.334, chrome, n=22)
            m.rod((s * 0.796, y, 3.669), (s * 0.796, y, 4.231), 0.041, steel, n=5)
        m.rod((s * 0.796, -3.391, 4.179), (s * 0.796, 0.79, 4.179), 0.041, steel, n=5)
        m.rod((s * 0.367, -4.312, 1.189), (s * 0.367, -4.312, 3.83), 0.049, steel)
    for j in range(7):
        z = 1.293 + j * 0.363
        m.rod((-0.367, -4.312, z), (0.367, -4.312, z), 0.037, steel)
    for y in (-2.611, -0.456):
        m.rod((0, y, 3.612), (0, y, 3.794), 0.499, chrome, n=16)
        m.rod((0, y, 3.781), (0, y, 3.882), 0.433, oxide, n=16)


def hangar(m, lod, index):
    # 66 m sliding front. Local west faces the runway.
    shell = 0xDCE3DF
    trim = (0x326EB3, PAINT)
    m.box((0.58, 0, 6.45), (47.86, 66.1, 12.9), shell)
    m.box((0, 0, 1.127), (48.971, 66.441, 2.411), trim)
    m.box((0, 0, 12.601), (49.431, 66.653, 1.118), trim)
    m.skin([[(x, -33.276, 13.139), (x, 33.276, 13.139), (x, 0, 17.177)] for x in (-24.394, 24.394)], shell)
    for s in (-1, 1):
        m.box((0, s * 16.883, 15.11), (50.76, 34.222, 0.537), 0x6A8292, (-s * 0.121, 0, 0))
        m.box((0, s * 33.127, 9.724), (47.669, 0.263, 2.319), glass)
    m.box((-24.196, 0, 5.37), (0.43, 62.32, 10.746), 0x465E6A)
    m.box((-24.426, 0, 7.011), (0.112, 62.188, 1.712), glass)
    if lod == 2:
        return
    m.box((0, 0, 17.233), (51.02, 0.826, 0.511), steel)
    for s in (-1, 1):
        y = s * 33.251
        m.box((-24.024, s * 32.134, 5.996), (1.611, 2.018, 12.16), shell)
        m.box((0, s * 33.438, 12.902), (51.177, 0.3, 0.481), trim)
        for i in range(13):
            m.box((3.891 * (i - 6), y, 6.076), (0.244, 0.283, 11.947), 0xB6C4C4)
        for i in range(2):
            x = -9.16 + 18.32 * i
            m.box((x, s * 14.77, 15.699), (12.47, 6.424, 0.334), glass, (-s * 0.121, 0, 0))
            if lod:
                continue
            for j in range(7):
                m.box(
                    (x - 6.171 + j * 2.045, s * 14.77, 15.914),
                    (0.103, 6.456, 0.106),
                    chrome,
                    (-s * 0.121, 0, 0),
                )
        if not lod:
            for j in range(34):
                m.box(
                    (-24.863 + j * 1.499, s * 16.937, 15.343),
                    (0.077, 34.077, 0.168),
                    0x9CAEB3,
                    (-s * 0.121, 0, 0),
                )
            for j in range(48):
                m.box((-23.5 + j, s * 33.114, 5.187), (0.031, 0.153, 5.477), 0xA4AEB3)
            for x in (-15.814, 16.477):
                m.box((x, s * 33.21, 1.551), (2.47, 0.431, 3.239), trim)
                m.box((x, s * 33.482, 2.06), (1.719, 0.267, 0.681), glass)
                m.box((x, s * 33.432, 3.324), (3.266, 1.36, 0.259), steel)
                m.box((x, s * 33.626, 3.164), (1.113, 0.31, 0.141), bulb)
            m.box((-24.1, s * 32.12, 2.546), (1.74, 2.231, 5.11), trim)
            for j in range(6):
                m.box(
                    (-25.041, s * 32.172, 0.457 + 0.746 * j),
                    (0.196, 2.197, 0.316),
                    0xFFC235,
                    (0.241 * s, 0, 0),
                )
    for j in range(9):
        y = -31.241 + j * 7.81
        m.box((-24.521, y, 5.485), (0.296, 0.329, 11.01), 0x2A414E)
        if lod:
            continue
        if j < 8:
            m.box((-24.491, y + 3.915, 1.431), (0.079, 7.611, 2.819), trim)
            for k in range(1, 5):
                m.box((-24.517, y + k * 1.557, 7.111), (0.136, 0.117, 1.996), 0xA0B2B3)
            for z in [3.297, 4.173, 5.093, 6.044, 7.122, 7.971, 8.85, 9.745]:
                m.box((-24.522, y + 3.898, z), (0.124, 7.512, 0.062), 0x96A6A7)
            m.box((-24.754, y + 3.884, 11.246), (0.74, 2.789, 0.293), ink)
            m.box((-25.097, y + 3.884, 11.176), (0.236, 2.628, 0.184), bulb)
    if not lod:
        m.box((-24.799, 0, 11.934), (0.841, 62.671, 0.311), steel)
        for s in (-1, 1):
            m.box((-25.287, s * 32.28, 0.852), (0.338, 1.272, 1.998), black)
            m.rod((-25.681, s * 29.986, 0), (-25.681, s * 29.986, 1.693), 0.189, 0xF2BC2E)
            m.rod((-25.681, s * 29.986, 1.01), (-25.681, s * 29.986, 1.271), 0.198, ink)
        for i in range(13):
            j = i - 6
            m.box((-24.491, j * 1.637, 14.217), (0.263, 0.228, 1.688), steel)
            m.box((-24.33, j * 1.637, 14.227), (0.251, 1.717, 1.573), glass)


def control(m, lod, index):
    # Sloped glazing, a perimeter gallery and two communications masts.
    blue = (0x326EB3, PAINT)
    m.box((9, 0, 4.677), (35.5, 69.34, 9.318), 0xF3EDD7)
    m.box((9, 0, 7.367), (36.284, 70.18, 2.528), blue)
    m.box((9, 0, 9.464), (37, 71, 0.914), 0xEBE8DE)
    m.box((0, 0, 21.64), (12.48, 12.48, 27.56), 0xF7EEDC, cut=0.91)
    m.box((0, 0, 34.162), (25.311, 24.181, 1.187), blue, cut=3.78)
    m.box((0, 0, 35.344), (19.457, 19.624, 1.777), ink, cut=3.14)

    def frame(w, z):
        mid = w * 0.68
        return [
            (-w, -mid, z),
            (-mid, -w, z),
            (mid, -w, z),
            (w, -mid, z),
            (w, mid, z),
            (mid, w, z),
            (-mid, w, z),
            (-w, mid, z),
        ]

    m.skin([frame(9.666, 36.132), frame(11.343, 41.71)], glass)
    m.box((0, 0, 42.189), (24.739, 24.81, 1.193), 0xE4EBE2, cut=3.779)
    m.box((0, 0, 42.853), (22.443, 22.443, 0.517), blue, cut=3.417)
    m.rod((0, 0, 43.016), (0, 0, 55.375), 0.378, 0xD3DADB, 0.173, n=8)
    m.ball((5.821, 4.871, 45.413), (2.571, 2.571, 2.568), frost, 16 if not lod else 9, 7 if not lod else 4)
    if lod == 2:
        return
    m.box((0, 0, 32.167), (17.313, 17.313, 3.376), 0xD2D8D1, cut=2.161)
    m.box((0, 0, 31.042), (17.931, 17.931, 0.497), ink, cut=2.16)
    m.box((0, 0, 43.582), (9.919, 9.938, 1.568), 0xBBC5C6)
    for i in range(4):
        wall = Facade(m, i, 6.246)
        for j in range(5):
            z = 11.297 + j * 4.108
            wall.box(0, 0.039, z, 8.976, 0.149, 2.199, glass)
            wall.box(0, 0.452, z + 1.191, 9.36, 0.891, 0.192, blue)
            if lod:
                continue
            for k in range(5):
                wall.box(k * 1.77 - 3.54, 0.169, z, 0.141, 0.231, 2.217, frost)
        wall.box(-4.92, 0.073, 20.536, 0.67, 0.316, 21.21, blue)
    for s in (-1, 1):
        m.box((s * 17.82 + 9, 0, 3.764), (0.313, 63.231, 3.659), glass)
        m.box((9, s * 34.77, 3.764), (31.69, 0.359, 3.66), glass)
        m.box((s * 17.92 + 9, 0, 6.077), (1.377, 69.81, 0.351), 0xE2E4DD)
        m.box((9, s * 34.722, 6.077), (35.65, 1.677, 0.351), 0xE2E4DD)
        for i in range(18):
            y = (i - 8.5) * 3.681
            m.box((s * 17.947 + 9, y, 3.794), (0.481, 0.238, 5.576), 0xE4E3DF)
        for i in range(9):
            m.box((9 + (i - 4) * 3.99, s * 34.74, 3.794), (0.24, 0.47, 5.576), 0xE4E3DF)
    for r, z in [(12.056, 35.933), (11.09, 41.181), (9.799, 36.61)]:
        m.rail(frame(r, z), 0.083, iron, 5, True)
    base = frame(9.696, 35.991)
    top = frame(11.407, 41.852)
    ring = frame(12.064, 34.663)
    for i in range(8):

        def at(points, k):
            return tuple((1 - k) * u + k * v for u, v in zip(points[i], points[(i + 1) % 8]))

        for j in range(1 if i % 2 == 0 else 5):
            k = j / (1 if i % 2 == 0 else 5)
            m.beam(at(base, k), at(top, k), 0.174, 0.207, ink)
            x, y, z = at(ring, k)
            m.rod((x, y, z), (x, y, z + 1.262), 0.059, iron, n=5)
    if lod:
        return
    for i in range(6):
        x = 15.161
        y = -24.771 + i * 9.833
        m.box((x, y, 10.447), (5.117, 3.88, 1.151), 0x8C979B)
        for dx in [-1, 1]:
            m.rod((x + dx, y, 10.99), (x + dx, y, 11.132), 0.827, ink, n=12)
            m.rod((x + dx, y, 11.13), (x + dx, y, 11.2), 0.139, steel, n=8)
    for y in (-7.36, 7.36):
        m.rod((-3.477, y, 42.903), (-3.477, y, 51.477), 0.131, steel, n=6)
        for k in range(3):
            m.rod((-4.33, y, 49.34 + k * 0.781), (-2.611, y, 49.34 + k * 0.781), 0.069, ink, n=5)
    for s in (-1, 1):
        m.rod((s * 5.45, 0, 43.561), (0, 0, 52.4), 0.049, steel, n=5)
        m.rod((0, s * 5.45, 43.561), (0, 0, 52.4), 0.049, steel, n=5)
        m.box((-10.68, s * 22.63, 1.941), (3.96, 6.04, 3.893), blue)
        m.box((-12.711, s * 22.63, 2.0), (0.27, 5.88, 3.86), glass)
        m.box((-11.297, s * 22.63, 4.25), (6.78, 8.31, 0.53), frost)
        for j in (-1, 1):
            m.rod(
                (-13.71, s * 22.63 + j * 3.761, 0.01), (-13.71, s * 22.63 + j * 3.761, 4.162), 0.144, steel
            )
    m.rod((0, 0, 55.36), (0, 0, 56.349), 0.273, tail)
