"""What the stone pandas of the bamboo maze own besides themselves: the block each sits on, the cane it holds, and what
stands by the gong on some mornings. In woodwork.glb; `stonePanda` and `pandaBlock` replace those of forest.glb (the cane was fixed to the block).

The game relies on (src/game/play/BambooMaze.ts): the panda faces +Z with its seat 0.155 above the foot of the block; the
cane's middle is its origin and it runs along X; the slab's top lies at TOP and it stays inside R; the mat is 0.045 high.
"""
import math

import bmesh
import bpy
import numpy as np
from forest_lake import cane
from kit import MB, UP, box, fnoise, hexc, mix, norm, rot_x, rot_z, shade, tube, v3
from mathutils import Matrix
from scenery_beach import HARD
from skit import lathe, sphere, torus

TOP, R = 0.27, 0.41
BARK, WOOD, RING = hexc('#6a5038'), hexc('#c79a63'), hexc('#8f6236')


def leaf(mb, q, d, long, wide, a, b):
    """A bamboo leaf from q along d, seen from both sides."""
    d = norm(d)
    side = norm(np.cross(d, UP if abs(d[1]) < 0.9 else v3(1, 0, 0)))
    n = norm(np.cross(side, d))
    for sg in (1, -1):
        f = [mb.add(q, n * sg, a, (-1, 0)), mb.add(q + d * long * 0.4 + side * wide, n * sg, mix(a, b, 0.5), (-1, 0)),
             mb.add(q + d * long - UP * long * 0.08, n * sg, b, (-1, 0)), mb.add(q + d * long * 0.4 - side * wide, n * sg, mix(a, b, 0.3), (-1, 0))]
        mb.quad(*(f if sg > 0 else f[::-1]))


def seat(emit):
    base = MB()
    box(base, v3(0, 0.09, 0.03), (0.36, 0.13, 0.4), hexc('#8b877b'), top_col=hexc('#8f9470'), ch=0.03)
    emit('pandaBlock', 'solid', 0, base, **HARD)
    m = MB()
    cane(m, [v3(-0.36, -0.012, 0), v3(0, 0.006, 0.004), v3(0.36, 0, 0)], 0.02, hexc('#7fa03c'), 10, 0.16)
    for t, dy, dz in ((0.2, 0.9, 0.5), (0.3, -0.5, 0.7), (0.35, 0.5, -0.4), (0.355, -0.1, 0.35), (0.36, 0.25, 0.1), (0.1, 0.7, -0.3)):
        leaf(m, v3(t, 0.004, 0), v3(0.8, dy, dz), 0.19, 0.017, hexc('#5d8a2e'), hexc('#9cc458'))
    emit('pandaCane', 'solid', 0, m)


def slab(emit):
    """A slice of an old trunk for a table: bark outside, rings on top, three knees of root to stand on; on it a plate of bamboo shoots and a twig in a bottle."""
    m = MB()
    n, prof = 40, [(0.9, 0.075), (0.96, 0.1), (0.985, 0.17), (1.0, 0.235), (0.985, 0.262), (0.955, TOP)]

    def rim(a):
        return R * (0.94 + 0.035 * math.sin(3 * a + 0.6) + 0.02 * math.sin(7 * a) + 0.008 * math.sin(17 * a))
    rows = []
    for i, (r, y) in enumerate(prof):
        row = []
        for k in range(n + 1):
            a = k / n * math.tau
            d, rib = v3(math.cos(a), 0, math.sin(a)), 0.014 * abs(math.sin(a * 13 + y * 6)) * (0 if i > 3 else 1)
            col = shade(BARK, 0.75 + 0.35 * abs(math.sin(a * 13 + y * 6)) + 0.2 * fnoise(d * 3 + y * 5, 5.0, 2)) if i < 5 else shade(WOOD, 0.85)
            row.append(m.add(d * (rim(a) * r - rib) + UP * y, norm(d + UP * (0.1 if i < 4 else 0.8)), col, (-1, 0)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            m.quad(a[k + 1], a[k], b[k], b[k + 1])
    # the top: rings, darker towards the heart, one crack
    rings, last = 15, None
    for i in range(rings + 1):
        f = 0.955 * (1 - i / rings)
        row = []
        for k in range(n + 1):
            a = k / n * math.tau
            c = mix(WOOD, RING, (0.55 if i % 2 else 0.12) * (0.7 + 0.3 * math.sin(i * 2.7)) + 0.25 * (1 - f))
            if abs(math.sin((a - 0.5) / 2)) < 0.05 and f > 0.3:
                c = shade(RING, 0.55)
            row.append(m.add(v3(math.cos(a) * rim(a) * f + 0.03 * (1 - f), TOP, math.sin(a) * rim(a) * f - 0.02 * (1 - f)), UP, shade(c, 1 + 0.06 * math.sin(a * 5 + i)), (-1, 0)))
        if last:
            for k in range(n):
                m.quad(last[k + 1], last[k], row[k], row[k + 1])
        last = row
    for k in range(3):
        a = 0.5 + k * math.tau / 3
        d = v3(math.cos(a), 0, math.sin(a))
        tube(m, [d * 0.2 + UP * 0.12, d * 0.28 + UP * 0.075, d * 0.34 + UP * 0.03, d * 0.39 - UP * 0.02], [0.075, 0.066, 0.055, 0.05], 10, [shade(BARK, 0.8)] * 4, [(-1, 0)] * 4)
    # moss on the shady side
    for k in range(7):
        a = 2.4 + 0.17 * k
        sphere(m, v3(math.cos(a) * R * 0.95, 0.2 + 0.03 * math.sin(k * 2.3), math.sin(a) * R * 0.95), 0.03 + 0.008 * math.sin(k * 5), hexc('#6f8a3f'), 7, squash=(1, 0.8, 1))
    # the plate, five shoots in their husks
    c = v3(0.03, TOP, 0.2)
    lathe(m, [(0.045, 0.0), (0.06, 0.004), (0.082, 0.016), (0.08, 0.019), (0.055, 0.009), (0.0, 0.008)], 22, hexc('#9fbfae'), at=c, cols=[hexc('#7fa294')] * 2 + [hexc('#b9d3c4')] * 4)
    for k, (x, z, a) in enumerate(((-0.026, 0.012, 0.3), (0.006, 0.02, 0.1), (0.034, 0.004, -0.2), (-0.01, -0.02, 0.5), (0.012, 0.0, 0.9))):
        q, d = c + v3(x, 0.02 + (0.016 if k == 4 else 0), z), v3(math.cos(a), 0.12, math.sin(a))
        tube(m, [q - d * 0.036, q - d * 0.01, q + d * 0.016, q + d * 0.042], [0.0125, 0.0135, 0.009, 0.0015], 8, [hexc('#e8dcae'), hexc('#d9c98a'), hexc('#a9b566'), hexc('#6f8d3c')], [(-1, 0)] * 4)
    # a bottle of brown glaze with a flowering twig
    b = v3(-0.03, TOP, -0.21)
    lathe(m, [(0.02, 0.0), (0.031, 0.012), (0.034, 0.032), (0.022, 0.056), (0.0105, 0.068), (0.0105, 0.082), (0.0145, 0.088), (0.009, 0.088), (0.008, 0.07)], 16, hexc('#6d4a36'), at=b, cols=[hexc('#5a3b2b')] * 3 + [hexc('#8a6248')] * 6)
    tw = [b + v3(0, 0.07, 0), b + v3(0.008, 0.13, 0.004), b + v3(0.03, 0.18, 0.0), b + v3(0.036, 0.23, -0.012)]
    tube(m, tw, [0.0026, 0.0024, 0.002, 0.0012], 5, [hexc('#5b4430')] * 4, [(-1, 0)] * 4)
    for q, s in ((tw[2], 1), (tw[3], 0.9), (tw[1] + v3(0.002, 0.02, 0.004), 0.8), (tw[2] + v3(0.004, 0.026, -0.006), 0.6)):
        for k in range(5):
            a = k / 5 * math.tau
            sphere(m, q + v3(math.cos(a) * 0.0085, 0.002, math.sin(a) * 0.0085) * s, 0.0062 * s, hexc('#f1a9b6'), 6, squash=(1, 0.5, 1))
        sphere(m, q + UP * 0.004 * s, 0.0038 * s, hexc('#f2cf62'), 6)
    emit('pandaTable', 'solid', 0, m)


def mat(emit):
    """A round mat, plaited in coils."""
    m = MB()
    prof, cols, k = [(0.32, 0.0)], [hexc('#8f7a48')], 0
    for i in range(9):
        r = 0.32 - i * 0.034
        prof += [(r + 0.006 if i == 0 else r, 0.022), (r - 0.017, 0.045), (r - 0.031, 0.026)]
        cols += [hexc('#b79c5c'), hexc('#dcc588') if i % 3 else hexc('#a9b96a'), hexc('#7d6a3c')]
    prof.append((0.0, 0.04)); cols.append(hexc('#dcc588'))
    lathe(m, prof, 30, hexc('#cdb474'), cols=cols)
    emit('pandaMat', 'solid', 0, m)


def panda(emit):
    """A panda of painted stone, sitting; 1.12 m to the tips of its ears with the block it stands on. The hands of the player know its head: keep its size."""
    black, white, grey, stone = (0.1, 0.105, 0.112), (0.83, 0.82, 0.77), (0.3, 0.29, 0.285), (0.45, 0.45, 0.42)
    P = [  # centre, radii, colour, pitch
        ((0, 0.5, -0.03), (0.27, 0.29, 0.245), white, 0), ((0, 0.655, -0.03), (0.235, 0.115, 0.2), black, 0), ((0, 0.92, 0.03), (0.225, 0.19, 0.195), white, 0),
        ((0, 0.862, 0.19), (0.095, 0.068, 0.082), white, 0), ((0, 0.9, 0.268), (0.03, 0.019, 0.02), black, 0), ((0, 0.4, -0.27), (0.06, 0.055, 0.05), white, 0)]
    for s in (-1, 1):
        P += [((s * 0.165, 1.085, 0.01), (0.075, 0.075, 0.042), black, 0), ((s * 0.2, 0.31, 0.2), (0.1, 0.105, 0.2), black, -0.12), ((s * 0.215, 0.345, 0.385), (0.085, 0.115, 0.05), black, -0.2),
              ((s * 0.105, 0.865, 0.12), (0.1, 0.08, 0.1), white, 0), ((s * 0.235, 0.6, 0.06), (0.09, 0.13, 0.1), black, 0), ((s * 0.2, 0.52, 0.17), (0.075, 0.075, 0.12), black, 0.2), ((s * 0.115, 0.5, 0.27), (0.065, 0.065, 0.065), black, 0)]
    me = bpy.data.meshes.new('panda')
    bm = bmesh.new()
    for c, r, _, pitch in P:
        bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1, matrix=Matrix.Translation(c) @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Diagonal((*r, 1)))
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('panda', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.0095
    m = ob.modifiers.new('s', 'SMOOTH'); m.factor = 0.5; m.iterations = 4
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = 0.17
    done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    done.calc_loop_triangles()
    solid = MB()

    def near(p):
        ds = []
        for c, r, k, pitch in P:
            q = rot_x(-pitch) @ (p - np.array(c)) / np.array(r)
            ds.append(((np.linalg.norm(q) - 1) * min(r), k))
        ds.sort(key=lambda d: d[0])
        # how deep in a fold between two limbs
        return ds[0][1], max(0.0, 1 - abs(ds[1][0] - ds[0][0]) / 0.02) * (1 if ds[1][0] < 0.02 else 0)
    ids = []
    for v in done.vertices:
        p, n = np.array(v.co), np.array(v.normal)
        col, fold = near(p + n * 0.004 * fnoise(p, 40.0, 2))
        for s in (-1, 1):
            if p[1] > 0.86 and p[2] > 0.1:      # the dark patches round the eyes, slanting down and out
                q = rot_z(-0.6 * s) @ (p - v3(s * 0.088, 0.945, p[2]))
                if (q[0] / 0.043) ** 2 + (q[1] / 0.061) ** 2 < 1:
                    col = black
            q = p - v3(s * 0.165, 1.083, 0.05)   # the hollow of the ear
            if p[1] > 1.04 and n[2] > 0.5 and (q[0] / 0.043) ** 2 + (q[1] / 0.043) ** 2 < 1:
                col = grey
        worn = fnoise(p, 9.0, 3)
        chips = max(0.0, fnoise(p + 7, 34.0, 2) - 0.32) * 2.2
        col = shade(mix(col, stone, min(0.75, 0.06 + 0.2 * max(0, worn) + chips)), (0.92 + 0.1 * fnoise(p + 3, 26.0, 2) + 0.08 * n[1]) * (1 - 0.38 * fold))
        moss = max(0.0, 0.62 - (p[1] - 0.17) * 4.2 + worn * 1.2) * (0.55 + 0.45 * fold) + max(0.0, worn - 0.24) * max(0, n[1]) * 1.1
        ids.append(solid.add(p, n, mix(col, shade(hexc('#5f7a34'), 0.9 + 0.3 * fnoise(p, 60.0, 2)), min(0.72, moss * 0.8)), (-1, 0)))
    for t in done.loop_triangles:
        solid.tri(*[ids[i] for i in t.vertices])
    ob.to_mesh_clear(); bpy.data.objects.remove(ob)
    pad = (0.36, 0.3, 0.29)
    for s in (-1, 1):
        # bright eyes with a dark pupil and a glint, the mouth, the pads under its feet
        e = v3(s * 0.081, 0.95, 0.197)
        d = norm(v3(s * 0.3, 0.06, 1))
        sphere(solid, e, 0.0185, (0.86, 0.83, 0.72), 12)
        sphere(solid, e + d * 0.0085, 0.0128, (0.05, 0.035, 0.03), 12)
        sphere(solid, e + d * 0.0195 + v3(-0.003, 0.004, 0), 0.0026, (1.0, 1.0, 1.0), 6)
        tube(solid, [v3(0, 0.882, 0.279), v3(0, 0.862, 0.2755), v3(s * 0.017, 0.851, 0.2695), v3(s * 0.036, 0.858, 0.26)], [0.0032, 0.0034, 0.0034, 0.002], 6, [(0.12, 0.1, 0.1)] * 4, [(-1, 0)] * 4)
        f, M = v3(s * 0.215, 0.345, 0.385), rot_x(-0.2)
        sphere(solid, f + M @ v3(0, -0.028, 0.045), 0.042, pad, 14, squash=(1, 0.86, 0.2))
        for k in range(4):
            a = 0.62 + k * 0.62
            sphere(solid, f + M @ v3(math.cos(a) * 0.054, 0.012 + math.sin(a) * 0.046, 0.039 - 0.005 * abs(k - 1.5)), 0.0155, pad, 10, squash=(0.9, 1.05, 0.35))
    emit('stonePanda', 'solid', 0, solid)


def build_pandas(emit):
    panda(emit)
    seat(emit)
    slab(emit)
    mat(emit)
