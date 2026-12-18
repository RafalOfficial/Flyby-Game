"""Branch systems and layered leaf masses for the eight woodland species.

One unit of the game's planted height is twelve metres in the source.
The first fork and canopy limits correspond to the collision profile.
"""

from math import cos, pi, sin, tau
from random import Random

from coastlib import BARK, LEAF, shade
from mathutils import Vector

bark = (0x74503A, BARK)
species = [
    (0x78A33A, 0x563E31),
    (0x819F37, 0x734937),
    (0x467039, 0x835437),
    (0x8EAA40, 0x745137),
    (0x315E3D, 0x764D2D),
    (0x637F30, 0x67452B),
    (0x34593A, 0x644032),
    (0x477637, 0x835348),
]


def p(t, r, h):
    return Vector((cos(t) * r, sin(t) * r, h))


def trunk(m, rng, lod, wood, h, r, index):
    n = [10, 6, 5][lod]
    bend = 0.11 + 0.09 * (index % 3)
    path = [
        (0, -0.741, 1.97),
        (0, 0.43, 1.27),
        (0.31, 1.33, 0.977),
        (0.58, h * 0.435, 0.831),
        (0.18, h * 0.68, 0.557),
        (1, h, 0.143),
    ]
    if lod == 2:
        path = [path[0], path[-1]]
    rows = []
    for j, (b, y, s) in enumerate(path):
        centre = p(0.28 * (index + 1) + 0.67 * j, bend * b, y)
        rows.append([centre + p(tau * i / n, r * s * rng.uniform(0.917, 1.129), 0) for i in range(n)])
    m.skin(rows, lambda j, i: shade(wood, rng.uniform(0.773, 1.118)), smooth=True)
    if lod:
        return
    for i in range(8):
        t = tau * i / 8 + rng.uniform(-0.261, 0.267)
        end = p(t, r * rng.uniform(3.66, 5.23), -0.182)
        knee = p(t + 0.135, r * 2.41, 0.295)
        m.rod((0, 0, rng.uniform(0.74, 1.369)), knee, r * 0.923, shade(wood, 0.894), r * 0.467, 6, False)
        m.rod(knee, end, r * 0.47, shade(wood, 0.879), 0.037, 6, False)
    for t in (1.7, -0.32, 2.875):
        m.rod(p(t, 0.061, 1.67), p(t, r * 1.28, 1.896), 0.087, wood, 0.061, 5)


def tuft(m, rng, center, radii, leaves, n, levels, flutter=0.175, spires=False):
    a = rng.uniform(0, tau)
    rings = []
    rx, ry, rz = radii
    for j in range(levels + 1):
        frac = j / levels
        theta = pi * (frac - 0.5) * 0.844
        z = sin(theta)
        size = cos(theta) * (1.0 - (0.345 * z if spires else 0))
        row = []
        for i in range(n):
            t = tau * i / n + a + (0.35 if j % 2 else 0)
            k = size * rng.uniform(1 - flutter, 1 + flutter)
            row.append(
                center
                + Vector((cos(t) * rx * k, sin(t) * ry * k, rz * (z + rng.uniform(-flutter, flutter))))
            )
        rings.append(row)
    m.skin(
        rings,
        lambda j, i: shade(leaves, (0.716 + 0.428 * (j + 0.5) / levels) * rng.uniform(0.82, 1.19)),
        smooth=True,
    )


def sprays(m, rng, q, r, t, c, count):
    # Each leaf spray is a folded blade with a spine and two tilted facets.
    for i in range(count):
        a = t + rng.uniform(-1.9, 1.9)
        v = q + p(a, -r * 0.061, rng.uniform(-0.097, 0.119) * r)
        length = r * rng.uniform(0.366, 1.041)
        out = p(a, length, length * rng.uniform(-0.566, 0.67))
        wing = p(a + pi * 0.5, r * rng.uniform(0.117, 0.284), 0.01)
        spine = v + out * 0.59 + Vector((0, 0, 0.115 * r))
        m.mesh(
            [v, v + out * 0.45 + wing, spine, v + out, v + out * 0.45 - wing],
            [(0, 1, 3, 2), (0, 2, 3, 4)],
            [shade(c, rng.uniform(0.961, 1.322)), shade(c, rng.uniform(0.791, 1.027))],
        )


def broadleaf(m, lod, index):
    rng = Random(index * 619 + 287)
    leaf, wood = species[index]
    leaf = (leaf, LEAF)
    wood = (wood, BARK)
    rad = (3.91, 3.83, 1.16, 3.52)[index]
    h = (9.967, 9.321, 10.82, 8.35)[index]
    stem = (3.345, 3.88, 1.23, 2.536)[index]
    trunk(m, rng, lod, wood, h * 0.89, 0.28 if index == 2 else 0.342, index)
    if lod == 2:
        # A scalloped cross-section keeps the volume from above.
        lines = []
        for j, (z, s) in enumerate(
            [
                (stem, 0.427),
                (0.69 * stem + 0.31 * h, 0.939),
                (0.39 * stem + 0.61 * h, 0.921),
                (0.124 * stem + 0.876 * h, 0.642),
                (h, 0.25),
            ]
        ):
            lines.append(
                [
                    p(
                        tau * i / 9 + j * 0.316,
                        rad * s * rng.uniform(0.77, 1.143),
                        z + rng.uniform(-0.239, 0.239),
                    )
                    for i in range(9)
                ]
            )
        m.skin(lines, lambda j, i: shade(leaf, (0.621 + 0.123 * j) * rng.uniform(0.84, 1.21)), smooth=True)
        return
    if index == 2:
        tuft(m, rng, Vector((0, 0, 5.531)), (1.05, 1.08, 4.502), leaf, 7, 5, 0.148, True)
        for i in range(35 if not lod else 9):
            t = i * 2.398
            f = (i + 0.5) / (35 if not lod else 9)
            radius = 1.35 * max(0.252, 1.0 - f**1.63)
            end = p(t, radius * 0.495, 1.81 + f * 8.367)
            col = shade(leaf, rng.uniform(0.826, 1.163))
            if not lod:
                m.rod((0, 0, end.z - 1.42), end, 0.075, wood, 0.028, 5, False)
                sprays(m, rng, end + p(t, radius * 0.38, 0.41), 0.552 * radius, t, col, 6)
            tuft(
                m,
                rng,
                end,
                (radius * 0.666, radius * 0.693, 1.044 if not lod else 1.736),
                col,
                7 if not lod else 5,
                4 if not lod else 3,
                0.214,
                True,
            )
        return
    fork = Random(76 + index)
    total = 14 if not lod else 9
    for i in range(total):
        f = (i + 0.5) / total
        angle = 2.39996 * i + fork.uniform(-0.16, 0.16)
        reach = rad * (0.782 - 0.561 * f**2.21) * fork.uniform(0.81, 1.063)
        height = stem + (h - stem) * (0.253 + 0.582 * f) + fork.uniform(-0.319, 0.308)
        low = p(angle, 0.13, stem * 0.72 + f * (h - stem) * 0.42)
        joint = p(angle + fork.uniform(-0.379, 0.379), reach * 0.588, low.z * 0.509 + height * 0.491)
        bud = p(angle, reach, height)
        if lod == 0:
            m.rod(low, joint, 0.187, wood, 0.128, 6, False)
            m.rod(joint, bud, 0.136, wood, 0.033, 6, False)
        else:
            m.rod(low, bud, 0.183, wood, 0.048, 4, False)
        r = rad * (0.368 if not lod else 0.44)
        t = shade(leaf, rng.uniform(0.853, 1.146) * (0.911 + 0.151 * f))
        tuft(
            m,
            rng,
            bud,
            (r, r, r * (0.87 if index == 3 else 1.081)),
            t,
            7 if not lod else 5,
            4 if not lod else 3,
            0.216,
        )
        if lod:
            continue
        for sign in (-1, 1):
            a = angle + sign * rng.uniform(0.792, 1.75)
            node = bud + p(a, rng.uniform(0.573, 0.933) * r, rng.uniform(-0.731, 0.531) * r)
            m.rod(joint, node, 0.079, wood, 0.024, 5, False)
            tuft(
                m,
                rng,
                node,
                (r * 0.637, r * 0.66, r * 0.683),
                shade(t, rng.uniform(0.867, 1.128)),
                6,
                3,
                0.243,
            )
            for k in range(3):
                b = a + 2.011 * k
                tip = node + p(b, 0.443 * r, 0.317 * r * (k - 1))
                sprays(m, rng, tip, 0.518 * r, b, t, 4)
        sprays(m, rng, bud + p(angle, r * 0.862, 0.397 * r), 0.491 * r, angle, t, 9)


def bough(m, rng, start, end, orient, width, height, c):
    direction = end - start
    side = p(orient + pi * 0.5, width, 0)
    up = Vector((0, 0, height))
    rows = []
    for f, s in [(0, 0.269), (0.41, 1), (0.771, 0.661), (1, 0.061)]:
        q = start + direction * f - up * (sin(f * pi) * 0.18)
        rows.append([q + side * s, q + up * s, q - side * s, q - up * s * 0.636])
    m.skin(
        rows, lambda j, i: shade(c, (1.072 if i < 2 else 0.716) * rng.uniform(0.794, 1.256)), smooth=True
    )


def fir(m, lod, index):
    rng = Random(index * 193 + 429)
    leaf, wood = species[index]
    leaf = (leaf, LEAF)
    wood = (wood, BARK)
    tall = (10.772, 10.158, 10.879, 10.346)[index - 4]
    width = (2.622, 2.833, 2.137, 2.42)[index - 4]
    trunk(m, rng, lod, wood, tall, 0.236, index)
    if lod:
        rings = []
        tiers = 6 if lod == 1 else 4
        count = 9 if lod == 1 else 6
        for i in range(tiers):
            f = i / tiers
            for z, k in [(1.26, 0.934), (2.024, 0.497)]:
                radius = width * (1 - 0.883 * f) * k
                pts = []
                for j in range(count):
                    pts.append(
                        p(
                            i * 2.39 + tau * j / count,
                            radius * rng.uniform(0.784, 1.164),
                            z + f * (tall - 1.42) + rng.uniform(-0.347, 0.391),
                        )
                    )
                rings.append(pts)
        rings.append([p(tau * i / count, 0.066, tall) for i in range(count)])
        m.skin(
            rings,
            lambda j, i: shade(leaf, (1.03 if j % 2 == 0 else 0.667) * rng.uniform(0.827, 1.179)),
            smooth=True,
        )
        if lod == 1:
            for i in range(13):
                t = i * 2.4
                f = (i + 0.5) / 13
                q = p(t, width * (1 - f) * 0.61, 2.578 + f * (tall - 3))
                r = width * (1 - f) * 0.556
                tuft(m, rng, q, (r, r, 0.936), leaf, 4, 2, 0.183, True)
        return

    for i in range(10):
        f = i / 10
        z = 2.475 + f * (tall - 2.31)
        count = 7 if i < 6 else 5
        for j in range(count):
            angle = tau * j / count + i * 1.336 + rng.uniform(-0.255, 0.295)
            radius = width * rng.uniform(0.803, 1.121) * (1.0 - f * 0.829)
            origin = Vector((0, 0, z + rng.uniform(-0.171, 0.186)))
            rise = radius * (rng.uniform(-0.617, -0.276) + f * 0.714)
            end = origin + p(angle, radius, rise)
            arm = end - origin
            tint = shade(leaf, rng.uniform(0.767, 1.112) * (0.879 + 0.197 * f))
            m.rod(origin, origin + arm * 0.91, 0.091 * (1 - 0.666 * f), wood, 0.015, 5, False)
            bough(m, rng, origin, end, angle, radius * 0.219, radius * 0.159 + 0.087, tint)
            sprays(m, rng, end, 0.117 + 0.156 * radius, angle, tint, 6)
            for f0 in [0.318, 0.564, 0.78]:
                base = origin + arm * f0
                size = radius * (0.37 - 0.147 * f0)
                for side in (-1, 1):
                    for j0 in range(3):
                        bp = angle + side * (0.665 + j0 * 0.416)
                        out = base + p(bp, size, size * rng.uniform(-0.784, 0.584))
                        point = base + (0.46 + rng.uniform(-0.13, 0.14)) * (out - base)
                        half = p(bp + pi * 0.5, size * 0.225, 0)
                        mid = point + Vector((0, 0, size * 0.28))
                        m.mesh(
                            [base, point - half, mid, point + half, out],
                            [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)],
                            [shade(tint, rng.uniform(0.901, 1.419)) for _ in range(4)],
                        )
            for s in (-1, 1):
                k = angle + s * rng.uniform(0.726, 1.347)
                a = origin + arm * (0.486 + 0.119 * s)
                q = a + p(k, radius * 0.538, radius * rng.uniform(-0.267, 0.192))
                bough(m, rng, a, q, k, radius * 0.083, 0.096 + radius * 0.028, tint)
                sprays(m, rng, q, 0.102 + 0.137 * radius, k, tint, 4)
    tuft(m, rng, Vector((0, 0, tall - 0.463)), (0.316, 0.314, 0.763), leaf, 7, 3, 0.214, True)


def tree(m, lod, index):
    if index < 4:
        broadleaf(m, lod, index)
    else:
        fir(m, lod, index)
