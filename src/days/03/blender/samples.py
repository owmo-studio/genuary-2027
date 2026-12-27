"""Renders the sample sets for the lenticular tool.

blender --background --factory-startup --python-exit-code 1 --python samples.py -- <folder> [depth|tilt|motion|flip|all] [scale] [every]

One Blender unit is one inch on a 6 x 4 inch print. The print's surface is the plane y = 0:
anything nearer the camera (negative y) stands out from the print, and anything behind it sinks in.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
OUT, WHICH = args[0], (args[1] if len(args) > 1 else 'all')
SCALE = float(args[2]) if len(args) > 2 else 1
EVERY = int(args[3]) if len(args) > 3 else 1

PRINT_W, PRINT_H = 6, 4
DISTANCE = 14      # From the camera to the print's surface
VIEWS = 12
TRACK = 2.4        # How far the camera slides from the first view to the last
FRAMES = 12


# Materials and shapes

def colour(value):
    parts = [int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4 for c in parts] + [1]


materials = {}


def material(value, rough=.45, metal=0, glass=0):
    key = (value, rough, metal, glass)
    if key not in materials:
        m = bpy.data.materials.new(value)
        m.use_nodes = True
        shader = m.node_tree.nodes['Principled BSDF']
        shader.inputs['Base Color'].default_value = colour(value)
        shader.inputs['Roughness'].default_value = rough
        shader.inputs['Metallic'].default_value = metal
        shader.inputs['Transmission Weight'].default_value = glass
        materials[key] = m
    return materials[key]


ORANGE, RED, YELLOW, CREAM, BLUE, PINK, DARK = '#e8780a', '#d8402a', '#f5b81f', '#f5e5c8', '#3f8fc4', '#ee9aa0', '#1c2b25'
STEEL = ('#c9ced0', .28, .85)


def finish(obj, mat, bevel=.03):
    obj.data.materials.clear()
    obj.data.materials.append(material(*mat) if isinstance(mat, tuple) else material(mat))
    if bevel:
        mod = obj.modifiers.new('Bevel', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, 4, 'ANGLE'
    for face in obj.data.polygons:
        face.use_smooth = True
    if bevel:
        obj.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    return obj


def box(size, at, mat, bevel=.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = bpy.context.object
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, mat, bevel)


def rod(r, h, z, mat, r2=None, sides=48, bevel=.02, axis='Z', at=(0, 0)):
    """A cylinder or cone from z to z + h, or centred on z when it lies on its side."""
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, vertices=sides, location=(at[0], at[1], z + (h / 2 if axis == 'Z' else 0)))
    obj = bpy.context.object
    if axis == 'X':
        obj.rotation_euler = (0, math.pi / 2, 0)
    if axis == 'Y':
        obj.rotation_euler = (math.pi / 2, 0, 0)
    return finish(obj, mat, bevel)


def plate(outline, thick, mat, bevel=.02):
    """A flat shape in x and z, given a thickness along y."""
    n = len(outline)
    verts = [(x, y, z) for y in (-thick / 2, thick / 2) for x, z in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[(i + 1) % n, i, n + i, n + (i + 1) % n] for i in range(n)]
    mesh = bpy.data.meshes.new('plate')
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    obj = bpy.data.objects.new('plate', mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent()
    bpy.ops.object.mode_set(mode='OBJECT')
    return finish(obj, mat, bevel)


def tool(name, parts, height):
    """Joins parts under an empty at the middle of the tool, so it turns about its centre."""
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    root.location = (0, 0, height / 2)
    bpy.context.view_layer.update()
    for part in parts:
        part.parent = root
        part.matrix_parent_inverse = root.matrix_world.inverted()
    return root


# The tools. Each stands on z = 0 and faces the camera.

def hammer():
    claw = [(-.1, 1.62), (-.1, 1.9), (-.3, 1.9), (-.55, 1.8), (-.72, 1.62), (-.5, 1.68), (-.3, 1.66)]
    return tool('hammer', [
        rod(.1, .95, 0, RED, .085), rod(.06, .75, .9, YELLOW, sides=32),
        box((.26, .24, .32), (0, 0, 1.76), STEEL), rod(.1, .2, 1.76, STEEL, axis='X', at=(.2, 0)),
        rod(.16, .22, 1.76, STEEL, axis='X', at=(.38, 0)), plate(claw, .2, STEEL),
    ], 1.9)


def screwdriver(shade=YELLOW):
    grips = [rod(.035, .52, .12, DARK, sides=16, at=(math.cos(a) * .125, math.sin(a) * .125)) for a in (i * math.tau / 6 for i in range(6))]
    return tool('screwdriver', [
        rod(.15, .75, 0, shade, .13, bevel=.05), *grips, rod(.09, .12, .74, DARK), rod(.045, .85, .85, STEEL, sides=32),
        plate([(-.045, 1.62), (.045, 1.62), (.085, 1.86), (-.085, 1.86)], .035, STEEL, .005),
    ], 1.86)


def wrench():
    outline = [(-.11, .33), (.11, .33), (.095, 1.35)]
    centre, r = (0, 1.62), .31
    outline += [(centre[0] + r * math.sin(a), centre[1] - r * math.cos(a)) for a in (math.radians(d) for d in range(24, 150, 7))]
    outline += [(.13, 1.62), (.07, 1.53), (-.07, 1.53), (-.13, 1.62)]
    outline += [(centre[0] - r * math.sin(a), centre[1] - r * math.cos(a)) for a in (math.radians(d) for d in range(149, 23, -7))]
    outline += [(-.095, 1.35)]
    bpy.ops.mesh.primitive_torus_add(major_radius=.2, minor_radius=.08, major_segments=64, minor_segments=20, location=(0, 0, .14), rotation=(math.pi / 2, 0, 0))
    ring = finish(bpy.context.object, (BLUE, .3, .2), 0)
    ring.scale.z = .8
    return tool('wrench', [plate(outline, .12, (BLUE, .3, .2), .03), ring], 1.9)


def pencil(shade=YELLOW):
    return tool('pencil', [
        rod(.1, .16, 0, PINK, sides=32, bevel=.03), rod(.105, .13, .15, STEEL, sides=32, bevel=.01), rod(.105, 1.15, .28, shade, sides=6, bevel=.008),
        rod(.105, .27, 1.43, CREAM, .03, sides=24, bevel=0), rod(.032, .08, 1.69, DARK, .004, sides=24, bevel=0),
    ], 1.78)


def ruler():
    ticks = [box((.17 if i % 4 == 0 else .1, .01, .014), (.17 - (.085 if i % 4 == 0 else .05), -.034, .1 + i * .1), DARK, 0) for i in range(18)]
    return tool('ruler', [box((.38, .06, 1.9), (0, 0, .95), CREAM, .015), *ticks], 1.9)


def brush():
    return tool('brush', [
        rod(.05, .8, 0, RED, .1), rod(.1, .3, .78, RED, .13), box((.5, .15, .2), (0, 0, 1.13), RED, .06),
        box((.54, .17, .2), (0, 0, 1.3), STEEL, .015), box((.5, .13, .42), (0, 0, 1.6), CREAM, .04), box((.51, .135, .16), (0, 0, 1.76), BLUE, .05),
    ], 1.84)


def lens():
    """The new tool."""
    bpy.ops.mesh.primitive_torus_add(major_radius=.42, minor_radius=.065, major_segments=96, minor_segments=24, location=(0, 0, 1.42), rotation=(math.pi / 2, 0, 0))
    ring = finish(bpy.context.object, ORANGE, 0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.41, segments=96, ring_count=48, location=(0, 0, 1.42))
    glass = bpy.context.object
    glass.scale.y = .16
    finish(glass, ('#e8f6f2', .02, 0, 1), 0)
    return tool('lens', [rod(.09, .8, 0, DARK, .075, bevel=.04), rod(.06, .2, .78, STEEL), ring, glass], 1.88)


def toolbox():
    """Open at the front edge, with its lid tipped back. The floor of the box is at z = 0."""
    w, d, h, t = 2.9, 1.15, .95, .06
    parts = [
        box((w, d, t), (0, 0, t / 2), ORANGE), box((w, t, h), (0, -d / 2, h / 2), ORANGE), box((w, t, h), (0, d / 2, h / 2), ORANGE),
        box((t, d, h), (-w / 2, 0, h / 2), ORANGE), box((t, d, h), (w / 2, 0, h / 2), ORANGE),
        box((w + .1, .1, .1), (0, -d / 2, h), RED), box((.1, d + .1, .1), (-w / 2, 0, h), RED), box((.1, d + .1, .1), (w / 2, 0, h), RED),
        box((w + .1, .1, .1), (0, d / 2, h), RED), box((w - .2, d - .15, .02), (0, 0, h - .22), DARK, 0),
        box((.95, .03, .34), (0, -d / 2 - .035, .5), CREAM, .02),
    ]
    for x in (-1, 1):
        parts += [box((.24, .06, .3), (x * 1, -d / 2 - .06, h - .1), STEEL, .025), box((.14, .05, .1), (x * 1, -d / 2 - .1, h - .2), STEEL, .02)]
    return tool('toolbox', parts, 0)


def pegboard(y, w, h, z=0, shade='#1f5a48'):
    """A board with holes on a one third inch grid. The holes give each view something to line up with."""
    box((w, .1, h), (0, y + .05, z), (shade, .6), .02)
    step = .36
    bpy.ops.mesh.primitive_cylinder_add(radius=.045, depth=.02, vertices=20, location=(0, y - .002, z), rotation=(math.pi / 2, 0, 0))
    hole = finish(bpy.context.object, ('#0c2a21', .9), 0)
    for i in range(-int(w / 2 / step), int(w / 2 / step) + 1):
        for j in range(-int(h / 2 / step), int(h / 2 / step) + 1):
            copy = hole.copy()
            copy.location = (i * step, y - .002, z + j * step)
            bpy.context.collection.objects.link(copy)
    bpy.data.objects.remove(hole)


# Scenes

def reset():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for device in prefs.devices:
        device.use = True
    scene.cycles.device = 'GPU'
    scene.cycles.samples = 96 if SCALE == 1 else 32
    scene.cycles.use_denoising = True
    scene.cycles.seed = 1
    scene.render.resolution_x, scene.render.resolution_y = int(2160 * SCALE), int(1440 * SCALE)
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 91
    world = scene.world or bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.75, .85, 1, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .35


def light(at, target, size, power, tint=(1, 1, 1)):
    data = bpy.data.lights.new('light', 'AREA')
    data.size, data.energy, data.color = size, power, tint
    obj = bpy.data.objects.new('light', data)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (Vector(target) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


def camera(x=0, z=0):
    """Slides sideways or up and down without turning, then shifts the lens so the print's surface stays put. That's what keeps y = 0 still in every view."""
    data = bpy.data.cameras.new('camera')
    data.sensor_width = 36
    data.lens = 36 * DISTANCE / PRINT_W
    data.shift_x, data.shift_y = -x / PRINT_W, -z / PRINT_W
    obj = bpy.data.objects.new('camera', data)
    bpy.context.collection.objects.link(obj)
    obj.location = (x, -DISTANCE, z)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.scene.camera = obj


def render(name):
    bpy.context.scene.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


def pose(obj, x, y, z, lean=0, turn=0, tip=0):
    obj.location = (x, y, z)
    obj.rotation_euler = (math.radians(tip), math.radians(lean), math.radians(turn))
    return obj


def room():
    pegboard(2.6, 12, 9)
    floor = box((14, 9, .1), (0, -1, -1.75), ('#174637', .5), 0)
    light((-4, -7, 6), (0, 0, 0), 3, 780, (1, .94, .85))
    light((6, -5, 2), (0, 0, 0), 4, 190, (.75, .88, 1))
    light((0, -1, 6), (0, 1.5, 0), 3, 170)


def burst():
    """Tools burst out of the box. They fan out from behind the print's surface to well in front of it."""
    reset()
    room()
    pose(toolbox(), 0, .35, -1.7)
    pose(ruler(), -1.62, 1.5, .62, -24, 12)
    pose(brush(), 1.68, 1.45, .55, 26, -14)
    pose(wrench(), -.72, .95, .62, -11, 10)
    pose(hammer(), .82, .75, .55, 12, 0)
    pose(pencil(), -1.55, -.35, -.02, -42, 0, 14)
    pose(screwdriver(), 1.72, -.45, -.12, 46, 0, 12)
    pose(lens(), .06, -1.15, .42, 6, 8, 10)


def depth():
    """For lenses running up and down. The first view is from the left."""
    burst()
    for i in range(0, VIEWS, EVERY):
        camera(x=(i / (VIEWS - 1) - .5) * TRACK)
        render(f'depth_{i + 1:02d}.jpg')


def tilt():
    """The same scene for lenses running side to side. The first view is from above."""
    burst()
    for i in range(0, VIEWS, EVERY):
        camera(z=(.5 - i / (VIEWS - 1)) * TRACK)
        render(f'tilt_{i + 1:02d}.jpg')


def motion():
    """The tools take turns to jump. The last frame leads back into the first, because a lenticular print repeats as it turns."""
    reset()
    room()
    pose(toolbox(), 0, -.1, -1.7)
    jumpers = [(ruler(), -1.1, .16), (wrench(), -.62, 0), (lens(), 0, -.14), (hammer(), .6, .06), (brush(), 1.12, .18)]
    for i in range(0, FRAMES, EVERY):
        for j, (obj, x, y) in enumerate(jumpers):
            turn = i / FRAMES - j / len(jumpers)
            hop = max(0, math.sin(turn * math.tau))
            pose(obj, x * (1 + hop * .45), y, -.42 + hop * 1.22, x * 9 + hop * x * 15, hop * 20 * (1 if j % 2 else -1))
        camera()
        render(f'motion_{i + 1:02d}.jpg')


def flip():
    """Outlines on a pegboard, then the tools that belong there. Everything else stays still, which keeps ghosting down."""
    reset()
    pegboard(.2, 9, 7, shade='#1f5a48')
    light((-4, -7, 6), (0, 0, 0), 2.5, 700, (1, .94, .85))
    light((6, -6, 1), (0, 0, 0), 4, 170, (.75, .88, 1))
    makers = [hammer, screwdriver, wrench, lens, pencil, brush, ruler]
    places = [(-2.1, .62), (-1.42, -.62), (-.78, .62), (.06, -.5), (.82, .62), (1.6, -.6), (2.42, .55)]
    outlines, tools = [], []
    for make, (x, z) in zip(makers, places):
        obj = pose(make(), x, 0, z)
        obj.scale = (1.05, 1.05, 1.05)
        tools += obj.children
        shape = pose(make(), x, .19, z)
        shape.scale = (1.05, .012, 1.05)
        for part in shape.children:
            part.data.materials.clear()
            part.data.materials.append(material(CREAM, .7))
        outlines += shape.children
    camera()
    for name, shown, hidden in (('flip_01.jpg', outlines, tools), ('flip_02.jpg', tools, outlines)):
        for obj in shown:
            obj.hide_render = False
        for obj in hidden:
            obj.hide_render = True
        render(name)


os.makedirs(OUT, exist_ok=True)
for name, make in (('depth', depth), ('tilt', tilt), ('motion', motion), ('flip', flip)):
    if WHICH in (name, 'all'):
        make()
