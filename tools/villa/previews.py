"""Quick Cycles renders to judge a villa without the game."""
import math
import os

import bpy

import core

SHOTS = {
    'a': {
        'front': ((4, 3.2, 40), (0, 3.2, 5), 22),
        'aerial': ((30, 30, 40), (0, 1, 5), 24),
        'back': ((-14, 6, -30), (-3, 3, -9), 24),
        'living': ((-3.2, 1.7, 7.5), (-12, 2.6, 2.5), 16),
        'living2': ((-13, 1.7, 6), (-4, 2.0, -2), 16),
        'dining': ((6, 1.7, 6), (0, 1.2, -4), 16),
        'hall': ((-3, 1.7, -8), (-7, 1.5, -3), 16),
        'gallery': ((-3, 5.3, -8), (-8, 4.2, 3), 16),
        'master': ((7, 5.3, 6), (0, 4.4, 0), 16),
        'balcony': ((13, 5.4, 9), (-4, 3.2, 16), 18),
        'pool': ((-15.5, 2.2, 22.5), (0, 2.5, 6), 18),
    },
    'teahill': {
        'front': ((5, 4.6, 27), (-1.2, 4.2, 3), 24),
        'aerial': ((22, 17, 24), (-1.5, 3.5, 2), 26),
        'wing': ((-19, 5, 15), (-5, 3.2, 0), 24),
        'back': ((14, 8, -20), (-1, 4, -1), 24),
        'eaves': ((13.5, 2.2, 12), (6.5, 5.6, 4), 24),
        'hall': ((3.4, 1.65, 3.4), (-1.6, 1.4, -3), 16),
        'moon': ((4.6, 1.6, -0.3), (-6, 1.35, -0.3), 18),
        'roast': ((-7.0, 1.7, 1.6), (-11, 1.0, -2), 16),
        'upstairs': ((-3.9, 5.85, 1.9), (3, 5.6, -3), 15),
        'timbers': ((-4, 5.6, 1.6), (2, 8.6, -1.5), 15),
        'balcony': ((5.4, 5.8, 3.2), (-4, 5.2, 3.0), 16),
        'pavilion': ((26.5, -2.4, 7.5), (32.4, -3.2, 1), 28),
        'gallery': ((7.0, 1.6, 5.0), (-4, 1.6, 4.9), 18),
    },
    'pottery': {
        'front': ((6, 5.0, 38), (-2, 3.4, 2), 24),
        'aerial': ((14, 26, 44), (-12, 2.5, 4), 24),
        'court': ((9, 1.7, 15.5), (-6, 2.4, 4), 18),
        'kiln': ((-12, 3.2, 25), (-29, 3.4, 11), 20),
        'mouth': ((-14.6, 1.6, 14.6), (-21, 1.7, 10.6), 20),
        'steps': ((-24, 2.6, 13.2), (-36, 4.6, 12.4), 20),
        'inside': ((-22.5, 2.0, 11.2), (-34, 4.0, 10.9), 17),
        'back': ((-10, 13, -34), (-6, 3, -4), 24),
        'hall': ((3.2, 1.7, 5.4), (-1.6, 1.9, -3), 15),
        'hall2': ((-3.6, 1.7, -2.6), (1.5, 2.4, 6), 15),
        'glaze': ((0.2, 1.7, -3.4), (-3.4, 1.1, -7), 16),
        'loft': ((3.0, 5.3, -3.0), (-2, 4.9, -8.5), 15),
        'show': ((9.6, 1.65, 3.0), (8.0, 1.6, -5), 16),
        'yard': ((-9.6, 1.7, 5.8), (-7.6, 1.2, -2), 16),
        'kitchen': ((1.8, 1.65, -9.8), (-2.4, 1.2, -14), 16),
        'bed': ((0.2, 5.25, -9.8), (-3, 4.5, -13.6), 16),
        'landing': ((3.4, 5.25, -9.9), (8.6, 4.9, -13.4), 16),
        'roof': ((9.0, 8.9, -9.8), (-1, 8.0, -13.4), 17),
    },
    'village': {
        'aerial': ((30, 30, 46), (0, 1, 2), 24),
        'aerial2': ((-34, 26, -38), (0, 1, 2), 24),
        'square': ((6, 2.4, 9), (-6, 3, -10), 18),
        'hai': ((7, 3.4, 0.5), (0, 3.2, -15), 24),
        'liu': ((11, 2.8, 2.5), (17, 3, -11), 24),
        'mi': ((-9, 4, 1.0), (-15.6, 4, -13), 24),
        'tang': ((-6, 3.2, 8), (-19, 3.8, 2.4), 24),
        'gui': ((4.0, 2.4, -1.2), (17.6, 2.8, 3.2), 24),
        'peng': ((-7, 2.2, 5), (-13.6, 2.2, 17), 24),
        'shi': ((-5, 2.4, 6), (1.6, 2.2, 19), 24),
        'zhong': ((9.0, 2.4, 5.8), (15.0, 2.4, 18.8), 24),
        'hai1': ((-1.0, 2.5, -12.1), (3.6, 1.85, -15.6), 15),
        'hai2': ((1.0, 2.55, -15.6), (-4.2, 1.75, -13.8), 15),
        'hai3': ((-4.5, 5.45, -12.0), (-1.0, 4.55, -15.0), 15),
        'hai4': ((-0.2, 5.45, -12.0), (4.0, 4.55, -15.6), 15),
        'hai5': ((2.2, 5.45, -16.6), (4.2, 4.65, -17.8), 13),
        'liu1': ((20.3, 2.0, -13.2), (14.4, 1.2, -10.6), 15),
        'liu2': ((15.4, 2.0, -12.6), (20.4, 1.3, -10.0), 15),
        'liu3': ((15.6, 4.9, -8.6), (13.8, 4.0, -12.0), 14),
        'liu4': ((16.3, 4.9, -13.2), (20.2, 3.9, -10.4), 15),
        'mi1': ((-16.4, 3.15, -10.4), (-13.0, 2.75, -14.6), 15),
        'mi2': ((-14.4, 3.15, -14.8), (-18.8, 2.45, -12.4), 15),
        'mi3': ((-15.7, 6.05, -10.5), (-18.6, 5.05, -13.6), 15),
        'tang1': ((-17.0, 2.95, 5.4), (-20.2, 2.25, -0.8), 15),
        'tang2': ((-17.0, 2.95, -0.4), (-20.2, 2.15, 5.4), 15),
        'tang3': ((-20.1, 5.85, 5.4), (-18.4, 4.85, -0.4), 15),
        'gui1': ((14.8, 1.1, -0.2), (18.8, 0.5, 6.2), 15),
        'gui2': ((15.0, 1.1, 5.6), (18.0, 0.4, -0.4), 15),
        'gui3': ((17.8, 4.0, 4.0), (16.0, 3.1, 6.0), 14),
        'gui4': ((14.8, 4.0, 3.2), (17.6, 3.0, 0.0), 15),
        'peng1': ((-10.4, 0.45, 14.9), (-16.4, -0.25, 18.2), 15),
        'peng2': ((-16.2, 0.45, 19.2), (-10.6, -0.15, 16.0), 15),
        'peng3': ((-10.6, 3.35, 17.8), (-16.2, 2.35, 16.7), 15),
        'shi1': ((-2.2, 0.65, 16.9), (4.0, -0.05, 20.0), 15),
        'shi2': ((4.2, 0.65, 18.8), (-2.0, -0.05, 19.6), 15),
        'shi3': ((4.2, 3.55, 18.0), (-1.6, 2.55, 19.8), 15),
        'zhong1': ((12.6, 0.65, 20.4), (18.4, 0.25, 17.8), 15),
        'zhong2': ((18.2, 0.65, 17.8), (12.4, 0.05, 19.8), 15),
        'zhong3': ((18.4, 3.55, 19.1), (12.8, 2.55, 18.1), 15),
    },
    'cafe': {
        'front': ((9, 4.5, 36), (0, 4.6, 5), 24),
        'aerial': ((26, 24, 34), (0, 4, 3), 26),
        'back': ((-24, 9, -22), (-2, 5, -4), 24),
        'counter': ((3.4, 1.7, 4.6), (-3.2, 1.7, -6), 16),
        'arches': ((-6.8, 1.7, 0.4), (-9.5, 1.4, 7.5), 15),
        'library': ((4.5, 5.7, 3.8), (-4, 5.2, -6), 16),
    },
}


def run(name, v, objs, door_objs, out, wanted):
    os.makedirs(out, exist_ok=True)
    sc = bpy.context.scene
    core.sky_world(0.1, sun_elev=42, sun_rot=215)
    # ground and a patch of pool water so the picture reads
    gm = bpy.data.materials.new('ground'); gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.25, 0.4, 0.14, 1)
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, -0.5)); bpy.context.object.data.materials.append(gm)
    for p in v.col.pools:
        x0, z0, x1, z1 = p['rect']
        wm = bpy.data.materials.new('water'); wm.use_nodes = True
        b = wm.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (0.5, 0.9, 0.95, 1); b.inputs['Roughness'].default_value = 0.05
        b.inputs['Transmission Weight'].default_value = 1.0; b.inputs['IOR'].default_value = 1.33
        bpy.ops.mesh.primitive_plane_add(size=1, location=core.B(((x0 + x1) / 2, p['level'], (z0 + z1) / 2)))
        o = bpy.context.object; o.scale = (x1 - x0, z1 - z0, 1); o.data.materials.append(wm)
    g = core.get_mat('glass')        # let light through without caustics
    nt = g.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_MATERIAL':
            nt.nodes.remove(n)
    onode = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    tr, gl, mx = nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeBsdfGlossy'), nt.nodes.new('ShaderNodeMixShader')
    tr.inputs[0].default_value = (0.9, 0.97, 0.97, 1); gl.inputs['Roughness'].default_value = 0.02; mx.inputs[0].default_value = 0.1
    nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], onode.inputs[0])
    names = [w.split('=')[1] for w in wanted] or list(SHOTS[name])
    for n in names:
        eye, target, lens = SHOTS[name][n]
        core.render(os.path.join(out, f'{name}_{n}.jpg'), eye, target, lens, samples=36, exposure=2.2 if eye[1] < 6.5 and abs(eye[0]) < 14 and -9 < eye[2] < 7 else 0.0)
        print('shot', n)
