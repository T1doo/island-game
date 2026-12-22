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
    'cafe': {
        'front': ((9, 4.5, 36), (0, 4.6, 5), 24),
        'aerial': ((26, 24, 34), (0, 4, 3), 26),
        'back': ((-24, 9, -22), (-2, 5, -4), 24),
        'counter': ((3.4, 1.7, 4.6), (-3.2, 1.7, -6), 16),
        'arches': ((-6.8, 1.7, 0.4), (-9.5, 1.4, 7.5), 15),
        'library': ((4.5, 5.7, 3.8), (-4, 5.2, -6), 16),
        'tea': ((3.4, 9.4, -7.2), (-5, 8.8, 1.5), 16),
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
