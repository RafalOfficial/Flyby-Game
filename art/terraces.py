"""Ligurian-inspired stepped streets, painted shutters, arcade shops and a bell tower.
The local south facade faces the street. All roofs are closed volumes.
"""

from math import cos, pi, sin, tau

from coastlib import (
    COPING,
    LEAF,
    PAINT,
    PANE,
    ROOF,
    SHUTTER,
    STONE,
    STUCCO,
    TIMBER,
    brass,
    bulb,
    clay,
    cream,
    ink,
    shade,
    teak,
)

render = (0xFFEED9, STUCCO)
window = (0x224150, PANE)
frame = (0x326255, SHUTTER)
soffit = (0x633827, TIMBER)
ledge = (0xF9E6C6, COPING)
chalk = 0xFFF9E9
iron = 0x303F40
masonry = (0xB8A287, STONE)
wood = (0x723922, TIMBER)
copper = (0x568078, PAINT)


class Facade:
    """Map facade coordinates (right, out, up) to the four sides of a building."""

    def __init__(self, m, i, r, center=(0, 0, 0)):
        self.m = m
        self.i = i
        self.t = pi * 0.5 * i
        self.c = round(cos(self.t))
        self.s = round(sin(self.t))
        self.r = r
        self.origin = center

    def point(self, x, y, z):
        return (
            self.origin[0] + x * self.c + (y + self.r) * self.s,
            self.origin[1] + x * self.s - (y + self.r) * self.c,
            self.origin[2] + z,
        )

    def box(self, x, y, z, w, d, h, c, cut=0):
        self.m.box(self.point(x, y, z), (w, d, h) if self.c else (d, w, h), c, cut=cut)

    def rod(self, a, b, r, c, tip=None, n=6):
        self.m.rod(self.point(*a), self.point(*b), r, c, tip, n)

    def panel(self, x, y, z, w, h, c):
        self.m.face(
            [
                self.point(x + u * w * 0.5, y, z + v * h * 0.5)
                for u, v in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            ],
            c,
        )

    def arch(self, x, z, r, width, inner, outer, c, count=14):
        rows = []
        for i in range(count + 1):
            t = pi * i / count
            rows.append(
                [
                    self.point(x + cos(t) * (r + u), d, z + sin(t) * (r + u))
                    for u, d in [(0, inner), (width, inner), (width, outer), (0, outer)]
                ]
            )
        self.m.skin(rows, c, closed=True, caps=True)

    def flowerbox(self, x, y, z, w, t):
        self.box(x, y, z, w, 0.299, 0.246, 0xA84B2A, 0.042)
        self.box(x, y, z + 0.103, w + 0.065, 0.37, 0.075, 0xE6884C)
        for k in range(5):
            p = x + (k / 4 - 0.5) * w * 0.812
            self.m.ball(
                self.point(p, y + 0.045, z + 0.26),
                (0.227, 0.23, 0.198 if k % 2 else 0.162),
                (0x507629 if k % 2 else 0x658235, LEAF),
                5,
                2,
                False,
            )
            self.m.ball(
                self.point(p, y + 0.172, z + 0.338 + 0.041 * sin(k * 9)),
                (0.12, 0.112, 0.12),
                t,
                5,
                2,
                False,
            )

    def shutter(self, x, z, w, h, sign, detailed):
        self.box(x, 0.085, z, w, 0.119, h, frame)
        if not detailed:
            return
        for direction in [-1, 1]:
            self.box(x, 0.164, z + direction * 0.358 * h, w * 0.974, 0.065, 0.09, shade(frame, 1.22))
        self.box(x + 0.442 * w * sign, 0.168, z, 0.069, 0.056, h * 0.977, shade(frame, 1.21))
        self.box(x - 0.389 * w * sign, 0.19, z - 0.36 * h, 0.116, 0.032, 0.069, iron)

    def opening(self, x, floor, lod, entry=False, balcony=False, shop=False, shutters=True, flowers=False):
        w = 1.83 if entry else 2.71 if shop else 1.49
        h = 2.84 if (entry or shop) else 2.68 if balcony else 2.01
        z = floor + 3.1 - h * 0.5
        if lod == 2:
            self.panel(x, 0.093, z, w * (1.39 if shutters else 1), h, wood if entry else window)
            return
        if lod == 1:
            self.panel(x, 0.078, z, w + 0.311, h + 0.298, ledge)
            self.panel(x, 0.103, z, w, h, wood if entry else window)
            if shutters and not entry:
                for s in (-1, 1):
                    self.panel(x + s * 0.741 * w, 0.112, z, w * 0.39, h, frame)
            return
        self.box(x, 0.047, z, w + 0.322, 0.192, h + 0.28, ledge)
        self.box(x, 0.139, z, w + 0.07, 0.093, h + 0.068, soffit)
        self.panel(x, 0.192, z, w * 0.948, h - 0.059, wood if entry else window)
        self.box(x, 0.16, z + h * 0.5 + 0.188, w + 0.512, 0.42, 0.13, cream)
        if not entry:
            self.box(x, 0.23, z, 0.077, 0.064, h, cream)
            self.box(x, 0.228, z + 0.122 * h, w, 0.06, 0.073, cream)
            if shop:
                for s in (-1, 1):
                    self.box(x + w * s * 0.285, 0.23, z, 0.053, 0.064, h, cream)
            if shutters:
                for s in (-1, 1):
                    self.shutter(x + s * 0.759 * w, z, w * 0.391, h, s, self.i == 0 or flowers)
            if not shop and not balcony:
                self.box(x, 0.233, z - h * 0.5 - 0.087, w + 0.427, 0.52, 0.176, ledge)
                if flowers:
                    self.flowerbox(x, 0.32, z - h * 0.5 + 0.108, w * 0.918, 0xE93F4A)
        else:
            for s in (-1, 1):
                for i in range(2):
                    self.box(
                        x + s * 0.393, 0.234, z - 0.714 + i * 1.013, 0.692, 0.084, 0.832, shade(wood, 1.22)
                    )
                    self.panel(x + s * 0.393, 0.28, z - 0.714 + i * 1.013, 0.522, 0.656, wood)
                self.box(x + s * 1.233, 0.276, z + 0.704, 0.246, 0.349, 0.5, bulb, 0.051)
                self.box(x + s * 1.233, 0.274, z + 1, 0.37, 0.4, 0.136, iron)
                self.m.ball(self.point(x + s * 0.113, 0.308, z - 0.21), (0.063, 0.063, 0.071), brass, 6, 3)
            self.box(x, 0.224, z + 1.018, w * 0.9, 0.12, 0.461, window)
            for i in range(3):
                self.box(x, 0.421 + 0.36 * i, floor + 0.11 - 0.317 * i, 2.77 + 0.216 * i, 0.75, 0.32, ledge)

    def terrace(self, x, z, w, lod, stonewall=False, flowers=True):
        self.box(x, 0.638, z, w, 1.56, 0.238, ledge)
        if lod == 2:
            return
        if lod == 1:
            self.panel(x, 1.353, z + 0.81, w, 0.269, iron)
            for s in [-1, 1]:
                self.panel(x + s * 0.46 * w, 1.353, z + 0.47, 0.14, 0.95, iron)
            return
        self.box(x, 0.793, z - 0.138, w * 0.986, 1.36, 0.127, soffit)
        for s in [-1, 1]:
            self.m.beam(
                self.point(x + s * (w * 0.414), 0.0, z - 1.071),
                self.point(x + s * w * 0.414, 1.281, z - 0.16),
                0.183,
                0.16,
                ledge,
            )
            for y in (0.158, 0.581, 0.982, 1.341):
                self.box(x + s * (w * 0.5 - 0.087), y, z + 0.59, 0.063, 0.067, 1.0, iron)
            self.box(x + s * (w * 0.5 - 0.087), 0.721, z + 1.106, 0.084, 1.338, 0.099, iron)
        self.box(x, 1.34, z + 1.113, w, 0.109, 0.104, iron)
        self.box(x, 1.34, z + 0.321, w, 0.065, 0.072, iron)
        count = round(w / 0.219)
        for i in range(count + 1):
            u = x + (i / count - 0.5) * (w - 0.166)
            if stonewall:
                self.rod((u, 1.342, z + 0.092), (u, 1.342, z + 1.085), 0.083, ledge, 0.048)
            else:
                self.box(u, 1.337, z + 0.602, 0.042, 0.042, 0.978, iron)
        if flowers:
            for s in [-1, 1]:
                self.flowerbox(x + s * w * 0.231, 1.441, z + 0.886, min(1.913, w * 0.371), 0xFF477D)

    def canopy(self, x, z, w, lod, col):
        runs = 1 if lod else int(w / 0.328) | 1
        for i in range(runs):
            tint = cream if i % 2 else col
            a = x + w * (i / runs - 0.5)
            b = a + w / runs
            points = (
                [(0, 0.01), (0.661, -0.119), (1.287, -0.584), (1.651, -1.067), (1.692, -1.323)]
                if not lod
                else [(0, 0), (1.687, -1.174)]
            )
            self.m.skin(
                [[self.point(j, y, z + delta) for j in (a, b)] for y, delta in points], tint, False, False
            )
            if not lod:
                self.m.face(
                    [
                        self.point(a, 1.692, z - 1.32),
                        self.point(b, 1.692, z - 1.32),
                        self.point(b - 0.045, 1.687, z - 1.473),
                        self.point((a + b) * 0.5, 1.687, z - 1.506),
                        self.point(a + 0.045, 1.687, z - 1.473),
                    ],
                    tint,
                )
        if not lod:
            for s in (-1, 1):
                u = x + s * (w / 2 - 0.078)
                self.rod((u, 0.137, z - 1.8), (u, 1.671, z - 1.164), 0.048, iron)
            self.box(x, 0.127, z + 0.084, w + 0.144, 0.32, 0.186, soffit)


def roof(m, lod, z, w=11.6, d=9.7, height=2.24, hip=0, lip=0.445, wall=render, tiles=clay):
    a = w * 0.5 + lip
    b = d * 0.5 + lip
    ridge = a - hip
    if not hip:
        m.skin(
            [
                [(x, -d * 0.5, z - 0.015), (x, d * 0.5, z - 0.015), (x, 0, z + height - 0.022)]
                for x in (-w * 0.5, w * 0.5)
            ],
            wall,
        )
    else:
        m.box((0, 0, z - 0.076), (w + 0.11, d + 0.11, 0.188), wall)
    h = z + height
    ring = [(-a, -b, z), (a, -b, z), (a, b, z), (-a, b, z)]
    pts = ring + [(-ridge, 0, h), (ridge, 0, h)]
    faces = [(0, 1, 5, 4), (2, 3, 4, 5)]
    if hip:
        faces.extend([(1, 2, 5), (3, 0, 4)])
    m.mesh(pts, faces, tiles)
    if lod == 2:
        return
    m.box((0, 0, z - 0.117), (2 * a, 2 * b, 0.24), soffit)
    if lod == 1:
        m.box((0, 0, h), (ridge * 2 + 0.121, 0.192, 0.191), shade(tiles, 1.22))
        return
    m.box((0, 0, z - 0.251), (2 * a - 0.128, 2 * b - 0.128, 0.114), ledge)
    m.rod((-ridge - 0.039, 0, h), (ridge + 0.039, 0, h), 0.164, shade(tiles, 1.213), n=10)
    for s in (-1, 1):
        for t in (-1, 1):
            m.rod((s * a, t * b, z), (s * ridge, 0, h), 0.132, shade(tiles, 1.091))
            if not hip:
                m.beam((s * a, t * b, z - 0.083), (s * ridge, 0, h - 0.081), 0.21, 0.213, soffit)
        m.rod((-a, b * s, z - 0.026), (a, b * s, z - 0.026), 0.089, 0x806A56)
        for i in range(int(w) + 1):
            x = -a + 0.47 + (2 * a - 0.94) * i / int(w)
            m.box((x, (b - 0.486) * s, z - 0.332), (0.144, 0.833, 0.24), soffit)
        if w < 15:
            m.rod(
                (s * (a - 0.331), s * (b - 0.2), z),
                (s * (a - 0.331), s * (b - 0.2), -0.78),
                0.083,
                0x806A56,
            )
    # Cap joins make a rhythm along the ridge and distinguish a covered gable
    # from the skewed roof planes below it.
    for i in range(int(ridge * 3.93)):
        x = i * 0.504 - ridge
        m.rod((x, 0, h), (x + 0.061, 0, h), 0.181, shade(tiles, 0.855), n=7, caps=False)


def flue(m, lod, x, y, z):
    m.box((x, y, z + 1.316), (0.96, 0.969, 3.291), ledge)
    if lod == 2:
        return
    m.box((x, y, z + 2.824), (1.14, 1.18, 0.179), soffit)
    if lod == 1:
        return
    m.box((x, y, z + 3.09), (1.071, 1.083, 0.112), chalk)
    for dx in [-0.226, 0.226]:
        m.lathe(
            (x + dx, y, z + 3.102),
            (0, 0, 1),
            [(0, 0.2), (0.338, 0.16), (0.38, 0.203), (0.466, 0.193)],
            0xA54829,
            n=8,
        )
        m.rod((x + dx, y, z + 3.56), (x + dx, y, z + 3.576), 0.134, ink)


def dormer(m, lod, x, z):
    m.box((x, -2.131, z + 1.472), (1.96, 2.38, 1.951), render)
    if not lod:
        wall = Facade(m, 0, 3.319)
        wall.box(x, 0.076, z + 1.856, 1.36, 0.213, 1.133, ledge)
        wall.box(x, 0.169, z + 1.862, 1.042, 0.119, 0.872, window)
        wall.box(x, 0.244, z + 1.862, 0.082, 0.08, 0.886, chalk)
        wall.box(x, 0.133, z + 1.323, 1.584, 0.382, 0.161, ledge)
    for s in (-1, 1):
        m.box(
            (x + s * 0.589, -2.11, z + 2.519), (1.392, 2.961, 0.191), shade(clay, 1.184), (0, s * 0.392, 0)
        )
    m.face([(x - 0.984, -3.322, z + 2.366), (x + 0.984, -3.322, z + 2.366), (x, -3.322, z + 2.784)], render)


def casa(m, lod, index):
    stories = index // 2 + 1
    height = 5 + (stories - 1) * 3.79
    w, d = 11.6, 9.7
    shop = index in [3, 4]
    hip = [0, 3.27, 0, 0, 3.44, 4.52][index]
    upper = 2.604 if index in [0, 2, 3] else 2.163
    dark = index == 1
    wall = masonry if dark else render
    m.box((0, 0, (height + 0.72) / 2), (w, d, height - 0.719), wall)
    m.box((0, 0, -2.687), (w + 0.11, d + 0.142, 6.818), masonry)
    roof(m, lod, height, height=upper, hip=hip, wall=wall)
    flue(m, lod, 3.726 if index % 2 else -3.417, 1.29, height)
    if index in (0, 3, 5) and lod < 2:
        dormer(m, lod, (0, -2.17, 0, 0.814, 0, 0)[index], height)
    if not lod:
        m.box((0, 0, 0.82), (w + 0.328, d + 0.28, 0.177), ledge)
        for k in range(1, stories):
            m.box((0, 0, k * 3.79 + 0.313), (w + 0.074, d + 0.074, 0.271), shade(wall, 0.797))
            m.box((0, 0, k * 3.79 + 0.518), (w + 0.294, d + 0.247, 0.175), ledge)
        for a in (-1, 1):
            for b in (-1, 1):
                m.box(
                    (a * (w / 2 - 0.181), b * (d / 2 - 0.19), height * 0.5), (0.498, 0.469, height), ledge
                )
                for k in range(int(height / 1.003)):
                    m.box(
                        (a * (w / 2 - 0.214), b * (d / 2 - 0.211), k + 0.388),
                        (0.602, 0.563, 0.334),
                        shade(ledge, 0.872),
                    )
    for side in range(4):
        front = side == 0
        face = Facade(m, side, d * 0.5 if not side % 2 else w * 0.5)
        for level in range(stories):
            floor = level * 3.79 + 0.627
            if side % 2:
                columns = [-2.37, 2.37]
            else:
                columns = [-3.624, 0, 3.624]
            gallery = side in (0, 2) and level > 0 and (front or index == 5)
            for j, x in enumerate(columns):
                entry = level == 0 and not x and not side % 2
                cafe = shop and front and level == 0
                flowers = (
                    level == 0
                    and front
                    and not cafe
                    and not entry
                    or level != 0
                    and (side + level + j + index) % 7 == 1
                )
                face.opening(
                    x,
                    floor,
                    lod,
                    entry,
                    gallery and (not x or index != 2),
                    shop=cafe and not entry,
                    shutters=not cafe and (front or level > 0 or index in (0, 2)),
                    flowers=flowers,
                )
            if gallery and (lod < 2 or front):
                face.terrace(
                    0,
                    floor + 0.116,
                    3.28 if index == 2 else 9.978,
                    lod,
                    stonewall=index == 5,
                    flowers=front,
                )
        if front and shop:
            face.canopy(0, 4.214, 10.92, lod, 0xC3362C if index == 3 else 0x156C6C)
        if front and index in (0, 1) and not lod:
            face.canopy(0, 3.933, 3.162, lod, frame)
        if not lod and side % 2 and not hip:
            face.rod((0, 0, height + 0.68), (0, 0.111, height + 0.68), 0.483, ledge, n=14)
            face.rod((0, 0.109, height + 0.68), (0, 0.156, height + 0.68), 0.332, window, n=14)
            for k in range(-2, 3):
                face.box(0, 0.162, height + 0.68 + k * 0.106, 0.608, 0.068, 0.039, frame)
    if index in (1, 5) and lod < 2:
        # Wooden shade trellis on the garden elevation.
        for x in [-4.6, 0, 4.6]:
            m.box((x, 6.288, 1.692), (0.191, 0.197, 5.63), wood)
        m.box((0, 6.288, 4.451), (9.928, 0.255, 0.26), soffit)
        for k in range(11 if not lod else 3):
            m.box((-4.66 + k * (0.932 if not lod else 4.66), 5.759, 4.618), (0.154, 2.17, 0.169), teak)


def belfry(m, lod, index):
    # A stone-faced square tower with a vaulted, open bell stage.
    red = (0xAE582F, STONE)
    wall = (0xFACB92, STUCCO)
    m.box((0, 0, 9.12), (10.61, 10.61, 31.76), wall)
    m.box((0, 0, -1.62), (11.281, 11.281, 10.162), masonry)
    for h, w, d, c in [
        (3.49, 11.77, 0.67, ledge),
        (12.47, 11.2, 0.53, ledge),
        (15.82, 11.2, 0.322, ledge),
        (23.73, 11.6, 0.89, red),
        (24.449, 12.12, 0.529, ledge),
        (33.79, 11.41, 1.26, ledge),
        (34.52, 12.14, 0.383, red),
    ]:
        m.box((0, 0, h), (w, w, d), c)
    radius = 2.561
    for side in range(4):
        wall = Facade(m, side, 5.305)
        wall.box(4.227, -1.101, 29.13, 2.369, 2.521, 8.94, masonry)
        if lod < 2:
            for x in (-4.541, 4.541):
                wall.box(x, 0.081, 14.258, 0.91, 0.521, 19.92, ledge)
                wall.box(x, 0.226, 28.943, 0.741, 0.47, 8.476, ledge)
                for z in [4.57, 12.68, 16.31, 23.01, 25.41, 30.16, 32.92]:
                    wall.box(x, 0.279, z, 1.116, 0.61, 0.312, cream)
        wall.arch(0, 29.72, radius, 0.536, -1.96, 0.167, ledge, 14 if not lod else 7)
        for s in (-1, 1):
            wall.box(s * (radius + 0.244), -0.821, 27.327, 0.567, 1.974, 5.082, ledge)
            wall.box(s * 3.911, -0.888, 32.252, 2.51, 1.77, 1.896, masonry)
            if not lod:
                wall.box(s * 2.881, 0.122, 29.574, 1.129, 0.604, 0.292, cream)
        if lod == 2:
            wall.panel(0, 0.201, 20.023, 4.0, 4.0, cream)
            continue

        def disc(h, depth, r, c):
            wall.rod((0, depth - 0.134, h), (0, depth, h), r, c, n=32 if not lod else 14)

        disc(19.858, 0.16, 3.012, red)
        disc(19.858, 0.271, 2.74, cream)
        disc(19.858, 0.399, 2.541, iron)
        disc(19.858, 0.492, 2.401, 0xFFDFA3)
        disc(19.858, 0.612, 0.273, brass)
        for i in range(12):
            t = tau * i / 12
            m.beam(
                wall.point(1.954 * sin(t), 0.514, 19.858 + 1.954 * cos(t)),
                wall.point(2.297 * sin(t), 0.514, 19.858 + 2.297 * cos(t)),
                0.15,
                0.095,
                iron,
            )
        for x, z in [(1.624, 1.06), (-1.183, 0.646)]:
            wall.rod((0, 0.562, 19.858), (x, 0.562, 19.858 + z), 0.149, ink, 0.096)
        if lod:
            continue
        for i in [-1, 0, 1]:
            x = i * 2.306
            wall.box(x, 0.071, 7.53, 1.781, 0.387, 5.142, ledge)
            wall.box(x, 0.268, 7.524, 1.126, 0.238, 4.841, window)
            wall.arch(x, 9.913, 0.586, 0.291, -0.154, 0.329, ledge, 9)
            wall.rod((x, 0.2, 9.9), (x, 0.329, 9.9), 0.586, window, n=12)
            for k in range(8):
                wall.box(x, 0.387, 5.445 + k * 0.575, 1.117, 0.076, 0.109, iron)
        wall.box(0, 0.044, 25.811, 8.143, 0.161, 0.138, iron)
        for j in range(13):
            wall.box(-3.573 + j * 0.596, 0.009, 25.28, 0.092, 0.127, 1.208, iron)
        wall.box(0, -4.315, 32.044, 8.061, 0.61, 0.58, wood)
    m.lathe(
        (0, 0, 26),
        (0, 0, 1),
        [
            (0, 1.879),
            (0.203, 1.851),
            (0.651, 1.469),
            (2.848, 0.907),
            (3.191, 0.618),
            (3.344, 0.17),
            (6.491, 0.146),
        ],
        (0x9C6A37, 3),
        n=19 if not lod else 9,
    )
    m.ball((0, 0, 25.938), (0.451, 0.451, 0.631), iron, 9, 4)
    for z, r, R, c in [
        (34.68, 6.39, 5.118, red),
        (36.62, 5.126, 0.489, (0x984128, ROOF)),
        (49.76, 0.689, 0.101, brass),
    ]:
        h = 1.94 if z < 35 else 13.14 if z < 40 else 2.678
        m.skin(
            [
                [(x * s, y * s, Z) for x, y in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
                for Z, s in [(z, r), (z + h, R)]
            ],
            c,
        )
    if not lod:
        for i in (-1, 1):
            for j in (-1, 1):
                m.rod((i * 5.113, j * 5.113, 36.645), (i * 0.479, j * 0.479, 49.787), 0.172, red)
                m.lathe(
                    (i * 5.381, j * 5.381, 34.49),
                    (0, 0, 1),
                    [(0, 0.481), (0.813, 0.362), (1.477, 0.429), (3.01, 0.036)],
                    ledge,
                    8,
                )
        m.ball((0, 0, 51.631), (0.613, 0.613, 0.78), brass)
        m.rod((0, 0, 51.88), (0, 0, 54.32), 0.112, brass)
        m.rod((-1, 0, 53.35), (1, 0, 53.35), 0.112, brass)


def chapel(m, lod, index):
    m.box((0, 0, 4.51), (25.12, 15.06, 22.26), render)
    m.box((0, 0, -2.631), (25.74, 15.691, 8.59), masonry)
    m.box((0, 0, 2.02), (25.781, 15.72, 0.563), ledge)
    roof(m, lod, 15.64, 25.12, 15.06, 5.03, lip=0.819)
    for side in range(4):
        wall = Facade(m, side, 7.534 if not side % 2 else 12.568)
        width = 25 if not side % 2 else 15
        for i in range(int(width / 5)):
            x = (i - (width / 5 - 1) / 2) * 5.0
            if side == 1 and i == 1:
                wall.box(0, 0.174, 4.14, 3.96, 0.551, 7.671, wood)
                wall.rod((0, 0.071, 7.871), (0, 0.393, 7.871), 1.955, wood, n=13)
                wall.box(0, 0.417, 4.131, 0.109, 0.121, 7.611, brass)
                if lod < 2:
                    wall.arch(0, 7.925, 2.009, 0.579, -0.077, 0.624, ledge)
                continue
            if lod == 2:
                wall.panel(x, 0.093, 9.14, 2.313, 7.83, window)
            else:
                wall.box(x, 0.119, 8.951, 2.243, 0.474, 6.982, window)
                wall.box(x, 0.343, 9.02, 0.1, 0.132, 7.077, ledge)
                wall.rod((x, 0.111, 12.38), (x, 0.244, 12.38), 1.112, window, n=12)
                if lod == 0:
                    wall.arch(x, 12.418, 1.13, 0.37, -0.083, 0.46, ledge)
                    for j in range(4):
                        wall.box(x, 0.384, 6.613 + j * 1.336, 2.21, 0.096, 0.073, iron)
                    for s in (-1, 1):
                        wall.box(x + s * 1.315, 0.166, 8.969, 0.388, 0.497, 7.047, ledge)
            wall.box(x - 2.329, 0.312, 7.96, 0.84, 1.163, 14.718, ledge)
        if side % 2:
            for i, c in enumerate([ledge, window, brass]):
                wall.rod(
                    (0, 0.094 * i, 15.91),
                    (0, 0.12 + 0.111 * i, 15.91),
                    (1.666, 1.294, 0.317)[i],
                    c,
                    n=18 if not lod else 8,
                )
            if not lod:
                for i in range(8):
                    wall.rod(
                        (0, 0.25, 15.91),
                        (1.318 * cos(i * tau / 8), 0.25, 15.91 + 1.318 * sin(i * tau / 8)),
                        0.067,
                        ledge,
                    )
