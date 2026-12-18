"""Blender 5.2. Orthographic foliage atlas, four coastal species and four upland silhouettes."""

from pathlib import Path
import math
import random as rng
from math import sin, cos, tau, pi
import bpy
from mathutils import Vector

out = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = "Solara • Nursery"
rng.seed(144)
r = rng.uniform
materials = []
for i, hexcode in enumerate(
    ["4d3929", "193425", "1f4327", "305730", "4a6728", "739030", "869a39", "9caa43"]
):
    mat = bpy.data.materials.new(str(i))
    mat.diffuse_color = tuple(
        (int(hexcode[k : k + 2], 16) / 255.0) ** 2.2 for k in (0, 2, 4)
    ) + (1.0,)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs[
        "Base Color"
    ].default_value = mat.diffuse_color
    mat.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = 0.84
    materials.append(mat)


def cone(a, b, radius, end=0, paint=0, n=6):
    k = len(vs)
    q = (b - a).to_track_quat("Z", "Y")
    for p, w in [(a, radius), (b, max(0.002, end))]:
        for i in range(n):
            t = i * tau / n
            vs.append(p + q @ Vector((w * cos(t), w * sin(t), 0)))
    for i in range(n):
        j = (i + 1) % n
        fs.append((k + i, k + j, k + j + n, k + i + n))
        ids.append(paint)


def leaves(p, width, height, density, color):
    for _ in range(density):
        t = r(0, tau)
        f = r(0.02, 1.0) ** 0.377
        h = r(-1, 1)
        w = math.sqrt(1 - h * h)
        v = Vector((cos(t) * width * w, sin(t) * width * w, h * height))
        pos = p + v * f
        size = r(0.09, 0.255)
        c = max(1, min(7, color + rng.choice([-1, 0, 0, 0, 1, 1]) + round(h * 0.83)))
        cone(
            pos,
            pos + v * 0.283 + Vector((0.021, 0.031, size * 0.43)),
            size,
            size * 0.32,
            c,
            3,
        )


def pine(base, idx):
    h = r(10.2, 11.44)
    cone(base, base + Vector((0, 0, h)), 0.201)
    for j in range(114):
        a = j * 2.39
        f = j / 114
        origin = base + Vector((0, 0, h * (0.12 + f * 0.863)))
        rad = r(1.47, 2.69) * (1 - f) ** 0.82 + 0.084
        if idx == 2:
            rad *= 0.72
        if idx == 3:
            rad *= 1.155
        tip = origin + Vector(
            (cos(a) * rad, sin(a) * rad, r(-0.8, 0.74) * (1 - f) + 0.17)
        )
        cone(origin, tip, 0.06, 0.02, 0, 4)
        for k in range(6):
            pos = origin.lerp(tip, r(0.16, 0.99))
            w = r(0.22, 0.6) * (1.0 - f * 0.788)
            leaves(pos, w + 0.09, w * 0.84 + 0.124, 18, (idx % 2) + 2 + round(f))


def broad(base, idx):
    c = base + Vector((r(-0.36, 0.36), 0, 3.8))
    cone(base, c, 0.31, 0.14)
    for j in range(19):
        t = j * 2.4
        f = j / 19
        size = r(2.07, 3.8) * (1.0 - f * 0.5)
        height = 2.1 + f * 3.1 + r(-0.55, 0.47)
        if idx == 1:
            size *= 1.07
            height = height * 0.55 + 2.01
        if idx == 3:
            size *= 0.76
            height -= r(0.71, 2.78)
        p = c + Vector((cos(t) * size, sin(t) * size, height))
        cone(c, p, 0.113, 0.048)
        for _ in range(9):
            b = p + Vector((r(-0.87, 0.87), r(-0.74, 0.74), r(-0.85, 0.99)))
            cone(p, b, 0.045, 0.02, 0, 4)
            leaves(b, r(0.57, 1.19), r(0.63, 1.2), 42, rng.randint(3, 5) + idx % 2)


def cypress(base):
    cone(base, base + Vector((0, 0, 10.36)), 0.162)
    for i in range(49):
        f = i / 49
        p = base + Vector((r(-0.23, 0.23), r(-0.265, 0.28), 1.69 + f * 8.81))
        leaves(p, 1.01 * (1.0 - f * f), 0.9, 113, rng.choice([1, 2, 3]))


for j in range(8):
    vs, fs, ids = [], [], []
    center = Vector(((j % 4 - 1.5) * 12, 0, -5.78 + (6 if j < 4 else -6)))
    if j == 2:
        cypress(center)
    elif j < 4:
        broad(center, j)
    else:
        pine(center, j - 4)
    for p in vs:
        p.z = center.z + 0.951 * (p.z - center.z)
    data = bpy.data.meshes.new("Silhouette " + str(j))
    data.from_pydata(vs, [], fs)
    for m in materials:
        data.materials.append(m)
    for face, mid in zip(data.polygons, ids):
        face.material_index = mid
    data.update()
    tree = bpy.data.objects.new("Tree " + str(j), data)
    sc.collection.objects.link(tree)

world = bpy.data.worlds.new("Sky")
sc.world = world
world.use_nodes = True
world.node_tree.nodes.get("Background").inputs[0].default_value = (0.73, 0.85, 1.0, 1.0)
world.node_tree.nodes.get("Background").inputs[1].default_value = 1.27
lamp = bpy.data.lights.new("Sun", "SUN")
lamp.energy = 6.9
lamp.angle = 0.143
sun = bpy.data.objects.new("Sun", lamp)
sc.collection.objects.link(sun)
sun.rotation_euler = Vector((0.89, 0.364, -1.23)).to_track_quat("-Z", "Y").to_euler()
lens = bpy.data.cameras.new("Elevation")
cam = bpy.data.objects.new("Elevation", lens)
sc.collection.objects.link(cam)
sc.camera = cam
lens.type = "ORTHO"
lens.ortho_scale = 48
cam.location = (0, -55, 0)
cam.rotation_euler = (pi * 0.5, 0, 0)
sc.render.engine = "CYCLES"
sc.cycles.samples = 6
sc.cycles.max_bounces = 1
sc.cycles.use_denoising = False
sc.view_settings.view_transform = "Standard"
sc.render.resolution_x = 1024
sc.render.resolution_y = 512
sc.render.resolution_percentage = 100
sc.render.film_transparent = True
sc.render.image_settings.file_format = "WEBP"
sc.render.image_settings.color_mode = "RGBA"
sc.render.image_settings.quality = 93
sc.render.filepath = str(out / "public" / "woodland.webp")
bpy.ops.render.render(write_still=True)
