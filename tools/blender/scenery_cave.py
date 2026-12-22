"""Timber and iron things of the cave, drawn there by the cave's own light (src/cave/props.ts).

caveTorch   on a wall at the origin, leaning out along +Z; the flame sits at (0, 0.56, 0.4). Its bolts run 0.35 into the rock, so
            that it is held also where the wall bends away
cavePost    a hewn post on a cairn, top at y = 2.02, with a miner's lamp on a hook at the back (-Z); arms go on from y = 1.7 down
caveArm     1.2 long from x = 0.09, 0.22 high, words 0.8 x 0.17 centred at x = 0.6, faces at z = +-0.0235

The uv say how much of the grain of wood a corner takes (u, 0 .. 1).
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rock, rot_x, rot_y, rot_z, shade, tube, v3
from shore_kit import pipe, plate
from skit import lathe, sphere, torus

IRON, IRON_HI, RUST = hexc('#5a5450'), hexc('#8d857c'), hexc('#7b4a2c')
TIMBER, TIMBER_D, BOARD = hexc('#93704a'), hexc('#6d4f34'), hexc('#7f5836')
CREAM, CORD, PITCH = hexc('#dcc797'), hexc('#a88f62'), hexc('#4a382a')
STONES = [hexc('#8d8376'), hexc('#7b7267'), hexc('#9d9182')]


class Kit:
    def __init__(self):
        self.iron, self.wood, self.cord, self.stone = MB(), MB(), MB(), MB()

    def part(self):
        out = MB()
        for mb, grain in ((self.iron, 0.12), (self.wood, 1.0), (self.cord, 0.35), (self.stone, 0.45)):
            mb.uv = [(grain, 0.0)] * len(mb.v)
            out.merge(mb)
        return out


def frame(d, x=v3(1, 0, 0)):
    d = norm(d)
    return np.column_stack([x, d, np.cross(x, d)])


def rivet(mb, p, n, r=0.012):
    M = frame(n, norm(np.cross(n, UP if abs(n[1]) < 0.9 else v3(0, 0, 1))))
    lathe(mb, [(r, -0.002), (r * 0.95, r * 0.35), (r * 0.6, r * 0.7), (0.0005, r * 0.85)], 8, IRON_HI, at=p, M=M)


def torch(emit):
    k = Kit()
    lean = 0.62
    d = v3(0, math.cos(lean), math.sin(lean))
    M = frame(d)
    at = lambda t, r=0.0, a=0.0: d * t + M @ v3(math.cos(a) * r, 0, math.sin(a) * r)
    # the plate: forged, waisted, its ends drawn out to leaves; two bolts into the rock
    half = [(0.006, 0.30), (0.03, 0.262), (0.041, 0.232), (0.03, 0.205), (0.022, 0.19), (0.036, 0.165), (0.041, 0.09), (0.036, 0.015), (0.022, -0.01), (0.03, -0.027), (0.036, -0.05), (0.024, -0.085), (0.004, -0.118)]
    pts = [v3(x, y, 0.0) for x, y in half] + [v3(-x, y, 0.0) for x, y in half[::-1]]
    t = MB()
    n = len(half)
    ring = {}
    for f, z in ((1, 0.012), (-1, -0.012)):
        rows = [[t.add(v3(s * x * (0.86 if f > 0 else 1.0), y, z if abs(s) < 1 else z - 0.005 * f), v3(0, 0, f), shade(IRON, 1.15 if s == 0 else 0.9)) for s in (-1, 0, 1)] for x, y in half]
        ring[f] = rows
        for a, b in zip(rows, rows[1:]):
            for i in range(2):
                q = (a[i], b[i], b[i + 1], a[i + 1])
                t.quad(*(q if f > 0 else q[::-1]))
    for i in range(n - 1):
        for s, q in ((2, 1), (0, -1)):
            a, b, c, e = ring[1][i][s], ring[1][i + 1][s], ring[-1][i + 1][s], ring[-1][i][s]
            t.quad(*((a, b, c, e) if q < 0 else (e, c, b, a)))
    k.iron.merge(t)
    for y in (0.225, -0.045):
        cylinder(k.iron, v3(0, y, 0.0), v3(0, y, -0.35), 0.015, 0.012, 7, shade(IRON, 0.9))
        rivet(k.iron, v3(0, y, 0.012), v3(0, 0, 1), 0.017)
    # the arm: a twisted bar out of the plate, scrolled under the ring that holds the shaft
    c = at(0.3)
    pipe(k.iron, [v3(0, 0.13, 0.01), v3(0, 0.145, 0.07), c - M @ v3(0, 0.012, 0.045)], 0.0115, IRON, 7, bend=0.05)
    s = [v3(0, 0.03, 0.012), v3(0, 0.012, 0.055), v3(0, 0.035, 0.085), v3(0, 0.07, 0.078), v3(0, 0.082, 0.05), v3(0, 0.066, 0.036), v3(0, 0.052, 0.048)]
    tube(k.iron, s, [0.0105, 0.0105, 0.01, 0.009, 0.008, 0.0065, 0.005], 7, [IRON] * 7, [(0, 0)] * 7)
    for q, r in ((0.3, 0.047), (0.1, 0.041)):
        lathe(k.iron, [(r - 0.008, -0.016), (r + 0.004, -0.014), (r + 0.006, 0.0), (r + 0.004, 0.014), (r - 0.008, 0.016)], 14, IRON, at=at(q), M=M, cols=[IRON, IRON_HI, IRON, IRON_HI, IRON])
    sphere(k.iron, at(-0.035), 0.02, IRON, 8)
    # shaft, bound with cord where one takes hold of it
    lathe(k.wood, [(0.02, -0.03), (0.029, -0.02), (0.028, 0.1), (0.031, 0.22), (0.033, 0.36), (0.037, 0.5)], 10, TIMBER_D, M=M)
    for i in range(7):
        torus(k.cord, at(0.165 + 0.0135 * i), 0.0315, 0.0068, shade(CORD, 0.85 + 0.1 * (i % 3)), 9, 4, M=M)
    # head: cloth wound crosswise, soaked with pitch, in a basket of six tines with leaf tips
    lathe(k.cord, [(0.036, 0.47), (0.054, 0.49), (0.06, 0.53), (0.066, 0.57), (0.065, 0.62), (0.055, 0.655), (0.03, 0.675), (0.0005, 0.68)], 12, PITCH, M=M)
    for i in range(5):
        for f in (1, -1):
            turn = [at(0.5 + 0.03 * i + 0.012 * f * math.sin(j * math.tau / 9), 0.061 + 0.005 * math.sin(math.pi * (i + 0.5) / 5), j * math.tau / 9 + i) for j in range(10)]
            tube(k.cord, turn, [0.0085] * 10, 4, [shade(PITCH, 0.85 + 0.35 * ((i + (f > 0)) % 3) / 2)] * 10, [(0, 0)] * 10, cap=False)
    for q, r in ((0.475, 0.052), (0.6, 0.091)):
        lathe(k.iron, [(r - 0.004, -0.009), (r + 0.004, -0.008), (r + 0.004, 0.008), (r - 0.004, 0.009), (r - 0.004, -0.009)], 18, IRON, at=at(q), M=M, cols=[IRON, IRON_HI, IRON_HI, IRON, IRON])
    for i in range(6):
        a = i * math.tau / 6
        tube(k.iron, [at(0.44, 0.04, a), at(0.475, 0.055, a), at(0.54, 0.083, a), at(0.6, 0.096, a), at(0.66, 0.1, a), at(0.71, 0.093, a), at(0.75, 0.104, a)], [0.0065, 0.0075, 0.0075, 0.0075, 0.008, 0.0095, 0.001], 5, [IRON] * 4 + [IRON_HI] * 3, [(0, 0)] * 7)
    emit('caveTorch', 'solid', 0, k.part(), custom_normals=False, sharp_angle=48)


def post(emit):
    k = Kit()
    rng = random.Random(4)
    # a cairn that holds it: flat stones, three courses laid round
    for r, y, n, s in ((0.27, 0.0, 9, 0.135), (0.15, 0.03, 5, 0.14), (0.19, 0.12, 7, 0.115), (0.13, 0.215, 5, 0.1)):
        for i in range(n):
            a = math.tau * (i + rng.uniform(-0.15, 0.15) + y * 4) / n
            m = rock(rng, (s * rng.uniform(1.05, 1.3), s * 0.62, s * rng.uniform(0.85, 1.05)), subdiv=2, planes=6, amp=0.14, base_col=rng.choice(STONES), sink=0.0)
            k.stone.merge(m, rot_y(-a + math.pi / 2 + rng.uniform(-0.3, 0.3)) @ rot_x(rng.uniform(-0.1, 0.1)), v3(math.cos(a) * r, y, math.sin(a) * r))
    # hewn eight-sided post, a little uneven, the head cut to a point under an iron cap
    rows = []
    for y, r in ((-0.3, 0.075), (0.3, 0.074), (0.7, 0.069), (1.1, 0.07), (1.5, 0.066), (1.93, 0.066), (1.96, 0.058)):
        rows.append((r, y))
    lathe(k.wood, rows, 8, TIMBER, cols=[shade(TIMBER, c) for c in (0.7, 0.8, 1.0, 0.95, 1.05, 0.95, 0.8)])
    lathe(k.iron, [(0.076, 1.915), (0.079, 1.93), (0.075, 1.955), (0.04, 2.0), (0.012, 2.02), (0.014, 2.032), (0.0005, 2.045)], 8, IRON, cols=[IRON_HI, IRON, IRON, IRON_HI, IRON, IRON_HI, IRON])
    for y in (0.42, 1.03):
        lathe(k.iron, [(0.07, y - 0.022), (0.078, y - 0.02), (0.078, y + 0.02), (0.07, y + 0.022)], 16, IRON, cols=[IRON, IRON_HI, IRON, IRON_HI])
        for a in (0.4, 2.5, 4.6):
            rivet(k.iron, v3(math.cos(a) * 0.077, y, math.sin(a) * 0.077), v3(math.cos(a), 0, math.sin(a)), 0.009)
    for i in range(6):
        torus(k.cord, (0, 0.9 + 0.0165 * i, 0), 0.075, 0.0095, shade(CORD, 0.85 + 0.12 * (i % 3)), 16, 5)
    # hook and an old miner's lamp behind, burnt out long ago
    pipe(k.iron, [v3(0, 1.06, -0.075), v3(0, 1.1, -0.15), v3(0, 1.085, -0.215), v3(0, 1.045, -0.2)], 0.007, IRON, 7, bend=0.03)
    o = v3(0, 0, -0.205)
    torus(k.iron, o + UP * 1.03, 0.02, 0.0035, IRON, 12, 5, M=rot_x(math.pi / 2))
    lathe(k.iron, [(0.0005, 0.735), (0.05, 0.737), (0.054, 0.745), (0.054, 0.785), (0.046, 0.795), (0.03, 0.8)], 14, RUST, at=o)
    lathe(k.iron, [(0.03, 0.925), (0.05, 0.928), (0.052, 0.936), (0.035, 0.965), (0.016, 0.98), (0.014, 0.998), (0.0005, 1.004)], 14, IRON, at=o, cols=[IRON, IRON_HI, IRON, IRON, IRON_HI, IRON, IRON])
    lathe(k.cord, [(0.03, 0.798), (0.04, 0.82), (0.042, 0.86), (0.038, 0.9), (0.03, 0.927)], 14, hexc('#8b9a94'), at=o)
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        e = v3(math.cos(a) * 0.047, 0, math.sin(a) * 0.047)
        cylinder(k.iron, o + e + UP * 0.79, o + e + UP * 0.93, 0.0032, 0.0032, 5, IRON)
    pipe(k.iron, [o + v3(-0.044, 0.94, 0), o + v3(-0.03, 1.0, 0), o + v3(0, 1.012, 0), o + v3(0.03, 1.0, 0), o + v3(0.044, 0.94, 0)], 0.0028, IRON, 5, bend=0.02)
    emit('cavePost', 'solid', 0, k.part(), custom_normals=False, sharp_angle=42)


def arm(emit):
    k = Kit()
    rng = random.Random(9)
    H, T = 0.11, 0.021
    # one thick plank: edges chamfered and nicked with age, a point in front, a notch behind
    top = [(0.1, H), (0.36, H - 0.003), (0.62, H + 0.001), (0.88, H - 0.004), (1.1, H - 0.001), (1.27, 0.0)]
    low = [(1.1, -H), (0.86, -H + 0.005), (0.58, -H), (0.33, -H + 0.004), (0.1, -H), (0.135, 0.0)]
    t = MB()
    plate(t, [v3(x, y, 0) for x, y in (top + low)[::-1]], T * 2 - 0.012, BOARD)
    k.wood.merge(t)
    inner = lambda q: [v3(0.68 + (x - 0.68) * (1 - 0.013), y * 0.93, 0) for x, y in q]
    t = MB()
    plate(t, inner((top + low)[::-1]), T * 2, shade(BOARD, 1.06))
    k.wood.merge(t)
    # a line routed round the words and painted
    for f in (-1, 1):
        z = f * (T + 0.0004)
        line = [v3(0.175, 0.083, z), v3(1.075, 0.083, z), v3(1.195, 0, z), v3(1.075, -0.083, z), v3(0.175, -0.083, z)]
        for a, b in zip(line, line[1:] + line[:1]):
            e = norm(b - a)
            box(k.cord, (a + b) / 2, (float(np.linalg.norm(b - a)) / 2 + 0.0015, 0.0024, 0.0007), CREAM, M=np.column_stack([e, np.cross(v3(0, 0, 1), e), v3(0, 0, 1)]))
    # iron strap round the post, running out along the board on both faces
    lathe(k.iron, [(0.07, -0.05), (0.081, -0.048), (0.083, 0.0), (0.081, 0.048), (0.07, 0.05)], 16, IRON, cols=[IRON, IRON_HI, IRON, IRON_HI, IRON])
    for f in (-1, 1):
        box(k.iron, v3(0.115, 0, f * (T + 0.003)), (0.045, 0.03, 0.004), IRON, ch=0.002)
        for x in (0.1, 0.143):
            rivet(k.iron, v3(x, 0, f * (T + 0.007)), v3(0, 0, f), 0.008)
        rivet(k.iron, v3(1.225, 0, f * T), v3(0, 0, f), 0.007)
    emit('caveArm', 'solid', 0, k.part(), custom_normals=False, sharp_angle=40)


def build_cave(emit):
    torch(emit); post(emit); arm(emit)
