"""The bamboo maze of the western forest: wall, post, gate, arch, the gong and the stone pandas. Part of forest.glb.
Laid out by src/world/Maze.ts (CELL and the height of the walls are repeated there)."""
import math
import random

import bpy
import numpy as np
from forest_lake import cane, paper, tie
from forest_plants import BAMBOO, card
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from skit import DARK, ROPE, WARM, lathe, rope, sphere, torus

CELL = 2.6
GREEN, STRAW = hexc('#7d9a45'), hexc('#c3b265')
RED, BRONZE = hexc('#b5302a'), hexc('#b98a3e')


def spray(leaf, rng, at, d, size, tone):
    """A twig of bamboo leaves standing out towards d."""
    stem = norm(d + UP * rng.uniform(-0.2, 0.4))
    face = UP * 0.9 + d * 0.3
    face = norm(face - stem * float(np.dot(face, stem)))
    n0 = len(leaf.n)
    card(leaf, at - stem * 0.05, stem, face, size * rng.uniform(0.8, 1.2), shade(mix(hexc('#c9d6a0'), (1, 1, 1), tone), rng.uniform(0.85, 1.1)), BAMBOO, (0.12, rng.random()), rng.random() < 0.5, 3, 0.12, UP, 0.3)
    for i in range(n0, len(leaf.n)):
        leaf.n[i] = tuple(float(q) for q in norm(d * 0.5 + UP * 0.8))


def wall(emit, name, seed):
    """One cell of living fence along X, between two posts: canes side by side in the ground, rails tied to both faces, leaves on top."""
    rng = random.Random(seed)
    solid, leaf = MB(), MB()
    n, w = 21, CELL - 0.16
    for k in range(n):
        x = -w / 2 + w * (k + 0.5) / n
        r, H = rng.uniform(0.052, 0.062), rng.uniform(2.36, 2.62)
        z, lean = 0.016 * (1 if k % 2 else -1), rng.uniform(-0.014, 0.014)
        col = shade(mix(GREEN, STRAW, rng.random() ** 1.3), rng.uniform(0.86, 1.08))
        ph, node = rng.uniform(0, 0.45), rng.uniform(0.44, 0.52)
        ss, rr, cc = [-0.3, 0.0], [r, r], [shade(col, 0.45), shade(col, 0.6)]
        s = 0.12 + ph
        while s < H - 0.08:
            for ds, f, c in ((-0.035, 1.0, mix(col, hexc('#e4e8cc'), 0.35)), (0.0, 1.12, shade(col, 0.6)), (0.03, 1.0, col)):
                ss.append(s + ds); rr.append(r * f); cc.append(shade(c, 0.78 + 0.24 * min(1, s / 1.4)))
            s += node
        ss.append(H); rr.append(r * 0.95); cc.append(col)
        tube(solid, [v3(x + lean * s, s, z) for s in ss], rr, 5, cc, [(0, 0)] * len(ss), cap=False)
        lathe(solid, [(r * 0.95, 0)], 5, STRAW, at=(x + lean * H, H, z), cap=True)
        if rng.random() < 0.62:
            for q in range(rng.choice((1, 2, 2))):
                a = rng.uniform(0, math.tau)
                spray(leaf, rng, v3(x, H - rng.uniform(0.0, 0.5), z), norm(v3(math.cos(a) * 0.55, 0.25, math.sin(a))), 0.72, rng.random())
        if rng.random() < 0.1:
            spray(leaf, rng, v3(x, rng.uniform(0.7, 1.6), z), v3(0, 0.1, rng.choice((-1, 1))), 0.42, 0.3)
    for y in (0.5, 1.95):
        for s in (-1, 1):
            cane(solid, [v3(-CELL / 2 + 0.05, y + 0.012 * s, 0.084 * s), v3(CELL / 2 - 0.05, y - 0.012 * s, 0.084 * s)], 0.03, shade(STRAW, 0.92), 6, 0.62, coarse=True)
        for k in range(4):
            x = -w / 2 + w * (k + 0.5) / 4
            for q in range(2):                  # rope over both rails, crossed
                a, b = v3(x - 0.035, y - 0.045, 0.118), v3(x + 0.035, y + 0.045, 0.118)
                if q:
                    a[0], b[0] = b[0], a[0]
                for s in (-1, 1):
                    cylinder(solid, a * (1, 1, s), b * (1, 1, s), 0.011, 0.011, 4, shade(ROPE, 0.95 - 0.1 * q), cap=False)
    shade_ = MB()                                # never seen: throws the shadow of the whole wall for a dozen triangles
    box(shade_, v3(0, 1.1, 0), (CELL / 2, 1.42, 0.03), (1, 1, 1), ch=0)
    emit(name, 'solid-cut', 0, solid); emit(name, 'leaf', 0, leaf); emit(name, 'solid-shade', 0, shade_)


def maze_post(emit):
    solid = MB()
    cane(solid, [v3(0, -0.4, 0), v3(0, 2.78, 0)], 0.082, shade(STRAW, 0.9), 10, 0.5)
    lathe(solid, [(0.085, 2.77), (0.07, 2.8), (0.0, 2.81)], 10, shade(STRAW, 0.8), cols=[shade(STRAW, 0.8), shade(STRAW, 1.05), shade(STRAW, 1.0)])
    for y in (0.5, 1.95):
        tie(solid, v3(0, y, 0), UP, 0.096, 0.15)
    emit('mazePost', 'solid-cut', 0, solid, **HARD)
    thin = MB()
    cylinder(thin, v3(0, -0.2, 0), v3(0, 2.78, 0), 0.08, 0.08, 5, (1, 1, 1))
    emit('mazePost', 'solid-shade', 0, thin)


def gate(emit):
    """One leaf of a gate, hinged on the Y axis, reaching to x = 1.16, 2.3 m high; the same from both sides."""
    solid = MB()
    W, H = 1.15, 2.3
    for x in (0.06, W - 0.05):
        cane(solid, [v3(x, 0.05, 0), v3(x, H + 0.06, 0)], 0.042, STRAW, 9, 0.4)
    for y in (0.22, 1.15, H - 0.12):
        cane(solid, [v3(0.0, y, 0.0), v3(W + 0.01, y, 0.0)], 0.034, shade(STRAW, 0.95), 8, 0.4)
    for k in range(9):
        x = 0.16 + (W - 0.31) * k / 8
        cane(solid, [v3(x, 0.12, 0.0), v3(x, H - 0.02, 0.0)], 0.024, mix(GREEN, STRAW, 0.35 + 0.3 * (k % 2)), 5, 0.44, coarse=True)
    for s in (-1, 1):
        for a, b in (((0.08, 0.26), (W - 0.07, 1.1)), ((0.08, 1.2), (W - 0.07, H - 0.16))):
            cane(solid, [v3(a[0], a[1], 0.045 * s), v3(b[0], b[1], 0.045 * s)], 0.02, shade(STRAW, 1.05), 7, 0.36, coarse=True)
        for x in (0.06, W - 0.05):
            for y in (0.22, 1.15, H - 0.12):
                cylinder(solid, v3(x - 0.05, y - 0.05, 0.043 * s), v3(x + 0.05, y + 0.05, 0.043 * s), 0.01, 0.01, 4, ROPE, cap=False)
                cylinder(solid, v3(x + 0.05, y - 0.05, 0.043 * s), v3(x - 0.05, y + 0.05, 0.043 * s), 0.01, 0.01, 4, shade(ROPE, 0.88), cap=False)
        torus(solid, (W - 0.05, 1.02, 0.075 * s), 0.055, 0.009, hexc('#3b3430'), 12, 5, M=rot_x(math.pi / 2))
        sphere(solid, v3(W - 0.05, 1.075, 0.05 * s), 0.018, hexc('#3b3430'), 7)
    emit('mazeGate', 'solid-cut', 0, solid, **HARD)


def arch(emit):
    """The way in: two pairs of thick canes, a roof of split bamboo, a board for the name and two red lanterns. Faces +Z, 2.3 m between the posts."""
    solid, planks, glow = MB(), MB(), MB()
    for sx in (-1, 1):
        for z in (-0.32, 0.32):
            cane(solid, [v3(sx * 1.32, -0.4, z), v3(sx * 1.3, 3.05, z * 0.95)], 0.075, shade(STRAW, 0.95), 8, 0.48, coarse=True)
            sphere(solid, v3(sx * 1.32, 0.02, z), 0.16, hexc('#7f7b70'), 9, squash=(1, 0.62, 1))
        for y in (0.7, 2.55):
            cane(solid, [v3(sx * 1.31, y, -0.46), v3(sx * 1.31, y, 0.46)], 0.035, STRAW, 8, 0.4)
            for z in (-0.32, 0.32):
                tie(solid, v3(sx * 1.31, y, z), UP, 0.09, 0.12)
        for k in range(3):
            cane(solid, [v3(sx * 1.31, 0.72, -0.18 + 0.18 * k), v3(sx * 1.31, 2.53, -0.18 + 0.18 * k)], 0.022, mix(GREEN, STRAW, 0.4), 5, 0.46, coarse=True)
        c = v3(sx * 0.82, 2.2, 0.36)
        rope(solid, c + UP * 0.16, v3(sx * 0.82, 2.72, 0.34), 0, 0.007, 3, 4)
        n0 = len(glow.c)
        paper(solid, glow, c, 0.17)
        for i in range(n0, len(glow.c)):
            glow.c[i] = tuple(mix(tuple(glow.c[i][:3]), hexc('#e2331f'), 0.72)) + tuple(glow.c[i][3:])
    for z in (-0.32, 0.32):
        for y, r in ((2.75, 0.06), (3.0, 0.05)):
            cane(solid, [v3(-1.75, y + 0.05, z), v3(-0.9, y, z), v3(0.9, y, z), v3(1.75, y + 0.05, z)], r, shade(STRAW, 0.9), 7, 0.5, coarse=True)
        for sx in (-1, 1):
            tie(solid, v3(sx * 1.3, 2.76, z), (1, 0, 0), 0.078, 0.14)
    # roof: split canes laid side by side down both slopes, a ridge cane with bound ends
    for s in (-1, 1):
        for k in range(30):
            x = -1.85 + 3.7 * (k + 0.5) / 30
            lift = 0.1 * abs(x / 1.85) ** 2.4
            r = 0.062
            a, b = v3(x, 3.42 + lift, 0.03 * s), v3(x * 1.02, 2.98 + lift + (0.02 if k % 2 else 0), 0.74 * s)
            col = shade(mix(hexc('#a98f55'), hexc('#8d8a5a'), (k * 7 % 5) / 5), 0.9 + 0.12 * (k % 2))
            tube(solid, [a, (a + b) / 2 - UP * 0.012, b], [r] * 3, 6, [col, shade(col, 0.95), shade(col, 1.05)], [(0, 0)] * 3)
        cane(solid, [v3(-1.8, 3.1, 0.58 * s), v3(1.8, 3.1, 0.58 * s)], 0.025, STRAW, 7, 0.45, coarse=True)
    cane(solid, [v3(-1.98, 3.62, 0), v3(-1.2, 3.5, 0), v3(1.2, 3.5, 0), v3(1.98, 3.62, 0)], 0.075, shade(STRAW, 0.85), 8, 0.5, coarse=True)
    for x in (-1.5, -0.5, 0.5, 1.5):
        tie(solid, v3(x, 3.52 + (0.04 if abs(x) > 1 else 0), 0), (1, 0, 0), 0.092, 0.14, RED)
    # the board
    box(planks, v3(0, 2.86, 0.43), (0.78, 0.19, 0.022), shade(DARK, 1.0))
    for sy in (-1, 1):
        box(planks, v3(0, 2.86 + sy * 0.2, 0.44), (0.83, 0.022, 0.034), WARM)
    for sx in (-1, 1):
        box(planks, v3(sx * 0.81, 2.86, 0.44), (0.022, 0.18, 0.034), WARM)
    out(emit, 'mazeArch', tri_planks=planks, solid=solid, glow=glow)


GONG = 0.46            # radius of the disc; it hangs with its middle 1.32 m above the ground


def gong(emit):
    """The frame of the gong (faces +Z), the disc with its cords (origin on the beam, 0.72 m above its middle), and the mallet (origin in the grip, head along +Y)."""
    planks, solid = MB(), MB()
    for sx in (-1, 1):
        x = sx * 0.78
        box(planks, v3(x, 0.07, 0), (0.09, 0.07, 0.42), DARK)
        box(planks, v3(x, 0.03, 0), (0.12, 0.05, 0.47), shade(DARK, 0.85))
        cylinder(planks, v3(x, 0.1, 0), v3(x, 2.1, 0), 0.062, 0.056, 12, RED)
        for z in (-1, 1):
            tube(planks, [v3(x, 0.72, 0.05 * z), v3(x, 0.4, 0.16 * z), v3(x, 0.14, 0.36 * z)], [0.03, 0.034, 0.04], 8, [RED] * 3, [(0, 0)] * 3)
        for y in (0.2, 0.78, 1.92):
            torus(solid, (x, y, 0), 0.062, 0.012, BRONZE, 14, 6)
        lathe(solid, [(0.058, 2.08), (0.07, 2.1), (0.05, 2.13), (0.062, 2.18), (0.02, 2.25), (0.0, 2.27)], 12, BRONZE, at=(x, 0, 0))
    # the beam sweeps up at its ends, clouds under it
    n = 17
    pts = [v3(-1.12 + 2.24 * i / (n - 1), 2.02 + 0.16 * abs(-1 + 2 * i / (n - 1)) ** 3.2, 0) for i in range(n)]
    tube(planks, pts, [0.055] * n, 10, [shade(RED, 0.95)] * n, [(0, 0)] * n)
    for sx in (-1, 1):
        cylinder(solid, pts[0 if sx < 0 else -1] - v3(0.012 * sx, 0, 0), pts[0 if sx < 0 else -1] + v3(0.02 * sx, 0.003, 0), 0.064, 0.064, 12, BRONZE)
        for k, (r, dx, dy) in enumerate(((0.09, 0.6, 1.92), (0.06, 0.5, 1.95), (0.045, 0.66, 1.8))):
            torus(planks, (sx * dx, dy, 0), r * 0.72, r * 0.3, shade(RED, 1.05 - 0.1 * k), 14, 7, M=rot_x(math.pi / 2))
    cylinder(planks, v3(-0.78, 0.42, 0), v3(0.78, 0.42, 0), 0.036, 0.036, 9, shade(RED, 0.9))
    for k in range(7):
        x = -0.54 + 0.18 * k
        cylinder(planks, v3(x, 0.14, 0), v3(x, 0.42, 0), 0.016, 0.016, 7, shade(RED, 1.05))
    cylinder(planks, v3(-0.78, 0.14, 0), v3(0.78, 0.14, 0), 0.03, 0.03, 9, shade(RED, 0.85))
    # two pegs on the right post for the mallet
    for y in (1.12, 1.4):
        cylinder(solid, v3(0.83, y, 0.0), v3(0.95, y + 0.02, 0.0), 0.012, 0.012, 7, BRONZE)
    out(emit, 'gongStand', tri_planks=planks, solid_cut=solid)
    solid = MB()
    c, M = v3(0, -0.72, 0), rot_x(math.pi / 2)
    B1, B2 = hexc('#d3a24a'), hexc('#8a6128')
    for s, prof in ((1, [(GONG, -0.045), (GONG + 0.012, -0.02), (GONG + 0.012, 0.015), (GONG - 0.02, 0.034), (0.34, 0.03), (0.325, 0.038), (0.31, 0.03), (0.17, 0.034), (0.155, 0.05), (0.11, 0.066), (0.05, 0.075), (0.0, 0.077)]),
                    (-1, [(GONG + 0.0, 0.05), (GONG - 0.03, 0.018), (GONG - 0.05, -0.016), (0.17, -0.02), (0.1, -0.045), (0.0, -0.055)])):
        m = M if s > 0 else rot_x(-math.pi / 2)
        cols = []
        for i, (r, y) in enumerate(prof):
            cols.append(mix(B2, B1, 0.35 + 0.65 * (0.5 + 0.5 * math.cos(r * 38))) if s > 0 else shade(B2, 0.8))
        lathe(solid, prof, 40, B1, at=tuple(c), cols=cols, M=m)
    for k in range(20):                          # hammered bosses round the rim
        a = k / 20 * math.tau
        sphere(solid, c + v3(math.cos(a) * 0.4, math.sin(a) * 0.4, 0.034), 0.014, shade(B1, 0.95), 7, squash=(1, 1, 0.6))
    for sx in (-1, 1):
        rope(solid, v3(sx * 0.2, 0.0, 0), c + v3(sx * 0.24, 0.41, 0.0), 0, 0.012, 3, 6, RED)
        torus(solid, (sx * 0.2, 0.0, 0), 0.066, 0.013, RED, 14, 6, M=rot_z(math.pi / 2))
        sphere(solid, c + v3(sx * 0.24, 0.4, 0.03), 0.022, RED, 8)
    emit('gongDisc', 'solid-cut', 0, solid, **HARD)
    solid = MB()
    cylinder(solid, v3(0, -0.1, 0), v3(0, 0.36, 0), 0.0145, 0.012, 9, hexc('#5f3d26'))
    for k in range(6):
        torus(solid, (0, -0.07 + 0.022 * k, 0), 0.0155, 0.004, RED, 10, 5)
    lathe(solid, [(0.0, 0.33), (0.045, 0.34), (0.062, 0.37), (0.066, 0.4), (0.062, 0.43), (0.045, 0.46), (0.0, 0.47)], 14, hexc('#d9cdb4'), cols=[hexc('#b7a98c')] * 2 + [hexc('#dfd3ba')] * 3 + [hexc('#b7a98c')] * 2)
    torus(solid, (0, 0.4, 0), 0.066, 0.007, RED, 16, 5)
    torus(solid, (0, -0.125, 0), 0.022, 0.004, RED, 10, 5, M=rot_x(math.pi / 2))
    emit('gongMallet', 'solid', 0, solid, **HARD)


def panda(emit):
    """A panda of painted stone sitting on a block, 0.95 m with it, a bamboo stalk in its paws; mossy underneath and in the folds. Faces +Z."""
    black, white, stone = (0.11, 0.115, 0.12), (0.8, 0.79, 0.74), (0.45, 0.45, 0.42)
    P = [  # centre, radii, colour, pitch
        ((0, 0.5, -0.03), (0.27, 0.29, 0.245), white, 0), ((0, 0.65, -0.03), (0.235, 0.12, 0.2), black, 0), ((0, 0.92, 0.03), (0.225, 0.19, 0.195), white, 0),
        ((0, 0.86, 0.19), (0.095, 0.07, 0.08), white, 0), ((0, 0.895, 0.262), (0.03, 0.02, 0.02), black, 0)]
    for s in (-1, 1):
        P += [((s * 0.165, 1.085, 0.01), (0.075, 0.075, 0.045), black, 0), ((s * 0.2, 0.31, 0.2), (0.1, 0.105, 0.2), black, -0.12), ((s * 0.215, 0.345, 0.385), (0.085, 0.115, 0.05), black, -0.2),
              ((s * 0.235, 0.6, 0.06), (0.09, 0.13, 0.1), black, 0), ((s * 0.2, 0.52, 0.17), (0.075, 0.075, 0.12), black, 0.2), ((s * 0.115, 0.5, 0.27), (0.065, 0.065, 0.065), black, 0)]
    me = bpy.data.meshes.new('panda')
    import bmesh
    from mathutils import Matrix
    bm = bmesh.new()
    for c, r, _, pitch in P:
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1, matrix=Matrix.Translation(c) @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Diagonal((*r, 1)))
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('panda', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.016
    m = ob.modifiers.new('s', 'SMOOTH'); m.factor = 0.5; m.iterations = 3
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = 0.13
    done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    done.calc_loop_triangles()
    solid = MB()

    def near(p):
        best, col = 9, white
        for c, r, k, pitch in P:
            q = rot_x(-pitch) @ (p - np.array(c)) / np.array(r)
            d = (np.linalg.norm(q) - 1) * min(r)
            if d < best:
                best, col = d, k
        return col
    ids = []
    for v in done.vertices:
        p, n = np.array(v.co), np.array(v.normal)
        col = near(p)
        for s in (-1, 1):                       # the dark patches round the eyes, slanting down and out, a light eye in them
            if p[1] > 0.86 and p[2] > 0.1:
                q = rot_z(-0.6 * s) @ (p - v3(s * 0.088, 0.945, p[2]))
                if (q[0] / 0.042) ** 2 + (q[1] / 0.06) ** 2 < 1:
                    col = black
        worn = fnoise(p, 9.0, 3)
        col = shade(mix(col, stone, 0.16 + 0.22 * max(0, worn)), 0.86 + 0.16 * fnoise(p + 3, 26.0, 2) + 0.1 * n[1])
        moss = max(0.0, min(1.0, 0.75 - (p[1] - 0.2) * 3.2 + worn * 1.3)) + max(0.0, worn - 0.18) * max(0, n[1]) * 1.4
        ids.append(solid.add(p, n, mix(col, hexc('#5f7a34'), min(0.8, moss * 0.75)), (-1, 0)))
    for t in done.loop_triangles:
        solid.tri(*[ids[i] for i in t.vertices])
    ob.to_mesh_clear(); bpy.data.objects.remove(ob)
    for s in (-1, 1):
        sphere(solid, v3(s * 0.082, 0.95, 0.198), 0.013, (0.9, 0.9, 0.86), 7)
    emit('stonePanda', 'solid', 0, solid)
    base = MB()
    box(base, v3(0, 0.09, 0.03), (0.36, 0.13, 0.4), hexc('#8b877b'), top_col=hexc('#8f9470'), ch=0.03)
    cane(base, [v3(-0.3, 0.42, 0.33), v3(0.02, 0.55, 0.345), v3(0.34, 0.74, 0.34)], 0.02, hexc('#7fa03c'), 8, 0.16)
    for k, (t, a) in enumerate(((0.8, 0.9), (1.0, 0.3), (1.0, -0.5), (0.86, -0.9))):       # a few leaves at its end
        q = v3(-0.3 + 0.64 * t, 0.42 + 0.32 * t, 0.342)
        d, side = v3(math.cos(a), math.sin(a) + 0.15, 0.25 * (-1) ** k), v3(0, 0, 0)
        d = norm(d); side = norm(np.cross(d, v3(0, 0, 1)))
        nn = norm(np.cross(side, d))
        for sg in (1, -1):
            f = [base.add(q, nn * sg, hexc('#5d8a2e'), (-1, 0)), base.add(q + d * 0.07 + side * 0.02, nn * sg, hexc('#7fae40'), (-1, 0)), base.add(q + d * 0.19 - UP * 0.02, nn * sg, hexc('#9cc458'), (-1, 0)), base.add(q + d * 0.07 - side * 0.02, nn * sg, hexc('#6f9c38'), (-1, 0))]
            base.quad(*(f if sg > 0 else f[::-1]))
    emit('pandaBlock', 'solid', 0, base, **HARD)


def build_maze(emit):
    wall(emit, 'mazeWallA', 11)
    wall(emit, 'mazeWallB', 12)
    maze_post(emit)
    gate(emit)
    arch(emit)
    gong(emit)
    panda(emit)
