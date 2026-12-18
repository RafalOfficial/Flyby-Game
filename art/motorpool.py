"""Three original road bodies for Carrara Sound. Forward is local +Y."""

from math import cos, pi, sin, tau

from coastlib import (
    LAMP,
    PAINT,
    black,
    blend,
    brass,
    bright,
    chrome,
    glass,
    ink,
    porcelain,
    rubber,
    sample,
    shade,
    steel,
    tail,
)

# Longitudinal stations give outer body width, shoulder and hood height.
CARS = [
    dict(
        name="Comet",
        paint=0xE7462B,
        radius=0.354,
        wheels=(-1.336, 1.399),
        hull=[
            (-2.272, 0.69, 0.65, 0.79),
            (-2.18, 0.934, 0.77, 0.897),
            (-1.945, 0.984, 0.799, 0.898),
            (-1.36, 1.019, 0.855, 0.893),
            (-0.92, 1.003, 0.844, 0.88),
            (-0.46, 0.985, 0.8, 0.842),
            (0.62, 0.956, 0.783, 0.837),
            (1.376, 0.994, 0.777, 0.844),
            (1.96, 0.944, 0.628, 0.689),
            (2.236, 0.827, 0.503, 0.596),
            (2.3, 0.51, 0.464, 0.543),
        ],
        cabin=[
            (-1.77, 0.711, 0.871, 0.517, 0.921),
            (-1.28, 0.804, 0.861, 0.584, 1.147),
            (-0.729, 0.823, 0.845, 0.63, 1.354),
            (-0.169, 0.811, 0.826, 0.638, 1.411),
            (0.22, 0.794, 0.812, 0.626, 1.385),
            (0.942, 0.748, 0.815, 0.58, 0.975),
            (1.116, 0.69, 0.81, 0.536, 0.856),
        ],
        post=-0.529,
    ),
    dict(
        name="Roamer",
        paint=0x218B8F,
        radius=0.407,
        wheels=(-1.42, 1.464),
        hull=[
            (-2.423, 0.84, 0.964, 1.04),
            (-2.319, 1.001, 1.031, 1.135),
            (-1.88, 1.006, 1.044, 1.138),
            (-0.89, 0.982, 1.035, 1.079),
            (0.785, 0.984, 0.992, 1.112),
            (1.561, 1.023, 0.981, 1.117),
            (2.184, 0.98, 0.939, 1.067),
            (2.365, 0.891, 0.827, 1.014),
        ],
        cabin=[
            (-2.291, 0.917, 1.067, 0.757, 1.252),
            (-2.127, 0.954, 1.098, 0.81, 1.697),
            (-1.94, 0.968, 1.074, 0.832, 1.783),
            (-0.673, 0.952, 1.05, 0.841, 1.825),
            (0.527, 0.933, 1.04, 0.81, 1.792),
            (1.208, 0.919, 1.06, 0.799, 1.176),
            (1.29, 0.877, 1.046, 0.727, 1.104),
        ],
        post=-0.347,
    ),
    dict(
        name="Ferry",
        paint=0xF5C462,
        radius=0.365,
        wheels=(-1.563, 1.52),
        hull=[
            (-2.583, 0.838, 0.872, 0.959),
            (-2.453, 0.974, 0.931, 1.105),
            (-1.992, 0.997, 0.98, 1.126),
            (1.545, 0.987, 0.966, 1.084),
            (2.188, 0.964, 0.863, 1.013),
            (2.513, 0.901, 0.823, 0.893),
            (2.571, 0.716, 0.807, 0.869),
        ],
        cabin=[
            (-2.547, 0.876, 0.87, 0.799, 1.902),
            (-2.427, 0.976, 0.957, 0.873, 2.093),
            (-2.158, 0.99, 0.958, 0.911, 2.161),
            (1.176, 0.976, 0.949, 0.894, 2.143),
            (1.423, 0.96, 0.966, 0.857, 2.003),
            (2.145, 0.891, 0.923, 0.748, 1.01),
        ],
        post=0.128,
    ),
]


def wheel(m, center, r, side, variant, lod):
    x, y, z = center
    axis = (side, 0, 0)
    if lod:
        m.rod((x - 0.178 * side, y, z), (x + 0.07 * side, y, z), r, rubber, n=9)
        m.rod((x + 0.07 * side, y, z), (x + 0.087 * side, y, z), r * 0.614, steel, n=8)
        return
    m.lathe(
        center,
        axis,
        [
            (-0.191, 0.87 * r),
            (-0.158, 0.993 * r),
            (-0.12, r),
            (0.028, r),
            (0.069, 0.968 * r),
            (0.083, 0.845 * r),
            (0.074, 0.676 * r),
        ],
        rubber,
        20,
    )
    m.lathe(
        center,
        axis,
        [(0.074, 0.716 * r), (0.085, 0.709 * r), (0.09, 0.639 * r), (0.068, 0.621 * r)],
        chrome,
        20,
        caps=False,
    )
    m.rod((x + 0.063 * side, y, z), (x + 0.069 * side, y, z), r * 0.641, 0x354151, n=20)
    m.rod((x + 0.071 * side, y, z), (x + 0.104 * side, y, z), r * 0.159, chrome, n=12)
    spokes = [7, 5, 6][variant]
    for j in range(spokes):
        a = tau * j / spokes
        rays = (0.241, -0.241) if variant == 0 else (0,)
        for skew in rays:
            m.beam(
                (x + 0.085 * side, y + 0.044 * sin(a), z + 0.044 * cos(a)),
                (x + 0.083 * side, y + r * 0.678 * sin(a + skew), z + r * 0.678 * cos(a + skew)),
                0.038,
                0.034 if variant == 0 else 0.058,
                chrome,
            )
    m.rod((x + 0.103 * side, y, z), (x + 0.108 * side, y, z), 0.032, black, n=9)


def automobile(m, lod, index):
    spec = CARS[index]
    paint = spec["paint"], PAINT
    hull = spec["hull"]
    roof = spec["cabin"]
    center = spec["post"]
    radius = spec["radius"]
    axles = spec["wheels"]
    rear, nose = hull[0][0], hull[-1][0]
    van = index == 2
    coupe = index == 0
    suv = index == 1
    low = lod == 2
    sill = 0.208 if not suv else 0.268
    arcs = []
    arch = radius + 0.071
    stations = set(row[0] for row in hull)
    if lod < 2:
        for hub in axles:
            arc = []
            for j in range(10 if lod == 0 else 6):
                a = (j / (9 if lod == 0 else 5)) * pi
                y = hub - arch * cos(a)
                z = radius + arch * sin(a)
                stations.add(y)
                arc.append((y, z))
            arcs.append(arc)
            stations.add(hub - arch - 0.035)
            stations.add(hub + arch + 0.035)
    lines = []
    for y in sorted(stations):
        w, s, h = sample(hull, y)
        base = sill
        for hub in axles:
            if abs(y - hub) < arch + 0.0001 and not low:
                base = radius + max(0, arch**2 - (y - hub) ** 2) ** 0.5
        if low:
            lines.append([(-w, y, base), (-w, y, h), (w, y, h), (w, y, base)])
            continue
        shoulder = max(base + 0.014, s)
        waist = max(base + 0.007, s - 0.189)
        half = [
            (0.807 * w, base),
            (0.968 * w, base + 0.012),
            (1.002 * w, waist),
            (0.994 * w, shoulder),
            (0.945 * w, max(h - 0.02, shoulder + 0.011)),
            (0.689 * w, h + 0.019),
        ]
        lines.append(
            [(x * side, y, z) for side in (-1, 1) for x, z in (half if side == -1 else reversed(half))]
        )

    def finish(j, i):
        if low:
            return paint
        return shade(paint, 0.66) if i in (0, 10, 11) else shade(paint, 0.915) if i in (1, 9) else paint

    m.skin(lines, finish, smooth=not low)
    # Wedge of safety glass wrapped by independently shaped pillars and roof.
    lines = []
    for y, w, z, a, b in roof:
        points = [(-w, y, z), (-a, y, b), (a, y, b), (w, y, z)]
        if lod == 0:
            points = [
                (-w, y, z),
                (-a - 0.016, y, b - 0.05),
                (-a, y, b),
                (-a * 0.55, y, b + 0.03),
                (a * 0.55, y, b + 0.03),
                (a, y, b),
                (a + 0.016, y, b - 0.05),
                (w, y, z),
            ]
        lines.append(points)

    def roofPaint(j, i):
        side = i in ([0, 6] if lod == 0 else [0, 2])
        if side and van and j == 0:
            return porcelain
        if side:
            return glass
        if (j == 0 or j >= len(roof) - 2 or coupe and j in [1, 4]) and i not in (7, 3 if lod else 7):
            return glass
        return porcelain if van else ink if suv else paint

    m.skin(lines, roofPaint, smooth=False)
    if low:
        for s in (-1, 1):
            for hub in axles:
                m.rod((0.85 * s, hub, radius), (1 * s, hub, radius), radius, rubber, n=6)
        for t, loc in [(-1, rear), (1, nose)]:
            m.box((0, loc + 0.021 * t, 0.649), (1.629, 0.061, 0.14), bright if t == 1 else tail)
        return
    for side in (-1, 1):
        for hub, arc in zip(axles, arcs):
            w = sample(hull, hub)[0]
            first = len(m.palette)
            wheel(m, ((w - 0.062) * side, hub, radius), radius, side, index, lod)
            # Keep the low five bits for the surface finish. Higher bits
            # identify the axle so the rims roll by the distance travelled.
            axle = 1 + index * 2 + int(hub > 0)
            if not lod:
                for face in range(first, len(m.palette)):
                    (tint, role), smooth = m.palette[face]
                    m.palette[face] = ((tint, role + 32 * axle), smooth)
            trim = ink if suv else paint
            if not lod:
                m.rail(
                    [((sample(hull, y)[0] * 0.987 + 0.014) * side, y, z + 0.013) for y, z in arc],
                    0.035 if suv else 0.022,
                    trim,
                    n=6,
                )
        m.box(
            (0.948 * side, 0.026, sill + 0.062),
            (0.065, axles[1] - axles[0] - arch * 2, 0.128),
            ink if not van else shade(paint, 0.7),
        )

        def sidePt(y, u, dx=0.016):
            w, z, a, b = sample(roof, y)
            return (side * (blend(w, a, u) + dx), y, blend(z, b, u))

        posts = [roof[0][0] + 0.03, roof[1][0], center, roof[-2][0] - 0.028, roof[-1][0] - 0.012]
        if suv:
            posts.insert(2, -1.462)
        if van:
            posts.insert(2, -1.21)
        for j, y in enumerate(posts):
            m.beam(
                sidePt(y, -0.045),
                sidePt(y, 1.005),
                0.072,
                0.068 if j > 1 else 0.141,
                ink if j == 2 else paint,
            )
        m.rail([sidePt(row[0], 0.987, 0.012) for row in roof], 0.036, porcelain if van else paint)
        if not lod:
            m.rail([sidePt(row[0], 0.055, 0.019) for row in roof], 0.0188, chrome)
            m.rail([sidePt(row[0], 0.939, 0.021) for row in roof], 0.018, ink)
            for y in [center - 0.14, center + 0.14] if not coupe else [center - 0.21]:
                w, s, h = sample(hull, y)
                m.box(((w + 0.015) * side, y, s - 0.086), (0.044, 0.188, 0.052), chrome, cut=0.02)
            for y in [center - 0.31, 0.828] if coupe else [center, -0.96, 1.01]:
                w, s, h = sample(hull, y)
                m.rail(
                    [
                        (side * (w + 0.006), y, s + 0.026),
                        (side * (w + 0.012), y, s - 0.127),
                        (side * (w - 0.008), y - 0.066, sill + 0.141),
                    ],
                    0.009,
                    shade(paint, 0.43),
                    5,
                )
            if suv:
                m.rail(
                    [
                        (side * 0.632, y, 1.799 + dz)
                        for y, dz in [(-1.94, -0.011), (-1.766, 0.089), (0.122, 0.113), (0.34, 0.006)]
                    ],
                    0.031,
                    chrome,
                )
            if van:
                m.rail([sidePt(row[0], 0.116, 0.017) for row in roof], 0.042, porcelain)
                m.box((side * 0.995, -0.518, 0.728), (0.05, 3.546, 0.09), porcelain)
        x = side * 1.092
        y = 0.724 if coupe else 1.604 if van else 0.949
        z = 0.968 if coupe else 1.229
        m.beam((side * 0.913, y, z - 0.122), (x, y, z), 0.048, 0.052, ink)
        m.box((x, y, z), (0.218, 0.135, 0.109 if coupe else 0.171), ink, cut=0.035)
        if not lod:
            m.box((x, y - 0.068, z), (0.175, 0.02, 0.081), chrome, cut=0.007)
    for t, edge in [(-1, rear), (1, nose)]:
        front = t > 0
        bumperZ = 0.304 if coupe else 0.416
        m.box((0, edge - 0.071 * t, bumperZ), (1.858, 0.229, 0.155), ink if not van else chrome, cut=0.1)
        m.box((0, edge + 0.016 * t, bumperZ + 0.138), (1.037, 0.117, 0.183), ink, cut=0.039)
        if not lod:
            for j in range(3):
                m.box((0, edge + 0.079 * t, bumperZ + 0.066 + 0.056 * j), (0.99, 0.026, 0.008), steel)
            m.box((0, edge + 0.095 * t, bumperZ + 0.138), (0.437, 0.035, 0.119), porcelain, cut=0.012)
            m.box((0, edge + 0.117 * t, bumperZ + 0.138), (0.294, 0.009, 0.048), 0x445473)
            m.box((-0.177, edge + 0.117 * t, bumperZ + 0.138), (0.044, 0.011, 0.106), 0x1D5794)
        for side in (-1, 1):
            lampZ = (0.565 if front else 0.73) if coupe else (0.839 if front else 0.91)
            lampY = edge - t * (0.096 if coupe and front else 0.037)
            lampX = 0.682 * side
            if van and front:
                m.rod(
                    (lampX, lampY - 0.019, lampZ - 0.036),
                    (lampX, lampY + 0.086, lampZ - 0.036),
                    0.145,
                    chrome,
                    n=12,
                )
                m.rod(
                    (lampX, lampY + 0.088, lampZ - 0.036),
                    (lampX, lampY + 0.102, lampZ - 0.036),
                    0.117,
                    bright,
                    n=12,
                )
            else:
                m.box((lampX, lampY, lampZ), (0.411, 0.131, 0.15 if not coupe else 0.11), ink, cut=0.047)
                m.box(
                    (lampX, lampY + t * 0.069, lampZ),
                    (0.37, 0.042, 0.084 if not coupe else 0.056),
                    bright if front else tail,
                    cut=0.018,
                )
            if not lod:
                m.box(
                    (lampX + side * 0.155, lampY + t * 0.083, lampZ - 0.042),
                    (0.053, 0.042, 0.028),
                    (0xF5AA37, LAMP),
                )
                if not front:
                    m.rod(
                        (0.741 * side, edge + 0.051, bumperZ - 0.059),
                        (0.741 * side, edge - 0.087, bumperZ - 0.059),
                        0.063,
                        steel,
                        n=10,
                    )
        if not lod:
            m.box((0, edge + 0.048 * t, bumperZ + 0.282), (0.103, 0.061, 0.051), brass, cut=0.03)
    if lod:
        return
    if coupe:
        for side in [-1, 1]:
            m.beam((side * 0.521, -1.997, 0.895), (side * 0.521, -2.131, 1.063), 0.053, 0.06, black)
            for j in range(3):
                m.box((side * 0.696, 1.33 + 0.075 * j, 0.864), (0.234, 0.032, 0.02), ink)
        m.box((0, -2.115, 1.066), (1.851, 0.18, 0.043), ink, cut=0.075)
    if van:
        for side in (-1, 1):
            m.box((0.401 * side, -2.548, 1.554), (0.732, 0.036, 0.549), ink, cut=0.017)
            m.box((0.401 * side, -2.57, 1.554), (0.661, 0.02, 0.468), glass)
            m.box((0.107 * side, -2.582, 1.172), (0.159, 0.066, 0.054), chrome)
            for z in [1.113, 1.818]:
                m.box((side * 0.784, -2.578, z), (0.096, 0.065, 0.08), steel)
        m.box((0, -2.563, 1.394), (0.021, 0.017, 0.925), ink)
        m.box((0, -2.528, 1.937), (0.362, 0.059, 0.058), tail)
        for j in range(6):
            m.box((-0.54 + 0.218 * j, -0.347, 2.164), (0.046, 2.621, 0.045), porcelain)
        for y in [-1.368, 0.435]:
            m.box((0, y, 2.227), (1.776, 0.084, 0.093), ink)
        for j in range(2):
            x = -0.444 + 0.824 * j
            board = 0x37A5BB if j else 0xFA704A
            m.skin(
                [
                    [
                        (x - w, u, z),
                        (x - w * 0.88, u, z + 0.098),
                        (x + w * 0.88, u, z + 0.098),
                        (x + w, u, z),
                        (x + w * 0.85, u, z - 0.023),
                        (x - w * 0.85, u, z - 0.023),
                    ]
                    for u, w, z in [
                        (-1.89, 0.129, 2.34),
                        (-1.56, 0.258, 2.33),
                        (-0.59, 0.281, 2.32),
                        (0.44, 0.271, 2.331),
                        (0.825, 0.181, 2.38),
                        (1.08, 0.015, 2.44),
                    ]
                ],
                board,
                smooth=True,
            )
            m.rail(
                [(x, -1.741, 2.442), (x, -0.61, 2.421), (x, 0.46, 2.433), (x, 0.825, 2.481)],
                0.021,
                porcelain,
                5,
            )
            for y in [-1.368, 0.435]:
                m.box((x, y, 2.472), (0.542, 0.074, 0.028), ink)
    if suv:
        m.box((0, -0.669, 1.862), (1.285, 1.557, 0.022), glass, cut=0.119)
        m.box((0, -2.269, 1.755), (1.853, 0.24, 0.065), ink, cut=0.109)
