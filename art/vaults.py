"""Paired tunnel mouths. The front spring line sits at x=0, facing the span."""

from math import cos, pi, sin

from coastlib import BULB, STONE, black, bulb, ink, porcelain, shade, steel, tail

lining = (0xB5AC9C, STONE)
granite = (0x796E62, STONE)
marble = (0xE2DFCF, STONE)
void = 0x080E18
green = (0x5DFF97, BULB)


def vault(m, lod, index):
    rail = index == 1
    # Centreline of each bore, width to springer, spring height, arch rise.
    centre, width, level, rise = (3.53, 3.014, 4.712, 3.41) if rail else (5.37, 4.96, 4.13, 3.12)
    rim = 0.514 if rail else 0.761
    half = 9.84 if rail else 15.38
    depth = 62
    top = 10.36 if rail else 9.61
    roof = top - 1.24
    wall = centre + width
    sill = -34 if rail else -24
    bed = -0.56 if rail else -0.017
    detail = lod != 2
    fine = lod == 0
    stone = granite if rail else lining
    divisions = [21, 13, 7][lod]
    m.box((depth / 2, 0, (sill + bed) / 2), (depth, half * 2, bed - sill), stone)
    m.box((depth / 2, 0, roof + 0.27), (depth, half * 2, 0.54), stone)
    m.box((8.71, 0, top - 0.532), (18.21, 2 * half + 0.264, 1.117), stone)
    m.box((8.71, 0, top + 0.043), (18.893, 2 * half + 0.83, 0.346), marble)
    m.box((8.71, 0, top - 0.32), (18.96, 2 * half + 0.54, 0.181), ink)
    m.box((depth * 0.5, 0, roof / 2), (depth, 2 * (centre - width), roof), stone)
    # Behind the vanishing point the carriageway and tracks disappear under the hillside.
    m.box((17.52, 0, (roof + bed) / 2), (0.32, 2 * wall + 0.13, roof - bed), void)
    for sign in (-1, 1):
        cy = centre * sign
        m.box(
            (depth / 2, sign * (wall + half) / 2, (roof + bed) / 2), (depth, half - wall, roof - bed), stone
        )
        m.box((1.481, sign * (half - 0.904), -2.52), (4.651, 2.67, 2 * top + 3.94), stone, cut=0.37)
        m.box((1.46, sign * (half - 0.904), top - 0.559), (4.824, 2.959, 0.62), marble, cut=0.41)
        if detail:
            # Maintenance galleries, stepped coping and paired roof ventilators.
            m.box((35.91, sign * (half - 0.24), roof + 0.69), (35.95, 0.51, 0.317), granite)
            for bank in [0, 1]:
                cx = 5.29 + bank * 7.676
                m.box((cx, cy, top + 0.37), (5.844, 4.218, 0.394), granite, cut=0.185)
                m.box((cx, cy, top + 0.63), (5.668, 3.994, 0.417), ink, cut=0.206)
                m.box((cx, cy, top + 0.828), (5.831, 4.146, 0.17), 0x7C8585, cut=0.181)
                m.box((cx, cy, top + 0.927), (5.49, 3.751, 0.06), black)
                if fine:
                    for j in range(15):
                        m.box(
                            (cx + (j - 7) * 0.361, cy, top + 0.975),
                            (0.237, 3.772, 0.069),
                            steel,
                            (0, 0.363, 0),
                        )
                    m.box((cx, cy, top + 1.049), (5.5, 0.103, 0.143), ink)
                    for k in [-1, 1]:
                        m.box((cx + k * 2.761, cy, top + 1.05), (0.106, 3.853, 0.139), 0xACA99D)
            for j in range(12):
                x = 1.6 + j * 4.135
                m.box((x, sign * (half + 0.021), -6.71), (0.48, 0.442, 29.88), stone, cut=0.094)
            for k in (-1, 1):
                y = cy + k * width
                m.box((8.82, y, level / 2), (17.58, 0.072, level), 0x51525B)
                m.box((8.82, y - k * 0.05, 0.433), (17.581, 0.083, 0.87), 0x282E38)
                m.box((8.82, y - k * 0.067, 1.029), (17.581, 0.082, 0.132), 0xAE834B)
                m.box((-0.15, y + k * rim * 0.5, level / 2), (0.45, rim, level), marble, cut=0.06)
                m.box((-0.26, y + k * rim * 0.5, level - 0.124), (0.468, rim + 0.14, 0.246), marble)
                for x in (2, 5.2, 8.4, 11.6, 14.8):
                    m.box((x, y - k * 0.077, 3.771), (1.29, 0.21, 0.151), ink)
                    m.box((x, y - k * 0.19, 3.771), (1.074, 0.069, 0.112), bulb)

        def arch(t, r=0, cy=cy):
            return cy + (width + r) * cos(t), level + (rise + r) * sin(t)

        # A continuous curved soffit with separate wedge-shaped stone blocks on the face.
        for j in range(divisions):
            a = pi * j / divisions
            b = pi * (j + 1) / divisions
            y1, z1 = arch(a)
            y2, z2 = arch(b)
            section = [(y1, z1), (y2, z2), (y2, roof), (y1, roof)]
            m.skin([[(x, y, z) for y, z in section] for x in [0, 17.56]], stone)
            m.face(
                [
                    (x, y, z - 0.026)
                    for x, y, z in [(0, y1, z1), (0, y2, z2), (17.56, y2, z2), (17.56, y1, z1)]
                ],
                0x383E47,
            )
            if detail:
                key = j == divisions // 2
                edge = rim * (1.281 if key else 1)
                section = [arch(a + 0.003), arch(b - 0.003), arch(b - 0.003, edge), arch(a + 0.003, edge)]
                m.skin(
                    [[(x, y, z) for y, z in section] for x in [-0.563 if key else -0.332, 0.15]],
                    porcelain if key else shade(marble, 0.93 + 0.034 * (j % 3)),
                )
        if detail:
            m.box((0.07, sign * (half - 0.522), -1.183), (1.13, 2.52, 1.92), stone, cut=0.08)
            if rail:
                for k in (-1, 1):
                    y = cy + k * (width + 0.974)
                    if y * sign < 0:
                        continue
                    m.box((-0.33, y, 4.37), (0.632, 0.652, 1.88), ink, cut=0.217)
                    for z, colour in [
                        (4.78, green if sign > 0 else 0x112622),
                        (4.021, 0x320E1A if sign > 0 else tail),
                    ]:
                        m.rod((-0.66, y, z), (-0.812, y, z), 0.232, black, n=10)
                        m.rod((-0.815, y, z), (-0.866, y, z), 0.171, colour, n=10)
            else:
                for row in [2.81, 7.12]:
                    y = sign * row
                    m.box((-0.781, y, 8.362), (0.35, 1.486, 1.193), ink, cut=0.066)
                    m.box((-0.845, y, 9.011), (0.532, 1.642, 0.084), steel)
                    if sign < 0:
                        m.box((-0.978, y, 8.425), (0.081, 0.113, 0.629), green)
                        for k in (-1, 1):
                            m.beam((-0.978, y, 8.049), (-0.978, y + k * 0.381, 8.393), 0.106, 0.123, green)
                    else:
                        for k in (-1, 1):
                            m.beam(
                                (-0.978, y - 0.379, 8.36 + k * 0.373),
                                (-0.978, y + 0.379, 8.36 - k * 0.373),
                                0.123,
                                0.126,
                                tail,
                            )
        if fine:
            for j in range(8):
                x = 0.4 + j * 2.28
                m.rod((x, sign * half, top + 0.2), (x, sign * half, top + 1.52), 0.067, steel, n=6)
            for h in (0.81, 1.52):
                m.rod((0.4, sign * half, top + h), (16.36, sign * half, top + h), 0.069, steel, n=6)
            y = sign * (half - 1.091)
            for h in [1.476, 6.17]:
                m.box((-0.918, y, h), (0.249, 1.741, 1.962), ink)
                for j in range(8):
                    m.box((-1.044, y, h + 0.215 * (j - 3.5)), (0.223, 1.749, 0.079), steel, (0, 0.375, 0))
            if not rail:
                # The last cable saddle sits on a masonry anchorage beyond the truss.
                y = sign * 11.54
                m.box((-1.936, y, -0.987), (4.84, 2.14, 6.0), granite, cut=0.312)
                m.box((-2.126, y, 2.213), (5.16, 2.461, 0.521), marble, cut=0.18)
                m.box((-1.243, y, 2.876), (3.061, 2.164, 1.353), ink, cut=0.377)
                for k in (-1, 1):
                    m.rod((-3.511, y + k * 0.491, 2.861), (-2.391, y + k * 0.491, 2.861), 0.309, steel, n=10)
    if fine:
        for i in range(-13, 14):
            y = half / 13 * i
            m.rod((0.4, y, top + 0.195), (0.4, y, top + 1.516), 0.062, steel, n=6)
        for h in (0.807, 1.516):
            m.rod((0.4, -half, top + h), (0.4, half, top + h), 0.071, steel)
