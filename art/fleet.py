"""Original airframes for Flyby. Run with Blender 5.2 --background --factory-startup --python art/fleet.py
Model coordinates in metres, +Y forward and Z up. Nodes with hinge origins are animated in WebGL.
"""

import bpy
import bmesh
import json
from math import sin, cos, pi, tau, sqrt
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parents[1]
output = root / "public" / "fleet"
output.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Flyby • Airframes"
scene.unit_settings.system = "METRIC"
scene.render.engine = "CYCLES"
scene.render.fps = 60

C = "Paint"
I = "Porcelain"
K = "Ink"
A = "Aluminium"
B = "Black"
G = "Canopy"
W = "Walnut"
L = "Brass"
P = "Piping"
R = "Vermilion"
materials = {}


def material(name, color, rough=0.34, metal=0.12):
    mat = bpy.data.materials.new(name)
    materials[name] = mat
    mat.use_nodes = True
    v = tuple((int(color[i : i + 2], 16) / 255.0) ** 2.2 for i in (0, 2, 4)) + (1.0,)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = v
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    mat.diffuse_color = v
    mat.roughness = rough
    mat.metallic = metal


material(C, "f34819", 0.24, 0.32)
material(I, "fff7e6", 0.3, 0.15)
material(K, "152336", 0.31, 0.33)
material(A, "97a4ad", 0.26, 0.75)
material(B, "11161f", 0.63, 0.02)
material(G, "1c435f", 0.12, 0.6)
material(W, "965125", 0.48, 0.0)
material(L, "e1ac55", 0.3, 0.55)
material(P, "48505a", 0.42, 0.51)
material(R, "fa3018")
material("Port", "ff001b")
material("Starboard", "00f681")
material("Beacon", "ffefc0")
material("Burner", "fe7138")
material("Fabric", "efdcab", 0.82, 0.0)
material("Seat", "582c22", 0.69, 0.0)
material("Titanium", "60594f", 0.38, 0.72)
material("Steel", "343b48", 0.42, 0.61)
material("Heat", "a46b46", 0.38, 0.67)
material("Ochre", "ffbc38", 0.34, 0.25)
material("Shade", "bd3313", 0.34, 0.26)
material("Tint", "ff7545", 0.32, 0.23)
material("Birch", "daa667", 0.57, 0.03)
material("Spar", "665340", 0.73, 0.33)
material("Seam", "686b73", 0.41, 0.36)
material("Canvas", "fff0cc", 0.86, 0.0)
material("Copper", "e98745", 0.42, 0.52)


def lerp(a, b, t):
    return a + (b - a) * t


def between(a, b, n):
    return [lerp(a, b, i / n) for i in range(n + 1)]


def interp(keys, t):
    t = min(max(keys[0][0], t), keys[-1][0])
    for a, b in zip(keys, keys[1:]):
        if t <= b[0] + 1e-8:
            f = (t - a[0]) / (b[0] - a[0])
            return tuple(lerp(x, y, f) for x, y in zip(a[1:], b[1:]))
    return keys[-1][1:]


objects = {}
hinges = {}
profiles = {}
current_model = ""
part = None


def assembly(kind, side):
    return kind + ("L" if side < 0 else "R")


def group(name="Hull", origin=(0, 0, 0)):
    global part
    if name not in objects:
        objects[name] = [origin, [], [], []]
    part = objects[name]


def mesh(pts, faces, paint, smooth=True):
    origin, vs, fs, ms = part
    first = len(vs)
    vs.extend(pts)
    fs.extend([tuple(i + first for i in f) for f in faces])
    if isinstance(paint, str):
        paint = [paint] * len(faces)
    ms.extend([(m, smooth) for m in paint])


def grid(lines, paint, closed=True, caps=True, smooth=True):
    w = len(lines[0])
    h = len(lines)
    pts = [p for line in lines for p in line]
    faces = []
    colors = []
    for j in range(h - 1):
        for i in range(w - int(not closed)):
            a = j * w + i
            b = j * w + (i + 1) % w
            faces.append((a, b, b + w, a + w))
            colors.append(paint(j, i) if callable(paint) else paint)
    if caps:
        faces.extend([list(range(w - 1, -1, -1)), [w * (h - 1) + i for i in range(w)]])
        colors.extend([colors[0], colors[-1]])
    mesh(pts, faces, colors, smooth)


def tube(a, b, r, paint, r2=None, n=12, smooth=True):
    if r2 is None:
        r2 = r
    a, b = Vector(a), Vector(b)
    if (b - a).length < 1e-6:
        return
    q = (b - a).to_track_quat("Z", "Y")
    dirs = [q @ Vector((cos(i * tau / n), sin(i * tau / n), 0)) for i in range(n)]
    grid(
        [[tuple(p + d * rad) for d in dirs] for p, rad in ((a, r), (b, r2))],
        paint,
        smooth=smooth,
    )


def path(pts, r, m, n=7):
    # Sweep one continuous tube, parallel-transporting each section.
    # Using separate capped cylinders at every step wastes most of a seam.
    pts = [Vector(p) for p in pts]
    cross = (pts[1] - pts[0]).orthogonal().normalized()
    rows = []
    for i, p in enumerate(pts):
        tangent = (pts[min(len(pts) - 1, i + 1)] - pts[max(i - 1, 0)]).normalized()
        other = tangent.cross(cross).normalized()
        cross = other.cross(tangent).normalized()
        rows.append(
            [
                p + r * (cross * cos(j * tau / n) + other * sin(j * tau / n))
                for j in range(n)
            ]
        )
    grid(rows, m)


def egg(pos, size, paint, n=20, k=12):
    x, y, z = pos
    a, b, c = size
    grid(
        [
            [
                (x + a * sin(u) * cos(t), y + b * sin(u) * sin(t), z + c * cos(u))
                for t in between(0, tau, n)[:-1]
            ]
            for u in between(0.016, pi - 0.016, k)
        ],
        paint,
    )


def block(p, size, m, angle=0):
    a, b, c = (v * 0.5 for v in size)
    grid(
        [
            [
                (
                    p[0] + x * cos(angle) - y * sin(angle),
                    p[1] + y * cos(angle) + x * sin(angle),
                    p[2] + z,
                )
                for x, y in [(-a, -b), (a, -b), (a, b), (-a, b)]
            ]
            for z in (-c, c)
        ],
        m,
        smooth=False,
    )


def hoop(p, rad, r, m, normal=(0, 1, 0), n=32):
    q = Vector(normal).to_track_quat("Z", "Y")
    path(
        [
            Vector(p) + q @ Vector((rad * sin(t), rad * cos(t), 0))
            for t in between(0, tau, n)
        ],
        r,
        m,
    )


def body(keys, paint=C, x=0, n=40):
    # Station: longitudinal position, half breadth, half depth, local centre height.
    grid(
        [
            [(x + a * sin(t), y, c + b * cos(t)) for t in between(0, tau, n)[:-1]]
            for y, a, b, c in keys
        ],
        paint,
    )


def seam(keys, y, m=P, w=0.009, x=0):
    a, b, c = interp(keys, y)
    path([(x + a * sin(t), y, c + b * cos(t)) for t in between(0, tau, 40)], w, m)


def cabin(y, l, z, w, h, frame=K, split=True, x=0):
    group("Glass")

    def canopy(t, u, extra=0.0):
        return (
            x + (w + extra) * sin(t) * sin(u),
            y - l * cos(t),
            z + (h + extra) * sin(t) * cos(u) + 0.045 * cos(t),
        )

    grid(
        [
            [canopy(t, u) for u in between(-1.72, 1.72, 24)]
            for t in between(0.015, pi - 0.015, 24)
        ],
        G,
        False,
        False,
    )
    group("Frames")
    for s in [-1, 1]:
        path(
            [canopy(t, 1.458 * s, 0.009) for t in between(0.06, pi - 0.06, 26)],
            0.026,
            frame,
        )
        path([canopy(t, 1.28 * s, 0.009) for t in between(0.1, pi - 0.1, 26)], 0.009, A)
    for t in [0.86, 2.13] if split else [2.26]:
        path([canopy(t, u, 0.004) for u in between(-1.55, 1.55, 22)], 0.024, frame)
        path([canopy(t + 0.037, u, 0.002) for u in between(-1.55, 1.55, 22)], 0.009, A)
    group("Pilot")
    block((x, y - 0.38 * l, z + 0.03), (0.51, 0.21, 0.56), B)
    egg((x, y - 0.06 * l, z + 0.19 * h), (0.232, 0.165, 0.185), K)
    egg((x, y, z + 0.48 * h), (0.142, 0.167, 0.165), I)
    egg((x, y + 0.10, z + 0.51 * h), (0.151, 0.097, 0.083), B)
    for s in (-1, 1):
        egg((x + 0.145 * s, y, z + 0.47 * h), (0.038, 0.066, 0.075), K, 12, 8)
    group()


def prop(y, z, r, blades=3, x=0, paint=K, hub=C, label="", back=1):
    group("Prop" + label, (x, y, z))
    for j in range(blades):
        t = tau * j / blades

        def outline(h, width, offset):
            return [
                (
                    x + sin(t) * h * r + cos(t) * (cos(u) * width + offset) * r,
                    y + sin(u) * 0.021 + cos(u) * width * 0.22,
                    z + cos(t) * h * r - sin(t) * (cos(u) * width + offset) * r,
                )
                for u in between(0, tau, 12)[:-1]
            ]

        grid(
            [
                outline(h, w, o)
                for h, w, o in [
                    (0.09, 0.044, 0),
                    (0.32, 0.08, 0),
                    (0.79, 0.058, 0.021),
                    (0.87, 0.053, 0.024),
                    (0.90, 0.051, 0.026),
                    (0.975, 0.04, 0.034),
                    (1, 0.009, 0.042),
                ]
            ],
            lambda j, i: [paint, paint, paint, I, paint, "Brass"][j],
        )
    group("Wing" + label if label else "Nose")
    tube((x, y - back * 0.06, z), (x, y + back * 0.09, z), 0.167, K, 0.14, n=30)
    egg((x, y + 0.108 * back, z), (0.149, 0.239, 0.149), hub, 28)
    hoop((x, y + 0.12 * back, z), 0.148, 0.008, A, n=22)
    for a in between(0, tau, 8)[:-1]:
        tube(
            (x + 0.116 * sin(a), y + 0.229 * back, z + 0.116 * cos(a)),
            (x + 0.116 * sin(a), y + 0.241 * back, z + 0.116 * cos(a)),
            0.013,
            P,
            n=6,
        )
    group()


def wheel(x, y, z, r, hub, spokes=False):
    # Tyre cross-section with a recessed rim and concentric sidewall beads.
    def lathe(rows, mat):
        grid(
            [
                [
                    (x + r * dx, y + r * rad * cos(a), z + r * rad * sin(a))
                    for a in between(0, tau, 28)[:-1]
                ]
                for dx, rad in rows
            ],
            mat,
            caps=False,
        )

    lathe(
        [
            (-0.24, 0.59),
            (-0.301, 0.74),
            (-0.242, 0.91),
            (-0.12, 0.99),
            (0, 1),
            (0.12, 0.99),
            (0.242, 0.91),
            (0.301, 0.74),
            (0.24, 0.59),
        ],
        B,
    )
    for sign in (-1, 1):
        lathe(
            [
                (sign * 0.24, 0.61),
                (sign * 0.31, 0.58),
                (sign * 0.26, 0.48),
                (sign * 0.16, 0.47),
            ],
            A,
        )
        if spokes:
            for a in between(0, tau, 16)[:-1]:
                tube(
                    (x + r * 0.17 * sign, y, z),
                    (x + r * 0.113 * sign, y + r * 0.5 * sin(a), z + r * 0.5 * cos(a)),
                    0.008,
                    A,
                    n=4,
                )
        else:
            tube(
                (x + sign * 0.09 * r, y, z),
                (x + sign * 0.175 * r, y, z),
                0.51 * r,
                P,
                n=24,
            )
            for a in between(0, tau, 6)[:-1]:
                dy = r * 0.351 * cos(a)
                dz = r * 0.351 * sin(a)
                tube(
                    (x + sign * 0.166 * r, y + dy, z + dz),
                    (x + sign * 0.206 * r, y + dy, z + dz),
                    0.053 * r,
                    A,
                    n=6,
                )
        tube(
            (x + sign * r * 0.21, y, z),
            (x + sign * r * 0.346, y, z),
            r * 0.209,
            hub,
            r * 0.153,
            n=16,
        )
    tube((x - r * 0.234, y, z), (x + r * 0.234, y, z), r * 0.197, P, n=14)


def gear(x, y, z, r, fair=True, material=K):
    wheel(x, y, z, r, material, current_model == "Finch" and r > 0.2)
    if fair:
        egg((x, y - r * 0.27, z + 0.083), (r * 0.62, r * 1.98, r * 0.93), C)
        egg((x, y - r * 0.28, z + 0.061), (r * 0.637, r * 1.99, r * 0.31), I)


def lights(x, y, z):
    for sign, m in [(-1, "Port"), (1, "Starboard")]:
        group(assembly("Wing", sign))
        egg((sign * (x - 0.033), y - 0.038, z - 0.005), (0.064, 0.173, 0.051), K, 12, 6)
        egg((sign * x, y, z), (0.053, 0.102, 0.049), m, 12, 7)
    group()


# A swept NACA section cut into span stations. Paint breaks are part of the skin.
def foil(
    keys,
    side,
    colors,
    thick=0.118,
    vertical=False,
    tilt=0,
    rootx=0,
    extra=(),
    lines=True,
):
    length = keys[-1][0]
    stations = sorted(set([k[0] for k in keys] + list(extra)))
    chord = [
        0,
        0.006,
        0.02,
        0.046,
        0.078,
        0.115,
        0.16,
        0.224,
        0.32,
        0.45,
        0.57,
        0.67,
        0.734,
        0.755,
        0.765,
        0.8,
        0.86,
        0.93,
        0.987,
        1.0,
    ]

    def point(span, t, v=1, raise_by=0.0):
        lead, trail, z = interp(keys, span)
        depth = lead - trail
        section = (
            thick
            * 5
            * depth
            * (
                0.2969 * sqrt(t)
                - 0.126 * t
                - 0.3516 * t * t
                + 0.2843 * t**3
                - 0.1015 * t**4
            )
        )
        level = z + v * (section + raise_by)
        if vertical:
            return (rootx + tilt * span + level, lead - depth * t, span)
        return (side * span, lead - depth * t, level + 0.012 * depth * sin(t * pi))

    # Separate physical surfaces. Their pivots follow the non-orthogonal hinge
    # lines and are stored in glTF extras in the runtime coordinate system.
    kind = "rudder" if vertical else ("aileron" if length > 4 else "elevator")
    label = assembly(
        {"aileron": "Wing", "elevator": "Tail", "rudder": "Fin"}[kind], side
    )
    fraction = 0.755 if kind == "aileron" else 0.67
    inner = lerp(keys[0][0], length, 0.535 if kind == "aileron" else 0.178)
    outer = lerp(keys[0][0], length, 0.913 if kind == "aileron" else 0.895)
    leading = [a for a in chord if a <= fraction]
    aft = [fraction + 0.005] + [a for a in chord if a > fraction + 0.005]
    rim = [(k, 1) for k in leading] + [(k, -1) for k in leading[:0:-1]]
    trailing = [(k, 1) for k in aft] + [(k, -1) for k in aft[-2::-1]]
    spans = sorted(set(stations + [inner, outer]))

    def skin(locations, profile):
        def finish(j, i):
            a, b = profile[i]
            t = (a + profile[(i + 1) % len(profile)][0]) * 0.5
            s = (locations[j] + locations[j + 1]) * 0.5
            if lines and abs(t - fraction) < 0.012 and inner < s < outer:
                return P
            return colors(s, t, b) if callable(colors) else colors

        grid([[point(s, t, v) for t, v in profile] for s in locations], finish)

    if kind == "aileron":
        joint = 1.77 if current_model == "Vector" else min(0.885, length * 0.137)
        if side > 0:
            profiles[current_model.lower()].append(
                {"joint": round(joint, 4), "thickness": thick, "stations": keys}
            )
        group()
        base = [s for s in spans if s < joint] + [joint]
        skin(base, rim)
        skin(base, trailing)
        spans = [joint] + [s for s in spans if s > joint]
        group(assembly("Rupture", side))
        fracture(point, joint, side)
    group(label)
    skin(spans, rim)
    for selected in (
        [s for s in spans if s <= inner],
        [s for s in spans if s >= outer],
    ):
        skin(selected, trailing)
    moving = [s for s in spans if inner <= s <= outer]
    start = (Vector(point(inner, fraction)) + Vector(point(inner, fraction, -1))) * 0.5
    stop = (Vector(point(outer, fraction)) + Vector(point(outer, fraction, -1))) * 0.5
    axis = (stop - start).normalized()
    name = kind.capitalize() + ("L" if side < 0 else "R") + str(len(hinges))
    hinges[name] = {"axis": [axis.x, axis.z, -axis.y], "control": kind, "side": side}
    group(name, tuple(start))
    skin(moving, trailing)
    group(label)
    point.keys = keys
    return point


def fracture(p, joint, side):
    # A severed centre section retains two spars, a short torn skin and
    # dangling lines. The game reveals these pieces only after a separation.
    for i in range(13):
        t = i / 14 + 0.012
        end = joint + 0.08 + 0.33 * (sin(i * 18 + side) * 0.5 + 0.5)
        for v in (-1, 1):
            mesh(
                [
                    p(joint - 0.02, t, v),
                    p(joint - 0.02, t + 0.067, v),
                    p(end, t + 0.021, v, -0.033),
                ],
                [(0, 1, 2)],
                "Spar" if i % 2 else P,
                False,
            )
    for k, t in enumerate([0.21, 0.58]):
        a = 0.032 if current_model == "Vector" else 0.019
        for v in (-1, 1):
            path(
                [
                    p(joint - 0.096, t, v, -0.03),
                    p(joint + 0.27, t, v, -0.021),
                    p(joint + 0.535 - 0.23 * k, t + 0.035, v, -0.039),
                ],
                a,
                A,
                5,
            )
    for i in range(3):
        t = 0.33 + i * 0.063
        path(
            [
                p(joint - 0.047, t, -1, -0.078),
                p(joint + 0.19, t, -1, 0.067),
                p(joint + 0.31, t + 0.035, -1, 0.135 + i * 0.083),
            ],
            0.011,
            "Copper" if i else B,
            5,
        )


def aero_line(foil, start, end, t, r=0.006, m="Seam", v=1):
    path([foil(s, t, v, 0.003) for s in between(start, end, 18)], r, m, n=5)


def stripe(foil, t0, t1, s0, s1, shift, paint, v=1, raise_by=0.009):
    grid(
        [
            [foil(s + shift * (t - t0), t, v, raise_by) for s in (s0, s1)]
            for t in between(t0, t1, 22)
        ],
        paint,
        False,
        False,
    )


def roundel(foil, s, t, r, colors):
    def pt(x, y, h):
        a, b, _ = interp(foil.keys, s + x)
        return foil(s + x, t + y / (a - b), 1, h)

    for k, (ratio, m) in enumerate(colors):
        h = 0.009 + 0.003 * k
        row = [
            pt(r * ratio * sin(a), r * ratio * cos(a), h)
            for a in between(0, tau, 36)[:-1]
        ]
        # Concentric rings conform to the changing camber.
        for f in [0.5, 0.0]:
            inner = [
                pt(f * r * ratio * sin(a), f * r * ratio * cos(a), h)
                for a in between(0, tau, 36)[:-1]
            ]
            if f:
                grid([row, inner], m, caps=False)
                row = inner
            else:
                mesh(row + [pt(0, 0, h)], [(i, (i + 1) % 36, 36) for i in range(36)], m)


def inspection(foil, s, t, r, cap="Seam"):
    roundel(foil, s, t, r, [(1, K), (0.91, cap), (0.72, P), (0.62, A)])
    for a in between(0, tau, 6)[:-1]:
        a0, b0, _ = interp(foil.keys, s)
        x, y, z = foil(
            s + 0.81 * r * sin(a), t + 0.81 * r * cos(a) / (a0 - b0), 1, 0.018
        )
        tube((x, y, z - 0.005), (x, y, z + 0.004), 0.008, B, n=5)


def fasteners(surface, s0, s1, t, count=18, paint=P, r=0.009):
    for s in between(s0, s1, count):
        x, y, z = surface(s, t, 1, 0.005)
        tube((x, y, z - 0.008), (x, y, z + 0.002), r, paint, n=5)


def alloy_skin(wing, start, stop, hinges, fast=True):
    # Separate skins, riveted leading edges, chordwise ribs, flap actuators.
    aero_line(wing, start, stop, 0.115, 0.005)
    aero_line(wing, start, stop, 0.67, 0.004)
    aero_line(wing, start, stop, 0.224, 0.005, P, -1)
    if fast:
        fasteners(wing, start + 0.043, stop - 0.07, 0.122, round((stop - start) * 8))
        fasteners(
            wing,
            start + 0.043,
            stop - 0.07,
            0.665,
            round((stop - start) * 6),
            "Seam",
            0.007,
        )
    for s in hinges:
        a = wing(s, 0.706, -1, 0.01)
        b = wing(s, 0.79, -1, 0.093)
        c = wing(s, 0.945, -1, 0.006)
        path([a, b, c], 0.022, P)
        tube(b, c, 0.026, A, 0.013, n=7)
        egg(b, (0.036, 0.084, 0.032), K, 8, 4)


def fasten_body(stations, at, step=22, r=0.011, offset=0):
    a, b, z = interp(stations, at)
    for t in between(0, tau, step)[:-1]:
        tube(
            (offset + a * sin(t), at, z + b * cos(t)),
            (offset + (a + 0.009) * sin(t), at, z + (b + 0.009) * cos(t)),
            r,
            P,
            n=5,
        )


def wing_fence(point, loc, h, tilt, colors):
    # Winglet with a swept and tapered trailing edge.
    for i, paint in enumerate(colors):
        a = i / len(colors)
        b = (i + 1) / len(colors)

        def row(t):
            out = []
            for u in between(0, tau, 12)[:-1]:
                x, y, z = point(loc, 0.49 + 0.43 * cos(u))
                out.append(
                    (
                        x + tilt * t + sin(u) * 0.023,
                        y * (1 - 0.64 * t)
                        + (point(loc, 0.976)[1] - 0.12) * 0.64 * t
                        - 0.15 * t,
                        z + h * t,
                    )
                )
            return out

        grid([row(a), row(b)], paint)


def cutline(stations, m, phase, r=0.009, offset=0):
    for sign in (-1, 1):
        path(
            [
                (
                    offset + sign * (a + 0.002) * sin(phase),
                    y,
                    c + (b + 0.002) * cos(phase),
                )
                for y, a, b, c in stations
            ],
            r,
            m,
            5,
        )


def checkers(surface, start, stop, rows, cols, base=0, lift=0.006):
    for i in range(cols):
        for j in range(rows):
            if (i + j) % 2 == base:
                stripe(
                    surface,
                    j / rows,
                    (j + 1) / rows,
                    lerp(start, stop, i / cols),
                    lerp(start, stop, (i + 1) / cols),
                    0,
                    K,
                    raise_by=lift,
                )


def cockpit_details(y, z, width, height, brace):
    group("Pilot")
    # Headrest, harnesses and a framed, smoked visor.
    block((0, y - 0.352, z + 0.217), (0.427, 0.097, 0.325), K)
    for s in (-1, 1):
        path(
            [
                (s * 0.184, y - 0.278, z + 0.308),
                (s * 0.215, y - 0.112, z + 0.124),
                (s * 0.164, y + 0.157, z + 0.063),
            ],
            0.031,
            brace,
            6,
        )
        egg((s * 0.143, y - 0.042, z + height * 0.48), (0.047, 0.101, 0.101), P, 14, 9)
        tube(
            (s * 0.14, y - 0.089, z + height * 0.49),
            (s * 0.19, y - 0.089, z + height * 0.49),
            0.052,
            A,
            n=10,
        )
        tube(
            (s * 0.181, y + 0.016, z + height * 0.47),
            (s * 0.089, y + 0.159, z + height * 0.43),
            0.013,
            B,
            n=6,
        )
    group("Frames")
    for s in (-1, 1):
        tube(
            (s * width * 0.911, y - 0.396, z + 0.06),
            (s * width * 0.861, y + 0.238, z + 0.13),
            0.017,
            brace,
            n=7,
        )
    group()


def stripe_style(cuts, mats):
    def style(s, t, v):
        for cut, m in zip(cuts, mats):
            if s < cut:
                return m
        return mats[-1]

    return style


def wing_panel(surface, loc, first=0.044, last=0.754, color=P):
    path([surface(loc, t, 1, 0.002) for t in between(first, last, 14)], 0.004, color, 5)


def numeral(surface, digits, offset, center, height, m):
    segs = [
        "abcedf",
        "bc",
        "abged",
        "abgcd",
        "fgbc",
        "afgcd",
        "afgecd",
        "abc",
        "abcdefg",
        "abcdfg",
    ]

    # Coordinates on the upper surface, reading aft to forward.
    def stamp(x0, y0, x1, y1):
        points = []
        for i in range(7):
            y = lerp(y0, y1, i / 6)
            line = []
            for x in (x0, x1):
                s = offset + x * height
                lead, trail, _ = interp(surface.keys, s)
                line.append(
                    surface(
                        s,
                        (lead - center - height * (y - 0.5)) / (lead - trail),
                        1,
                        0.009,
                    )
                )
            points.append(line)
        grid(points, m, False, False, False)

    for k, d in enumerate(digits):
        x = 0.76 * k
        for letter in segs[int(d)]:
            if letter in "adg":
                y = {"a": 1.0, "d": 0.0, "g": 0.5}[letter]
                stamp(x, y - 0.07, x + 0.61, y + 0.07)
            else:
                x0 = x + (0.46 if letter in "bc" else 0)
                y0 = 0.5 if letter in "bf" else 0
                stamp(x0, y0, x0 + 0.15, y0 + 0.5)


def kestrel():
    group()
    hull = [
        (-4.21, 0.027, 0.068, 0.25),
        (-4.06, 0.092, 0.136, 0.251),
        (-3.74, 0.138, 0.199, 0.242),
        (-3.15, 0.198, 0.238, 0.222),
        (-2.31, 0.261, 0.322, 0.16),
        (-1.73, 0.344, 0.423, 0.114),
        (-1.32, 0.397, 0.471, 0.072),
        (-0.74, 0.44, 0.535, 0.037),
        (-0.21, 0.476, 0.58, 0.01),
        (0.65, 0.498, 0.565, -0.01),
        (1.24, 0.491, 0.539, 0.002),
        (1.55, 0.514, 0.537, 0.018),
        (1.84, 0.544, 0.527, 0.028),
        (2.09, 0.564, 0.5, 0.032),
        (2.31, 0.535, 0.489, 0.04),
        (2.44, 0.417, 0.403, 0.039),
        (2.51, 0.298, 0.301, 0.056),
    ]

    # Low-slung racing fuselage, ivory speed flash and a dark dorsal anti-glare panel.
    def livery(j, i):
        k = min(i, 63 - i)
        if k < 5 and j > 6:
            return K
        if k < 3 and j < 6:
            return I
        if 10 <= k < 14 or k == 17:
            return I
        if 14 <= k < 17 or k > 24:
            return K
        if k > 19:
            return "Shade"
        return C

    body(hull, livery, n=64)
    cutline(hull, I, 1.745, 0.014)
    cutline(hull, "Shade", 0.697, 0.009)
    for y in [-1.328, 0.961, 1.963, 2.38]:
        fasten_body(hull, y, 24)
    # Ram air scoop under the spinner with a rolled metal lip.
    group("Nose")
    body(
        [
            (1.014, 0.078, 0.09, -0.486),
            (1.43, 0.167, 0.122, -0.473),
            (1.982, 0.213, 0.18, -0.483),
            (2.28, 0.173, 0.125, -0.468),
        ],
        lambda j, i: K if i < 5 or i > 27 else C,
        n=32,
    )
    egg((0, 2.285, -0.465), (0.145, 0.026, 0.097), B)
    for i in range(-2, 3):
        tube((i * 0.041, 2.307, -0.517), (i * 0.041, 2.307, -0.416), 0.007, P, n=5)
    for y in [-3.88, -2.36, -1.34, 0.94, 1.98, 2.38]:
        seam(hull, y, P, 0.005)
    for y in [2.26, 2.30]:
        seam(hull, y, I, 0.013)
    for sign in (-1, 1):
        group("Nose")
        for i in range(5):
            y = 1.21 + 0.112 * i
            a, b, z = interp(hull, y)
            block((sign * (a - 0.006), y, z), (0.032, 0.041, 0.184), B, 0.0)
        for j in range(4):
            y = 1.02 + j * 0.19
            tube(
                (sign * 0.307, y, -0.398),
                (sign * 0.372, y - 0.134, -0.49),
                0.062,
                P,
                0.065,
            )
            tube(
                (sign * 0.372, y - 0.134, -0.49),
                (sign * 0.381, y - 0.153, -0.501),
                0.048,
                B,
            )
        egg((sign * 0.268, 2.411, 0.066), (0.172, 0.099, 0.133), K)
        egg((sign * 0.268, 2.432, 0.066), (0.156, 0.085, 0.111), B)
        for i in (-1, 0, 1):
            tube(
                (sign * 0.144, 2.503, 0.065 + 0.031 * i),
                (sign * 0.365, 2.495, 0.065 + 0.031 * i),
                0.008,
                P,
                n=5,
            )
        group(assembly("Gear", sign))
        # Streamlined spring leg, oleo collar and wheel spats.
        tube(
            (0.47 * sign, 0.514, -0.62),
            (0.81 * sign, 0.452, -0.889),
            0.101,
            I,
            0.082,
            n=10,
        )
        tube(
            (0.825 * sign, 0.438, -0.903),
            (0.932 * sign, 0.417, -0.99),
            0.083,
            "Ochre",
            0.073,
            n=10,
        )
        tube((0.24 * sign, 0.56, -0.39), (1.021 * sign, 0.421, -1.037), 0.096, K, 0.065)
        tube((0.25 * sign, 0.52, -0.421), (1.027 * sign, 0.397, -1.07), 0.07, A, 0.053)
        gear(1.043 * sign, 0.395, -1.132, 0.233)
    group()
    tube((0, -3.69, 0.13), (0, -3.958, -0.2), 0.033, P)
    gear(0, -3.954, -0.23, 0.104, False)
    cabin(-0.152, 1.355, 0.367, 0.442, 0.74, frame=K, split=False)
    cockpit_details(-0.152, 0.367, 0.442, 0.74, "Ochre")
    prop(2.655, 0.059, 1.165, 4, hub=I)
    # Wing span and thickness vary along the aerofoil. Coaming and inspection caps sit over the skin.
    keys = [
        (0.15, 1.24, -1.026, -0.197),
        (0.55, 1.22, -0.969, -0.176),
        (2.72, 1.018, -0.819, 0.015),
        (3.77, 0.801, -0.807, 0.114),
        (4.235, 0.664, -0.789, 0.174),
        (4.72, 0.469, -0.764, 0.241),
        (4.89, 0.372, -0.742, 0.288),
        (4.982, 0.314, -0.715, 0.314),
        (5.015, 0.256, -0.683, 0.334),
    ]
    for s in (-1, 1):
        panels = [
            0.625,
            0.704,
            1.27,
            1.61,
            1.864,
            2.268,
            2.756,
            3.102,
            3.335,
            3.515,
            3.601,
            3.707,
            3.919,
            4.102,
            4.51,
            4.602,
        ]

        def design(t, u, v):
            if t > 0.623 and t < 0.704:
                return K
            if t >= 4.602:
                return C
            if 3.101 < t < 3.335 or 3.515 < t < 3.601 or t > 4.51:
                return I
            if 3.335 < t < 3.707:
                return K
            if 3.707 < t < 4.51:
                return I if v > 0 else K
            if u > 0.765 and t > 2.66:
                return "Shade"
            if u < 0.077:
                return K
            if 0.078 < u < 0.115:
                return I
            if u > 0.765 and t < 2.28:
                return K
            return C

        wing = foil(keys, s, design, 0.127, extra=panels)
        alloy_skin(wing, 0.799, 4.866, [1.488, 2.425, 3.346, 4.279])
        checkers(wing, 3.707, 4.511, 6, 4)
        wing_fence(wing, 4.999, 0.35, s * 0.082, [C, I, K, K])
        stripe(wing, 0.184, 0.727, 0.82, 0.898, 0.16, I)
        stripe(wing, 0.184, 0.727, 0.927, 0.948, 0.16, K)
        for span in (1.14, 2.89):
            inspection(wing, span, 0.431, 0.073)
        # Thin, polished wing-root airfoil fairing.
        path(
            [
                wing(0.707 + 0.1 * sin(t * pi), t, 1, 0.009)
                for t in between(0.03, 0.76, 22)
            ],
            0.019,
            "Shade",
        )
        wing.keys = keys
        for t in (1.26, 2.26, 3.1, 4.61):
            wing_panel(wing, t)
        if s > 0:
            numeral(wing, "07", 1.492, 0.186, 0.806, I)
            tube((2.911, 0.662, 0.043), (2.911, 1.447, 0.043), 0.013, A, 0.008)
        else:
            # Three tapered racing bars on the port wing.
            for k in range(3):
                j = 1.29 + k * 0.34
                grid(
                    [
                        [
                            wing(j + t * 0.34 + o * (1.17 - t), t, 1, 0.012)
                            for o in (0, 0.247)
                        ]
                        for t in between(0.181, 0.696, 15)
                    ],
                    I,
                    False,
                    False,
                )
        for loc in (1.06, 2.56):
            x, y, z = wing(loc, 0.27, 1, 0.003)
            tube((x, y, z - 0.011), (x, y, z + 0.008), 0.053, P, n=16)
            tube((x, y, z + 0.008), (x, y, z + 0.011), 0.033, A, n=16)
        # Flap push rods
        for loc in (1.05, 2.06, 2.87, 4.44):
            path(
                [wing(loc, 0.66, -1), wing(loc, 0.75, -1, 0.057), wing(loc, 0.839, -1)],
                0.014,
                K,
            )
        tail = [
            (0.049, -2.65, -4.066, 0.237),
            (1.22, -3.1, -4.039, 0.26),
            (1.69, -3.332, -3.969, 0.275),
            (1.82, -3.416, -3.881, 0.284),
            (1.872, -3.536, -3.719, 0.287),
        ]
        tp = foil(
            tail,
            s,
            stripe_style([0.981, 1.205, 1.344, 1.405, 1.701], [C, I, K, I, C, K]),
            0.091,
            extra=[0.981, 1.205, 1.344, 1.405, 1.701],
        )
        wing_panel(tp, 0.984, 0.01, 0.98)
        aero_line(tp, 0.216, 1.69, 0.55, 0.005)
        fasteners(tp, 0.299, 1.566, 0.571, 10)
    fin = [
        (0.21, -2.46, -4.192, 0),
        (0.491, -2.939, -4.198, 0),
        (0.69, -3.14, -4.196, 0),
        (1.36, -3.517, -4.138, 0),
        (1.5, -3.68, -4.052, 0),
        (1.525, -3.83, -3.977, 0),
    ]
    foil(
        fin,
        1,
        stripe_style([0.942, 1.065, 1.212, 1.269, 1.47], [C, I, K, I, C, K]),
        0.115,
        True,
        extra=[0.942, 1.065, 1.212, 1.269, 1.47],
    )
    lights(5.04, 0.124, 0.368)
    group("FinR")
    egg((0, -3.896, 1.542), (0.034, 0.076, 0.031), "Port", 12, 6)
    egg((0, -4.209, 0.361), (0.04, 0.04, 0.04), "Beacon", 12, 6)
    group()
    tube((0, -1.841, 0.539), (0, -1.938, 0.862), 0.017, K, 0.008)
    tube((0, -1.845, 0.501), (0, -1.875, 0.605), 0.042, I, 0.027)


def powerplant(s):
    # Axial section of a low-bypass turbofan. Keep the exhaust hollow so
    # the iris and internal flame holders show parallax in a fly-around.
    x, z = 0.953 * s, -0.056
    group(assembly("Engine", s))

    def polar(y, r, a):
        return (x + r * sin(a), y, z + r * cos(a))

    def lathe(rows, mat, steps=56):
        grid(
            [[polar(y, r, t) for t in between(0, tau, steps)[:-1]] for y, r in rows],
            mat,
            caps=False,
        )

    lathe(
        [
            (-6.421, 0.579),
            (-6.359, 0.579),
            (-5.537, 0.723),
            (-5.426, 0.738),
            (-5.102, 0.77),
            (-4.946, 0.794),
            (-4.744, 0.793),
        ],
        lambda j, i: ["Titanium", "Steel", A, P, K, "Titanium"][j],
    )
    lathe(
        [
            (-6.421, 0.579),
            (-6.428, 0.533),
            (-6.28, 0.512),
            (-5.844, 0.535),
            (-5.611, 0.543),
        ],
        lambda j, i: ("Titanium" if j == 0 else P if i % 4 == 0 else B),
    )
    for k in range(24):
        phase = k * tau / 24
        # Overlapping variable-area nozzle petals, tapered ceramic liner
        # and a spine carried from each actuator to the trailing edge.
        rows = [
            (-5.406, 0.75, 0.128),
            (-5.613, 0.728, 0.117),
            (-6.296, 0.618, 0.106),
            (-6.4 - (k % 2) * 0.034, 0.587, 0.089),
        ]
        grid(
            [
                [polar(y, r + (1 - abs(q)) * 0.024, phase + q * w) for q in (-1, 0, 1)]
                for y, r, w in rows
            ],
            lambda j, i: "Titanium" if i == 0 else "Steel" if j == 2 else P,
            False,
            False,
            False,
        )
        path(
            [
                polar(-5.22, 0.793, phase),
                polar(-5.469, 0.792, phase),
                polar(-5.836, 0.708, phase),
            ],
            0.018,
            A,
            5,
        )
        path(
            [polar(-5.806, 0.702, phase), polar(-6.322, 0.627, phase)],
            0.012,
            "Titanium",
            5,
        )
        tube(polar(-5.332, 0.772, phase), polar(-5.332, 0.812, phase), 0.034, P, n=6)
        grid(
            [
                [polar(y, r, phase + w) for w in (-0.097, 0.097)]
                for y, r in [(-6.371, 0.537), (-6.161, 0.5), (-5.617, 0.526)]
            ],
            "Heat" if k % 3 == 0 else "Steel",
            False,
            False,
            False,
        )
        # Swirl vanes between the flame holder and central bullet.
        mesh(
            [
                polar(-5.657, 0.134, phase),
                polar(-5.671, 0.489, phase + 0.122),
                polar(-5.682, 0.489, phase + 0.246),
                polar(-5.703, 0.134, phase + 0.144),
            ],
            [(0, 1, 2, 3)],
            "Heat",
            False,
        )
    tube((x, -5.585, z), (x, -5.62, z), 0.553, B, n=44)
    for i, r in enumerate([0.162, 0.289, 0.416, 0.493]):
        hoop((x, -5.722 - i * 0.043, z), r, 0.019, "Burner", n=44)
    for i in range(12):
        a = tau * i / 12
        tube(
            polar(-5.972, 0.122, a),
            polar(-5.887, 0.519, a + 0.042),
            0.012,
            "Titanium",
            n=5,
        )
    lathe(
        [(-5.623, 0.152), (-5.921, 0.134), (-6.058, 0.083), (-6.133, 0.008)],
        "Titanium",
        28,
    )
    lathe([(-5.213, 0.783), (-5.192, 0.791), (-5.162, 0.783)], A)
    for i in range(3):
        hoop((x, -5.02 + i * 0.086, z), 0.796, 0.014, "Titanium", n=36)


def intake(s):
    # A raked, chamfered aperture below the strake. Splitter, inner ramp,
    # dark duct walls and a recessed compressor face all sit at different depths.
    def ring(y, scale=1, shift=0):
        section = [
            (-0.522, 0.591),
            (0.461, 0.493),
            (0.676, 0.326),
            (0.589, -0.369),
            (0.378, -0.519),
            (-0.421, -0.596),
            (-0.629, -0.425),
            (-0.626, 0.394),
        ]
        return [
            (
                s * (1.231 + a * scale + shift),
                y + 0.32 * b + 0.19 * a,
                -0.291 + b * scale,
            )
            for a, b in section
        ]

    group()
    grid(
        [
            ring(-1.59, 1.21, -0.169),
            ring(0.126, 1.126, -0.038),
            ring(1.76, 1.026),
            ring(2.214),
            ring(2.343, 0.997),
        ],
        lambda j, i: A if j == 3 else K if i in (0, 7) else "Shade" if i > 2 else C,
        caps=False,
        smooth=False,
    )
    grid(
        [
            ring(2.343, 0.997),
            ring(2.337, 0.911),
            ring(2.171, 0.889),
            ring(1.216, 0.816),
            ring(0.813, 0.85),
        ],
        lambda j, i: P if j == 0 else "Steel" if j == 1 else B,
        caps=False,
        smooth=False,
    )
    mesh(ring(0.814, 0.85), [tuple(range(8))], B, False)
    for j in range(3):
        block(
            (s * 1.22, 1.306 + j * 0.142, 0.041 - 0.101 * j),
            (0.981, 0.175, 0.038),
            P,
            -s * 0.105,
        )
    block((s * 0.735, 2.073, -0.16), (0.069, 1.163, 1.209), K, 0.097 * s)
    for i in range(5):
        block((s * 0.766, 2.565, -0.481 + 0.132 * i), (0.077, 0.044, 0.024), A)
    # A shoulder vent bank above the main intake lip.
    for j in range(6):
        block((s * 1.24, 2.227 - j * 0.09, 0.331), (0.536, 0.037, 0.023), K, -s * 0.284)


def vector():
    # Vector F-12. Long, fine nose, chine shoulders and a blended twin-engine
    # centrebody. Planform and both nacelles are built from station sections.
    group()
    fus = [
        (-5.891, 0.136, 0.116, 0.032),
        (-5.448, 0.284, 0.237, 0.047),
        (-4.896, 0.508, 0.324, 0.066),
        (-3.877, 0.827, 0.493, 0.054),
        (-2.486, 1.047, 0.648, 0.075),
        (-1.026, 1.136, 0.743, 0.073),
        (0.398, 1.157, 0.802, 0.059),
        (1.922, 1.067, 0.803, 0.086),
        (2.964, 0.854, 0.768, 0.071),
        (3.851, 0.763, 0.712, 0.015),
        (4.586, 0.731, 0.624, -0.044),
        (5.16, 0.644, 0.577, -0.093),
        (5.634, 0.558, 0.511, -0.112),
        (6.52, 0.397, 0.355, -0.162),
        (7.305, 0.198, 0.177, -0.226),
        (7.924, 0.025, 0.023, -0.243),
    ]

    def skin(j, i):
        k = min(i, 63 - i)
        if j >= 12:
            return P if k < 21 else "Steel"
        if j < 2:
            return "Steel"
        if k < 5 and j >= 7:
            return K
        if k <= 2 and j < 6:
            return "Shade"
        if k > 23:
            return "Tint"
        if k > 16:
            return "Shade"
        return C

    body(fus, skin, n=64)
    for k in (-4.886, -3.95, -2.131, -0.669, 1.286, 2.77, 4.59, 5.63):
        seam(fus, k, P, 0.009)
    for k in (-2.167, 1.291, 4.62, 5.584):
        fasten_body(fus, k, 24, 0.013)
    cutline(fus, "Steel", 1.33, 0.012)
    cutline(fus, "Seam", 2.032, 0.012)
    tube((0, 7.898, -0.241), (0, 8.29, -0.247), 0.024, A, 0.006, n=10)
    # Conformal spine and bubble canopy.
    body(
        [
            (-4.332, 0.079, 0.047, 0.481),
            (-3.018, 0.283, 0.187, 0.565),
            (-1.613, 0.346, 0.239, 0.664),
            (-0.11, 0.491, 0.261, 0.687),
            (1.247, 0.576, 0.322, 0.702),
            (2.043, 0.556, 0.281, 0.707),
        ],
        lambda j, i: P if j < 1 else "Shade" if i < 9 or i > 30 else C,
    )
    cabin(2.777, 1.989, 0.616, 0.674, 0.928, K, False)
    cockpit_details(2.777, 0.616, 0.674, 0.928, K)
    for s in (-1, 1):
        # Leading-edge extensions and broad, shaded wing glove.
        chine = [
            (5.704, 0.511, 0.047, -0.147),
            (4.858, 0.869, 0.092, -0.008),
            (3.677, 1.176, 0.126, 0.165),
            (2.831, 1.666, 0.143, 0.223),
            (1.249, 2.294, 0.213, 0.206),
            (0.083, 2.653, 0.251, 0.173),
            (-1.386, 2.866, 0.271, 0.13),
            (-3.684, 2.496, 0.162, 0.097),
            (-4.617, 1.914, 0.114, 0.068),
            (-5.071, 1.53, 0.059, 0.072),
        ]

        def broad(y, w, h, z):
            return [
                (s * (0.22 + (w - 0.22) * a), y, z + h * b)
                for a, b in [
                    (0, 1.177),
                    (0.55, 0.938),
                    (0.942, 0.329),
                    (1, 0),
                    (0.936, -0.261),
                    (0.458, -1.47),
                    (0, -1.21),
                ]
            ]

        grid(
            [broad(*row) for row in chine],
            lambda j, i: "Shade" if i in (0, 4) else "Seam" if i in (2, 3) else C,
            smooth=False,
        )
        path([(s * w, y, z) for y, w, h, z in chine[:5]], 0.024, "Seam", 6)
        for k in range(3):
            block(
                (s * (0.986 + 0.048 * k), 3.676 - 0.115 * k, 0.258),
                (0.184, 0.046, 0.026),
                K,
                0.393 * s,
            )
        x = s * 0.953
        nac = [
            (-5.012, 0.794, 0.794, -0.056),
            (-4.682, 0.81, 0.834, -0.052),
            (-4.15, 0.843, 0.89, -0.035),
            (-3.063, 0.878, 0.931, -0.013),
            (-1.888, 0.942, 0.956, -0.021),
            (-0.671, 0.949, 0.926, -0.039),
            (0.68, 0.846, 0.832, -0.058),
            (1.186, 0.778, 0.743, -0.152),
        ]
        body(
            nac,
            lambda j, i: "Steel"
            if j < 1
            else "Shade"
            if (12 < i < 34 or j in (1, 3) and i < 6)
            else C,
            x,
            n=48,
        )
        for k in (-4.513, -4.076, -2.449, -1.026):
            seam(nac, k, P, 0.012, x)
        for k in (-4.484, -2.473):
            fasten_body(nac, k, 18, 0.014, x)
        intake(s)
        powerplant(s)
        group()
        for i in range(9):
            y = -3.977 + 0.151 * i
            a, b, z = interp(nac, y)
            block((x, y, z + b - 0.007), (0.447, 0.096, 0.033), K, -0.165 * s)
            block(
                (x, y + 0.036, z + b + 0.004), (0.452, 0.021, 0.036), "Seam", -0.165 * s
            )
        for i in range(3):
            y = -2.271 + 0.587 * i
            a, b, z = interp(nac, y)
            block(
                (x - 0.17 * s, y, z + b - 0.017),
                (0.247, 0.491, 0.024),
                "Tint" if i == 0 else P,
            )
        # Trapezoidal wing with clipped tip and an outboard instrumentation rail.
        keys = [
            (0.416, 3.349, -4.279, 0.127),
            (1.8, 1.993, -4.144, 0.125),
            (2.32, 1.355, -4.069, 0.126),
            (3.884, -0.206, -3.841, 0.134),
            (5.762, -1.972, -3.454, 0.174),
            (6.023, -2.241, -3.361, 0.193),
        ]

        def design(t, u, v):
            if t > 5.746:
                return K
            if u < 0.046:
                return P
            if u < 0.078:
                return "Tint"
            if v < 0:
                return "Tint" if u < 0.67 else "Shade"
            if u > 0.765:
                return P if t > 4.936 else "Shade"
            if 5.433 < t < 5.507:
                return "Ochre"
            if 5.507 < t < 5.746:
                return K
            if (
                t < 2.87
                and u > 0.45
                or 4.191 < t < 4.65
                and 0.115 < u < 0.32
                or 3.282 < t < 4.191
                and u > 0.57
            ):
                return "Shade"
            if 2.87 < t < 3.282 and 0.16 < u < 0.32 or 4.936 < t < 5.434 and u > 0.45:
                return "Tint"
            return C

        wing = foil(
            keys,
            s,
            design,
            0.069,
            extra=[2.534, 2.87, 3.282, 3.751, 4.191, 4.65, 4.936, 5.433, 5.507, 5.746],
        )
        alloy_skin(wing, 2.003, 5.788, [2.32, 3.7, 4.932, 5.399])
        for a in (2.51, 2.874, 3.753, 4.652, 5.405):
            wing_panel(wing, a, 0.043, 0.746)
        inspection(wing, 2.682, 0.556, 0.116)
        inspection(wing, 4.656, 0.443, 0.078)
        for a in (3.162, 4.396, 5.164):
            x0, y0, z0 = wing(a, 0.58, -1)
            body(
                [
                    (y0 - 1.42, 0.006, 0.014, z0 - 0.05),
                    (y0 - 0.55, 0.09, 0.134, z0 - 0.034),
                    (y0 + 0.473, 0.103, 0.119, z0 - 0.07),
                    (y0 + 0.783, 0.019, 0.045, z0 - 0.036),
                ],
                "Shade",
                x0,
                n=12,
            )
        # Stencilling, access walks and paired warning bars.
        for j in range(7):
            stripe(
                wing,
                0.451 + 0.037 * j,
                0.462 + 0.037 * j,
                2.191,
                2.405,
                0.0,
                "Ochre",
                raise_by=0.015,
            )
        if s > 0:
            numeral(wing, "12", 3.073, -1.865, 1.016, I)
        else:
            for j in range(3):
                stripe(
                    wing,
                    0.301,
                    0.61 - j * 0.066,
                    3.067 + 0.327 * j,
                    3.263 + 0.327 * j,
                    1.176,
                    I,
                )
        x = s * 5.961
        tube((x, -3.714, 0.188), (x, -1.849, 0.188), 0.103, K, 0.119, n=12)
        tube((x, -1.849, 0.188), (x, -1.397, 0.188), 0.119, "Seam", 0.007, n=12)
        for y in (-3.456, -2.085):
            tube((x, y, 0.188), (x, y + 0.081, 0.188), 0.121, "Ochre", n=12)

        # Separate, negative-dihedral tailplanes and outward-canted stabilisers.
        tail = foil(
            [
                (1.526, -4.197, -5.051, -0.017),
                (1.639, -3.985, -6.397, -0.063),
                (1.803, -3.608, -6.628, -0.114),
                (3.477, -5.263, -7.017, -0.348),
                (3.809, -5.677, -6.953, -0.406),
            ],
            s,
            lambda a, b, c: K
            if a > 3.64
            else "Shade"
            if b > 0.67
            else P
            if b < 0.078
            else C,
            0.066,
            extra=[1.684, 2.351, 3.126, 3.64],
        )
        aero_line(tail, 1.738, 3.592, 0.225, 0.011)
        aero_line(tail, 1.884, 3.509, 0.648, 0.007)
        for t in (2.242, 3.197):
            wing_panel(tail, t, 0.038, 0.941)
        stripe(tail, 0.063, 0.621, 3.077, 3.178, 0.32, "Ochre")
        stripe(tail, 0.063, 0.621, 3.186, 3.563, 0.32, K)
        fin = foil(
            [
                (0.125, -0.783, -5.044, 0),
                (0.594, -1.428, -5.292, 0),
                (0.964, -2.116, -5.375, 0),
                (2.665, -3.561, -5.409, 0),
                (3.101, -3.946, -5.289, 0),
                (3.159, -4.016, -5.209, 0),
            ],
            s,
            lambda t, u, v: "Ochre"
            if 2.596 < t < 2.716
            else K
            if t > 2.716 or u < 0.078
            else "Shade"
            if u > 0.675
            else C,
            0.077,
            True,
            s * 0.317,
            s * 1.164,
            extra=[1.162, 2.596, 2.716, 3.016],
        )
        for v in [-1, 1]:
            for t in (0.205, 0.63):
                path(
                    [fin(y, t, v, 0.006 * v * s) for y in between(1.05, 2.658, 14)],
                    0.008,
                    P,
                    n=5,
                )
            # Flight crest on each side of both fins.
            for k in range(3):
                grid(
                    [
                        [
                            fin(
                                1.607 + k * 0.241 + t * 0.463 + o,
                                0.192 + t * 0.452,
                                v,
                                v * s * 0.011,
                            )
                            for o in (0, 0.125 - 0.052 * t)
                        ]
                        for t in between(0, 1, 16)
                    ],
                    I,
                    False,
                    False,
                )
        x, y, z = fin(3.083, 0.422)
        tube((x, y - 0.842, z), (x, y + 0.662, z), 0.066, K, 0.059, n=12)
        tube((x, y + 0.662, z), (x, y + 0.87, z), 0.064, P, 0.003, n=12)
        egg((x, y - 0.808, z + 0.036), (0.051, 0.116, 0.048), "Beacon", n=10, k=6)
        for level in (0.88, 1.117, 2.411):
            a = fin(level, 0.964)
            tube(a, (a[0], a[1] - 0.361, a[2]), 0.018, A, 0.008, n=5)
    lights(6.018, -2.171, 0.258)
    # Aft keel, dorsal datalink fairing and tail strobe.
    egg((0, -5.881, 0.033), (0.081, 0.056, 0.059), "Port", 12, 7)
    for y, h in ((-0.238, 0.479), (-1.313, 0.236)):
        grid(
            [
                [
                    (a, y + b, 0.803)
                    for a, b in [
                        (-0.042, 0.206),
                        (0.042, 0.206),
                        (0.043, -0.27),
                        (-0.043, -0.27),
                    ]
                ],
                [
                    (a, y + b, 0.914 + h)
                    for a, b in [
                        (-0.016, -0.189),
                        (0.016, -0.189),
                        (0.016, -0.304),
                        (-0.016, -0.304),
                    ]
                ],
            ],
            K,
            smooth=False,
        )
    tube((0, -5.63, -0.106), (0, -3.12, -0.62), 0.095, P, 0.061, n=8)
    group("Undercarriage", (0, 0, -0.38))
    for s in (-1, 1):
        tube((s * 0.78, -1.331, -0.393), (s * 1.63, -1.741, -1.569), 0.115, A, 0.086)
        tube((s * 1.224, -0.22, -0.32), (s * 1.63, -1.741, -1.569), 0.056, P)
        tube((s * 1.382, -1.607, -1.224), (s * 1.416, -1.694, -1.476), 0.069, A)
        block((s * 1.842, -1.674, -1.246), (0.057, 1.107, 0.419), "Shade")
        gear(s * 1.67, -1.741, -1.574, 0.408, False)
    tube((0, 3.218, -0.393), (0, 3.077, -1.651), 0.089, A)
    tube((0, 2.346, -0.565), (0, 3.091, -1.373), 0.061, P)
    for s in (-1, 1):
        gear(s * 0.123, 3.077, -1.651, 0.332, False)
        tube((s * 0.072, 3.131, -1.251), (s * 0.072, 3.277, -1.251), 0.066, "Beacon")
    group()


def finch():
    # Open cockpit parasol, birch ribs, exposed longerons and wire bracing.
    group()
    body(
        [
            (-1.236, 0.07, 0.077, 0.009),
            (-0.81, 0.241, 0.205, -0.07),
            (-0.52, 0.342, 0.34, -0.096),
            (0.34, 0.401, 0.427, -0.118),
            (0.883, 0.382, 0.398, -0.113),
            (1.079, 0.341, 0.366, -0.131),
            (1.198, 0.263, 0.299, -0.127),
            (1.28, 0.182, 0.214, -0.121),
        ],
        lambda j, i: "Birch"
        if j < 2 or j == 5
        else I
        if i < 4 or i > 35 or min(i, 39 - i) == 11
        else "Shade"
        if 13 < i < 26
        else C,
    )
    for side in (-1, 1):
        group()
        a, b, c = (
            (side * 0.25, -0.625, 0.123),
            (side * 0.032, -3.94, 0.188),
            (side * 0.212, -0.558, -0.32),
        )
        for p, q in ((a, b), (b, c)):
            tube(p, q, 0.051, W, 0.024)
        nodes = lambda p, q, f: tuple(lerp(x, y, f) for x, y in zip(p, q))
        for i in range(7):
            path(
                [nodes(a, b, i / 7), nodes(c, b, i / 7), nodes(a, b, (i + 1) / 7)],
                0.016,
                "Birch",
            )
            path([nodes(c, b, i / 7), nodes(a, b, (i + 1) / 7)], 0.009, K)
            p = nodes(a, b, i / 7)
            egg(p, (0.046, 0.058, 0.044), L, 8, 4)
            if side == 1:
                tube(p, (-p[0], p[1], p[2]), 0.018, A, n=6)
        # Two visibly separate longitudinal stringers and an external fuel line.
        path(
            [
                (side * 0.21, -0.941, 0.077),
                (side * 0.352, -0.45, 0.088),
                (side * 0.393, 0.284, 0.116),
                (side * 0.373, 0.881, 0.093),
                (side * 0.291, 1.083, 0.062),
            ],
            0.038,
            W,
        )
        path(
            [
                (side * 0.276, -0.755, 0.056),
                (side * 0.381, -0.246, -0.076),
                (side * 0.411, 0.627, -0.092),
                (side * 0.342, 1.181, -0.126),
            ],
            0.013,
            L,
        )
        group(assembly("Wing", side))
        tube((side * 0.283, -0.464, 0.071), (side * 0.565, -0.548, 1.073), 0.033, K)
        tube((side * 0.265, 0.636, 0.046), (side * 0.542, 0.967, 1.073), 0.034, A)
        tube((side * 0.239, 0.164, -0.413), (side * 2.941, 0.885, 1.29), 0.032, W)
        tube((side * 0.239, -0.241, -0.321), (side * 2.941, -0.422, 1.29), 0.029, W)
        tube((side * 2.941, -0.426, 1.293), (side * 0.258, 0.09, -0.334), 0.011, P)
        for y in (-0.424, 0.878):
            tube(
                (side * 2.941, y, 1.264),
                (side * 4.738, y * 0.561, 1.415),
                0.013,
                A,
                n=6,
            )
            tube(
                (side * 1.852, y * 0.644, 0.687),
                (side * 1.852, y * 0.751, 1.191),
                0.024,
                "Birch",
                n=8,
            )
            tube(
                (side * 2.637, y * 0.909, 1.091),
                (side * 2.979, y, 1.273),
                0.049,
                L,
                0.033,
                n=8,
            )
        tube((side * 1.85, 0.662, 1.142), (side * 1.85, -0.264, 0.676), 0.011, P, n=6)
        group(assembly("Gear", side))
        tube(
            (side * 0.23, 0.426, -0.348), (side * 0.956, 0.37, -1.003), 0.061, P, 0.045
        )
        tube((side * 0.222, -0.35, -0.3), (side * 0.956, 0.37, -1.003), 0.041, A)
        gear(side * 0.97, 0.37, -1.005, 0.296, False, L)
        for k in range(5):
            tube(
                (side * (0.785 + 0.021 * k), 0.341, -0.855 - 0.019 * k),
                (side * (0.803 + 0.021 * k), 0.35, -0.873 - 0.019 * k),
                0.081,
                "Fabric",
                n=7,
            )
        keys = [
            (0.0, 1.065, -0.38, 1.052),
            (0.474, 1.074, -0.521, 1.051),
            (0.851, 1.074, -0.839, 1.065),
            (2.851, 1.018, -0.847, 1.238),
            (4.281, 0.838, -0.819, 1.36),
            (4.761, 0.679, -0.78, 1.47),
            (5.033, 0.524, -0.697, 1.587),
            (5.182, 0.336, -0.535, 1.668),
            (5.241, 0.135, -0.312, 1.716),
        ]

        def finish(t, u, v):
            if t > 4.901 or t < 0.821 or 3.64 < t < 4.419:
                return C
            if 3.458 < t < 3.64 or t > 4.568:
                return "Fabric"
            if u < 0.046:
                return W
            if u < 0.078 or u > 0.931:
                return "Birch"
            if u > 0.765:
                return "Fabric"
            return "Canvas" if int(t * 3.571) % 2 == 0 else "Fabric"

        top = foil(
            keys,
            side,
            finish,
            0.122,
            extra=[0.28 * k for k in range(1, 18)]
            + [0.821, 3.458, 3.64, 4.419, 4.568, 4.901],
        )
        # Fabric over ribs, stitched tape and paired king-post flying wires.
        for k in range(17):
            u = 0.28 + k * 0.28
            if u > 0.72:
                path(
                    [top(u, t, 1, 0.004) for t in between(0.03, 0.93, 16)],
                    0.009,
                    "Birch" if u < 3.62 else "Shade",
                    5,
                )
                path(
                    [top(u, t, -1, 0.002) for t in between(0.02, 0.77, 12)], 0.008, W, 5
                )
            for t in [0.14, 0.58]:
                if u > 0.72:
                    tube(top(u, t, 1), top(u, t, 1, 0.026), 0.019, L, n=6)
        aero_line(top, 0.762, 5.206, 0.581, 0.009, "Birch")
        for y in (0.017, 0.63):
            tube((side * 0.554, y, 1.105), (side * 0.254, 0.371, 1.872), 0.024, W, n=8)
            tube((side * 0.254, 0.371, 1.872), (side * 3.327, y, 1.395), 0.008, P, n=6)
        egg((side * 0.254, 0.371, 1.872), (0.042, 0.056, 0.042), L, 8, 6)
        tube((side * 0.254, 0.371, 1.872), (0, 0.371, 1.872), 0.019, L, n=8)
        for i in range(3):
            stripe(top, 0.028, 0.964, 3.789 + i * 0.141, 3.85 + i * 0.141, 0.11, I)
        roundel(
            top, 2.644, 0.362, 0.424, [(1, C), (0.861, I), (0.676, "Shade"), (0.312, L)]
        )
        group(assembly("Tail", side))
        foil(
            [
                (0.009, -3.037, -4.171, 0.184),
                (1.015, -3.222, -4.11, 0.217),
                (1.507, -3.498, -3.93, 0.268),
                (1.61, -3.68, -3.709, 0.276),
            ],
            side,
            stripe_style([0.934, 1.16], ["Fabric", I, C]),
            0.106,
            extra=[0.934, 1.16],
        )
        tube((side * 1.126, -3.731, 0.249), (0, -3.67, 1.129), 0.01, A)
        tube((side * 0.371, -0.41, 0.016), (side * 1.012, -3.561, 0.213), 0.009, P)
    group()
    tube((-0.971, 0.37, -1.003), (0.971, 0.37, -1.003), 0.043, A)
    gear(0, -3.841, -0.065, 0.115, False)
    tube((0, -3.81, 0.16), (0, -3.84, -0.066), 0.025, K)
    foil(
        [
            (0.12, -3.036, -4.13, 0),
            (0.841, -3.276, -4.182, 0),
            (1.26, -3.721, -4.11, 0),
            (1.33, -3.892, -3.98, 0),
        ],
        1,
        stripe_style([0.68, 0.846], ["Fabric", I, C]),
        0.109,
        True,
        extra=[0.68, 0.846],
    )
    group()
    # Open wood cockpit with short brass windscreen, map tube and leather coaming.
    egg((0, 0.332, 0.216), (0.355, 0.651, 0.121), "Seat")
    egg((0, 0.322, 0.24), (0.321, 0.588, 0.123), B)
    group("Glass")
    grid(
        [
            [
                (
                    0.322 * cos(a) * (1 - 0.18 * t),
                    0.662 + 0.304 * sin(a) - 0.11 * t,
                    0.296 + t * (0.118 + 0.191 * sin(a)),
                )
                for a in between(0, pi, 18)
            ]
            for t in (0, 1)
        ],
        G,
        False,
        False,
    )
    group("Frames")
    path(
        [
            (0.264 * cos(a), 0.552 + 0.304 * sin(a), 0.414 + 0.191 * sin(a))
            for a in between(0, pi, 22)
        ],
        0.016,
        L,
    )
    group("Pilot")
    egg((0, 0.229, 0.378), (0.215, 0.154, 0.156), W)
    egg((0, 0.274, 0.566), (0.141, 0.159, 0.162), "Seat")
    egg((0, 0.371, 0.584), (0.155, 0.089, 0.059), K)
    cockpit_details(0.274, 0.307, 0.33, 0.528, "Birch")
    group("Nose")
    tube((0, 1.16, -0.078), (0, 1.689, -0.078), 0.217, P, 0.173, n=24)
    for s in (-1, 1):
        for j in range(2):
            y = 1.248 + j * 0.214
            tube((s * 0.106, y, -0.079), (s * 0.483, y, -0.079), 0.094, "Steel", n=12)
            for i in range(7):
                tube(
                    (s * (0.237 + i * 0.033), y, -0.079),
                    (s * (0.251 + i * 0.033), y, -0.079),
                    0.116,
                    A,
                    n=10,
                )
            tube((s * 0.461, y, -0.079), (s * 0.504, y, -0.079), 0.101, P, n=10)
            path(
                [
                    (s * 0.39, y, -0.122),
                    (s * 0.412, y, -0.241),
                    (s * 0.343, y - 0.19, -0.311),
                    (s * 0.346, 0.813, -0.391),
                ],
                0.029,
                "Copper",
            )
            path(
                [
                    (s * 0.483, y, 0.017),
                    (s * 0.468, y, 0.146),
                    (s * 0.17, 1.295, 0.134),
                ],
                0.012,
                B,
            )
    prop(1.771, -0.078, 1.036, 2, paint=W, hub=L)
    lights(5.222, 0.108, 1.701)


def biplane():
    group()
    hull = [
        (-4.412, 0.062, 0.123, 0.123),
        (-4.084, 0.134, 0.207, 0.097),
        (-3.316, 0.217, 0.303, 0.051),
        (-2.487, 0.296, 0.336, 0.037),
        (-1.345, 0.398, 0.471, 0.009),
        (-0.614, 0.476, 0.554, 0.018),
        (0.436, 0.536, 0.604, 0.019),
        (1.426, 0.531, 0.606, 0.03),
        (1.90, 0.576, 0.59, 0.041),
    ]
    body(
        hull,
        lambda j, i: K
        if 14 <= i <= 25 or min(i, 39 - i) == 9 or j == 2
        else I
        if min(i, 39 - i) == 10
        else "Shade"
        if j >= 6 and min(i, 39 - i) < 4
        else C,
    )
    cutline(hull, L, 1.403, 0.013)
    cutline(hull, "Shade", 0.714, 0.01)
    for y in [-3.491, -3.346, -3.201, -1.23, 0.437, 1.38]:
        seam(hull, y, L if y < -3 else P, 0.017 if y < -3 else 0.009)
    for y in [-0.736, 0.457]:
        egg((0, y, 0.477), (0.396, 0.428, 0.114), "Seat")
        egg((0, y, 0.491), (0.342, 0.387, 0.135), B)
        group("Glass")
        egg((0, y + 0.282, 0.621), (0.313, 0.158, 0.24), G)
        group("Frames")
        path(
            [
                (0.319 * cos(a), y + 0.282, 0.621 + 0.244 * sin(a))
                for a in between(0, pi, 18)
            ],
            0.016,
            L,
        )
        path(
            [
                (0.377 * cos(a), y + 0.413 * sin(a), 0.557 + 0.032 * sin(a))
                for a in between(0, tau, 28)
            ],
            0.027,
            W,
        )
        group("Pilot")
        egg((0, y - 0.061, 0.68), (0.152, 0.163, 0.173), "Seat")
        egg((0, y + 0.056, 0.692), (0.16, 0.103, 0.071), L)
        cockpit_details(y - 0.037, 0.439, 0.321, 0.514, L)
    # Nine-cylinder radial engine, ring cowl and brass lip.
    group("Nose")
    tube((0, 1.92, 0.025), (0, 2.12, 0.025), 0.669, B, n=36)
    tube((0, 2.073, 0.025), (0, 2.513, 0.025), 0.283, "Steel", 0.261, n=32)
    egg((0, 2.469, 0.025), (0.274, 0.134, 0.274), A)
    hoop((0, 1.857, 0.031), 0.627, 0.061, "Copper", n=42)
    for j in range(9):
        x, z = sin(tau * j / 9), cos(tau * j / 9)

        def radial(r):
            return x * r, 2.26, 0.025 + z * r

        tube(radial(0.21), radial(0.673), 0.125, P, n=12)
        path(
            [
                (x * 0.61, 2.246, 0.025 + z * 0.61),
                (x * 0.691, 2.148, 0.025 + z * 0.691),
                (x * 0.608, 1.89, 0.025 + z * 0.608),
            ],
            0.053,
            "Copper",
        )
        for side in (-1, 1):
            tube(
                (
                    x * 0.221 + z * side * 0.051,
                    2.528,
                    0.025 + z * 0.221 - x * side * 0.051,
                ),
                (
                    x * 0.633 + z * side * 0.096,
                    2.416,
                    0.025 + z * 0.633 - x * side * 0.096,
                ),
                0.015,
                A,
                n=6,
            )
        for k in range(6):
            tube(radial(0.485 + k * 0.033), radial(0.505 + k * 0.033), 0.134, A, n=12)
        tube(
            (x * 0.145, 2.51, 0.025 + z * 0.145),
            (x * 0.59, 2.397, 0.025 + z * 0.59),
            0.022,
            L,
        )
    # Open cowl with rolled lip. Caps would conceal the cylinders.
    grid(
        [
            [(r * cos(a), y, 0.028 + r * sin(a)) for a in between(0, tau, 54)[:-1]]
            for y, r in [
                (1.911, 0.731),
                (2.101, 0.782),
                (2.337, 0.763),
                (2.418, 0.738),
                (2.423, 0.69),
                (2.098, 0.691),
            ]
        ],
        lambda j, i: K if j == 0 or j >= 4 else L if j > 1 else C,
        caps=False,
    )
    hoop((0, 2.418, 0.025), 0.694, 0.027, L, n=48)
    for i in range(18):
        x = sin(i * tau / 18)
        z = cos(i * tau / 18)
        tube(
            (x * 0.751, 2.32, 0.028 + z * 0.751),
            (x * 0.777, 2.32, 0.028 + z * 0.777),
            0.016,
            P,
            n=6,
        )
    for s in (-1, 1):
        path(
            [
                (s * 0.444, 1.875, -0.411),
                (s * 0.514, 1.691, -0.424),
                (s * 0.472, 1.12, -0.487),
                (s * 0.471, 0.778, -0.55),
            ],
            0.057,
            "Copper",
        )
        tube((s * 0.471, 0.78, -0.55), (s * 0.471, 0.731, -0.559), 0.049, B)
    prop(2.648, 0.031, 1.25, 2, paint=W, hub=L)
    for s in (-1, 1):
        for top in [0, 1]:
            z = 1.414 if top else -0.304
            f = 0.394 if top else -0.103
            span = 4.841 if top else 4.472
            keys = [
                (0.0, 1.259 + f, (0.044 if top else -0.404) + f, z),
                (0.477, 1.258 + f, (-0.088 if top else -0.441) + f, z),
                (0.736, 1.251 + f, -0.466 + f, z),
                (span - 0.89, 1.167 + f, -0.62 + f, z + 0.119),
                (span - 0.58, 1.047 + f, -0.578 + f, z + 0.14),
                (span - 0.226, 0.967 + f, -0.48 + f, z + 0.156),
                (span - 0.024, 0.714 + f, -0.21 + f, z + 0.16),
                (span, 0.394 + f, 0.125 + f, z + 0.16),
            ]
            cuts = [
                0.81,
                0.922,
                span - 1.42,
                span - 1.356,
                span - 1.28,
                span - 0.486,
                span - 0.39,
            ]

            def finish(t, u, v):
                if t < 0.81:
                    return K if top else "Shade"
                if t < 0.922:
                    return I
                if u < 0.046:
                    return K
                if u < 0.078:
                    return L
                if (
                    t > span - 1.42
                    and t < span - 1.356
                    or t > span - 0.486
                    and t < span - 0.39
                ):
                    return I
                if span - 1.28 < t < span - 0.486:
                    return K
                if u > 0.765:
                    return "Shade"
                return C

            wing = foil(keys, s, finish, 0.128, extra=cuts)
            wing.keys = keys
            if top and s > 0:
                numeral(wing, "28", 1.58, 0.867, 0.89, K)
            if top and s < 0 or not top and s > 0:
                roundel(
                    wing,
                    2.168,
                    0.363,
                    0.426,
                    [(1, K), (0.856, I), (0.661, "Shade"), (0.47, K), (0.278, I)],
                )
            for j in range(3):
                stripe(
                    wing,
                    0.06,
                    0.742,
                    span - 1.191 + 0.17 * j,
                    span - 1.094 + 0.17 * j,
                    0.267,
                    "Ochre",
                )
            aero_line(wing, 0.733, span - 0.327, 0.074, 0.009, L)
            aero_line(wing, 0.673, span - 0.187, 0.724, 0.006, P)
            stripe(wing, 0.076, 0.737, 1.057, 1.216, 0.124, I)
            for k in range(12):
                a = 0.754 + k * 0.309
                if not (1.43 < a < 2.96):
                    wing_panel(wing, a, 0.083, 0.941, "Shade")
                path(
                    [wing(a, t, -1, 0.002) for t in between(0.031, 0.731, 13)],
                    0.007,
                    W,
                    5,
                )
        # N-struts, flying and landing wires, brass tensioners.
        tube((s * 3.209, -0.405, -0.179), (s * 3.467, 1.279, 1.515), 0.042, W)
        tube((s * 3.156, -0.394, -0.193), (s * 3.408, 1.286, 1.526), 0.012, A)
        tube((s * 3.46, 0.126, 1.491), (s * 3.176, 0.762, -0.184), 0.012, A)
        for a, b in [(-0.405, 0.072), (0.761, 1.279)]:
            p = (3.209 * s, a, -0.179)
            q = (3.467 * s, b, 1.515)
            tube(p, q, 0.055, K)
            for v in (0.108, 0.79):
                tube(
                    Vector(p).lerp(Vector(q), v),
                    Vector(p).lerp(Vector(q), v + 0.082),
                    0.058,
                    L,
                    n=9,
                )
            tube(
                (s * 0.461, a, -0.287),
                (s * 1.126, b * 0.411 + a * 0.589, 0.081),
                0.021,
                L,
                n=8,
            )
            tube((s * 0.412, a, 0.117), (s * 0.931, b, 1.392), 0.036, P)
            tube((s * 0.51, a, -0.305), q, 0.011, A)
            tube((s * 0.675, b, 1.398), p, 0.009, A)
            for v in (p, q):
                egg(v, (0.081, 0.143, 0.063), L, 10, 6)
        group(assembly("Gear", s))
        tube((s * 0.312, 1.333, -0.378), (s * 0.99, 0.883, -1.168), 0.064, K)
        tube((s * 0.323, -0.137, -0.338), (s * 0.99, 0.883, -1.168), 0.057, K)
        gear(s * 1.013, 0.883, -1.211, 0.327, False, L)
        tube(
            (s * 1.082, 0.883, -1.211), (s * 1.119, 0.883, -1.211), 0.16, C, 0.09, n=18
        )
        tube((s * 0.441, 1.039, -0.533), (-s * 0.937, 0.89, -1.174), 0.013, A, n=6)
        foil(
            [
                (0.056, -2.841, -4.311, 0.116),
                (0.818, -2.981, -4.307, 0.125),
                (1.52, -3.286, -4.119, 0.135),
                (1.789, -3.681, -3.827, 0.141),
            ],
            s,
            stripe_style([1.0, 1.215, 1.416], [C, I, K, C]),
            0.107,
            extra=[1.0, 1.215, 1.416],
        )
        tube((s * 1.26, -3.647, 0.122), (0, -3.79, 1.249), 0.012, A)
    group()
    tube((-1, 0.883, -1.21), (1, 0.883, -1.21), 0.064, K)
    foil(
        [
            (0.084, -2.739, -4.455, 0),
            (0.754, -3.066, -4.427, 0),
            (1.38, -3.589, -4.249, 0),
            (1.485, -3.915, -4.047, 0),
        ],
        1,
        stripe_style([0.69, 0.874, 1.122], [C, I, K, C]),
        0.122,
        True,
        extra=[0.69, 0.874, 1.122],
    )
    group()
    tube((0, -3.92, -0.062), (0, -4.4, -0.342), 0.029, W)
    gear(0, -4.35, -0.303, 0.123, False, L)
    lights(4.771, 0.696, 1.557)


def float_hull(s):
    group(assembly("Float", s))
    x = s * 1.622
    # Hard chine and V-bottom, with a planing step behind the centre of lift.
    profile = [
        (0, 1.023),
        (0.76, 0.873),
        (0.984, 0.514),
        (1, 0.074),
        (0.82, -0.479),
        (0, -1),
        (-0.82, -0.479),
        (-1, 0.074),
        (-0.984, 0.514),
        (-0.76, 0.873),
    ]

    def station(y, w, h, z):
        return [(x + dx * w, y, z + dz * h) for dx, dz in profile]

    sections = [
        (-3.556, 0.096, 0.084, -1.784),
        (-3.142, 0.189, 0.155, -1.776),
        (-1.914, 0.261, 0.254, -1.819),
        (-0.38, 0.33, 0.31, -1.891),
        (-0.332, 0.332, 0.402, -1.975),
        (0.102, 0.357, 0.45, -2.047),
        (1.54, 0.348, 0.439, -1.993),
        (2.723, 0.318, 0.341, -1.913),
        (3.497, 0.251, 0.26, -1.796),
        (3.944, 0.119, 0.124, -1.649),
        (4.113, 0.037, 0.036, -1.577),
    ]
    grid(
        [station(*p) for p in sections],
        lambda j, i: K
        if i in (3, 4, 5, 6)
        else I
        if i in (2, 7) or j == 7
        else "Shade"
        if j == 3
        else C,
        smooth=False,
    )
    for k in (3, 7):
        path([station(*p)[k] for p in sections], 0.021, A, 6)
    for y in (-1.596, -0.504, 0.546, 1.343, 2.489):
        w, h, z = interp(sections, y)
        ring = station(y, w + 0.003, h + 0.002, z)
        path(ring + [ring[0]], 0.008, P, 5)
    for y in (-1.487, 1.598, 2.787):
        w, h, z = interp(sections, y)
        tube((x, y, z + h - 0.012), (x, y, z + h + 0.033), 0.098, K, n=16)
        tube((x, y, z + h + 0.033), (x, y, z + h + 0.054), 0.078, A, n=16)
    # Aft steering paddle, tiller and retraction cable.
    block((x, -3.522, -1.891), (0.115, 0.188, 0.226), P)
    tube((x, -3.581, -1.498), (x, -3.581, -2.304), 0.038, A)
    grid(
        [
            [
                (x + j, -3.588, -1.921),
                (x + j, -3.948, -2.041),
                (x + j, -3.986, -2.309),
                (x + j, -3.71, -2.332),
            ]
            for j in (-0.023, 0.023)
        ],
        K,
        smooth=False,
    )
    tube((x, -3.588, -1.539), (x, -1.17, -1.427), 0.014, A, n=6)
    for a in [-1.326, 1.643]:
        tube((s * 0.49, a, -0.331), (s * 1.642, a, -1.64), 0.106, I, 0.082, n=9)
        tube((s * 0.329, a, -0.349), (-s * 1.612, a, -1.792), 0.019, P)
        tube((0, a, -1.791), (1.62 * s, a, -1.791), 0.046, A)
        tube((s * 1.457, a, -1.432), (s * 1.61, a, -1.611), 0.104, "Shade", n=8)
        block((x, a, -1.621), (0.306, 0.304, 0.071), P)
    tube((s * 0.589, 1.5, -0.35), (s * 1.633, -1.325, -1.61), 0.051, P)
    tube((s * 1.387, -1.29, -1.486), (s * 1.387, 1.633, -1.486), 0.034, A)
    for y in (-0.941, -0.463, 0.024):
        tube((s * 0.912, y, -1.19), (s * 1.705, y, -1.461), 0.021, A, n=6)
    for t in (0, 1, 2):
        block(
            (s * (0.811 + 0.275 * t), -0.398, -0.714 - 0.317 * t),
            (0.247, 1.239, 0.046),
            A,
        )
        block(
            (s * (0.811 + 0.275 * t), -0.398, -0.682 - 0.317 * t),
            (0.182, 1.182, 0.018),
            K,
        )
    for y in (-0.946, 0.156):
        tube((s * 0.664, y, -0.592), (s * 1.446, y, -1.469), 0.033, P)


def marlin():
    group()
    hull = [
        (-5.963, 0.077, 0.102, 0.574),
        (-5.124, 0.233, 0.22, 0.517),
        (-4.17, 0.302, 0.29, 0.444),
        (-2.714, 0.526, 0.494, 0.244),
        (-2.152, 0.66, 0.603, 0.138),
        (-1.061, 0.726, 0.681, 0.03),
        (1.68, 0.788, 0.766, 0.023),
        (2.664, 0.767, 0.731, 0.012),
        (3.139, 0.72, 0.609, -0.037),
        (3.619, 0.601, 0.514, -0.071),
        (4.16, 0.436, 0.373, -0.076),
        (4.387, 0.281, 0.242, -0.073),
        (4.467, 0.061, 0.084, -0.066),
    ]
    body(
        hull,
        lambda j, i: K
        if j >= 9 and min(i, 39 - i) < 4 or min(i, 39 - i) == 11
        else C
        if 11 < min(i, 39 - i) < 17 or j < 3 and min(i, 39 - i) < 6
        else "Shade"
        if min(i, 39 - i) >= 17
        else I,
    )
    cutline(hull, C, 1.604, 0.026)
    cutline(hull, I, 2.038, 0.017)
    cabin(2.17, 1.324, 0.317, 0.737, 0.727, K)
    cockpit_details(2.17, 0.317, 0.737, 0.727, K)
    group("Frames")
    path(
        [(0, 2.351, 1.041), (0, 2.882, 0.905), (0, 3.203, 0.741), (0, 3.459, 0.433)],
        0.025,
        I,
        8,
    )
    group()
    egg((0, -2.085, 0.769), (0.178, 0.341, 0.096), I)
    tube((0, -2.196, 0.711), (0, -2.472, 1.272), 0.037, P, 0.013)
    tube((0, -2.44, 1.217), (0, -5.474, 2.472), 0.009, P, n=5)
    for k in [-4.6, -2.22, -1.61, 1.243, 3.124, 4.117]:
        seam(hull, k, P, 0.009)
        fasten_body(hull, k + 0.038, 22, 0.013)
    for s in (-1, 1):
        group()
        # Water rescue light, tiedown cleats and recessed cabin door.
        egg((s * 0.287, 4.22, 0.026), (0.138, 0.17, 0.134), K, 12)
        egg((s * 0.284, 4.303, 0.035), (0.112, 0.101, 0.101), "Beacon", 12)
        for y in (-1.497, 1.469):
            a, b, z = interp(hull, y)
            path(
                [
                    (s * (a + 0.01) * sin(t), y, z + (b + 0.01) * cos(t))
                    for t in between(0.317, 2.101, 14)
                ],
                0.014,
                K,
            )
            block((s * (a + 0.02), y - 0.132, z - 0.044), (0.061, 0.164, 0.036), A)
        for y in [-1.17, -0.55, 0.07, 0.69, 1.31]:
            a, b, z = interp(hull, y)
            egg((s * (a - 0.047), y, z + 0.172), (0.071, 0.237, 0.268), K)
            egg((s * (a - 0.028), y, z + 0.172), (0.076, 0.207, 0.237), G)
        group(assembly("Wing", s))
        x = s * 2.581
        body(
            [
                (-1.681, 0.103, 0.101, 0.861),
                (-1.053, 0.26, 0.273, 0.799),
                (-0.643, 0.384, 0.36, 0.746),
                (0.427, 0.462, 0.443, 0.717),
                (1.394, 0.491, 0.477, 0.700),
                (1.81, 0.473, 0.463, 0.695),
                (2.061, 0.451, 0.435, 0.692),
                (2.161, 0.361, 0.344, 0.696),
            ],
            lambda j, i: A
            if j == 6
            else K
            if j == 5 or 12 < i < 27
            else I
            if j == 4 or j == 0
            else C,
            x,
        )
        for y in (1.411, 1.748, 1.941):
            hoop((x, y, 0.697), 0.473 - (y - 1.41) * 0.034, 0.012, A)
        for j in range(5):
            block((x, 0.181 + j * 0.152, 1.151 + j * 0.007), (0.311, 0.063, 0.029), K)
        for sign in (-1, 1):
            tube(
                (x + sign * 0.338, 1.395, 0.491),
                (x + sign * 0.453, 0.539, 0.446),
                0.089,
                "Titanium",
                0.109,
                n=12,
            )
            tube(
                (x + sign * 0.453, 0.541, 0.446),
                (x + sign * 0.467, 0.468, 0.441),
                0.089,
                B,
            )
            egg((x + sign * 0.241, 2.11, 0.688), (0.119, 0.086, 0.218), B, n=12, k=8)
        egg((x, -1.644, 0.865), (0.082, 0.106, 0.08), P, n=12, k=8)
        tube((x, 2.09, 0.696), (x, 2.296, 0.696), 0.215, P, 0.152)
        prop(2.359, 0.696, 1.326, 4, x, K, I, "L" if s < 0 else "R")
        keys = [
            (0.0, 1.327, -1.262, 0.773),
            (2.53, 1.262, -1.181, 0.857),
            (5.352, 0.98, -1.176, 1.079),
            (6.691, 0.773, -1.094, 1.241),
            (7.21, 0.613, -0.984, 1.376),
            (7.489, 0.477, -0.896, 1.511),
            (7.591, 0.292, -0.764, 1.579),
        ]
        wing = foil(
            keys,
            s,
            lambda t, u, v: K
            if u < 0.078
            else C
            if t > 6.849 or 5.85 < t < 6.28 or t < 1.416
            else "Seam"
            if u > 0.765
            else I,
            0.145,
            extra=[1.0, 1.7, 3.5, 4.6, 5.85, 6.28, 6.849],
        )
        wing.keys = keys
        for t in (1.438, 3.313, 5.743, 6.68):
            wing_panel(wing, t)
        alloy_skin(wing, 1.192, 7.404, [1.573, 2.216, 3.381, 4.919, 5.854, 6.712])
        wing_fence(wing, 7.562, 0.488, 0.118 * s, [C, C, I, K])
        for t in [1.731, 3.377, 5.491]:
            inspection(wing, t, 0.294, 0.136)
        for t in [5.607, 6.41]:
            stripe(wing, 0.089, 0.731, t, t + 0.091, -0.127, K)
        if s < 0:
            for j in range(3):
                stripe(
                    wing,
                    0.204 + j * 0.134,
                    0.304 + j * 0.134,
                    3.734 + 0.17 * j,
                    5.135 - 0.172 * j,
                    -0.549,
                    C,
                )
        if s > 0:
            numeral(wing, "04", 3.689, -0.05, 0.839, K)
        tube((s * 0.608, 0.58, -0.291), (s * 4.268, 0.252, 1.013), 0.061, P)
        tube((s * 0.612, 0.573, -0.319), (s * 2.557, -0.548, 0.52), 0.029, A)
        tube((s * 0.731, -0.441, -0.28), (s * 4.251, 0.26, 1.016), 0.021, A)
        float_hull(s)
        foil(
            [
                (0.036, -3.873, -5.826, 0.576),
                (2.149, -4.573, -5.821, 0.654),
                (2.579, -4.916, -5.63, 0.689),
                (2.669, -5.218, -5.492, 0.703),
            ],
            s,
            stripe_style([1.98, 2.277], [I, K, C]),
            0.118,
            extra=[1.98, 2.277],
        )
    foil(
        [
            (0.415, -3.738, -6.219, 0),
            (1.008, -4.407, -6.201, 0),
            (2.51, -5.381, -6.269, 0),
            (2.635, -5.636, -6.128, 0),
        ],
        1,
        stripe_style([1.989, 2.21, 2.341], [C, I, K, C]),
        0.122,
        True,
        extra=[1.989, 2.21, 2.341],
    )
    lights(7.598, 0.168, 1.629)
    group("FinR")
    egg((0, -5.821, 2.651), (0.064, 0.102, 0.044), "Port", 12, 6)


def export(name, builder, location):
    global objects, part, hinges, current_model
    objects = {}
    hinges = {}
    current_model = name
    profiles[name.lower()] = []
    builder()
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)
    bpy.ops.object.select_all(action="DESELECT")
    anchor = bpy.data.objects.new(name, None)
    collection.objects.link(anchor)
    anchor.select_set(True)
    total = 0
    for label, (origin, vs, fs, ms) in objects.items():
        data = bpy.data.meshes.new(name + " • " + label)
        used = list(dict.fromkeys(m for m, _ in ms))
        for m in used:
            data.materials.append(materials[m])
        data.from_pydata([Vector(p) - Vector(origin) for p in vs], [], fs)
        data.update()
        for polygon, (m, smooth) in zip(data.polygons, ms):
            polygon.material_index = used.index(m)
            polygon.use_smooth = smooth and len(polygon.vertices) <= 4
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(data)
        bm.free()
        data.validate()
        data.update()
        data.calc_loop_triangles()
        total += len(data.loop_triangles)
        obj = bpy.data.objects.new(name + "_" + label, data)
        collection.objects.link(obj)
        obj.parent = anchor
        obj.location = origin
        # A detached side includes its ailerons, lights, braces and any
        # wing-mounted motor. glTF extras keep this independent of mesh order.
        if label in hinges:
            hinge = hinges[label]
            obj["fragment"] = assembly(
                {"aileron": "Wing", "elevator": "Tail", "rudder": "Fin"}[
                    hinge["control"]
                ],
                hinge["side"],
            )
        elif label in ("PropL", "PropR"):
            obj["fragment"] = "Wing" + label[-1]
        elif label in ("Nose", "Prop"):
            obj["fragment"] = "Nose"
        elif label.startswith(
            (
                "Wing",
                "Tail",
                "Fin",
                "Gear",
                "Undercarriage",
                "Float",
                "Engine",
                "Rupture",
            )
        ):
            obj["fragment"] = label
        if label in hinges:
            for key, prop in hinges[label].items():
                obj[key] = prop
        obj.select_set(True)
    bpy.context.view_layer.objects.active = anchor
    bpy.ops.export_scene.gltf(
        filepath=str(output / (name.lower() + ".glb")),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=False,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT",
        export_extras=True,
    )
    print(name, total, "triangles")
    anchor.location = location
    bpy.ops.object.select_all(action="DESELECT")


export("Kestrel", kestrel, (0, 0, 0))
export("Vector", vector, (-16, 1, 1))
export("Finch", finch, (14, 0, 0))
export("Moth", biplane, (-8, -15, 0))
export("Marlin", marlin, (10, -15, 1))
(root / "src" / "airfoils.json").write_text(
    json.dumps(profiles, indent=2) + "\n", encoding="utf-8"
)
# The game drives the three paint values from one swatch. Leave each aircraft
# in its own factory colours in the editable master as well.
for name, tonal in zip(
    ["Kestrel", "Vector", "Finch", "Moth", "Marlin"],
    [
        ("ff4818", "bd3213", "ff7545"),
        ("748799", "4d6074", "95a6b6"),
        ("1eaa8e", "0d7563", "6ac6ac"),
        ("efb021", "bc7013", "ffdb85"),
        ("2878df", "154f9c", "669fec"),
    ],
):
    replacements = {}
    for label, tone in zip((C, "Shade", "Tint"), tonal):
        tag = name + " " + label
        material(tag, tone, 0.31, 0.25)
        replacements[label] = materials[tag]
    for obj in bpy.data.collections[name].objects:
        for slot in obj.material_slots:
            if slot.name in replacements:
                slot.material = replacements[slot.name]
        if "Rupture" in obj.name:
            obj.hide_set(True)
            obj.hide_render = True
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.shading.color_type = "MATERIAL"
        space.overlay.show_overlays = False
        space.region_3d.view_distance = 40
        space.region_3d.view_location = (0, -6, 0)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art" / "Flyby.blend"), compress=True)
