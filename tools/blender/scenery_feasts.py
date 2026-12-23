"""The festivals on 七日滩: 春节 (two dancing lions, their posts and the greens on a pole, a gate for the couplets, firecrackers,
a table of dumplings, kumquats) and 元宵 (a carp of light, racks with riddles, a turning lantern, a pot of tangyuan, lanterns to
carry). Code: src/game/days/{SpringFeast,Lion,LanternFeast}.ts.

The lion's parts are separate, because they move: `lionHead0`, origin where the dancer holds it, face to +Z; `lionJaw0`, origin at
the hinge; `lionLid0`, origin in the middle of the eye; `lionEar0`, origin at its root, pointing up; `lionThigh0` and `lionShin0`
hang down from their joints; `lionTail0`, origin at its root. 0 is the red one, 1 the golden one.
"""
import math
import os
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out
from scenery_camp import BRASS, BRASS_D
from scenery_days import CELADON, CREAM, INK, ROUND, curve, paper_lantern
from scenery_mountain import GOLD, LACQUER, LACQUER_D
from scenery_newyear import BAMBOO, lantern, tiled_roof
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, ROPE, WARM, WOOD_DARK, WOOD_PALE, lathe, rope, sheet, sphere, torus

RED = hexc('#d4281f')
SILK = hexc('#c8281e')
FUR = hexc('#fbf4e6')
LEAF = hexc('#3f7a34')


def soft(emit, name, **parts):
    """Like `out`, but round things stay round."""
    for kind, mb in parts.items():
        emit(name, kind.replace('_', '-'), 0, mb, **ROUND)


WILD = random.Random(8)


def tuft(mb, p, d, L, r, col, bend=0.35, sides=4):
    """One lock of fur: a thin cone that droops a little, no two quite alike."""
    p, d = np.array(p, dtype=float), norm(np.array(d, dtype=float))
    if L > 0.045:
        d = norm(d + v3(WILD.uniform(-1, 1), WILD.uniform(-1, 1), WILD.uniform(-1, 1)) * 0.2)
        L *= WILD.uniform(0.78, 1.16)
    m = p + d * L * 0.55
    e = m + norm(d - UP * bend) * L * 0.5
    side = norm(np.cross(d, UP if abs(d[1]) < 0.9 else v3(1, 0, 0)))
    up = np.cross(side, d)
    ring = lambda c, q, f: [mb.add(c + (side * math.cos(k * math.tau / sides) + up * math.sin(k * math.tau / sides)) * q, side * math.cos(k * math.tau / sides) + up * math.sin(k * math.tau / sides), shade(col, f)) for k in range(sides)]
    a, b = ring(p, r, 0.8), ring(m, r * 0.72, 0.97)
    t = mb.add(e, d, shade(col, 1.06))
    for k in range(sides):
        j = (k + 1) % sides
        mb.quad(a[k], b[k], b[j], a[j])
        mb.tri(b[k], t, b[j])


def pompom(mb, c, r, col, n=26):
    """A ball of silk threads."""
    sphere(mb, c, r * 0.72, shade(col, 0.85), 7)
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        a, q = i * 2.39996, math.sqrt(1 - y * y)
        d = v3(q * math.cos(a), y, q * math.sin(a))
        tuft(mb, np.array(c) + d * r * 0.55, d, r * 0.5, r * 0.2, col, 0.0, 3)


# ------------------------------------------------------------------ the lion
LIONS = [
    dict(base=RED, dark=hexc('#7d1512'), a=hexc('#f2b325'), b=hexc('#17130f'), c=hexc('#f7efe0'), nose=hexc('#1f8a5a'), fur=FUR, silk=hexc('#f0a81e')),
    dict(base=hexc('#f0ab1c'), dark=hexc('#a8620e'), a=hexc('#d8301f'), b=hexc('#1f5a8a'), c=hexc('#fff6df'), nose=hexc('#d8301f'), fur=hexc('#ffeccb'), silk=hexc('#d8301f')),
]


def skull(th, ph):
    """The papier-mâché dome: th from the front (0) round to the back, ph up from the mouth."""
    s, c = math.sin(th), math.cos(th)
    front = max(0.0, c)
    x, y, z = 0.40, 0.43, 0.40 if c > 0 else 0.33
    r = 1.0
    r += 0.17 * front ** 3 * math.exp(-((ph + 0.02) / 0.24) ** 2)                          # the upper lip pushes out
    r += 0.10 * math.exp(-((abs(th) - 0.42) / 0.42) ** 2) * math.exp(-((ph - 0.78) / 0.2) ** 2)   # the brows
    r -= 0.07 * math.exp(-((abs(th) - 0.46) / 0.22) ** 2) * math.exp(-((ph - 0.36) / 0.17) ** 2)  # the sockets
    r += 0.07 * math.exp(-((abs(th) - 1.02) / 0.3) ** 2) * math.exp(-((ph - 0.12) / 0.22) ** 2)   # the cheeks
    r += 0.05 * math.exp(-(th / 0.3) ** 2) * math.exp(-((ph - 1.12) / 0.25) ** 2)          # the forehead
    q = math.cos(ph) ** 0.86
    return v3(x * r * s * q, -0.11 + y * r * math.sin(ph) ** (1 if ph < 0 else 0.94) if ph >= 0 else -0.11 + y * r * math.sin(ph), z * r * c * q)


def lion(emit, no):
    P = LIONS[no]
    rng = random.Random(50 + no)
    S = MB()
    base, dark, A, B, C, fur = P['base'], P['dark'], P['a'], P['b'], P['c'], P['fur']
    T0, T1 = -0.24, 1.5

    def paint(u, v):
        th, ph = (u - 0.5) * math.tau, T0 + (T1 - T0) * v
        a = abs(th)
        if ph < -0.13:
            return A
        if ph < -0.07:
            return B
        if a > 1.9 and math.sin(ph * 17) > 0.72:                                            # bands round the back
            return A
        return shade(base, 1.05 - 0.12 * math.cos(ph) * (a / math.pi))
    sheet(S, lambda u, v: skull((u - 0.5) * math.tau, T0 + (T1 - T0) * v), 84, 34, paint, flip=True)
    # inside: dark, so that whoever looks into the mouth sees a head and not a shell
    sheet(S, lambda u, v: skull((u - 0.5) * math.tau, T0 + (T1 - T0) * v) * 0.955 + v3(0, 0.004, 0), 26, 9, lambda u, v: shade(hexc('#5a1a16'), 0.55 + 0.5 * (1 - v)))
    ids = 40
    for k in range(ids):                                                                    # the rim that joins the two
        a, b = -math.pi + k * math.tau / ids, -math.pi + (k + 1) * math.tau / ids
        p0, p1 = skull(a, T0), skull(b, T0)
        q0, q1 = p0 * 0.955 + v3(0, 0.004, 0), p1 * 0.955 + v3(0, 0.004, 0)
        S.quad(*[S.add(p, -UP, shade(A, 0.8)) for p in (p0, q0, q1, p1)])
    # raised cords along the painting
    def cord(f, n, r, col, a0, a1):
        for s in (-1, 1):
            pts = []
            for t in np.linspace(0, 1, n):
                th, ph = f(a0 + (a1 - a0) * t)
                p = skull(s * th, ph)
                pts.append(p + norm(p - v3(0, 0, 0)) * r * 0.5)
            tube(S, pts, [r] * n, 5, [col] * n, [(0, 0)] * n)
    for k, (r, col) in enumerate(((0.011, GOLD), (0.014, C), (0.012, B), (0.012, A))):                 # flames that rise from the brows, one inside the other
        cord(lambda a, k=k: (a, 0.66 + 0.075 * k + (0.36 - 0.03 * k) * abs(math.sin(a * 2.3 + 0.2)) ** 0.8), 40, r, col, 0.0, 1.9 - 0.1 * k)
    cord(lambda a: (1.1 + (0.31 - 0.034 * a) * math.cos(a), 0.2 + (0.27 - 0.03 * a) * math.sin(a)), 54, 0.012, GOLD, 0.0, 8.4)      # a whirl on each cheek
    cord(lambda a: (1.1 + (0.27 - 0.034 * a) * math.cos(a), 0.2 + (0.235 - 0.03 * a) * math.sin(a)), 46, 0.01, C, 0.0, 7.0)
    for k in range(3):                                                                                       # and waves behind it
        cord(lambda a, k=k: (1.62 + 0.09 * k + 0.05 * math.sin(a * 9), a), 22, 0.011, (GOLD, C, B)[k], -0.02, 0.78)
    # the eyes: gilded ring, white, iris, pupil and a light in it
    for s in (-1, 1):
        c = v3(s * 0.168, 0.085, 0.372)
        d = norm(v3(s * 0.3, 0.06, 1))
        R = rot_y(math.atan2(d[0], d[2])) @ rot_x(-math.asin(d[1])) @ rot_x(math.pi / 2)
        torus(S, tuple(c + d * 0.012), 0.092, 0.015, GOLD, 24, 7, M=R)
        sphere(S, tuple(c), 0.083, hexc('#fffaf0'), 18)
        for r, h, col in ((0.056, 0.064, P['nose']), (0.042, 0.0745, INK), (0.012, 0.083, hexc('#ffffff'))):
            off = v3(0, 0.0, 0) if r > 0.02 else v3(0.018, 0.022, 0)
            o = c + d * h + off
            sphere(S, tuple(o - d * 0.004), r, col, 14, squash=(1, 1, 0.34))
        for k in range(19):                                                                  # lashes of fur round it
            a = 0.1 + k * (math.pi * 1.12) / 18 - 0.2
            e = v3(math.cos(a), math.sin(a), 0)
            tuft(S, c + e * 0.1 + d * 0.0, e + d * 0.55, 0.062, 0.017, fur, -0.1)
        # the brow: a thick white one, swept up to the side
        for k in range(26):
            t = k / 25
            p = v3(s * (0.055 + 0.27 * t), 0.205 + 0.105 * math.sin(t * 2.2), 0.425 - 0.2 * t * t)
            for j in range(4):
                tuft(S, p + v3(0, 0.017 * j - 0.01, -0.012 * j), v3(s * (0.25 + 0.75 * t), 0.35 + 0.28 * j, 0.75 - 0.3 * t - 0.16 * j), 0.075 + 0.035 * t, 0.02, fur if j < 3 else P['silk'], 0.25)
        pompom(S, (s * 0.31, 0.02, 0.34), 0.04, A)
        pompom(S, (s * 0.255, 0.385, 0.18), 0.045, P['silk'])
        for k in range(13):                                                                  # whiskers of fur along the cheek
            t = k / 12
            p = skull(s * (0.75 + 1.0 * t), -0.14)
            tuft(S, p, v3(p[0] * 1.3, -0.15, p[2] * 0.7), 0.13, 0.024, fur, 0.55)
    # the nose, broad and shiny, the lip with its fringe, and the teeth
    sphere(S, (0, -0.005, 0.525), 0.092, P['nose'], 18, squash=(1.2, 0.78, 0.82))
    for s in (-1, 1):
        sphere(S, (s * 0.078, -0.022, 0.515), 0.054, P['nose'], 14, squash=(1.0, 0.86, 0.9))
        sphere(S, (s * 0.05, -0.052, 0.571), 0.02, INK, 9, squash=(1.1, 0.7, 0.6))
        torus(S, (s * 0.078, -0.022, 0.515), 0.054, 0.007, GOLD, 18, 5, M=rot_y(s * 0.9) @ rot_x(math.pi / 2))
    for k in range(58):
        th = -1.12 + 2.24 * (k // 2) / 28 + 0.04 * (k % 2)
        p = skull(th, -0.17)
        tuft(S, p + v3(0, -0.005, 0), v3(math.sin(th), -0.35, math.cos(th)), 0.085 - 0.02 * (k % 2), 0.0165, fur, 0.5)
    for k in range(11):
        th = -0.72 + 1.44 * k / 10
        p = skull(th, T0) * 0.93
        big = k in (1, 9)
        sphere(S, (p[0], p[1] - (0.02 if big else 0.008), p[2]), 0.026, hexc('#fffdf4'), 8, squash=(0.8, 1.7 if big else 1.05, 0.6))
    # the mirror on the forehead, for scaring off bad luck, in a wreath of flames
    m, d = v3(0, 0.335, 0.335), norm(v3(0, 0.62, 1))
    R = rot_x(-math.asin(d[1])) @ rot_x(math.pi / 2)
    lathe(S, [(0.085, -0.02), (0.088, 0.012), (0.074, 0.024), (0.064, 0.017), (0, 0.019)], 24, GOLD, at=tuple(m), M=R, cols=[GOLD, GOLD, GOLD, hexc('#d8ecf2'), hexc('#f4fbff')])
    for k in range(12):
        a = k * math.tau / 12
        e = R @ v3(math.cos(a), 0, math.sin(a))
        cylinder(S, m + e * 0.08, m + e * (0.135 if k % 2 else 0.115), 0.016, 0.003, 6, A if k % 2 else GOLD)
    # the horn, ringed, bent forward, a pompom on its tip
    h = curve([v3(0, 0.36, 0.06), v3(0, 0.47, 0.03), v3(0, 0.575, 0.05), v3(0, 0.635, 0.12)], 7)
    n = len(h)
    tube(S, h, [0.082 - 0.052 * i / (n - 1) for i in range(n)], 14, [P['nose'] if i % 4 < 2 else A for i in range(n)], [(0, 0)] * n)
    for i in range(1, n - 1, 3):
        torus(S, tuple(h[i]), 0.083 - 0.052 * i / (n - 1), 0.009, GOLD, 16, 5, M=rot_x(-0.25 + 0.06 * i))
    pompom(S, tuple(h[-1] + v3(0, 0.02, 0.02)), 0.05, P['silk'])
    for k in range(24):                                                                      # a mane round the foot of the horn and down the back
        a = k * math.tau / 24
        tuft(S, v3(0.105 * math.cos(a), 0.365 - 0.02 * abs(math.cos(a)), 0.05 + 0.1 * math.sin(a)), v3(math.cos(a), 0.7, math.sin(a)), 0.1, 0.021, fur, 0.4)
    for row in range(3):
        for k in range(17):
            th = math.pi - 1.25 + 2.5 * k / 16
            p = skull(th, 0.95 - 0.42 * row)
            tuft(S, p, v3(p[0], 0.35, p[2] * 1.4), 0.15, 0.028, fur if (k + row) % 4 else A, 0.7)
    # springs with little silk balls that tremble
    for s in (-1, 1):
        for x, y, z in ((0.12, 0.44, 0.2), (0.2, 0.42, 0.02)):
            a, b = v3(s * x, y - 0.09, z), v3(s * (x + 0.05), y + 0.06, z + 0.03)
            cylinder(S, a, b, 0.003, 0.003, 4, BRASS)
            pompom(S, tuple(b), 0.024, A, 16)
    soft(emit, f'lionHead{no}', solid=S)

    # ---- the jaw: a bowl with teeth, tongue and beard, hinge at the origin; the mouth is shut when it is not turned
    J = MB()
    def bowl(th, t, k=1.0):
        s, c = math.sin(th), math.cos(th)
        q = math.sin(t * math.pi / 2) ** 0.7
        return v3(0.335 * k * q * s, -0.005 - 0.17 * k * math.cos(t * math.pi / 2), 0.13 + 0.315 * k * q * c)
    sheet(J, lambda u, v: bowl((u - 0.5) * 3.5, v), 40, 10, lambda u, v: A if v > 0.9 else B if v > 0.8 else shade(base, 0.8 + 0.25 * v), flip=True)
    sheet(J, lambda u, v: bowl((u - 0.5) * 3.5, v, 0.93) + v3(0, 0.008, 0), 24, 6, lambda u, v: shade(hexc('#8a201c'), 0.65 + 0.35 * v))
    pts = [bowl(-1.75 + 3.5 * t, 1.0, 0.97) for t in np.linspace(0, 1, 27)]
    tube(J, pts, [0.018] * 27, 7, [A] * 27, [(0, 0)] * 27)
    for k in range(10):
        p = bowl(-0.95 + 1.9 * k / 9, 1.0, 0.88)
        sphere(J, (p[0], p[1] + 0.018, p[2]), 0.024, hexc('#fffdf4'), 8, squash=(0.85, 1.5 if k in (1, 8) else 1.0, 0.6))
    def tongue(u, v):
        w = 0.1 * (1 - 0.45 * v ** 3)
        return v3((u - 0.5) * 2 * w, -0.07 + 0.055 * math.sin(v * 2.7) - 0.02 * (2 * u - 1) ** 2 * -1 - 0.012 * math.exp(-((u - 0.5) / 0.1) ** 2), 0.1 + 0.33 * v)
    sheet(J, tongue, 8, 10, lambda u, v: mix(hexc('#c22a35'), hexc('#ff7a7a'), 0.25 + 0.5 * v))
    for row in range(4):
        for k in range(30 - 4 * row):
            t = k / (29 - 4 * row)
            p = bowl(-1.15 + 2.3 * t, 0.95 - 0.16 * row)
            tuft(J, p, v3(p[0] * 1.1, -0.9, 0.5 * p[2]), 0.12 + 0.05 * math.sin(t * math.pi) + 0.025 * row, 0.017, fur if (k + row) % 5 else P['silk'], 0.2)
    soft(emit, f'lionJaw{no}', solid=J)

    # ---- the lid: half a shell; not turned, it lies back over the eye
    L = MB()
    R0 = 0.0905
    sheet(L, lambda u, v: v3(R0 * math.cos(math.pi * u) * math.sin(math.pi * v * 0.52 + 0.0001), R0 * math.cos(math.pi * v * 0.52), 0) if False else
          rot_x(0) @ v3(-R0 * math.cos(math.pi * u), R0 * math.sin(math.pi * u) * math.cos(1.5 * v), R0 * math.sin(math.pi * u) * math.sin(1.5 * v)), 18, 8, lambda u, v: A if v > 0.86 else shade(base, 0.94))
    for k in range(11):
        a = math.pi * (k + 0.5) / 11
        p = v3(-R0 * math.cos(a), R0 * math.sin(a) * math.cos(1.5), R0 * math.sin(a) * math.sin(1.5))
        tuft(L, p, p + v3(0, -0.02, 0.03), 0.03, 0.009, B, -0.2, 3)
    soft(emit, f'lionLid{no}', solid=L)

    if os.environ.get('WHOLE'):             # all of it together, to look at
        W = MB()
        W.merge(S); W.merge(J, M=rot_x(0.42), t=v3(0, -0.2, 0.0))
        for q in (-1, 1):
            W.merge(L, M=rot_x(-0.9), t=v3(q * 0.168, 0.085, 0.372))
    # ---- an ear: a leaf of felt with fur along its edge, hollow to the front
    E = MB()
    leaf = lambda u, v: v3((u - 0.5) * 0.2 * math.sin(math.pi * (0.12 + 0.88 * v)) ** 0.8, 0.24 * v, 0.03 * (1 - (2 * u - 1) ** 2) * -1 - 0.05 * v * v)
    sheet(E, leaf, 8, 12, lambda u, v: mix(P['silk'], C, 0.4) if abs(u - 0.5) < 0.26 else base, flip=True)
    sheet(E, lambda u, v: leaf(u, v) - v3(0, 0, 0.008), 8, 12, lambda u, v: shade(base, 0.85))
    for s in (0, 1):
        for k in range(13):
            v = (k + 0.5) / 13
            tuft(E, leaf(s, v), v3((s - 0.5) * 2, 0.55, 0.0), 0.075, 0.015, fur, 0.2)
    tuft(E, leaf(0.5, 1), UP, 0.09, 0.018, P['silk'], 0.0)
    soft(emit, f'lionEar{no}', solid=E)
    if os.environ.get('WHOLE'):
        for q in (-1, 1):
            W.merge(E, M=rot_z(-q * 1.0) @ rot_y(q * 0.3), t=v3(q * 0.35, 0.2, -0.02))
        UPW = MB(); UPW.merge(W, t=v3(0, 0.7, 0)); soft(emit, f'lionWhole{no}', solid=UPW)

    # ---- the legs: trousers of long fur in rows, and a shoe with claws
    for name, L0, r0, r1 in (('Thigh', 0.43, 0.125, 0.095), ('Shin', 0.40, 0.09, 0.075)):
        M = MB()
        lathe(M, [(r1 * 0.8, -L0), (r1, -L0 * 0.8), (r0, -0.02), (r0 * 0.6, 0.06), (0, 0.09)], 12, shade(base, 0.8))
        rows = 5
        for j in range(rows):
            y, r = -L0 * (j + 0.35) / rows, r0 + (r1 - r0) * j / rows
            for k in range(12):
                a = (k + 0.5 * (j % 2)) * math.tau / 12
                tuft(M, v3(r * math.cos(a), y, r * math.sin(a)), v3(math.cos(a) * 0.55, -1, math.sin(a) * 0.55), 0.135, 0.03, fur if j % 2 else (base if k % 3 else P['silk']), 0.4)
        if name == 'Shin':
            def shoe(u, v):
                a = (u - 0.5) * math.tau
                l = 0.155 if math.cos(a) > 0 else 0.075
                q = math.cos(v * math.pi / 2) ** 0.6
                return v3(0.07 * q * math.sin(a), -L0 - 0.075 + 0.115 * v ** 1.2, 0.035 + l * q * math.cos(a) * (1 - 0.25 * v))
            sheet(M, shoe, 20, 7, lambda u, v: A if v < 0.18 else shade(base, 0.95))
            for k in range(3):
                sphere(M, ((k - 1) * 0.036, -L0 - 0.052, 0.178 - 0.012 * abs(k - 1)), 0.016, hexc('#fffdf4'), 7, squash=(0.8, 0.8, 1.5))
            box(M, v3(0, -L0 - 0.079, 0.06), (0.058, 0.009, 0.115), hexc('#efe6d6'), ch=0.006)
        soft(emit, f'lion{name}{no}', solid=M)

    # ---- the tail: up in a curl, thick with fur
    M = MB()
    t = curve([v3(0, 0, 0), v3(0, 0.1, -0.12), v3(0, 0.27, -0.17), v3(0, 0.42, -0.1)], 6)
    n = len(t)
    tube(M, t, [0.045 - 0.02 * i / (n - 1) for i in range(n)], 9, [base] * n, [(0, 0)] * n)
    for i in range(2, n):
        for k in range(8):
            a = k * math.tau / 8 + i
            d = norm(t[i] - t[i - 1])
            e = rot_axis(d, a) @ norm(np.cross(d, v3(1, 0, 0)))
            tuft(M, t[i], e + d * 0.6, 0.1 + 0.006 * i, 0.021, fur if (i + k) % 4 else P['silk'], 0.1)
    soft(emit, f'lionTail{no}', solid=M)


def lion_rack(emit):
    """Where the lions rest: a low trestle, 1.9 wide, with a padded pole at y = 0.98 for each head at x = -0.5 and 0.5."""
    planks, solid = MB(), MB()
    for s in (-1, 1):
        for z in (-1, 1):
            beam(planks, v3(s * 0.95, -0.35, z * 0.34), v3(s * 0.88, 0.74, z * 0.03), 0.028, 0.034, DARK)
        beam(planks, v3(s * 0.925, 0.2, -0.22), v3(s * 0.925, 0.2, 0.22), 0.018, 0.028, DARK)
        for z in (-1, 1):
            cylinder(solid, v3(s * 0.905, 0.72, z * 0.045), v3(s * 0.905, 0.72, z * 0.08), 0.014, 0.014, 8, BRASS)
    beam(planks, v3(-0.98, 0.76, 0), v3(0.98, 0.76, 0), 0.036, 0.045, WARM)
    for x in (-0.5, 0.5):
        cylinder(planks, v3(x, 0.78, 0), v3(x, 0.98, 0), 0.03, 0.026, 10, WARM)
        sphere(solid, (x, 1.0, 0), 0.085, SILK, 14, squash=(1.2, 0.7, 1))
        torus(solid, (x, 0.975, 0), 0.09, 0.012, GOLD, 18, 6)
    rope(solid, v3(-0.9, 0.3, 0.2), v3(0.9, 0.3, 0.2), 0.04, 0.011, 12, 5)
    for k in range(9):
        x = -0.8 + 0.2 * k
        sheet(solid, lambda u, v, x=x: v3(x + (u - 0.5) * 0.12 * (1 - 0.2 * v), 0.27 - 0.16 * v, 0.203 + 0.012 * math.sin(v * 3 + x * 9)), 1, 4, lambda u, v, k=k: SILK if k % 2 else GOLD)
        sheet(solid, lambda u, v, x=x: v3(x + (u - 0.5) * 0.12 * (1 - 0.2 * v), 0.27 - 0.16 * v, 0.199 + 0.012 * math.sin(v * 3 + x * 9)), 1, 4, lambda u, v, k=k: SILK if k % 2 else GOLD, flip=True)
    out(emit, 'lionRack', tri_planks=planks, solid=solid)


def lion_posts(emit):
    """A plum-blossom post: origin in the middle of its top, 0.4 wide, the post goes 2.2 down into the sand."""
    S, W = MB(), MB()
    cylinder(W, v3(0, -2.2, 0), v3(0, -0.07, 0), 0.115, 0.105, 14, WARM)
    lathe(S, [(0.1, -0.12), (0.18, -0.085), (0.215, -0.06), (0.218, -0.012), (0.205, 0.0), (0.16, 0.0), (0.0, 0.0)], 28, SILK, cols=[LACQUER_D, LACQUER, GOLD, GOLD, GOLD, SILK, SILK])
    for k in range(5):                      # the blossom inlaid in the felt
        a = k * math.tau / 5
        lathe(S, [(0.046, 0.0008), (0.04, 0.003), (0, 0.0032)], 14, hexc('#f7c948'), at=(0.066 * math.sin(a), 0, 0.066 * math.cos(a)))
    lathe(S, [(0.03, 0.002), (0.026, 0.0046), (0, 0.005)], 12, hexc('#fff3d0'))
    for y in (-0.3, -0.62, -0.94):
        lathe(S, [(0.108, y - 0.035), (0.122, y - 0.02), (0.122, y + 0.02), (0.108, y + 0.035)], 16, SILK if y != -0.62 else GOLD)
    out(emit, 'lionPost', tri_planks=W, solid=S)
    # ---- the pole with the greens: 3.0 high, its arm reaches 0.55 to -X, the lettuce hangs from the end
    B, S = MB(), MB()
    p = curve([v3(0, -0.6, 0), v3(0, 1.4, 0), v3(-0.03, 2.4, 0), v3(-0.2, 2.86, 0), v3(-0.55, 2.98, 0)], 7)
    n = len(p)
    tube(B, p, [0.045 - 0.022 * i / (n - 1) for i in range(n)], 11, [shade(BAMBOO, 0.86 + 0.14 * i / n) for i in range(n)], [(0, 0)] * n)
    for y in (0.35, 0.85, 1.35, 1.85, 2.3):
        torus(B, (0, y, 0), 0.043 - 0.005 * y, 0.006, shade(BAMBOO, 0.7), 12, 5)
    for k in range(8):
        a = k * math.tau / 8
        sphere(S, (0.17 * math.cos(a), 0.02, 0.17 * math.sin(a)), 0.085 + 0.015 * (k % 3), shade(hexc('#94897a'), 0.86 + 0.07 * (k % 4)), 10, squash=(1, 0.68, 1))
    for y in (0.6, 1.1, 1.6, 2.1):          # red cloth wound round it
        lathe(S, [(0.045, y - 0.05), (0.052, y - 0.03), (0.05, y + 0.03), (0.042, y + 0.05)], 12, SILK)
    pompom(S, (-0.02, 2.62, 0.05), 0.09, SILK, 40)
    for s in (-1, 1):
        for f in (False, True):
            sheet(S, lambda u, v, s=s: v3(-0.02 + s * (0.02 + 0.1 * v) + (u - 0.5) * 0.055, 2.58 - 0.5 * v, 0.07 + 0.025 * math.sin(v * 6 + s)), 1, 8, SILK, flip=f)
    out(emit, 'lionPole', tri_bamboo=B, solid=S)
    S = MB()                                # origin at the knot of the string
    cylinder(S, v3(0, 0, 0), v3(0, -0.2, 0), 0.004, 0.004, 5, SILK)
    for ring, (m, tilt, L) in enumerate(((5, 0.35, 0.2), (7, 0.75, 0.24), (9, 1.15, 0.27))):
        for k in range(m):
            a = k * math.tau / m + ring * 0.4
            M = rot_y(a) @ rot_x(tilt)
            def lf(u, v, M=M, L=L):
                w = 0.085 * math.sin(math.pi * min(1, 0.15 + 0.8 * v)) ** 0.7
                x = (u - 0.5) * 2
                return v3(0, -0.21, 0) + M @ v3(x * w, -L * v, 0.05 * math.sin(v * 2.4) + 0.012 * math.sin(v * 21 + 2) * abs(x) ** 2 - 0.02 * x * x)
            for f in (False, True):
                sheet(S, lf, 6, 9, lambda u, v: mix(hexc('#eef5cf'), hexc('#5fa53a'), min(1, 0.15 + v * 0.7 + abs(u - 0.5) * 0.9)), flip=f)
    box(S, v3(0, -0.33, 0.1), (0.045, 0.075, 0.004), hexc('#d8281e'), M=rot_x(0.25), ch=0.002)       # the red envelope tucked in
    box(S, v3(0, -0.33, 0.104), (0.018, 0.018, 0.004), GOLD, M=rot_x(0.25) @ rot_z(0.785), ch=0.002)
    out(emit, 'lionGreens', solid=S)


# ------------------------------------------------------------------ the gate, the crackers, the drum
def spring_gate(emit):
    """The gate for the couplets: two broad posts at x = ±1.42 with a face of 0.38 x 2.1 to +Z (middle y = 1.35, z = 0.081), a
    header of 1.9 x 0.4 (middle y = 2.76, z = 0.081), door leaves folded back with a panel for the character 福, a roof."""
    P, S, G = MB(), MB(), MB()
    X = 1.42
    for s in (-1, 1):
        box(S, v3(s * X, 0.09, 0), (0.29, 0.16, 0.2), hexc('#9a9287'), ch=0.03)              # drum-shaped stones at the foot
        lathe(S, [(0.0, -0.05), (0.15, -0.05), (0.165, -0.03), (0.165, 0.03), (0.15, 0.05), (0, 0.05)], 24, hexc('#a9a196'), at=(s * X, 0.36, 0.2), M=rot_x(math.pi / 2))
        lathe(S, [(0.06, 0.05), (0.05, 0.066), (0, 0.07)], 16, hexc('#beb6aa'), at=(s * X, 0.36, 0.2), M=rot_x(math.pi / 2))
        box(S, v3(s * X, 1.6, 0), (0.24, 1.42, 0.07), LACQUER, ch=0.014)
        for e in (-1, 1):
            box(S, v3(s * X + e * 0.226, 1.42, 0.072), (0.012, 1.14, 0.01), GOLD, ch=0.004)
        for y in (0.28, 2.56):
            box(S, v3(s * X, y, 0.072), (0.236, 0.012, 0.01), GOLD, ch=0.004)
        # the leaves of the door, swung back
        M = rot_y(-s * 1.95)
        hinge = v3(s * (X - 0.24), 0, 0.02)
        at = lambda x, y, z: hinge + M @ v3(-s * x, y, z)
        for k in range(5):
            box(S, at(0.1 + 0.2 * k, 1.34, 0), (0.099, 1.13, 0.024), shade(LACQUER, 0.96 + 0.05 * (k % 2)), M=M, ch=0.005)
        for y in (0.3, 2.38):
            box(S, at(0.5, y, 0.0), (0.5, 0.045, 0.036), LACQUER_D, M=M, ch=0.008)
        for i in range(4):
            for j in range(6):                                                              # rows of gilded studs
                if 1 <= i <= 2 and 1 <= j <= 4 or (i, j) == (3, 2):
                    continue
                for f in (-1, 1):
                    sphere(S, tuple(at(0.14 + 0.24 * i, 0.55 + 0.33 * j, f * 0.026)), 0.026, GOLD, 9, squash=(1, 1, 1))
        for f in (-1, 1):                                                                   # ring in a lion's mouth
            c = at(0.86, 1.25, f * 0.03)
            sphere(S, tuple(c), 0.05, BRASS, 12)
            torus(S, tuple(c - UP * 0.06 + M @ v3(0, 0, f * 0.035)), 0.055, 0.009, BRASS_D, 18, 6, M=M @ rot_x(math.pi / 2))
    for y, h in ((2.5, 0.05), (3.02, 0.055)):
        box(S, v3(0, y, 0), (X + 0.34, h, 0.085), LACQUER_D if y < 3 else LACQUER, ch=0.012)
        for s in (-1, 1):
            box(S, v3(s * (X + 0.35), y, 0), (0.028, h + 0.012, 0.098), GOLD, ch=0.006)
    box(S, v3(0, 2.76, 0), (X + 0.2, 0.22, 0.066), LACQUER, ch=0.01)
    for s in (-1, 1):
        box(S, v3(s * 1.02, 2.76, 0.07), (0.01, 0.2, 0.01), GOLD, ch=0.003)
        for k in range(3):
            box(S, v3(s * (X - 0.3 - 0.09 * k), 2.42 - 0.03 * k + 0.02 * k, 0), (0.05, 0.05 + 0.012 * (2 - k), 0.03), shade(GOLD, 0.95 - 0.06 * k), ch=0.008)
    for x in (-1.5, -0.75, 0, 0.75, 1.5):
        box(S, v3(x, 3.12, 0), (0.05, 0.032, 0.44), LACQUER_D, ch=0.008)
    r = MB()
    tiled_roof(r, 4.35, 0.98, 0.0, 0.84, 0.0)
    S.merge(r, M=np.diag([0.545, 0.6, 0.6]), t=v3(0, 3.15, 0))
    for s in (-1, 1):
        cylinder(S, v3(s * 1.02, 2.98, 0.4), v3(s * 1.02, 2.8, 0.4), 0.006, 0.006, 5, GOLD)
        beam(S, v3(s * 1.02, 3.03, 0.05), v3(s * 1.02, 3.0, 0.42), 0.016, 0.02, LACQUER_D)
        lantern(S, G, (s * 1.02, 2.52, 0.4), 0.21, 0.34)
    out(emit, 'springGate', solid=S, glow=G)


def paste_table(emit):
    """The table for the couplets: 1.3 x 0.56, top at y = 0.78; rolls of red paper, brushes, a pot of paste."""
    P, S = MB(), MB()
    H = 0.78
    for sx in (-1, 1):
        for sz in (-1, 1):
            beam(P, v3(sx * 0.58, -0.3, sz * 0.22), v3(sx * 0.58, H - 0.05, sz * 0.22), 0.028, 0.028, DARK)
        beam(P, v3(sx * 0.58, 0.2, -0.22), v3(sx * 0.58, 0.2, 0.22), 0.016, 0.022, DARK)
        for k in range(3):                      # a carved bracket
            box(P, v3(sx * (0.52 - 0.05 * k), H - 0.085, 0.235), (0.028, 0.04 - 0.01 * k, 0.012), DARK, ch=0.005)
    for k in range(4):
        box(P, v3(0, H - 0.02, -0.21 + 0.14 * k), (0.66, 0.02, 0.0685), shade(WARM, 0.9 + 0.05 * (k % 3)), ch=0.006)
    for s in (-1, 1):
        box(P, v3(s * 0.655, H + 0.006, 0), (0.016, 0.022, 0.285), DARK, ch=0.006)
    paper = hexc('#d2261c')
    for k in range(5):                          # rolled couplets
        y, z = H + 0.03 + 0.05 * (k // 3), -0.17 + 0.062 * (k % 3) + 0.03 * (k // 3)
        cylinder(S, v3(-0.56, y, z), v3(-0.1, y, z), 0.029, 0.029, 14, paper)
        for x in (-0.562, -0.098):
            lathe(S, [(0.029, 0), (0.02, 0.001), (0.018, -0.004), (0, -0.004)], 12, hexc('#8d1812'), at=(x, y, z), M=rot_z(math.pi / 2 if x < -0.3 else -math.pi / 2))
        torus(S, (-0.33, y, z), 0.0295, 0.004, GOLD, 14, 4, M=rot_z(math.pi / 2))
    for k in range(4):                          # squares for the character 福
        box(S, v3(0.12, H + 0.004 + 0.003 * k, 0.06), (0.1, 0.0014, 0.1), shade(paper, 0.96 + 0.05 * (k % 2)), M=rot_y(0.12 * k))
    lathe(S, [(0.055, 0), (0.08, 0.03), (0.085, 0.08), (0.075, 0.085), (0.07, 0.06), (0, 0.06)], 20, CELADON, at=(0.4, H, -0.08), cols=[CELADON] * 4 + [hexc('#f5ecd6')] * 2)
    beam(P, v3(0.4, H + 0.06, -0.08), v3(0.52, H + 0.2, -0.02), 0.012, 0.006, WARM)
    lathe(S, [(0.05, 0), (0.056, 0.015), (0.045, 0.016), (0, 0.01)], 18, INK, at=(0.36, H, 0.14))
    box(S, v3(0.52, H + 0.012, 0.12), (0.07, 0.012, 0.015), CELADON, ch=0.004)
    for k in range(3):
        a, b = v3(0.47 + 0.045 * k, H + 0.028, 0.02), v3(0.475 + 0.045 * k, H + 0.03, 0.21)
        cylinder(P, a, b, 0.006, 0.006, 7, WARM)
        cylinder(S, b, b + v3(0, -0.003, 0.035), 0.007, 0.001, 7, INK)
    out(emit, 'pasteTable', tri_planks=P, solid=S)


def crackers(emit):
    """The pole for the firecrackers: 3.3 high, arm 0.6 to +X; the string hangs from (0.6, 3.12). `cracker`: one pair of them on
    0.055 of the string, origin at its upper end."""
    B, S = MB(), MB()
    p = curve([v3(0, -0.6, 0), v3(0, 1.6, 0), v3(0.02, 2.6, 0), v3(0.2, 3.08, 0), v3(0.6, 3.16, 0)], 7)
    n = len(p)
    tube(B, p, [0.048 - 0.024 * i / (n - 1) for i in range(n)], 11, [shade(BAMBOO, 0.86 + 0.14 * i / n) for i in range(n)], [(0, 0)] * n)
    for y in (0.4, 0.95, 1.5, 2.05, 2.5):
        torus(B, (0, y, 0), 0.046 - 0.005 * y, 0.006, shade(BAMBOO, 0.7), 12, 5)
    for k in range(8):
        a = k * math.tau / 8 + 0.3
        sphere(S, (0.17 * math.cos(a), 0.02, 0.17 * math.sin(a)), 0.085 + 0.015 * (k % 3), shade(hexc('#94897a'), 0.86 + 0.07 * (k % 4)), 10, squash=(1, 0.68, 1))
    lathe(S, [(0.0, 0.0), (0.05, 0.0), (0.056, 0.03), (0.056, 0.13), (0.05, 0.16), (0, 0.165)], 16, SILK, at=(0.6, 2.96, 0), cols=[GOLD, GOLD, SILK, SILK, GOLD, GOLD])     # the big one at the top
    # incense in a pot, to light it with: at (-0.32, 0, 0.2)
    lathe(S, [(0.05, -0.05), (0.09, 0.02), (0.1, 0.12), (0.085, 0.16), (0.1, 0.18), (0.088, 0.175), (0.075, 0.13), (0, 0.13)], 20, BRASS_D, at=(-0.36, 0.02, 0.22), cols=[BRASS_D, BRASS_D, BRASS, BRASS, BRASS, BRASS, hexc('#a89a86'), hexc('#a89a86')])
    for k in range(3):
        a = v3(-0.36 + 0.02 * (k - 1), 0.14, 0.22)
        b = a + v3(0.03 * (k - 1), 0.3, 0.01)
        cylinder(S, a, b, 0.004, 0.0035, 5, hexc('#b5462f'))
        sphere(S, tuple(b), 0.006, hexc('#ff8a3a'), 6)
    out(emit, 'crackerPole', tri_bamboo=B, solid=S)
    S = MB()
    for s in (-1, 1):
        a, b = v3(s * 0.006, -0.004, 0), v3(s * 0.052, -0.05, 0.006 * s)
        cylinder(S, a, b, 0.0125, 0.0125, 7, SILK)
        cylinder(S, a + (b - a) * 0.12, a + (b - a) * 0.22, 0.0132, 0.0132, 7, GOLD)
    cylinder(S, v3(0, 0, 0), v3(0, -0.055, 0), 0.003, 0.003, 4, hexc('#e8d9b8'))
    out(emit, 'cracker', solid=S)
    S = MB()                            # a stick of incense for the hand, origin at the grip, the ember at y = 0.3
    cylinder(S, v3(0, -0.08, 0), v3(0, 0.1, 0), 0.0035, 0.0035, 6, hexc('#c23a2a'))
    cylinder(S, v3(0, 0.1, 0), v3(0, 0.29, 0), 0.0055, 0.005, 6, hexc('#8a6a4a'))
    sphere(S, (0, 0.295, 0), 0.0075, hexc('#ff7a2a'), 7)
    out(emit, 'incense', solid=S)


def spring_drum(emit):
    """The great drum on its stand, skin up at y = 0.98, 0.94 across, the drummer at -Z; a gong hangs beside it at x = 1.05."""
    P, S = MB(), MB()
    prof = [(0.4, 0.2), (0.47, 0.36), (0.5, 0.56), (0.475, 0.78), (0.43, 0.95)]
    lathe(S, prof, 36, RED, cols=[shade(RED, 0.75), shade(RED, 0.92), RED, RED, shade(RED, 0.95)])
    lathe(S, [(0.43, 0.94), (0.447, 0.955), (0.44, 0.975), (0.4, 0.985), (0, 0.988)], 36, CREAM, cols=[CREAM, CREAM, CREAM, shade(CREAM, 0.97), shade(CREAM, 0.88)])
    for k in range(34):
        a = k * math.tau / 34
        for r, y in ((0.452, 0.915), (0.434, 0.26)):
            sphere(S, (r * math.cos(a), y, r * math.sin(a)), 0.017, GOLD, 7)
    for f in (0, 1, 2, 3):                  # gilded clouds and a ring with a tassel on every side
        a = f * math.tau / 4 + 0.785
        o, t = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
        for s in (-1, 1):
            w = lambda q, s=s, o=o, t=t: o * (0.503 - 0.06 * abs(q) ** 2) + t * s * (0.06 + 0.17 * q) + UP * (0.58 + 0.07 * math.sin(q * 7))
            tube(S, [w(q) for q in np.linspace(0, 1, 14)], [0.013 - 0.007 * q for q in np.linspace(0, 1, 14)], 6, [GOLD] * 14, [(0, 0)] * 14)
        torus(S, tuple(o * 0.525 + UP * 0.56), 0.05, 0.009, BRASS, 18, 6, M=rot_y(-a + math.pi / 2) @ rot_x(math.pi / 2))
        for k in range(5):
            cylinder(S, o * 0.53 + UP * 0.51 + t * 0.006 * (k - 2), o * 0.535 + UP * 0.33 + t * 0.013 * (k - 2), 0.007, 0.005, 4, shade(hexc('#f0b52a'), 0.92 + 0.08 * (k % 2)))
        q = o * 0.52
        beam(P, q * 1.12 - UP * 0.35, q * 0.86 + UP * 0.3, 0.036, 0.036, LACQUER_D)
        torus(P, tuple(o * 0.44 + UP * 0.22), 0.03, 0.012, DARK, 12, 6)
    torus(P, (0, 0.17, 0), 0.43, 0.028, LACQUER_D, 32, 8)
    for s in (-1, 1):                        # gong
        cylinder(S, v3(1.05 + s * 0.4, -0.35, 0.05), v3(1.05 + s * 0.4, 1.5, 0.05), 0.028, 0.026, 10, LACQUER)
        sphere(S, (1.05 + s * 0.5, 1.47, 0.05), 0.042, GOLD, 10)
        cylinder(S, v3(1.05 + s * 0.15, 1.46, 0.05), v3(1.05 + s * 0.15, 1.24, 0.05), 0.005, 0.005, 4, SILK)
        beam(S, v3(1.05 + s * 0.4, 0.04, -0.28), v3(1.05 + s * 0.4, 0.04, 0.38), 0.03, 0.03, LACQUER_D)
    cylinder(S, v3(0.56, 1.47, 0.05), v3(1.54, 1.47, 0.05), 0.026, 0.026, 10, LACQUER)
    lathe(S, [(0, 0.03), (0.07, 0.045), (0.09, 0.02), (0.25, 0.012), (0.3, -0.02), (0.31, -0.05), (0.295, -0.05), (0.28, -0.03), (0, -0.01)], 32, BRASS, at=(1.05, 1.0, 0.05), M=rot_x(math.pi / 2), cols=[hexc('#e0bd62'), hexc('#e0bd62'), BRASS_D, BRASS, BRASS, BRASS_D, BRASS_D, BRASS_D, BRASS_D])
    out(emit, 'springDrum', tri_planks=P, solid=S)


# ------------------------------------------------------------------ the table and the trees
def dumpling(S, c, M, s=1.0, col=hexc('#fbf3e2')):
    """One jiaozi: a half moon, plump, with pleats along its edge; 0.075 long."""
    def body(u, v):
        a, x = v * math.pi, (u - 0.5) * 2
        w = math.sqrt(max(0, 1 - x * x))
        return np.array(c) + M @ (v3(0.037 * x, 0.021 * w * math.sin(a) * 1.05 + 0.008 * x * x, 0.018 * w * math.cos(a) - 0.01 * x * x) * s)
    sheet(S, body, 10, 7, lambda u, v: shade(col, 0.93 + 0.09 * math.sin(v * math.pi)), flip=True)
    for k in range(8):
        x = -0.85 + 1.7 * k / 7
        w = math.sqrt(1 - x * x)
        p = v3(0.036 * x, 0.021 * w + 0.008 * x * x, -0.004 - 0.01 * x * x) * s
        sphere(S, tuple(np.array(c) + M @ p), 0.0062 * s, shade(col, 1.03 if k % 2 else 0.95), 6, squash=(0.8, 1.1, 1.3))


def dumpling_table(emit):
    """A round table for the feast: 1.5 across, top at y = 0.74, red cloth; plates of dumplings, a steamer, a fish, rice cake."""
    P, S, C = MB(), MB(), MB()
    rng = random.Random(12)
    H = 0.74
    lathe(P, [(0.3, -0.05), (0.32, 0.03), (0.12, 0.09), (0.085, 0.3), (0.1, 0.6), (0.3, 0.69)], 20, DARK)
    lathe(S, [(0.72, H - 0.035), (0.75, H - 0.02), (0.75, H - 0.004), (0.74, H), (0.0, H)], 48, SILK, cols=[GOLD, GOLD, GOLD, SILK, shade(SILK, 1.05)])
    sheet(C, lambda u, v: v3((0.752 + 0.03 * v + 0.022 * v * math.sin(u * math.tau * 13)) * math.cos(u * math.tau), H - 0.012 - 0.3 * v, (0.752 + 0.03 * v + 0.022 * v * math.sin(u * math.tau * 13)) * math.sin(u * math.tau)), 104, 5,
          lambda u, v: GOLD if v > 0.8 else shade(SILK, 0.92 + 0.14 * math.sin(u * math.tau * 13 + 0.7)), flat=False, wind=lambda u, v: (0.02 * v, 1))
    dish = lambda x, z, r, col=hexc('#f7f4ec'): lathe(S, [(r * 0.5, 0.001), (r * 0.55, 0.012), (r, 0.03), (r * 1.01, 0.034), (r * 0.94, 0.031), (r * 0.6, 0.017), (0, 0.016)], 26, col, at=(x, H, z), cols=[col, col, hexc('#3a66a0'), hexc('#3a66a0'), col, col, col])
    for x, z in ((0.3, 0.16), (-0.3, 0.16)):                                               # two plates of dumplings
        dish(x, z, 0.165)
        for k in range(12):
            a, q = (k * math.tau / 8, 0.105) if k < 8 else (k * math.tau / 4 + 0.4, 0.042)
            dumpling(S, (x + q * math.cos(a), H + 0.02, z + q * math.sin(a)), rot_y(-a + math.pi / 2), 1.0)
        for k in range(3):
            dumpling(S, (x + 0.035 * math.cos(k * 2.1), H + 0.042, z + 0.035 * math.sin(k * 2.1)), rot_y(k * 1.3), 1.0)
    dish(0, -0.3, 0.2)                                                                     # the fish, head and tail on: something left over every year
    def fsh(u, v):
        x, a = -0.17 + 0.34 * u, v * math.tau
        r = 0.052 * math.sin(math.pi * min(1, 0.06 + 0.9 * u)) ** 0.7 if u < 0.86 else 0.016 + 0.18 * (u - 0.86)
        return v3(x, H + 0.045 + 0.62 * r * math.sin(a) * (1 if u < 0.86 else 0.3), -0.3 + r * math.cos(a) + 0.03 * math.sin(u * 3))
    sheet(S, fsh, 26, 14, lambda u, v: mix(hexc('#c9512a'), hexc('#e8955a'), 0.5 + 0.5 * math.sin(u * 40) * math.sin(v * 12)))
    for k in range(16):
        x = rng.uniform(-0.12, 0.12)
        cylinder(S, v3(x, H + 0.085, -0.3 + rng.uniform(-0.03, 0.03)), v3(x + rng.uniform(-0.03, 0.03), H + 0.092, -0.3 + rng.uniform(-0.05, 0.05)), 0.0028, 0.002, 4, hexc('#6fae3f') if k % 3 else hexc('#e8452c'))
    # a bamboo steamer with rice cakes, each with a red dot
    lathe(S, [(0.13, 0), (0.135, 0.075), (0.125, 0.077), (0.12, 0.03), (0, 0.028)], 28, hexc('#d9b06a'), at=(-0.44, H, -0.24), cols=[hexc('#c79a55'), hexc('#d9b06a'), hexc('#e6c484'), hexc('#c79a55'), hexc('#c79a55')])
    for y in (0.012, 0.062):
        torus(S, (-0.44, H + y, -0.24), 0.135, 0.005, hexc('#a87a3c'), 28, 5)
    for k in range(5):
        a = k * math.tau / 5
        x, z = (-0.44 + 0.068 * math.cos(a), -0.24 + 0.068 * math.sin(a))
        lathe(S, [(0.03, 0), (0.034, 0.012), (0.026, 0.026), (0, 0.029)], 14, hexc('#fdf6e4'), at=(x, H + 0.03, z))
        sphere(S, (x, H + 0.0595, z), 0.006, SILK, 6, squash=(1, 0.4, 1))
    # tangerines in a bowl, a teapot, four sets of bowl, saucer and chopsticks
    lathe(S, [(0.05, 0), (0.055, 0.012), (0.11, 0.05), (0.13, 0.075), (0.12, 0.073), (0.06, 0.02), (0, 0.018)], 24, CELADON, at=(0.44, H, -0.24))
    for k in range(7):
        a, q, y = (k * math.tau / 5, 0.062, 0.062) if k < 5 else (k * math.pi, 0.028, 0.105)
        sphere(S, (0.44 + q * math.cos(a), H + y, -0.24 + q * math.sin(a)), 0.034, shade(hexc('#f08a1c'), rng.uniform(0.92, 1.05)), 12, squash=(1, 0.86, 1))
        cylinder(S, v3(0.44 + q * math.cos(a), H + y + 0.027, -0.24 + q * math.sin(a)), v3(0.44 + q * math.cos(a), H + y + 0.036, -0.24 + q * math.sin(a)), 0.004, 0.003, 5, LEAF)
    for k in range(4):
        a = k * math.tau / 4 + math.pi / 4
        o = v3(math.sin(a), 0, math.cos(a))
        t = v3(o[2], 0, -o[0])
        c = o * 0.6 + UP * H
        lathe(S, [(0.026, 0), (0.03, 0.008), (0.055, 0.035), (0.06, 0.05), (0.055, 0.048), (0.03, 0.016), (0, 0.014)], 20, hexc('#f7f4ec'), at=tuple(c), cols=[hexc('#f7f4ec')] * 2 + [SILK, SILK] + [hexc('#f7f4ec')] * 3)
        lathe(S, [(0.02, 0), (0.036, 0.012), (0.031, 0.01), (0, 0.007)], 14, hexc('#f7f4ec'), at=tuple(c - t * 0.12), cols=[hexc('#f7f4ec')] * 2 + [hexc('#4a1f12')] * 2)
    lathe(S, [(0.05, 0), (0.075, 0.03), (0.08, 0.06), (0.06, 0.1), (0.035, 0.112), (0.03, 0.118), (0.012, 0.125), (0.013, 0.137), (0, 0.14)], 22, hexc('#7a3322'), at=(0, H, 0.02))
    beam(S, v3(0.07, H + 0.05, 0.02), v3(0.125, H + 0.1, 0.02), 0.011, 0.011, hexc('#7a3322'))
    torus(S, (-0.095, H + 0.06, 0.02), 0.032, 0.008, hexc('#7a3322'), 16, 6, M=rot_x(math.pi / 2))
    out(emit, 'springTable', tri_planks=P, solid=S, canvas=C)
    S = MB()
    dumpling(S, (0, 0, 0), np.eye(3), 0.95)
    out(emit, 'jiaozi', solid=S)


def kumquat(emit):
    """A kumquat tree in a glazed pot, 1.35 high: branches first, leaves along the twigs, fruit between them, red envelopes on strings."""
    W, S = MB(), MB()
    rng = random.Random(31)
    glaze = hexc('#2f6fa0')
    lathe(S, [(0.17, -0.05), (0.18, 0.03), (0.235, 0.2), (0.25, 0.33), (0.275, 0.34), (0.275, 0.38), (0.245, 0.38), (0.235, 0.33), (0, 0.33)], 30, glaze, cols=[glaze, hexc('#eef2f2'), hexc('#eef2f2'), glaze, glaze, glaze, glaze, hexc('#5b4632'), hexc('#5b4632')])
    for k in range(6):
        a = k * math.tau / 6
        c = v3(0.222 * math.cos(a), 0.165, 0.222 * math.sin(a))
        for j in range(5):
            b = j * math.tau / 5
            sphere(S, tuple(c + v3(-math.sin(a) * 0.026 * math.cos(b), 0.026 * math.sin(b), math.cos(a) * 0.026 * math.cos(b))), 0.017, glaze, 7, squash=(0.8, 1, 0.8))
    lathe(S, [(0.234, 0.36), (0.252, 0.384), (0.262, 0.372)], 30, SILK)
    tips = []
    def grow(p, d, L, r, depth):
        e = p + d * L
        m = (p + e) / 2 + v3(rng.uniform(-1, 1), 0, rng.uniform(-1, 1)) * L * 0.08
        pts = curve([p, m, e], 4)
        tube(W, pts, [r * (1 - 0.35 * i / (len(pts) - 1)) for i in range(len(pts))], 6 if depth < 2 else 4, [shade(hexc('#6b5238'), 0.9)] * len(pts), [(0, 0)] * len(pts))
        if depth >= 2:
            tips.append((p, e, d))
        if depth == 4:
            return
        n = 4 if depth == 0 else 3 if depth < 3 else 2
        for k in range(n):
            a = rng.uniform(0, math.tau) if depth else k * math.tau / n + 0.4
            side = v3(math.cos(a), 0.0, math.sin(a))
            grow(e if k else e - d * L * 0.15, norm(d * (0.75 if depth else 0.9) + side * rng.uniform(0.55, 0.85) + UP * 0.12), L * rng.uniform(0.62, 0.78), r * 0.62, depth + 1)
    grow(v3(0, 0.3, 0), UP, 0.27, 0.026, 0)
    for p, e, d in tips:
        for k in range(5):
            q = p + (e - p) * (0.25 + 0.75 * k / 4)
            a = k * 2.4 + rng.uniform(-0.4, 0.4)
            o = norm(rot_axis(norm(d), a) @ norm(np.cross(d, v3(0.3, 1, 0.2))) + d * 0.6 + UP * 0.15)
            t = norm(np.cross(o, UP) + v3(0.001, 0, 0))
            L, w = rng.uniform(0.055, 0.075), 0.017
            up = np.cross(t, o)
            c = mix(hexc('#2f6b2c'), hexc('#5c9a3c'), rng.random())
            for f in (1, -1):                                       # a leaf folded along its rib, both sides
                n = up * f
                a0, m1, m2, mm, b0 = (S.add(q, n, shade(c, 0.85)), S.add(q + o * L * 0.5 + t * w + up * 0.006, n, c), S.add(q + o * L * 0.5 - t * w + up * 0.006, n, c), S.add(q + o * L * 0.52, n, shade(c, 1.12)), S.add(q + o * L, n, shade(c, 1.05)))
                for tri in ((a0, m1, mm), (a0, mm, m2), (m1, b0, mm), (mm, b0, m2)):
                    S.tri(*(tri if f < 0 else tri[::-1]))
    for i, (p, e, d) in enumerate(tips):
        if i % 2 == 0 and e[1] < 1.3:
            c = e + v3(0, -0.035, 0)
            cylinder(S, e, c, 0.0025, 0.0025, 4, LEAF)
            sphere(S, tuple(c - UP * 0.012), 0.0215, shade(hexc('#f5921e'), rng.uniform(0.92, 1.08)), 9, squash=(1, 1.12, 1))
        if i % 17 == 5:
            c = e + v3(0, -0.13, 0)
            cylinder(S, e, c + UP * 0.05, 0.0025, 0.0025, 4, SILK)
            box(S, c, (0.028, 0.045, 0.003), hexc('#d8281e'), M=rot_y(i), ch=0.001)
            for f in (-1, 1):
                box(S, c + rot_y(i) @ v3(0, 0, f * 0.0025), (0.011, 0.011, 0.0025), GOLD, M=rot_y(i) @ rot_z(0.785), ch=0.001)
    out(emit, 'kumquat', solid=S, tri_bamboo=W)


def build_feasts(emit):
    for no in (0, 1):
        lion(emit, no)
    lion_rack(emit)
    lion_posts(emit)
    spring_gate(emit)
    paste_table(emit)
    crackers(emit)
    spring_drum(emit)
    dumpling_table(emit)
    kumquat(emit)
