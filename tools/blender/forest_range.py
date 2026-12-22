"""The archery range in the western forest: bow (in parts, so that it can bend), arrow and gourds; what stands there is
wood_range.py. Part of forest.glb. Used by src/game/play/Archery.ts; GRIP, NOCK and the origins are repeated there."""
import math
import random

import numpy as np
from forest_lake import cane, tie
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from skit import DARK, ROPE, WARM, lathe, rope, sphere, torus

STRAW, STRAW2 = hexc('#d9b765'), hexc('#a98240')
RED, IRON = hexc('#b5302a'), hexc('#4a4a4e')
WOOD, HONEY = hexc('#7a4a28'), hexc('#c08a4c')


def bow(emit):
    """Recurve bow standing along Y, the archer on the -Z side. `bowGrip`: origin in the fist. `bowLimb`: the upper limb from its root
    (0, 0.17, 0) with its origin there, tip 0.62 above and drawn back; the lower one is the same, turned round Z."""
    mb = MB()
    pts = [v3(0, y, z) for y, z in ((-0.2, 0.012), (-0.13, 0.03), (-0.06, 0.012), (0, 0.0), (0.06, 0.012), (0.13, 0.03), (0.2, 0.012))]
    tube(mb, pts, [0.017, 0.022, 0.0185, 0.018, 0.0185, 0.022, 0.017], 12, [shade(WOOD, 1.0 + 0.08 * (i % 2)) for i in range(7)], [(0, 0)] * 7)
    for k in range(11):                         # leather round the grip
        torus(mb, (0, -0.05 + 0.01 * k, 0.004 + 0.0032 * abs(k - 5) * 0.35), 0.0185, 0.0052, shade(hexc('#8c3a2a'), 0.92 + 0.1 * (k % 2)), 12, 5)
    box(mb, v3(0.018, 0.066, 0.018), (0.012, 0.004, 0.012), HONEY, ch=0.002)          # the shelf the arrow lies on
    for y in (-0.168, 0.168):
        for k in range(3):
            torus(mb, (0, y + 0.009 * (k - 1), 0.019), 0.0195, 0.0042, RED, 12, 5)
    emit('bowGrip', 'solid', 0, mb, **HARD)
    mb = MB()
    n = 13
    pts, rad, sq = [], [], []
    for i in range(n):
        t = i / (n - 1)
        y = 0.62 * t - 0.02
        z = 0.016 - 0.21 * t ** 1.55 + 0.17 * max(0, t - 0.74) ** 1.25 * 2.2
        pts.append(v3(0, y, z)); rad.append(0.018 - 0.0075 * t); sq.append((1.05, 0.55))
    cols = [mix(WOOD, HONEY, 0.35 + 0.5 * math.sin(i / (n - 1) * math.pi)) for i in range(n)]
    tube(mb, pts, rad, 10, cols, [(0, 0)] * n, squash=sq)
    for i, h in ((3, 0.03), (10, 0.02)):
        for k in range(3):
            torus(mb, tuple(pts[i] + v3(0, h * (k - 1) * 0.35, 0)), rad[i] * 0.95, 0.0032, RED if i == 3 else hexc('#e8d9b0'), 10, 4)
    sphere(mb, pts[-1], 0.0115, hexc('#efe3c4'), 8)
    print('bow tip', pts[-1])
    emit('bowLimb', 'solid', 0, mb, **HARD)
    mb = MB()                                   # one half of the string, a metre long, stretched and turned in the game
    cylinder(mb, v3(0, 0, 0), v3(0, 1, 0), 0.0028, 0.0028, 5, hexc('#efe6d0'), cap=False)
    emit('bowString', 'solid', 0, mb)


def arrow(emit):
    """Origin at the nock, point at z = +0.78."""
    mb = MB()
    cylinder(mb, v3(0, 0, 0.0), v3(0, 0, 0.72), 0.0052, 0.0052, 7, HONEY)
    cylinder(mb, v3(0, 0, -0.006), v3(0, 0, 0.02), 0.0064, 0.0062, 7, RED)
    tube(mb, [v3(0, 0, 0.71), v3(0, 0, 0.735), v3(0, 0, 0.78)], [0.0062, 0.0085, 0.0008], 7, [IRON, hexc('#8d8f96'), hexc('#b9bcc4')], [(0, 0)] * 3)
    for k in range(3):
        a = k / 3 * math.tau + math.pi / 2
        d, side = v3(math.cos(a), math.sin(a), 0), v3(-math.sin(a), math.cos(a), 0)
        col = RED if k == 0 else hexc('#f4efe2')
        prof = [(0.03, 0.006), (0.045, 0.026), (0.07, 0.03), (0.11, 0.022), (0.15, 0.006)]
        for s in (-1, 1):
            low = [mb.add(d * 0.005 + v3(0, 0, z) + side * 0.0006 * s, side * s, shade(col, 0.8), (-1, 0)) for z, _ in prof]
            top = [mb.add(d * r + v3(0, 0, z) + side * 0.0006 * s, side * s, col, (-1, 0)) for z, r in prof]
            for i in range(len(prof) - 1):
                f = (low[i], low[i + 1], top[i + 1], top[i])
                mb.quad(*(f if s < 0 else f[::-1]))
    for z in (0.026, 0.156):
        torus(mb, (0, 0, z), 0.0058, 0.0014, hexc('#e8d9b0'), 8, 4, M=rot_x(math.pi / 2))
    emit('arrow', 'solid', 0, mb)


def gourds(emit):
    """`gourd` hangs from its origin on a 0.4 m cord, middle about 0.62 below."""
    mb = MB()
    tube(mb, [v3(0, 0, 0), v3(0, -0.4, 0)], [0.0055] * 2, 5, [RED] * 2, [(0, 0)] * 2, cap=False)
    emit('gourdCord', 'solid', 0, mb)
    mb = MB()                                   # origin where the cord is tied
    prof = [(0.0, -0.395), (0.05, -0.39), (0.1, -0.36), (0.126, -0.3), (0.12, -0.24), (0.085, -0.19), (0.052, -0.165), (0.06, -0.135), (0.075, -0.1), (0.066, -0.06), (0.036, -0.03), (0.016, -0.012), (0.012, 0.0)]
    cols = [shade(mix(hexc('#d8892e'), hexc('#f0b04a'), 0.5 + 0.5 * math.sin(i * 0.9)), 0.9 + 0.02 * i) for i in range(len(prof))]
    lathe(mb, prof, 18, cols[0], cols=cols)
    tube(mb, [v3(0, -0.01, 0), v3(0.006, 0.02, 0.004), v3(0.022, 0.045, 0.01)], [0.011, 0.009, 0.007], 7, [hexc('#6c7a3a')] * 3, [(0, 0)] * 3)
    torus(mb, (0, -0.165, 0), 0.054, 0.0085, RED, 16, 6)
    for s in (-1, 1):
        tube(mb, [v3(0.0, -0.165, 0.058), v3(s * 0.02, -0.19, 0.095), v3(s * 0.03, -0.26, 0.128)], [0.007, 0.007, 0.004], 5, [RED] * 3, [(0, 0)] * 3)
    emit('gourd', 'solid', 0, mb)


def build_range(emit):
    bow(emit)
    arrow(emit)
    gourds(emit)
