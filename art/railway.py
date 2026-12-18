"""Electric coastal express train, catenary and an elliptical masonry viaduct."""

from math import cos, pi, sin, sqrt

from coastlib import (
    BALLAST,
    PAINT,
    PANE,
    STONE,
    black,
    bright,
    cream,
    glass,
    ink,
    rubber,
    shade,
    steel,
    tail,
    teak,
)

coach = 0xEEEAE0
cast = 0x2A3641
trim = 0x829094
navy = (0x204255, PANE)
signal = (0xE94226, PAINT)


def train(m, lod, index):
    cab = index != 0
    # Nose stations, roof camber, tumblehome and a recessed lower skirt.
    profiles = [(-9.823, 1.909, 4.35), (-9.648, 1.961, 4.414)]
    if not cab:
        profiles += [(9.648, 1.961, 4.414), (9.823, 1.909, 4.35)]
    else:
        profiles += [
            (2.121, 1.961, 4.414),
            (3.74, 1.946, 4.306),
            (4.738, 1.92, 4.061),
            (5.854, 1.873, 3.567),
            (7.327, 1.756, 2.573),
            (8.641, 1.55, 2.016),
            (9.415, 1.229, 1.749),
            (9.846, 0.734, 1.486),
            (9.947, 0.324, 1.33),
        ]
    lines = []
    for y, r, h in profiles:
        half = [
            (0.709, 0.681),
            (0.914, 0.934),
            (0.977, 1.164),
            (1.0, 1.379),
            (1.0, 1.837),
            (0.995, 2.013),
            (0.986, 3.448),
            (0.972, 3.861),
            (0.903, 4.18),
            (0.735, 4.362),
            (0.464, 4.411),
        ]
        ring = [
            (s * x * r, y, 0.586 + (z - 0.586) * (h - 0.586) / 3.828)
            for s in (1, -1)
            for x, z in (half if s == 1 else reversed(half))
        ]
        lines.append(ring)

    def paint(j, i):
        k = min(i, 20 - i)
        if k < 1:
            return cast
        if k in (1, 2):
            return signal
        if k == 5 and cab and 3 <= j <= 5:
            return glass
        if k == 5 and j < 3:
            return ink
        if k >= 8:
            return 0x88959C
        return coach if not cab or j < 3 else signal

    m.skin(lines, paint, smooth=True)
    m.box((0, -9.957, 2.475), (2.685, 0.631, 3.116), rubber)
    m.box((0, 0, 0.72), (3.261, 18.066, 0.79), 0x293440)
    for side in (-1, 1):
        m.box((side * 1.961, -2.548 if cab else 0, 1.556), (0.048, 13.775 if cab else 19.091, 0.284), signal)
    if cab:
        m.skin(
            [
                [(x, y, z + 0.048 - 0.134 * (abs(x) / w) ** 2) for x in [-w, -0.5 * w, 0, 0.5 * w, w]]
                for y, z, w in [
                    (4.118, 4.242, 1.51),
                    (4.755, 4.061, 1.542),
                    (5.844, 3.564, 1.542),
                    (6.893, 2.913, 1.381),
                    (7.211, 2.676, 1.237),
                ]
            ],
            glass,
            False,
            False,
            True,
        )
        for s in (-1, 1):
            m.rod((s * 0.867, 8.802, 1.887), (s * 0.866, 9.108, 1.861), 0.247, ink, n=10)
            m.rod(
                (s * 0.867, 9.141, 1.859),
                (s * 0.867, 9.185, 1.851),
                0.172,
                bright if index == 1 else tail,
                n=9,
            )
    else:
        m.box((0, 9.957, 2.475), (2.685, 0.631, 3.116), rubber)
    if lod == 2:
        return
    m.box((0, -3.72 if cab else 0, 4.445), (2.283, 7.144, 0.298), trim, cut=0.147)
    for side in (-1, 1):
        for j in range(5 if cab else 7):
            y = (j - 3) * 2.12
            m.box((1.955 * side, y, 2.743), (0.087, 1.963, 1.198), navy, cut=0.041)
        for ys in [-8.597] if cab else [-8.597, 8.597]:
            m.box((1.943 * side, ys, 2.249), (0.131, 1.598, 2.946), signal, cut=0.04)
            m.box((1.994 * side, ys, 2.783), (0.086, 1.1, 1.114), glass)
            if not lod:
                m.box((2.043 * side, ys, 2.27), (0.04, 0.04, 2.966), ink)
                m.box((2.044 * side, ys - 0.672, 2.163), (0.074, 0.141, 0.161), bright)
                for k in range(2):
                    m.box((1.931 * side, ys, 0.641 - 0.21 * k), (0.283, 1.66, 0.127), steel)
    for y in (-6.931, 6.127 if cab else 6.931):
        m.box((0, y, 0.617), (2.928, 4.739, 0.729), ink)
        for t in (y - 1.339, y + 1.339):
            for side in (-1, 1):
                m.rod((0.837 * side, t, 0.506), (1.138 * side, t, 0.506), 0.511, cast, n=12)
                if not lod:
                    m.rod((1.137 * side, t, 0.506), (1.166 * side, t, 0.506), 0.367, steel, n=12)
                    m.box((1.459 * side, t, 0.647), (0.484, 0.46, 0.441), trim)
                    for d in (-1, 1):
                        m.rod(
                            (1.3 * side, t + d * 0.422, 0.32),
                            (1.3 * side, t + d * 0.422, 0.81),
                            0.077,
                            steel,
                        )
    if lod:
        return
    if cab:
        m.rail(
            [
                (0, y, z + 0.083)
                for y, z in [(4.106, 4.241), (4.74, 4.061), (5.846, 3.564), (6.891, 2.913), (7.211, 2.676)]
            ],
            0.048,
            ink,
        )
        for s in (-1, 1):
            m.rod((s * 0.29, 8.751, 1.97), (s * 1.216, 8.425, 1.974), 0.077, bright if index == 1 else tail)
            m.rod((1.91 * s, 4.613, 3.399), (2.124 * s, 4.931, 3.354), 0.059, cast)
            m.box((2.111 * s, 5.041, 3.28), (0.141, 0.309, 0.189), signal)
        m.box((0, 9.967, 1.04), (0.913, 0.247, 0.363), ink, cut=0.122)
        m.box((0, 10.122, 1.049), (0.534, 0.284, 0.221), steel)
    for i in range(11):
        y = (-7 if cab else -3.1) + i * 0.594
        m.box((0, y, 4.617), (1.966, 0.09, 0.118), cast)
    for side in (-1, 1):
        for i in range(5 if cab else 7):
            y = (i - 3) * 2.12
            m.box((2.004 * side, y, 2.913), (0.029, 1.96, 0.053), trim)
            m.box((1.971 * side, y + 0.983, 2.772), (0.051, 0.059, 1.429), coach)
        m.box((side * 1.911, -2.72 if cab else 0, 3.812), (0.094, 13.713 if cab else 19.176, 0.108), signal)
    if not cab:
        for x in (-0.717, 0.717):
            m.rod((x, 4.31, 4.398), (x, 4.31, 5.098), 0.091, oxide, n=6)
            m.beam((x, 4.31, 5.012), (x, 6.114, 5.966), 0.091, 0.106, iron)
            m.beam((x, 6.114, 5.966), (x, 4.318, 7.254), 0.071, 0.068, iron)
        m.rod((-1.352, 4.318, 7.254), (1.352, 4.318, 7.254), 0.072, cast)


iron = 0x475159
oxide = 0x8C4D2C


def arcade(m, lod, index):
    # One 85 m bay with a continuous elliptical intrados. Granite arch stones
    # alternate with a projecting limestone keystone on both elevations.
    tile = (0xD7B492, STONE)
    pale = (0xECD2AE, STONE)
    depth = 6.869
    count = [42, 30, 18][lod]

    def arc(t, rise):
        return (-35.21 * cos(t), -30.31 + 25.279 * sin(t) + rise)

    rows = []
    for j in range(count + 1):
        t = pi * j / count
        x, z = arc(t, 0)
        rows.append([(x, -depth, z), (x, depth, z), (x, depth, -1.057), (x, -depth, -1.057)])
    m.skin(rows, tile)
    m.box((0, 0, 0.117), (85.0, 14.887, 4.422), tile)
    m.box((0, 0, 2.733), (85.0, 15.393, 1.293), pale)
    m.box((0, 0, 3.719), (85.0, 15.853, 1.373), (0x766E61, BALLAST))
    if lod == 2:
        return
    for side in (-1, 1):
        m.box((0, side * 7.346, 1.128), (84.992, 0.619, 0.605), shade(pale, 0.78))
        m.box((0, side * 7.226, -2.116), (84.998, 0.874, 0.623), pale)
        for j in range(31):
            a = pi * (j + 0.026) / 31
            b = pi * (j + 0.979) / 31
            rows = []
            for t in (a, b):
                inner = arc(t, -0.173)
                depth = 7.186 if j % 2 else 7.24
                w = 4.009 if j == 15 else 2.323
                x = -cos(t) * (35.21 + w)
                z = -30.31 + (25.279 + w) * sin(t)
                rows.append(
                    [(inner[0], y * side, inner[1]) for y in (6.343, depth)]
                    + [(x, y * side, z) for y in (depth, 6.343)]
                )
            m.skin(rows, pale if j == 15 else shade(pale, 0.901 if j % 2 else 0.81))
        if not lod:
            for j in range(24):
                x = -42.5 + (j + 0.5) * 85 / 24
                m.box((x, side * 7.631, 1.72), (0.596, 0.573, 1.834), shade(pale, 0.862))
            for j in range(5):
                x = (j - 2) * 14.31
                z = -30.31 + 25.279 * sqrt(max(0, 1 - (x / 35.21) ** 2))
                m.rod((x, side * 6.676, z + 2.787), (x, side * 7.283, z + 2.787), 0.481, cast, n=9)
                m.rod((x, side * 7.284, z + 2.787), (x, side * 7.313, z + 2.787), 0.326, black, n=9)
    # Twin lines with timber sleepers, electrical supports and an insulator stack.
    for sign in (-1, 1):
        m.box((0, sign * 6.37, 4.479), (85.0, 0.51, 0.167), pale)
        m.box((0, sign * 5.96, 4.49), (85.0, 0.27, 0.185), 0x303743)
        # A shiny running face, darker rail web and foot plates under the clips.
        for side in (-1, 1):
            y = sign * 3.53 + side * 1.01
            m.box((0, y, 4.572), (85.0, 0.268, 0.051), 0x835337)
            m.box((0, y, 4.677), (85.0, 0.102, 0.178), 0x675042)
            m.box((0, y, 4.783), (85.0, 0.173, 0.097), steel)
        if not lod:
            for j in range(68):
                x = -42.5 + (j + 0.5) * 1.25
                m.box(
                    (x, sign * 3.53, 4.476),
                    (0.296, 3.593, 0.144),
                    shade(teak, 0.61 + ((j * 23) % 17) * 0.018),
                )
                for side in (-1, 1):
                    m.box((x, sign * 3.53 + side * 1.01, 4.594), (0.223, 0.51, 0.098), iron)
        m.box((0, sign * 6.889, 8.448), (0.248, 0.282, 8.244), iron)
        m.box((0, sign * 4.86, 12.338), (0.223, 4.281, 0.209), cast)
        m.beam((0, sign * 6.884, 10.067), (0, sign * 3.927, 12.337), 0.142, 0.141, iron)
        m.rod((0, sign * 3.53, 11.551), (0, sign * 3.53, 12.258), 0.094, oxide)
        m.rod((-42.5, sign * 3.53, 11.936), (42.5, sign * 3.53, 11.936), 0.036, cast, n=4)
        if lod:
            continue
        for i in range(6):
            z = 11.649 + i * 0.095
            m.rod((0, sign * 3.526, z), (0, sign * 3.526, z + 0.044), 0.184, oxide, n=6)
        for i in range(10):
            x = -42.5 + i * 8.5
            m.rod((x, sign * 3.537, 11.91), (x, sign * 3.537, 12.69), 0.022, cast, n=4)
        m.rod((-42.5, sign * 3.529, 12.67), (42.5, sign * 3.529, 12.67), 0.038, iron, n=4)


def pier(m, lod, index):
    m.skin(
        [
            [(s * w, t * d, z) for s, t in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
            for w, d, z in [(10.19, 9.21, -105), (7.57, 6.999, -24), (7.54, 6.999, -1)]
        ],
        (0xC9A789, STONE),
    )
    for z in (-26, -32, -53, -76):
        w = 15.936 + 0.057 * max(0, -z - 26)
        m.box((0, 0, z), (w + 1.123, w, 0.967 if z < -32 else 1.68), (0xE3C7A2, STONE))
    if lod == 2:
        return
    for s in (-1, 1):
        for x in (-5.451, 5.451):
            m.box((x, s * 6.976, -14.169), (1.691, 0.892, 22.019), (0xDBC0AA, STONE))
        m.box((0, s * 7.343, -13.534), (5.191, 0.979, 8.648), (0xA95831, STONE))
        m.box((0, s * 7.851, -13.554), (4.238, 0.057, 7.829), (0xC18A6B, STONE))
        m.box((0, s * 7.577, -18.111), (6.307, 1.781, 0.631), cream)
        m.box((0, s * 7.577, -9.026), (6.296, 1.564, 0.735), cream)
