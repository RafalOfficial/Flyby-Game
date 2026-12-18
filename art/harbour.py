"""Waterline models for the regatta and the Solara harbours."""

from math import cos, pi, sin, tau

from coastlib import (
    PAINT,
    SAIL,
    TIMBER,
    brass,
    bright,
    cherry,
    chrome,
    cream,
    frost,
    glass,
    ink,
    porcelain,
    sample,
    shade,
    steel,
    tail,
    teak,
)

blue = 0x184567
livery = (0x2297BB, PAINT)
cloth = (0xED7028, SAIL)
linen = (0xFFF3D9, 13)
board = (0xC78D54, TIMBER)


def hull(m, lod, line, offset=0, width=1, coat=porcelain):
    # Each station carries the beam, sheer and keel depth. Three lower
    # chines form a continuous bow, with a second skin on the deck edge.
    lines = []
    for y, half, z, keel in line:
        w = half * width
        if lod == 2:
            cross = [(0.128, keel), (0.868, 0.096), (1, z - 0.14), (0.944, z)]
        else:
            cross = [
                (0.103, keel),
                (0.571, keel * 0.755),
                (0.81, -0.068),
                (0.85, 0.063),
                (0.865, 0.158),
                (0.934, z * 0.472),
                (0.996, z - 0.265),
                (1, z - 0.136),
                (0.988, z - 0.093),
                (0.985, z - 0.024),
                (0.951, z),
            ]
        lines.append(
            [(offset + s * u * w, y, v) for s in (-1, 1) for u, v in (cross if s < 0 else reversed(cross))]
        )

    def paint(j, i):
        if i == len(lines[0]) - 1:
            return 0x344653
        k = min(i, len(lines[0]) - 2 - i)
        if lod == 2:
            return livery if k == 1 else porcelain
        return [0x454345, 0x56352E, ink, cream, livery, coat, ink, porcelain, teak, porcelain, board][k]

    m.skin(lines, paint, smooth=True)
    if lod == 2:
        return
    top = [[(offset + u * half * width * 0.947, y, z + 0.016) for u in (-1, 1)] for y, half, z, k in line]
    m.skin(top, board, False, False)
    for s in [-1, 1]:
        pts = [(offset + s * half * width * 0.962, y, z + 0.071) for y, half, z, k in line]
        m.rail(pts, 0.053, porcelain, 6)
        if lod == 1:
            continue
        # Stainless guard wire, deck boards and fairleads.
        for dz in [0.357, 0.678]:
            m.rail([(x, y, z + dz) for x, y, z in pts], 0.022, chrome, 5)
        for i, (x, y, z) in enumerate(pts):
            m.rod((x, y, z), (x, y, z + 0.682), 0.036, chrome, n=7)
            if i % 3 == 0:
                m.box((x - 0.093 * s, y, z + 0.036), (0.12, 0.34, 0.12), chrome, cut=0.05)
        for j in range(1, 9):
            m.rail(
                [(offset + s * half * width * (0.107 * j), y, z + 0.021) for y, half, z, _ in line],
                0.011,
                0x805133,
                4,
            )
        for y in [-4.3, -2.671, -0.82, 0.91, 2.1, 3.54]:
            w, z, _ = sample(line, y)
            if width < 0.65:
                continue
            u = w * width
            x = offset + s * u * 0.987
            a = sample(line, y - 0.333)[0]
            b = sample(line, y + 0.333)[0]
            m.beam(
                (offset + s * a * 1.004, y - 0.303, z - 0.417),
                (offset + s * b * 1.004, y + 0.303, z - 0.417),
                0.112,
                0.216,
                glass,
            )
            m.beam(
                (offset + s * a * 1.004, y - 0.303, z - 0.299),
                (offset + s * b * 1.004, y + 0.303, z - 0.299),
                0.061,
                0.042,
                chrome,
            )
            if -3.2 < y < 2.8:
                m.rod((x + s * 0.161, y, z - 0.41), (x + s * 0.134, y, z + 0.265), 0.115, porcelain, n=9)
                m.rod((x + s * 0.134, y, z + 0.265), (x, y, z + 0.682), 0.021, ink, n=4)
                m.rod((x + s * 0.133, y, z + 0.112), (x + s * 0.136, y, z + 0.164), 0.117, blue, n=9)


def cabin(m, lod, x, y, z, length, w, height, roof=porcelain):
    profile = [(0, 1), (0.29, 0.991), (0.328, 0.994), (0.843, 0.874), (0.911, 0.886), (1.0, 0.839)]
    rows = []
    for h, k in profile:
        u = w * k
        aft = y - length * 0.5 + 0.131 * h
        fore = y + length * (0.5 - h * 0.126)
        d = 0.297 * w
        rows.append(
            [
                (x + a, y1, z + h * height)
                for a, y1 in [
                    (-u + d, aft),
                    (u - d, aft),
                    (u, aft + d),
                    (u, fore - d),
                    (u - d, fore),
                    (-u + d, fore),
                    (-u, fore - d),
                    (-u, aft + d),
                ]
            ]
        )
    m.skin(rows, lambda j, i: glass if j == 2 else ink if j == 1 else roof)
    if lod == 2:
        return
    for s in [-1, 1]:
        for j in [-0.363, -0.111, 0.131, 0.312]:
            m.beam(
                (x + s * w, y + j * length, z + height * 0.296),
                (x + s * w * 0.876, y + length * j - 0.124, z + height * 0.876),
                0.081,
                0.095,
                roof,
            )
        m.rod(
            (x + s * 0.729 * w, y - length * 0.438, z + height + 0.037),
            (x + s * 0.729 * w, y + length * 0.281, z + height + 0.037),
            0.042,
            chrome,
            n=7,
        )
    for j in range(2 if lod == 1 else 3):
        m.box(
            (x, y + length * (j - 1) * 0.243, z + height + 0.028),
            (w * 0.851, 0.542, 0.077),
            blue,
            cut=0.071,
        )
        m.box(
            (x, y + length * (j - 1) * 0.243, z + height + 0.054), (w * 0.78, 0.47, 0.06), glass, cut=0.047
        )


def sail(m, lod, forward, offset, height, racing):
    # Shape the cloth on both the luff and the foot. The jib carries a
    # different camber, tack and edge twist from the mainsail.
    direction = 1 if forward else -1

    def point(f, t):
        head = 5.551 * (1 - t) if forward else -0.091 * t
        foot = -0.41 * t if forward else -6.052 * (1 - t) ** 0.91
        y = head + (foot - head) * f + offset
        z = (2.541 if forward else 3.99) + t * (height - (4.91 if forward else 4.38))
        if forward:
            z += 0.661 * f * (1 - t)
        else:
            z += 0.319 * f * (1 - t)
        x = direction * (
            0.136
            + 0.871 * (1 - 0.83 * t) * sin(pi * f) ** 0.827
            + 0.717 * f * (1 - t)
            + 0.167 * sin(pi * t)
        )
        return x, y, z

    a, b = [(12, 21), (5, 9), (3, 5)][lod]
    lines = [[point(i / a, 0.992 * j / b) for i in range(a + 1)] for j in range(b + 1)]

    def fabric(j, i):
        f = (i + 0.5) / a
        t = (j + 0.5) / b
        if forward:
            if t < 0.131 or 0.312 < t < 0.384 or t > 0.933:
                return linen
            if (racing and 0.178 < t < 0.29) or t < 0.185:
                return ink
            return cloth
        if t < 0.187 or 0.235 < t < 0.289 or t > 0.871:
            return cloth
        if 0.217 < t < 0.233 or t < 0.049 or 0.752 < t < 0.79:
            return blue
        if racing and t < 0.744 and f > 0.61 - t * 0.42:
            return ink
        return frost

    m.skin(lines, fabric, closed=False, caps=False)
    if lod < 2:
        for i in [0, a]:
            m.rail([row[i] for row in lines], 0.035, ink, 5)
        m.rail(lines[0], 0.052, ink if forward else cream, 6)
        if not forward:
            m.rod((0, offset, 3.86), (-0.391, offset - 6.38, 4.173), 0.105, steel, n=8)
        if lod == 0:
            for row in lines[1:-1:3]:
                m.rail(row, 0.021, shade(linen, 0.86), 5)
            if not forward:
                for s in [-1, 1]:
                    # Two diagonal sailmaker's marks on the same curved surface.
                    for k in [0, 1]:
                        line = []
                        for j in range(8):
                            f = 0.203 + j * 0.036
                            t = 0.628 - 0.146 * f - 0.038 * k
                            line.append(
                                [(x + 0.014 * s, y, z) for x, y, z in [point(f, t), point(f, t + 0.023)]]
                            )
                        m.skin(line, blue if k else cloth, closed=False, caps=False)


def fittings(m, lod, z, width):
    if lod == 2:
        return
    for side in (-1, 1):
        m.box((side * width * 0.601, -4.36, z + 0.31), (0.49, 1.461, 0.585), porcelain, cut=0.145)
        m.box((side * width * 0.601, -4.36, z + 0.625), (0.483, 1.52, 0.092), cream, cut=0.12)
        m.box((side * width * 0.901, -4.97, z + 0.58), (0.144, 0.326, 0.22), tail if side < 0 else 0x12C795)
        for y in [-3.34, -1.69]:
            m.rod(
                (side * width * 0.829, y, z + 0.02), (side * width * 0.829, y, z + 0.412), 0.122, ink, n=9
            )
            m.rod(
                (side * width * 0.829, y, z + 0.411),
                (side * width * 0.829, y, z + 0.465),
                0.157,
                chrome,
                n=9,
            )
    m.box((0, -5.51, z + 0.417), (0.472, 0.298, 0.813), porcelain, cut=0.099)
    m.circle((0, -5.694, z + 0.891), (0, 1, 0.218), 0.458, 0.038, steel, n=16, sides=5)
    if lod == 0:
        for j in range(6):
            a = tau * j / 6
            m.rod(
                (0, -5.694, z + 0.891),
                (0.454 * cos(a), -5.694 - 0.096 * sin(a), z + 0.891 + 0.454 * sin(a)),
                0.021,
                chrome,
                n=6,
            )
        m.circle((0.825, -6.317, z + 0.653), (0, 1, 0), 0.296, 0.087, 0xFF682B, n=20, sides=7)
        for i in [0, 1]:
            m.rod(
                (0.825 + (0.393 if i else -0.393), -6.327, z - 0.279),
                (0.825 + (0.393 if i else -0.393), -6.327, z + 1.092),
                0.033,
                chrome,
                n=8,
            )
        m.rail(
            [
                (-1.06, -6.34, z + 0.23),
                (-1.06, -6.34, 0.16),
                (-0.43, -6.34, 0.16),
                (-0.43, -6.34, z + 0.23),
            ],
            0.029,
            chrome,
            6,
        )
        for j in range(4):
            m.rod((-1.06, -6.34, 0.34 * j + 0.44), (-0.43, -6.34, 0.34 * j + 0.44), 0.033, chrome, n=6)
    m.rod((0, -6.096, z + 0.02), (0, -6.615, z + 1.92), 0.037, teak, n=6)
    m.face(
        [
            (0, -6.592, z + 1.921),
            (0.427, -7.366, z + 1.785),
            (0.427, -7.292, z + 1.357),
            (0, -6.431, z + 1.389),
        ],
        cloth,
    )


def boat(m, lod, index):
    yacht = index == 2
    cat = index == 1
    y0 = 1.644
    if yacht:
        line = [
            (-7.36, 1.607, 1.601, -0.641),
            (-7, 2.163, 1.729, -0.777),
            (-5, 2.383, 1.866, -0.947),
            (-2, 2.57, 1.943, -1.07),
            (1, 2.559, 2.086, -1.023),
            (3.16, 2.426, 2.204, -0.708),
            (5.47, 1.774, 2.303, -0.359),
            (7.147, 0.871, 2.426, -0.279),
            (8.33, 0.038, 2.564, -0.133),
        ]
        hull(m, lod, line, coat=livery)
        cabin(m, lod, 0, -0.418, 1.88, 8.225, 2.202, 1.887)
        cabin(m, lod, 0, -0.839, 3.688, 4.66, 1.683, 1.36)
        m.box((0, -1.416, 3.752), (4.66, 8.65, 0.192), porcelain, cut=0.451)
        m.box((0, -1.21, 5.08), (3.871, 6.382, 0.149), porcelain, cut=0.44)
        m.box((0, -7.54, 0.81), (4.124, 1.96, 0.237), teak, cut=0.214)
        for s in [-1, 1]:
            m.beam((s * 1.78, -4.46, 3.68), (s * 1.571, -3.102, 5.1), 0.213, 0.311, porcelain)
            m.box((s * 1.178, -5.83, 2.177), (0.85, 1.712, 0.868), cream, cut=0.118)
            m.box((s * 0.621, 4.514, 2.317), (1.095, 2.052, 0.215), cream, cut=0.18)
            if lod == 0:
                for y in [-0.65, -2.02]:
                    m.rod((s * 1.362, y, 5.134), (s * 1.362, y, 6.114), 0.033, chrome)
                m.rod((s * 1.362, -2.02, 6.114), (s * 1.362, -0.65, 6.114), 0.035, steel)
                for j in range(5):
                    m.box((s * 1.336, -6.976 - 0.212 * j, 1.666 - 0.155 * j), (0.861, 0.268, 0.127), teak)
                for i in range(7):
                    m.box((s * 2.236, -2.981 + i * 0.651, 3.882), (0.104, 0.483, 0.077), steel)
        m.rod((0, -1.6, 5), (0, -2.21, 7.035), 0.189, steel, 0.047)
        m.rod((-1, -2, 6.47), (1, -2, 6.47), 0.069, ink)
        m.rod((0, -2.012, 6.51), (0, -2.012, 6.772), 0.366, porcelain, n=14)
        m.ball((0, -2.2, 7.09), (0.092, 0.092, 0.146), bright)
        return
    line = [
        (-6.47, 1.382, y0 - 0.15, -0.41),
        (-6.1, 1.732, y0, -0.54),
        (-4.3, 1.971, y0, -0.809),
        (-2.234, 2.131, y0 - 0.027, -0.96),
        (0, 2.184, y0, -1.031),
        (2.473, 1.94, y0 + 0.11, -0.732),
        (4.33, 1.404, y0 + 0.217, -0.526),
        (5.93, 0.732, y0 + 0.309, -0.286),
        (7.112, 0.041, y0 + 0.433, -0.102),
    ]
    if cat:
        for s in [-1, 1]:
            hull(m, lod, line, s * 2.553, 0.432, livery)
        for y in [-5.617, 0, 5.71]:
            m.box((0, y, 1.34), (5.431, 0.263, 0.421), porcelain)
        m.box((0, -1.517, 1.366), (5.287, 9.24, 0.46), teak, cut=0.49)
        cabin(m, lod, 0, -1.069, 1.554, 5.138, 2.128, 1.65)
        m.box((0, -1.191, 3.185), (4.553, 5.302, 0.162), blue, cut=0.47)
        if lod == 0:
            for i in range(23):
                m.rod((-2.5, 2.932 + i * 0.124, 1.582), (2.5, 2.932 + i * 0.124, 1.582), 0.021, cream, n=4)
    else:
        hull(m, lod, line)
        cabin(m, lod, 0, -0.769, 1.64, 4.832, 1.468, 1.219)
    fittings(m, lod, y0, 2.57 if cat else 1.751)
    mast = 21.31 if not cat else 19.58
    m.rod((0, 0, 1.398), (0, 0, mast), 0.146, porcelain, 0.091, n=10)
    m.rod((0, 0, mast), (0, 0, mast + 0.447), 0.033, brass, n=6)
    for sign in [False, True]:
        sail(m, lod, sign, 0, mast, cat)
    if lod < 2:
        for y in [6.82, -6.1]:
            m.rod((0, y, 1.86), (0, 0, mast), 0.026, steel, n=5)
        for h in [7.6, 12.57, 16.91]:
            w = 1.661 - 0.057 * (h - 7.6)
            m.rod((-w, 0, h), (w, 0, h), 0.063, steel, n=6)
            for s in [-1, 1]:
                m.rod((s * w, 0, h), (0, 0, mast), 0.019, chrome, n=5)
                m.rod((s * w, 0, h), (s * (2.831 if cat else 1.841), -0.525, y0 + 0.24), 0.029, steel, n=5)
        m.face([(0, 0, mast + 0.32), (1.471, -0.432, mast + 0.251), (0, 0, mast - 0.279)], cherry)
