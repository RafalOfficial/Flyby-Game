"""Shared metre-scale modelling tools for the Solara collections, +Y forward and Z up."""

from math import cos, pi, sin, tau

import bmesh
import bpy
from mathutils import Euler, Vector

# The first UV component is a surface code read by the scene shader.
FIXED = 0
PAINT = 1
GLASS = 2
CHROME = 3
LAMP = 4
STOP = 5
ROOF = 6
SHUTTER = 7
LEAF = 8
BARK = 9
STONE = 10
STUCCO = 11
TIMBER = 12
CLOTH = 13
SAIL = 14
IRON = 15
RUBBER = 16
PANE = 17
COPING = 18
HEDGE = 19
TREAD = 20
BULB = 21
BALLAST = 23

ink = 0x182634
black = 0x101821
porcelain = 0xFFF9EA
cream = 0xFFF3D9
glass = (0x2E5969, GLASS)
bright = (0xECF6F7, LAMP)
tail = (0xFA3928, STOP)
brass = (0xF9AA49, CHROME)
chrome = (0xC1CED0, CHROME)
rubber = (0x202730, RUBBER)
steel = (0x647580, CHROME)
teak = (0xB37845, TIMBER)
frost = (0xFFF9EB, CLOTH)
cherry = 0xE94E2F
stone = (0xBBB19C, STONE)
clay = (0xA45334, ROOF)
bulb = (0xFFDB83, BULB)


def blend(a, b, t):
    return a + (b - a) * t


def shade(c, scale):
    color, channel = c if isinstance(c, tuple) else (c, FIXED)
    rgb = sum(min(255, max(0, round(((color >> s) & 255) * scale))) << s for s in (16, 8, 0))
    return (rgb, channel)


def sample(rows, x):
    x = max(rows[0][0], min(rows[-1][0], x))
    for a, b in zip(rows, rows[1:]):
        if x <= b[0]:
            return tuple(blend(A, B, (x - a[0]) / (b[0] - a[0])) for A, B in zip(a[1:], b[1:]))
    return rows[-1][1:]


class Model:
    def __init__(self):
        self.v = []
        self.f = []
        self.palette = []

    def mesh(self, vs, faces, paint, smooth=False):
        first = len(self.v)
        self.v.extend(vs)
        for i, face in enumerate(faces):
            self.f.append(tuple(j + first for j in face))
            c = paint[i] if isinstance(paint, list) else paint
            self.palette.append((c if isinstance(c, tuple) else (c, FIXED), smooth))

    def face(self, points, c):
        self.mesh(points, [list(range(len(points)))], c)

    def skin(self, lines, c, closed=True, caps=True, smooth=False):
        vs = [p for ring in lines for p in ring]
        n = len(lines[0])
        assert all(len(line) == n for line in lines)
        faces = []
        colors = []
        for j in range(len(lines) - 1):
            for i in range(n - int(not closed)):
                a = j * n + i
                b = j * n + (i + 1) % n
                faces.append((a, b, b + n, a + n))
                colors.append(c(j, i) if callable(c) else c)
        if caps:
            faces.extend([tuple(reversed(range(n))), tuple(range(len(vs) - n, len(vs)))])
            colors.extend((colors[0], colors[-1]))
        self.mesh(vs, faces, colors, smooth)

    def box(self, p, size, c, rot=None, cut=0):
        x, y, z = p
        a, b, d = [v * 0.5 for v in size]
        if cut:
            k = min(cut, a * 0.81, b * 0.81)
            pts = [
                (-a, -b + k),
                (-a + k, -b),
                (a - k, -b),
                (a, -b + k),
                (a, b - k),
                (a - k, b),
                (-a + k, b),
                (-a, b - k),
            ]
        else:
            pts = [(-a, -b), (a, -b), (a, b), (-a, b)]
        if rot:
            q = Euler(rot).to_matrix()
            lines = [[Vector(p) + q @ Vector((u, v, w)) for u, v in pts] for w in (-d, d)]
        else:
            lines = [[(x + u, y + v, z + w) for u, v in pts] for w in (-d, d)]
        self.skin(lines, c)

    def rod(self, a, b, r, c, tip=None, n=7, caps=True, smooth=True):
        a, b = Vector(a), Vector(b)
        if (b - a).length < 1e-6:
            return
        rot = (b - a).to_track_quat("Z", "Y")
        dirs = [rot @ Vector((cos(tau * i / n), sin(tau * i / n), 0)) for i in range(n)]
        rows = [[p + d * radius for d in dirs] for p, radius in ((a, r), (b, tip if tip is not None else r))]
        self.skin(rows, c, caps=caps, smooth=smooth)

    def rail(self, pts, r, c, n=6, loop=False):
        for a, b in zip(pts, pts[1:] + ([pts[0]] if loop else [])):
            self.rod(a, b, r, c, n=n, caps=False)

    def beam(self, a, b, w, d, c):
        a, b = Vector(a), Vector(b)
        if (b - a).length < 1e-6:
            return
        self.box((a + b) * 0.5, (w, d, (b - a).length), c, (b - a).to_track_quat("Z", "Y").to_euler())

    def ball(self, p, size, c, n=12, k=6, smooth=True):
        lines = []
        for j in range(k + 1):
            lat = pi * ((0.02 + 0.96 * j / k) - 0.5)
            lines.append(
                [
                    (
                        p[0] + size[0] * cos(lat) * cos(tau * i / n),
                        p[1] + size[1] * cos(lat) * sin(tau * i / n),
                        p[2] + size[2] * sin(lat),
                    )
                    for i in range(n)
                ]
            )
        self.skin(lines, c, smooth=smooth)

    def circle(self, p, normal, r, width, c, n=16, sides=5):
        q = Vector(normal).to_track_quat("Z", "Y")
        self.rail(
            [Vector(p) + q @ Vector((r * cos(tau * i / n), r * sin(tau * i / n), 0)) for i in range(n)],
            width,
            c,
            sides,
            True,
        )

    def lathe(self, p, normal, profile, c, n=16, smooth=True, caps=True):
        q = Vector(normal).to_track_quat("Z", "Y")
        lines = []
        for z, r in profile:
            lines.append(
                [Vector(p) + q @ Vector((r * cos(tau * i / n), r * sin(tau * i / n), z)) for i in range(n)]
            )
        self.skin(lines, c, smooth=smooth, caps=caps)

    def object(self, name, collection, material):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.v, [], self.f)
        assert len(data.polygons) == len(self.f)
        uv = data.uv_layers.new(name="Surface")
        colors = data.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="CORNER")
        data.color_attributes.active_color = colors
        data.color_attributes.render_color_index = 0
        data.materials.append(material)
        for face, ((hexcode, code), sh) in zip(data.polygons, self.palette):
            rgb = tuple(((hexcode >> s) & 255) / 255 for s in (16, 8, 0)) + (1.0,)
            face.use_smooth = sh
            for i in face.loop_indices:
                colors.data[i].color_srgb = rgb
                uv.data[i].uv = (float(code), 0.5)
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.normal_update()
        bm.to_mesh(data)
        bm.free()
        data.update()
        data.calc_loop_triangles()
        obj = bpy.data.objects.new(name, data)
        collection.objects.link(obj)
        print(name, len(data.loop_triangles), "triangles", flush=True)
        return obj
