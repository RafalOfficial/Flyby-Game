"""Modular, riveted steel suspension bridge. One repeat per hanger pair."""

from math import pi

from coastlib import (
    COPING,
    IRON,
    STONE,
    TREAD,
    bulb,
    ink,
    porcelain,
    shade,
    steel,
    stone,
    tail,
)

red = (0xEA4B29, IRON)
dark = shade(red, 0.617)
beam = shade(red, 0.823)
edge = shade(red, 1.14)
ceramic = 0xF6EBD6
pitch = 367 / 24


def tower(m, lod, index):
    fine = lod == 0
    detailed = lod < 2
    # Tide-stained polygonal caisson, stepped plinth and concrete cap.
    for z, a, b, h, c in [
        (1.74, 36, 64, 7.23, (0x706957, STONE)),
        (6.99, 34, 61, 4.26, stone),
        (9.18, 34.8, 61.83, 0.77, 0xCAC0AD),
        (10.42, 30, 57, 1.88, stone),
        (12.27, 28, 54, 1.97, 0xD4CDBC),
    ]:
        m.box((0, 0, z), (a, b, h), c, cut=5.1)
    if detailed:
        m.box((0, 0, 0.49), (36.45, 64.4, 1.21), 0x3E4642, cut=5.1)
        for t in [-1, 1]:
            for y in range(-23, 24, 5):
                m.box((17.86 * t, y, 2.966), (0.772, 1.512, 6.771), 0x393E3D, cut=0.318)
                m.box((18.296 * t, y, 4.82), (0.246, 1.352, 0.492), 0xE5B842)
            if fine:
                for side in (-1, 1):
                    for y in range(-24, 24, 3):
                        m.rod((side * 16, y, 9.52), (side * 16, y, 10.8), 0.071, steel, n=5)
                    m.rod((side * 16, -24, 10.79), (side * 16, 24, 10.79), 0.08, steel, n=5)
    for s in (-1, 1):
        m.box((0, 17 * s, 29.88), (13.17, 11.86, 33.2), red, cut=0.784)
        m.box((0, 17 * s, 126), (10.96, 9.786, 151.6), red, cut=0.591)
        m.box((0, 17 * s, 48), (13.21, 10.86, 7.4), beam, cut=0.614)
        for z, w, d, h, c in [
            (14.2, 15, 13, 2.2, beam),
            (15.58, 14, 12, 0.54, edge),
            (47, 14.086, 11.62, 1.02, edge),
            (52, 12.62, 11.214, 1.28, dark),
            (200.17, 11.7, 10.6, 2.41, beam),
            (202.46, 12.88, 11.74, 2.41, red),
            (204.11, 14, 12.01, 1.21, edge),
            (206.18, 10.06, 9.42, 3.126, beam),
            (208.17, 7.9, 6.89, 1.24, red),
        ]:
            m.box((0, 17 * s, z), (w, d, h), c, cut=0.528 if detailed else 0)
        m.rod((0, 17 * s, 208.65), (0, 17 * s, 210.39), 1.38, ceramic, n=10)
        m.rod((0, 17 * s, 210.38), (0, 17 * s, 211.45), 0.91, tail, n=10)
        m.rod((0, 17 * s, 211.45), (0, 17 * s, 215.28), 0.095, ink, n=5)
        if not detailed:
            continue
        for sign in (-1, 1):
            # Cover plates wrap the box column. Recessed flanges repeat
            # around the tower to retain depth from either flight direction.
            m.box((sign * 5.511, 17 * s, 126), (0.143, 6.65, 144.1), dark)
            m.box((sign * 5.626, 17 * s, 126), (0.292, 4.617, 144.15), beam)
            m.box((sign * 5.783, 17 * s, 126), (0.301, 1.11, 144.11), red)
            m.box((0, 17 * s + sign * 4.93, 126.24), (8.06, 0.163, 144.28), dark)
            for x in [-3.88, 0, 3.88]:
                m.box((x, 17 * s + sign * 5.02, 126.23), (0.557, 0.421, 144.26), red)
            for t in [-1, 1]:
                m.box((sign * 5.59, s * 17 + t * 3.711, 127), (0.551, 0.89, 145), edge)
            for j in range(10):
                height = 58.33 + 15.48 * j
                m.box((sign * 5.818, 17 * s, height), (0.278, 8.936, 0.41), red)
                m.box((0, 17 * s + sign * 5.12, height), (9.7, 0.533, 0.411), beam)
                if fine:
                    for yy in (-3.81, -2.628, -0.55, 0.55, 2.628, 3.81):
                        m.rod(
                            (sign * 5.956, 17 * s + yy, height),
                            (sign * 6.068, 17 * s + yy, height),
                            0.109,
                            dark,
                            n=6,
                        )
                    for x in (-4.2, -2.31, -0.362, 0.362, 2.31, 4.2):
                        m.rod(
                            (x, 17 * s + sign * 5.31, height),
                            (x, 17 * s + sign * 5.49, height),
                            0.105,
                            dark,
                            n=5,
                        )
            if fine:
                for j in range(4):
                    m.box((sign * 6.61, 17 * s, 20 + j * 6.6), (0.181, 7.742, 0.617), edge)
    m.box((0, 0, 48), (15, 39, 4.476), dark, cut=0.778)
    for j in range(5):
        h = 69 + 31 * j
        for t in [-1, 1]:
            m.box((0, 0, h + t * 2.176), (10.32, 30, 0.698), red)
            m.box((3.864 * t, 0, h), (0.612, 27, 3.917), beam)
            if detailed:
                for y in range(-12, 13, 3):
                    m.box((4.245 * t, y, h), (0.747, 0.38, 4.16), red)
                    if fine:
                        for k in [-1, 1]:
                            m.rod(
                                (4.62 * t, y, h + 1.316 * k), (4.78 * t, y, h + 1.316 * k), 0.123, edge, n=6
                            )
                m.box((4.826 * t, 0, h + 0.89), (0.286, 24, 0.29), edge)
                # Gusset plates, catwalk grating and access rails.
                for side in (-1, 1):
                    m.mesh(
                        [
                            (4.424 * t, side * u, h + z)
                            for u, z in [(12, 5.6), (12, -5.6), (7.7, -2.268), (7.7, 2.268)]
                        ],
                        [(0, 1, 2, 3)],
                        red,
                    )
                    m.box((4.11 * t, side * 10.854, h + 3.478), (1.57, 1.66, 1.62), 0x632E22)
                    m.box((4.11 * t, side * 10.854, h + 4.374), (1.63, 1.78, 0.332), bulb)
            if fine:
                m.rod((4.643 * t, -12, h + 3.79), (4.643 * t, 12, h + 3.79), 0.071, dark, n=5)
                for y in range(-12, 13, 2):
                    m.rod((4.643 * t, y, h + 2.49), (4.643 * t, y, h + 3.79), 0.06, edge, n=5)
        if j == 4:
            continue
        for s in (-1, 1):
            a = (0, s * 13, h + 1.74)
            b = (0, -s * 13, h + 29.24)
            m.beam(a, b, 1.396, 1.623, red)
            if detailed:
                for t in [-1, 1]:
                    m.beam((t * 0.748, a[1], a[2]), (t * 0.748, b[1], b[2]), 0.216, 1.874, beam)
        m.box((0, 0, h + 15.5), (2.103, 4.125, 4.125), red, (pi / 4, 0, 0))
    if detailed:
        for t in [-1, 1]:
            m.beam((0, -15 * t, 16), (0, 15 * t, 46), 4, 3.66, red)
            m.box((4.82 * t, 0, 23), (2, 26, 2), red)
    else:
        m.box((0, 0, 28), (8, 31, 9), beam)


def segment(m, lod, index):
    # Local zero is the pavement elevation, spanning four traffic lanes.
    a = pitch / 2
    m.box((0, 0, -0.339), (pitch, 23.91, 0.678), (0x474D57, TREAD))
    m.box((0, 0, -0.759), (pitch, 24.11, 0.227), 0x202C38)
    m.box((0, 0, 0.149), (pitch, 1.08, 0.296), (0xC3BFB2, COPING), cut=0.083)
    m.box((0, 0, 0.426), (pitch, 0.52, 0.288), 0xA7AEB6)
    for s in (-1, 1):
        y = s * 11.74
        for z, w, h, c in [
            (-0.574, 0.711, 0.824, red),
            (-5.347, 0.683, 0.69, beam),
            (-5.78, 0.954, 0.18, dark),
            (0.133, 2.442, 0.265, 0xB7B09D),
        ]:
            m.box((0, y, z), (pitch, w, h), c)
        if lod == 2:
            m.box((0, s * 12.44, 1.418), (pitch, 0.258, 0.28), red)
            m.beam((-a, y, -1), (a, y, -5.4), 0.52, 0.52, beam)
            m.beam((-a, y, -5.4), (a, y, -1), 0.52, 0.52, beam)
            m.box((-a, y, -3), (0.77, 0.74, 4.6), red)
            continue
        for off in [-0.25, 0.25]:
            x = pitch * off
            m.beam((x - a / 2, y, -0.893), (x + a / 2, y, -5.23), 0.239, 0.298, red)
            m.beam((x - a / 2, y, -5.23), (x + a / 2, y, -0.893), 0.239, 0.298, beam)
            m.box((x, y, -3.03), (0.93, 0.405, 0.936), red, (0, pi / 4, 0))
        m.box((-a, y, -2.964), (0.856, 0.85, 5.169), red)
        m.box((0, y, -2.964), (0.452, 0.535, 4.926), beam)
        m.box((0, y, -3.013), (pitch, 0.317, 0.195), dark)
        m.box((0, s * 12.593, 0.871), (pitch, 0.196, 1.214), 0x4C5961)
        m.box((0, s * 12.736, 1.474), (pitch, 0.341, 0.13), edge)
        m.box((0, s * 10.478, 0.384), (pitch, 0.44, 0.77), beam)
        m.box((0, s * 10.396, 0.762), (pitch, 0.283, 0.226), 0xC9D2CD)
        m.box((0, s * 11.72, 0.295), (pitch, 2.121, 0.061), 0xD3CBBB)
        m.box((0, s * 10.775, 0.928), (pitch, 0.123, 0.193), steel)
        if lod == 0:
            # Solid rails, bolts, metal stiffeners, kerb reflectors.
            for j in range(13):
                x = -a + j * pitch / 13
                m.box((x, s * 12.737, 0.944), (0.094, 0.158, 1.152), red)
                m.box((x, s * 12.814, 0.541), (0.11, 0.094, 0.084), 0xD9CDAD)
                m.box((x, s * 10.754, 0.734), (0.072, 0.083, 0.614), dark)
                if j % 4 == 0:
                    m.box((x, s * 10.194, 0.47), (0.164, 0.069, 0.154), bulb)
                    m.box((x, s * 0.268, 0.617), (0.127, 0.079, 0.119), porcelain)
            for z in [0.501, 0.974, 1.263]:
                m.box((0, s * 12.813, z), (pitch, 0.162, 0.064), red)
            for z in [-0.667, -5.231]:
                m.box((0, s * 12.097, z), (pitch, 0.099, 0.439), beam)
                for j in range(10):
                    m.rod(
                        (j * pitch / 10 - a, s * 12.11, z),
                        (j * pitch / 10 - a, s * 12.217, z),
                        0.074,
                        edge,
                        n=5,
                    )
    for t in [-1, 1]:
        m.box((0, t * 6, -1.33), (pitch, 0.47, 1.123), ink)
    m.box((-a, 0, -4.58), (0.617, 23.283, 0.738), beam)
    if lod < 2:
        for s in [-1, 1]:
            m.beam((-a, -s * 11.72, -5.3), (a, s * 11.72, -5.3), 0.295, 0.277, steel)
        for i in range(-2, 3):
            m.box((0, i * 3, -1.28), (pitch, 0.267, 0.874), 0x475157)
        for x in [-a, 0]:
            m.box((x, 0, -1.79), (0.268, 23, 0.68), 0x333E47)
            m.box((x, 0, 0.013), (0.084, 20.67, 0.022), ink)


def lamp(m, lod, index):
    m.rod((0, 0, 0.49), (0, 0, 2.05), 0.233, ink, 0.194, n=8)
    m.rod((0, 0, 2.04), (0, 0, 9.31), 0.127, steel, 0.071, n=8)
    if lod == 2:
        return
    for s in [-1, 1]:
        m.rail(
            [(0, 0, 8.701), (0, s * 0.533, 9.25), (0, s * 1.52, 9.55), (0, s * 3.297, 9.626)], 0.081, steel
        )
        m.box((0, s * 3.466, 9.613), (0.427, 1.074, 0.167), ink, cut=0.158)
        m.box((0, s * 3.466, 9.526), (0.384, 0.92, 0.097), bulb, cut=0.112)
        if not lod:
            m.box((0, 0.137 * s, 4.845), (0.471, 0.081, 3.246), red)
            m.box((0, 0.181 * s, 5.177), (0.232, 0.054, 1.864), porcelain)
