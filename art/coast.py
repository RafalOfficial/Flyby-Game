"""Create the editable Blender collection and the compressed Solara Coast asset pack."""

import gzip
import sys
from pathlib import Path

import bpy

folder = Path(__file__).resolve().parent
sys.path.insert(0, str(folder))
from coastlib import Model
from crossing import lamp, segment, tower
from furniture import apron, planter, tavola
from furniture import lamp as bollard
from groves import tree
from harbour import boat
from landmark import beacon, control, hangar, tanker
from motorpool import automobile
from railway import arcade, pier, train
from terraces import belfry, casa, chapel
from vaults import vault

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Flyby • Solara Coast"
scene.unit_settings.system = "METRIC"
scene.render.engine = "CYCLES"
scene.render.fps = 60
material = bpy.data.materials.new("Solara · vertex colour")
material.use_nodes = True
nodes = material.node_tree.nodes
shader = nodes.get("Principled BSDF")
shader.inputs["Roughness"].default_value = 0.48
color = nodes.new("ShaderNodeVertexColor")
color.layer_name = "Pigment"
color.location = (-460, 140)
material.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
assets = []


def build(group, name, builder, index, position, levels=3):
    collection = bpy.data.collections.get(group)
    if collection is None:
        collection = bpy.data.collections.new(group)
        scene.collection.children.link(collection)
    for lod in range(levels):
        m = Model()
        builder(m, lod, index)
        obj = m.object(name + str(lod), collection, material)
        obj["asset"] = name
        obj["lod"] = lod
        obj["forward"] = "+Y"
        assets.append((obj, lod, position))


for i, name in enumerate(["Comet", "Roamer", "Ferry"]):
    build("01   Traffic", name, automobile, i, (-5 + i * 5, 0, 0))

build("02   Crossing", "Foundry", tower, 0, (148, 80, 0))
build("02   Crossing", "Truss", segment, 0, (90, 66, 8))
build("02   Crossing", "Lantern", lamp, 0, (90, 66, 8))
build("02   Crossing", "Portal", vault, 0, (-132, 0, 0))

for i, name in enumerate(["Sirocco", "Duo", "Targa"]):
    build("03   Marina", name, boat, i, (-15 + i * 15, 23, 0))

for i, name in enumerate(["Casa", "Corte", "Villa", "Mercato", "Riviera", "Loggia"]):
    build("04   Terraces", name, casa, i, (-40 + i * 16, -24, 0))

build("05   Landmarks", "Belfry", belfry, 0, (-20, 63, 0))
build("05   Landmarks", "Chapel", chapel, 0, (-1, 63, 0))

for i, name in enumerate(["Oak", "Carob", "Cypress", "Olive", "Fir", "Pine", "Spruce", "Larch"]):
    build("06   Woodland", name, tree, i, (-49 + 13 * i, -44, 0))

for i, (name, model) in enumerate(
    [("Piazza", bollard), ("Orto", planter), ("Bay", apron), ("Tavola", tavola)]
):
    build("07   Promenade", name, model, i, (-22 + 12 * i, -59, 0))

build("05   Landmarks", "Faro", beacon, 0, (-54, 53, 0))
build("08   Airfield", "Bowser", tanker, 0, (46, 0, 0))
build("08   Airfield", "Hangar", hangar, 0, (89, -72, 0))
build("08   Airfield", "Control", control, 0, (160, -68, 0))

for i, name in enumerate(["Carriage", "Express", "Cab"]):
    build("09   Railway", name, train, i, (46 + 7 * i, 31, 0))
build("09   Railway", "Arcade", arcade, 0, (36, 134, 0))
build("09   Railway", "Pier", pier, 0, (-6.5, 134, 0))
build("09   Railway", "Bore", vault, 1, (74, 103, 0))

# All meshes have local pivots. Arrange the source file after export.
bpy.context.view_layer.update()
path = folder.parent / "qa" / "coast.glb"
path.parent.mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(path),
    export_format="GLB",
    export_yup=True,
    export_extras=True,
    export_animations=False,
    export_materials="EXPORT",
    export_vertex_color="ACTIVE",
    export_normals=True,
    export_texcoords=True,
    export_attributes=False,
)
raw = path.read_bytes()
output = folder.parent / "public" / "coast.bin"
output.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
for obj, lod, position in assets:
    obj.location = position
    obj.hide_set(lod != 0)
    obj.hide_render = lod != 0
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        sh = area.spaces.active.shading
        sh.type = "SOLID"
        sh.color_type = "VERTEX"
        sh.light = "STUDIO"
        area.spaces.active.overlay.show_overlays = False
        area.spaces.active.region_3d.view_distance = 96
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "Solara.blend"), compress=True)
print("COMPLETE", len(assets), "meshes", len(raw), "bytes", output.stat().st_size, "packed", flush=True)
