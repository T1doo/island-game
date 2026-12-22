"""Beach and harbour set pieces: huts, stalls, boats, nets, torches, toys, the lighthouse.

Part kinds (the key after `__` in the object name; see src/world/Dressing.ts):
  solid   painted or raw surfaces with baked colours          paint   same, multiplied by the placement's tint
  canvas  double-sided cloth, sways in the wind               cloth   same, multiplied by the placement's tint
  net     double-sided mesh drawn as a grid of cords (uv counts cells)
  glow    unlit flame / lamp                                  rock    tiling rock texture
  tri-wood | tri-bamboo | tri-thatch | tri-plaster   photographed materials, vertex colour is a tint (`out` writes
                     tri_planks parts as tri-wood: weathered timber with the grain along every single piece)
All models face +Z with the origin on the ground in the middle.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rock, rot_x, rot_y, rot_z, shade, tube, v3
from skit import (BLUE, DARK, FLAME, IRON, PAINT_WHITE, RED, ROPE, TEAL, WARM, WHITE, WOOD, WOOD_DARK, WOOD_OLD, WOOD_PALE, YELLOW, cone, gable_roof,
                  boards, lashing, lathe, no_veins, post, rope, sheet, shingle_roof, sphere, torus)

HARD = dict(custom_normals=False, sharp_angle=40)
SAND = hexc('#e6d3a8')


def out(emit, name, **parts):
    for kind, mb in parts.items():
        kind = kind.replace('_', '-')
        if kind.startswith('tri-planks'):       # set pieces are built timber by timber: grain along each piece
            kind = kind.replace('tri-planks', 'tri-wood')
        if kind in ('canvas', 'cloth', 'net'):
            if kind != 'net':
                no_veins(mb)
            emit(name, kind, 0, mb)
        else:
            emit(name, kind, 0, mb, **HARD)


# ------------------------------------------------------------------ huts
def cabana(emit, door=True):
    """Striped changing hut. White boards are `solid`, every other board, the door and the roof take the tint.
    door=False leaves the doorway open (scenery_play.py hangs a door that swings in it)."""
    solid, paint, planks = MB(), MB(), MB()
    w, d, fl, wall, rise = 1.9, 1.9, 0.28, 2.05, 0.8
    hx, hz = w / 2, d / 2
    for sx in (-1, 1):
        for sz in (-1, 1):
            post(planks, sx * (hx - 0.08), sz * (hz - 0.08), -0.7, fl, 0.07, DARK)
    box(planks, v3(0, fl - 0.05, 0.3), (hx + 0.08, 0.05, hz + 0.4), WARM, top_col=WHITE)
    for k in range(2):
        box(planks, v3(0, fl * (k + 0.5) / 3 - 0.02, hz + 0.85 + (1 - k) * 0.26), (0.5, 0.035, 0.13), WARM, top_col=WHITE)
    nb = 10
    bw = w / nb
    for i in range(nb):
        x = -hx + bw * (i + 0.5)
        tgt = paint if i % 2 == 0 else solid
        box(tgt, v3(x, fl + wall / 2, -hz + 0.03), (bw / 2 - 0.004, wall / 2, 0.03), shade(PAINT_WHITE, 0.96))
        if 3 <= i <= 6:
            box(tgt, v3(x, fl + wall - 0.11, hz - 0.03), (bw / 2 - 0.004, 0.11, 0.03), PAINT_WHITE)
        else:
            box(tgt, v3(x, fl + wall / 2, hz - 0.03), (bw / 2 - 0.004, wall / 2, 0.03), PAINT_WHITE)
        for sx in (-1, 1):
            box(tgt, v3(sx * (hx - 0.03), fl + wall / 2, -hz + bw * (i + 0.5)), (0.03, wall / 2, bw / 2 - 0.004), shade(PAINT_WHITE, 0.93))
    if door:
        box(paint, v3(0, fl + (wall - 0.22) / 2, hz - 0.055), (2 * bw - 0.015, (wall - 0.22) / 2, 0.02), shade(PAINT_WHITE, 0.8))
        for dy in (0.45, 1.25):
            box(paint, v3(0, fl + dy, hz - 0.03), (2 * bw - 0.06, 0.3, 0.012), shade(PAINT_WHITE, 0.9))
        sphere(solid, v3(0.27, fl + 0.95, hz - 0.0), 0.035, hexc('#d8b24a'), 6)
    for sz in (-1, 1):       # gable ends with a round vent
        z = sz * (hz - 0.03)
        n = v3(0, 0, sz)
        a, b, c = solid.add(v3(-hx, fl + wall, z), n, PAINT_WHITE), solid.add(v3(hx, fl + wall, z), n, PAINT_WHITE), solid.add(v3(0, fl + wall + rise, z), n, PAINT_WHITE)
        solid.tri(a, b, c) if sz > 0 else solid.tri(b, a, c)
        cylinder(solid, v3(0, fl + wall + 0.3, z), v3(0, fl + wall + 0.3, z + sz * 0.02), 0.13, 0.13, 10, hexc('#2a2622'))
    shingle_roof(paint, 0, fl + wall, 0, hx, hz, rise, rows=6, col=shade(PAINT_WHITE, 0.66), over=0.24, axis='z')
    box(solid, v3(0, fl + wall + rise + 0.075, 0), (0.055, 0.04, hz + 0.28), PAINT_WHITE)
    pitch = math.atan2(rise, hx)
    for sz in (-1, 1):       # barge boards, corner posts, door frame and a little lamp
        for sx in (-1, 1):
            W = (hx + 0.24) / math.cos(pitch)
            box(solid, v3(sx * (hx + 0.24) / 2, fl + wall + rise - math.sin(pitch) * W / 2 - 0.02, sz * (hz + 0.25)), (W / 2, 0.05, 0.015), PAINT_WHITE, M=rot_z(-sx * pitch))
            box(solid, v3(sx * (hx - 0.01), fl + wall / 2, sz * (hz - 0.01)), (0.04, wall / 2, 0.04), PAINT_WHITE)
    for sx in (-1, 1):
        box(solid, v3(sx * (2 * bw + 0.02), fl + (wall - 0.2) / 2, hz + 0.0), (0.03, (wall - 0.2) / 2, 0.025), PAINT_WHITE)
    box(solid, v3(0, fl + wall - 0.2, hz + 0.0), (2 * bw + 0.05, 0.03, 0.03), PAINT_WHITE)
    box(solid, v3(0, fl + 0.02, hz + 0.0), (hx, 0.03, 0.035), PAINT_WHITE)
    cylinder(solid, v3(0.62, fl + 1.72, hz + 0.02), v3(0.62, fl + 1.72, hz + 0.16), 0.012, 0.012, 4, IRON)
    lathe(solid, [(0.035, fl + 1.5), (0.055, fl + 1.56), (0.055, fl + 1.66), (0.02, fl + 1.72)], 6, hexc('#ffe9a8'), at=(0.62, 0, hz + 0.16), cols=[IRON, hexc('#ffe9a8'), hexc('#ffe9a8'), IRON], cap=True)
    # number plate and a coat hook rail on the side
    if door:
        box(solid, v3(0, fl + wall - 0.33, hz + 0.0), (0.1, 0.075, 0.022), hexc('#2d4a5e'))
    box(solid, v3(hx + 0.0, fl + 1.35, 0.2), (0.022, 0.03, 0.4), PAINT_WHITE)
    for k in range(3):
        cylinder(solid, v3(hx + 0.02, fl + 1.35, -0.05 + k * 0.25), v3(hx + 0.09, fl + 1.38, -0.05 + k * 0.25), 0.01, 0.01, 4, IRON)
    out(emit, 'cabana', solid=solid, paint=paint, tri_planks=planks)


def lifeguard(emit):
    """Lifeguard tower: deck at 2.3 m with a cabin on the back half, ladder on the front edge."""
    solid, paint, planks, cloth = MB(), MB(), MB(), MB()
    dk = 2.3
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(sx * 1.55, -0.7, sz * 1.55), v3(sx * 1.2, dk, sz * 1.2), 0.1, 0.085, 7, DARK)
    for sx in (-1, 1):       # cross braces
        for (a, b) in ((-1, 1), (1, -1)):
            cylinder(planks, v3(sx * 1.45, 0.3, a * 1.45), v3(sx * 1.24, dk - 0.25, b * 1.24), 0.04, 0.04, 5, DARK)
            cylinder(planks, v3(a * 1.45, 0.3, sx * 1.45), v3(b * 1.24, dk - 0.25, sx * 1.24), 0.04, 0.04, 5, DARK)
    box(planks, v3(0, dk - 0.06, 0), (1.42, 0.06, 1.42), WARM, top_col=WHITE)
    # cabin: back half of the deck
    cw, cd, ch = 2.3, 1.35, 1.85
    cz = -1.3 + cd / 2 + 0.05
    nb = 12
    bw = cw / nb
    for i in range(nb):
        x = -cw / 2 + bw * (i + 0.5)
        box(solid, v3(x, dk + ch / 2, cz - cd / 2 + 0.03), (bw / 2 - 0.004, ch / 2, 0.03), shade(PAINT_WHITE, 0.95))
        if i in (0, 1, 10, 11):
            box(solid, v3(x, dk + ch / 2, cz + cd / 2 - 0.03), (bw / 2 - 0.004, ch / 2, 0.03), PAINT_WHITE)
        else:           # big window: sill and header only
            box(solid, v3(x, dk + 0.42, cz + cd / 2 - 0.03), (bw / 2 - 0.004, 0.42, 0.03), PAINT_WHITE)
            box(solid, v3(x, dk + ch - 0.14, cz + cd / 2 - 0.03), (bw / 2 - 0.004, 0.14, 0.03), PAINT_WHITE)
    for sx in (-1, 1):
        box(solid, v3(sx * (cw / 2 - 0.03), dk + ch / 2, cz), (0.03, ch / 2, cd / 2), shade(PAINT_WHITE, 0.92))
    box(solid, v3(0, dk + 1.2, cz - cd / 2 + 0.08), (cw / 2 - 0.08, 0.5, 0.02), hexc('#27323a'))     # dark interior behind the window
    box(paint, v3(0, dk + 0.86, cz + cd / 2 + 0.03), (cw / 2 - 0.3, 0.035, 0.07), RED)                # sill shelf
    box(paint, v3(0, dk + ch + 0.08, cz + 0.1), (cw / 2 + 0.3, 0.05, cd / 2 + 0.45), RED, M=rot_x(0.12), top_col=shade(RED, 1.1))
    for sx in (-1, 1):       # red corner trims and the cross of the service
        box(paint, v3(sx * (cw / 2 - 0.02), dk + ch / 2, cz + cd / 2 - 0.02), (0.05, ch / 2, 0.05), RED)
    box(paint, v3(-cw / 2 - 0.035, dk + 1.05, cz), (0.012, 0.28, 0.09), RED)
    box(paint, v3(-cw / 2 - 0.035, dk + 1.05, cz), (0.012, 0.09, 0.28), RED)
    # porch rail on the front half (gap in the middle for the ladder)
    for (x0, x1) in ((-1.36, -0.42), (0.42, 1.36)):
        box(planks, v3((x0 + x1) / 2, dk + 0.95, 1.36), ((x1 - x0) / 2, 0.04, 0.04), WARM)
        box(planks, v3((x0 + x1) / 2, dk + 0.5, 1.36), ((x1 - x0) / 2, 0.025, 0.025), WARM)
    for sx in (-1, 1):
        box(planks, v3(sx * 1.36, dk + 0.95, 0.75), (0.04, 0.04, 0.62), WARM)
        box(planks, v3(sx * 1.36, dk + 0.5, 0.75), (0.025, 0.025, 0.62), WARM)
        for z in (0.15, 1.36):
            post(planks, sx * 1.36, z, dk, dk + 1.0, 0.045, WARM, 6)
        post(planks, sx * 0.42, 1.36, dk, dk + 1.0, 0.045, WARM, 6)
    # ladder: rails lean from the sand at z = 1.95 up to the deck edge
    for sx in (-0.3, 0.3):
        cylinder(planks, v3(sx, -0.3, 2.0), v3(sx, dk + 0.9, 1.42), 0.04, 0.04, 6, WARM)
    for i in range(8):
        t = (i + 0.7) / 8.4
        box(planks, v3(0, dk * t, 1.95 - 0.52 * t), (0.3, 0.025, 0.05), WHITE)
    # flag
    cylinder(solid, v3(1.0, dk + ch, cz - 0.3), v3(1.0, dk + ch + 1.7, cz - 0.3), 0.02, 0.016, 5, PAINT_WHITE)
    sheet(cloth, lambda u, v: v3(1.02 + u * 0.75, dk + ch + 1.62 - v * 0.45, cz - 0.3 + 0.05 * math.sin(u * 5)), 5, 2,
          lambda u, v: RED if v < 0.5 else YELLOW, wind=lambda u, v: (0.25 + 0.75 * u, 0.3), flat=True)
    out(emit, 'lifeguard', solid=solid, paint=paint, tri_planks=planks, canvas=cloth)


def awning(canvas, cloth, x0, x1, back, front, drop=0.16, stripes=8):
    """Striped awning from the back edge (x, y, z) pair down to the front, with a scalloped valance."""
    (yb, zb), (yf, zf) = back, front
    for k in range(stripes):
        a, b = x0 + (x1 - x0) * k / stripes, x0 + (x1 - x0) * (k + 1) / stripes
        tgt = cloth if k % 2 == 0 else canvas
        col = PAINT_WHITE

        def P(u, v, a=a, b=b):
            t = v
            sagy = -0.07 * math.sin(math.pi * t)
            if t <= 0.86:
                tt = t / 0.86
                return v3(a + (b - a) * u, yb + (yf - yb) * tt + sagy, zb + (zf - zb) * tt)
            tt = (t - 0.86) / 0.14
            scallop = 0.05 * math.sin(math.pi * u) * tt
            return v3(a + (b - a) * u, yf - drop * tt - scallop + sagy * 0, zf + 0.02 * tt)
        sheet(tgt, P, 2, 7, lambda u, v: shade(col, 0.95 - 0.12 * (v > 0.86)), wind=lambda u, v: (0.05 + 0.3 * max(0.0, v - 0.6), 0.2 * k))


def crate_of(solid, planks, c, size, fruit_cols, rng, tilt=0.0, r=0.085):
    """Open plank crate filled with round fruit."""
    cx, cy, cz = c
    sx, sy, sz = size
    M = rot_x(tilt)
    base = v3(cx, cy, cz)
    box(planks, base + M @ v3(0, 0.015, 0), (sx, 0.015, sz), WARM, M=M)
    for s in (-1, 1):
        box(planks, base + M @ v3(s * sx, sy / 2, 0), (0.015, sy / 2, sz), WARM, M=M)
        box(planks, base + M @ v3(0, sy / 2, s * sz), (sx, sy / 2, 0.015), WARM, M=M)
    nx, nz = max(1, int(sx * 2 / (r * 1.9))), max(1, int(sz * 2 / (r * 1.9)))
    for i in range(nx):
        for j in range(nz):
            p = base + M @ v3(-sx + (i + 0.5) * 2 * sx / nx + rng.uniform(-0.01, 0.01), sy * 0.72 + rng.uniform(0, 0.03), -sz + (j + 0.5) * 2 * sz / nz)
            col = rng.choice(fruit_cols)
            sphere(solid, p, r * rng.uniform(0.9, 1.05), shade(col, rng.uniform(0.9, 1.08)), 6)


def banana_hand(solid, top, rng, n=6, s=1.0):
    for k in range(n):
        a = (k - (n - 1) / 2) * 0.32
        pts = [np.array(top) + v3(math.sin(a) * 0.02, 0, 0), np.array(top) + v3(math.sin(a) * 0.09 * s, -0.09 * s, 0.03 * s), np.array(top) + v3(math.sin(a) * 0.13 * s, -0.2 * s, 0.02 * s),
               np.array(top) + v3(math.sin(a) * 0.12 * s, -0.29 * s, -0.03 * s)]
        tube(solid, pts, [0.012 * s, 0.024 * s, 0.024 * s, 0.01 * s], 5, [hexc('#8a9a3a'), hexc('#f2cf3c'), hexc('#f5d648'), hexc('#6b5a2a')], [(0, 0)] * 4)


def fish(solid, c, length, col, M=None, belly=None):
    """A flat fish lying along X."""
    M = M if M is not None else np.eye(3)
    c = np.array(c, dtype=float)
    pts = [c + M @ v3(-length / 2 + length * t, 0, 0) for t in (0, 0.18, 0.45, 0.72, 0.86, 1.0)]
    radii = [0.01, 0.07, 0.09, 0.05, 0.022, 0.012]
    radii = [r * length / 0.5 for r in radii]
    cols = [shade(col, 0.9), col, mix(col, belly or WHITE, 0.25), col, shade(col, 0.85), shade(col, 0.8)]
    tube(solid, pts, radii, 6, cols, [(0, 0)] * 6, squash=[(1.0, 0.42)] * 6, start_normal=M @ UP)
    tail = pts[-1]
    for face in (1, -1):
        n = M @ v3(0, 0, face)
        a = solid.add(tail, n, shade(col, 0.8)); b = solid.add(tail + M @ v3(0.11, 0.1, 0) * (length / 0.5), n, shade(col, 0.7)); d = solid.add(tail + M @ v3(0.11, -0.1, 0) * (length / 0.5), n, shade(col, 0.7))
        solid.tri(a, d, b) if face > 0 else solid.tri(a, b, d)
    sphere(solid, pts[1] + M @ v3(0, 0.02, 0.028) * (length / 0.5), 0.011 * length / 0.5, hexc('#111111'), 4)


def stall(emit, name, kind):
    """Market stall: bamboo-fronted counter, striped awning, goods on the counter. kind: fruit | fish | drinks."""
    rng = random.Random(hash(kind) % 1000 + 7)
    solid, planks, bamboo, canvas, cloth = MB(), MB(), MB(), MB(), MB()
    w = 2.6
    box(bamboo, v3(0, 0.45, 0.55), (w / 2, 0.45, 0.05), WHITE)
    for sx in (-1, 1):
        box(bamboo, v3(sx * w / 2, 0.45, 0.0), (0.05, 0.45, 0.6), shade(WHITE, 0.92))
    box(planks, v3(0, 0.94, 0.05), (w / 2 + 0.12, 0.04, 0.68), WARM, top_col=WHITE)
    box(planks, v3(0, 0.45, -0.2), (w / 2 - 0.1, 0.03, 0.4), shade(WARM, 0.8))           # shelf under the counter
    for sx in (-1, 1):
        post(planks, sx * (w / 2 + 0.02), 0.62, -0.5, 2.2, 0.06, DARK)
        post(planks, sx * (w / 2 + 0.02), -0.62, -0.5, 2.62, 0.06, DARK)
        cylinder(planks, v3(sx * (w / 2 + 0.02), 2.6, -0.62), v3(sx * (w / 2 + 0.02), 2.18, 0.62), 0.04, 0.04, 5, DARK)
    for (y, z) in ((2.62, -0.62), (2.2, 0.62)):
        box(planks, v3(0, y, z), (w / 2 + 0.2, 0.04, 0.04), DARK)
    awning(canvas, cloth, -w / 2 - 0.25, w / 2 + 0.25, (2.68, -0.8), (2.2, 0.95))
    # sign plank above the front beam (label plane sits at z = 0.685, y = 2.52, 1.5 x 0.36)
    box(planks, v3(0, 2.52, 0.66), (0.8, 0.2, 0.02), WARM)
    if kind == 'fruit':
        crate_of(solid, planks, (-0.85, 0.98, 0.2), (0.34, 0.2, 0.25), [hexc('#f28c28'), hexc('#f5a33a')], rng, tilt=0.25)
        crate_of(solid, planks, (-0.05, 0.98, 0.2), (0.34, 0.2, 0.25), [hexc('#d93a3a'), hexc('#e8c23a'), hexc('#b83232')], rng, tilt=0.25)
        crate_of(solid, planks, (0.8, 0.98, 0.2), (0.36, 0.22, 0.25), [hexc('#7a5a3c'), hexc('#6b4d34')], rng, tilt=0.25, r=0.11)
        crate_of(solid, planks, (-0.5, 0.98, -0.3), (0.3, 0.16, 0.2), [hexc('#7fb53a'), hexc('#93c447')], rng)
        for (x, z) in ((0.35, -0.35), (0.62, -0.28)):            # pineapples
            lathe(solid, [(0.05, 0.98), (0.1, 1.05), (0.105, 1.18), (0.07, 1.27)], 7, hexc('#d9a441'), at=(x, 0, z), cols=[hexc('#b8862f'), hexc('#d9a441'), hexc('#e0b04a'), hexc('#b8a03a')], cap=True)
            for k in range(6):
                a = k * math.tau / 6
                cone(solid, v3(x, 1.26, z), v3(x + math.cos(a) * 0.09, 1.44, z + math.sin(a) * 0.09), 0.025, 4, hexc('#4f8a3a'), hexc('#7fb04a'))
        for x in (-0.9, -0.3, 0.45, 1.0):
            cylinder(solid, v3(x, 2.2, 0.6), v3(x, 2.02, 0.6), 0.008, 0.008, 3, ROPE)
            banana_hand(solid, v3(x, 2.02, 0.6), rng, 6, 1.0)
    elif kind == 'fish':
        Mt = rot_x(0.3)
        box(solid, v3(0, 1.06, 0.15), (1.1, 0.05, 0.42), hexc('#dff0f5'), M=Mt, top_col=hexc('#f4fbfd'))       # crushed ice
        box(planks, v3(0, 1.0, 0.15), (1.16, 0.03, 0.46), WARM, M=Mt)
        cols = [hexc('#8fa6b5'), hexc('#c9d3d8'), hexc('#d86a4a'), hexc('#5f8fb0'), hexc('#e3b54a')]
        for i in range(9):
            x = -0.92 + (i % 5) * 0.44 + (0.2 if i >= 5 else 0)
            z = 0.36 if i < 5 else -0.02
            c = v3(0, 1.06, 0.15) + Mt @ v3(x, 0.085, z - 0.15)
            fish(solid, c, rng.uniform(0.34, 0.46), cols[i % 5], M=Mt @ rot_y(rng.uniform(-0.25, 0.25)) @ rot_x(math.pi / 2))
        for x in (-0.8, -0.2, 0.5, 1.0):                           # dried fish hung from the beam
            cylinder(solid, v3(x, 2.2, 0.6), v3(x, 2.0, 0.6), 0.006, 0.006, 3, ROPE)
            fish(solid, v3(x, 1.8, 0.6), 0.4, hexc('#b89a6a'), M=rot_z(math.pi / 2))
        lathe(solid, [(0.16, 0.98), (0.2, 1.12), (0.21, 1.2)], 9, hexc('#7d99a6'), at=(1.0, 0, -0.35))            # bucket
        torus(solid, (1.0, 1.2, -0.35), 0.21, 0.012, IRON, 10, 4)
    else:
        for i in range(5):                                          # coconuts with a straw and a paper umbrella
            x = -0.95 + i * 0.36
            sphere(solid, v3(x, 1.08, 0.3), 0.105, hexc('#7fa64a') if i % 2 else hexc('#7a5a3c'), 7, squash=(1, 0.92, 1))
            cylinder(solid, v3(x + 0.02, 1.15, 0.3), v3(x + 0.07, 1.33, 0.33), 0.008, 0.008, 4, PAINT_WHITE)
            if i % 2 == 0:
                cone(solid, v3(x - 0.04, 1.27, 0.28), v3(x - 0.04, 1.33, 0.28), 0.08, 7, [RED, YELLOW, TEAL][i % 3], PAINT_WHITE)
                cylinder(solid, v3(x - 0.04, 1.15, 0.28), v3(x - 0.04, 1.3, 0.28), 0.004, 0.004, 3, WOOD_PALE)
        for i in range(6):                                          # bottles on the back shelf
            x = -0.9 + i * 0.3
            col = [hexc('#e8743b'), hexc('#d94a6a'), hexc('#f2c94c'), hexc('#58b368'), hexc('#3fb8c4'), hexc('#b86bd6')][i]
            lathe(solid, [(0.045, 0.98), (0.05, 1.0), (0.05, 1.16), (0.018, 1.23), (0.018, 1.3)], 7, col, at=(x, 0, -0.42), cols=[col, col, col, shade(col, 1.1), hexc('#e8e2d2')], cap=True)
        box(planks, v3(0.9, 1.05, 0.15), (0.2, 0.07, 0.16), WARM)
        for k in range(3):
            sphere(solid, v3(0.8 + k * 0.1, 1.17, 0.15), 0.05, [hexc('#f28c28'), hexc('#e8c23a'), hexc('#7fb53a')][k], 6)
        crate_of(solid, planks, (0.3, 0.02, 1.0), (0.3, 0.26, 0.24), [hexc('#7fa64a'), hexc('#6f9a44')], rng, r=0.11)
    out(emit, name, solid=solid, tri_planks=planks, tri_bamboo=bamboo, canvas=canvas, cloth=cloth)


def surf_shack(emit):
    """Surf shop: open front with a counter and a propped-up shutter, deck in front, sign on the roof edge."""
    solid, planks, thatch, tinted = MB(), MB(), MB(), MB()
    w, d, fl, wall = 4.4, 3.0, 0.22, 2.25
    hx, hz = w / 2, d / 2
    for x in (-hx + 0.1, 0, hx - 0.1):
        for z in (-hz + 0.1, hz - 0.1, hz + 1.3):
            post(planks, x, z, -0.7, fl, 0.08, DARK)
    box(planks, v3(0, fl - 0.05, 0.7), (hx + 0.1, 0.05, hz + 0.8), WARM, top_col=WHITE)
    for sx in (-1, 1):
        for sz in (-1, 1):
            post(planks, sx * (hx - 0.08), sz * (hz - 0.08), fl, fl + wall + 0.1, 0.09, DARK)
    y0, y1 = fl, fl + wall
    wc = PAINT_WHITE
    boards(tinted, (-hx + 0.08, -hz + 0.08), (hx - 0.08, -hz + 0.08), y0, y1, 20, shade(wc, 0.95), seed=2)
    for sx in (-1, 1):
        boards(tinted, (sx * (hx - 0.08), -hz + 0.08), (sx * (hx - 0.08), hz - 0.08), y0, y1, 14, shade(wc, 0.92), seed=3 + sx)
        boards(tinted, (sx * (hx - 0.08), hz - 0.08), (sx * (hx - 1.0), hz - 0.08), y0, y1, 4, wc, seed=5 + sx)
        box(solid, v3(sx * (hx - 1.0), fl + wall / 2, hz - 0.06), (0.05, wall / 2, 0.05), PAINT_WHITE)
    boards(tinted, (-hx + 1.0, hz - 0.08), (hx - 1.0, hz - 0.08), y0, fl + 1.0, 11, wc, seed=9)
    box(tinted, v3(0, fl + wall - 0.12, hz - 0.08), (hx - 1.0, 0.12, 0.03), wc)
    box(solid, v3(0, fl + wall - 0.26, hz - 0.05), (hx - 0.95, 0.03, 0.05), PAINT_WHITE)
    box(planks, v3(0, fl + 1.03, hz + 0.05), (hx - 0.95, 0.04, 0.24), WARM, top_col=WHITE)                # counter
    box(solid, v3(0, fl + 1.5, hz - 0.5), (hx - 1.02, 0.5, 0.02), hexc('#1f2a30'))                        # dark inside
    Ms = rot_x(-1.05)                                                                                      # shutter propped open
    box(tinted, v3(0, fl + wall - 0.22, hz - 0.04) + Ms @ v3(0, -0.52, 0), (hx - 1.02, 0.52, 0.03), shade(PAINT_WHITE, 0.9), M=Ms)
    for k in range(3):
        box(solid, v3(0, fl + wall - 0.22, hz - 0.04) + Ms @ v3((k - 1) * (hx - 1.1), -0.52, 0.035), (0.04, 0.52, 0.012), PAINT_WHITE, M=Ms)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * (hx - 1.2), fl + 1.07, hz + 0.25), v3(sx * (hx - 1.2), fl + wall - 0.22 - 0.5, hz + 0.86), 0.025, 0.025, 5, DARK)
    # lean-to thatch roof: high at the front
    pitch = math.radians(14)
    for k in range(3):
        wl = (d / 2 + 0.75) * (1 - 0.26 * k)
        box(thatch, v3(0, fl + wall + 0.42 + 0.07 * k - math.sin(pitch) * ((d / 2 + 0.75) - wl), 0.35 + ((d / 2 + 0.75) - wl) * math.cos(pitch)), (hx + 0.5 - 0.05 * k, 0.07, wl), shade(WHITE, 0.82 + 0.09 * k), M=rot_x(-pitch))
    for sx in (-1, 1):
        box(planks, v3(sx * (hx - 0.08), fl + wall + 0.16, 0), (0.06, 0.06, hz + 0.3), DARK)
    # roof sign: label plane at z = hz + 0.83, y = fl + wall + 0.95, 2.7 x 0.62
    box(planks, v3(0, fl + wall + 0.95, hz + 0.8), (1.45, 0.36, 0.025), WARM)
    for sx in (-1, 1):
        post(planks, sx * 1.2, hz + 0.76, fl + wall + 0.3, fl + wall + 0.7, 0.035, DARK, 5)
    # boards leaning on the left wall, fins and wax on the counter
    for bi, (col, stripe, z) in enumerate(((hexc('#ffd447'), hexc('#ff7a3d'), -0.6), (hexc('#f2678c'), hexc('#fff1d6'), 0.1), (hexc('#42c2c9'), WHITE, 0.75))):
        board(solid, v3(-hx - 0.28, 0.1, z), col, stripe, rot_z(-0.16) @ rot_y(math.pi / 2), 2.1 + 0.15 * bi)
    for k in range(3):
        box(solid, v3(-0.6 + k * 0.5, fl + 1.11, hz + 0.1), (0.07, 0.035, 0.05), [PAINT_WHITE, YELLOW, TEAL][k])
    out(emit, 'surfShack', solid=solid, tri_planks=planks, tri_thatch=thatch, paint=tinted)


def board(mb, base, col, stripe, M, length=2.2, width=0.27):
    """Surfboard standing on its tail at `base`: a thin closed shell."""
    base = np.array(base, dtype=float)
    for face in (1, -1):
        rows = []
        for i in range(11):
            t = i / 10
            y = length * t
            w = width * math.sin(math.pi * min(1, 0.1 + 0.9 * t)) ** 0.55 * (1 if t < 0.98 else 0.3)
            c = stripe if 0.42 < t < 0.5 or 0.55 < t < 0.58 else col
            if face < 0:
                c = shade(col, 0.9)
            pl = [base + M @ v3(-w, y, 0), base + M @ v3(0, y, 0.035 * face), base + M @ v3(w, y, 0)]
            rows.append((mb.add(pl[0], M @ v3(-0.5, 0, face), c), mb.add(pl[1], M @ v3(0, 0, face), c), mb.add(pl[2], M @ v3(0.5, 0, face), c)))
        for i in range(10):
            for k in range(2):
                q = (rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k])
                mb.quad(*q) if face > 0 else mb.quad(*reversed(q))


def board_rack(emit):
    solid, planks = MB(), MB()
    for sx in (-1, 1):
        post(planks, sx * 1.3, 0, -0.5, 1.5, 0.06, DARK)
        cylinder(planks, v3(sx * 1.3, 0.05, 0.0), v3(sx * 1.3, 0.05, 0.75), 0.05, 0.05, 6, DARK)
    for y in (0.55, 1.4):
        box(planks, v3(0, y, 0), (1.42, 0.04, 0.04), WARM)
    pal = [(hexc('#ffd447'), hexc('#ff7a3d')), (hexc('#42c2c9'), WHITE), (hexc('#f2678c'), hexc('#fff1d6')), (hexc('#f4efe4'), hexc('#2d6f8e')), (hexc('#7ccf6a'), WHITE)]
    for i, (c, s) in enumerate(pal):
        board(solid, v3(-1.0 + i * 0.5, 0.02, 0.62), c, s, rot_x(-0.27) @ rot_y(0.05 * (i - 2)), 2.0 + 0.12 * ((i * 7) % 3))
    out(emit, 'boardRack', solid=solid, tri_planks=planks)


# ------------------------------------------------------------------ boats
def hull_sheet(mb, L, beam, depth, sheer_rise, col, nu=14, nv=8, bow=2.2, stern=2.2, keel_rise=0.1, flare=0.75):
    """Open double-ended hull along X, bottom at y = 0. col(t, s): t along the length (-1..1), s across (-1..1)."""
    def P(u, v):
        t, s = 2 * u - 1, 2 * v - 1
        w = beam * max(0.0, 1 - abs(t) ** (bow if t > 0 else stern)) ** 0.62
        top = depth + sheer_rise * abs(t) ** 2.5
        return v3(t * L / 2, top * abs(s) ** 2.0 + keel_rise * abs(t) ** 3, w * math.copysign(abs(s) ** flare, s))
    sheet(mb, P, nu, nv, lambda u, v: col(2 * u - 1, 2 * v - 1), flip=True)
    return P


def canoe(emit):
    """Outrigger canoe. The hull takes the tint; the float sits on the +Z side."""
    cloth, solid = MB(), MB()
    L = 5.2
    P = hull_sheet(cloth, L, 0.31, 0.42, 0.26, lambda t, s: PAINT_WHITE if abs(s) > 0.78 else shade(PAINT_WHITE, 0.72), bow=2.0, stern=2.0, keel_rise=0.16)
    for x in (-1.5, -0.4, 0.7, 1.7):
        w = 0.3 * (1 - abs(x / (L / 2)) ** 2) ** 0.62
        box(solid, v3(x, 0.33, 0), (0.1, 0.02, w), WOOD_PALE)
    # float and the two booms
    fl = [v3(-1.9 + 3.8 * i / 6, 0.16 + 0.22 * abs(2 * i / 6 - 1) ** 3, 1.65) for i in range(7)]
    tube(solid, fl, [0.05, 0.09, 0.1, 0.1, 0.1, 0.09, 0.05], 7, [hexc('#e9dcc0')] * 7, [(0, 0)] * 7)
    for x in (-1.0, 1.0):
        pts = [v3(x, 0.43, -0.32), v3(x, 0.47, 0.3), v3(x, 0.5, 0.95), v3(x, 0.42, 1.4), v3(x, 0.22, 1.65)]
        tube(solid, pts, [0.035] * 5, 6, [WOOD] * 5, [(0, 0)] * 5)
        lashing(solid, v3(x, 0.45, 0.3), 0.045, ROPE, 0.12); lashing(solid, v3(x, 0.45, -0.3), 0.045, ROPE, 0.12)
    # paddle across the thwarts
    M = rot_y(0.2)
    cylinder(solid, M @ v3(-0.9, 0.37, 0.05), M @ v3(0.5, 0.37, 0.05), 0.018, 0.018, 5, WOOD)
    box(solid, M @ v3(0.72, 0.37, 0.05), (0.24, 0.012, 0.09), WOOD_PALE, M=M)
    out(emit, 'canoe', cloth=cloth, solid=solid)


def sailboat(emit):
    """Small sailing dinghy, origin on the waterline. The sails take the tint."""
    canvas, solid, cloth = MB(), MB(), MB()
    L = 4.8

    def hc(t, s):
        a = abs(s)
        return hexc('#2d6f8e') if a > 0.86 else (PAINT_WHITE if a > 0.42 else hexc('#b5483b'))
    P = hull_sheet(canvas, L, 0.82, 0.62, 0.2, hc, bow=1.7, stern=5.0, keel_rise=0.12, flare=0.62)
    for v in canvas.v:
        pass
    canvas.v = [(p[0], p[1] - 0.32, p[2]) for p in canvas.v]
    solid_y = -0.32
    # foredeck, thwart, transom, floor
    n = UP
    a, b, c = solid.add(v3(L / 2 - 0.05, 0.66 + 0.2 + solid_y, 0), n, WOOD_PALE), solid.add(v3(0.9, 0.62 + solid_y + 0.02, 0.62), n, WOOD_PALE), solid.add(v3(0.9, 0.62 + solid_y + 0.02, -0.62), n, WOOD_PALE)
    solid.tri(a, c, b)
    box(solid, v3(-0.5, 0.5 + solid_y, 0), (0.13, 0.025, 0.74), WOOD_PALE)
    box(solid, v3(-L / 2 + 0.2, 0.42 + solid_y, 0), (0.03, 0.26, 0.5), hexc('#2d6f8e'))
    box(solid, v3(-0.3, 0.1 + solid_y, 0), (1.6, 0.02, 0.36), shade(WOOD, 0.8))
    box(solid, v3(-L / 2 + 0.05, 0.1 + solid_y, 0), (0.03, 0.5, 0.16), WOOD)                                # rudder
    cylinder(solid, v3(-L / 2 + 0.1, 0.75 + solid_y, 0), v3(-L / 2 + 0.95, 0.85 + solid_y, 0.1), 0.02, 0.02, 5, WOOD)
    mast_x, top = 0.75, 5.6
    cylinder(solid, v3(mast_x, 0.1 + solid_y, 0), v3(mast_x, top, 0), 0.05, 0.03, 7, WOOD_PALE)
    cylinder(solid, v3(mast_x, 1.05, 0), v3(mast_x - 2.7, 1.12, 0.12), 0.035, 0.028, 6, WOOD_PALE)           # boom
    rope(solid, v3(mast_x, top - 0.1, 0), v3(L / 2 - 0.05, 0.6, 0), 0.0, 0.008, 2, 3)
    rope(solid, v3(mast_x, top - 0.3, 0), v3(-L / 2 + 0.2, 0.45, 0), 0.0, 0.008, 2, 3)
    # mainsail and jib: bellied triangles
    def main(u, v):
        x = mast_x - 2.6 * u * (1 - v)
        y = 1.2 + (top - 1.5) * v
        belly = 0.28 * math.sin(math.pi * min(1.0, u * (1 - v) * 1.3)) * (1 - v) + 0.05 * u
        return v3(x, y + 0.05 * u * (1 - v), belly + 0.12 * u * (1 - v))
    sheet(cloth, main, 6, 8, lambda u, v: shade(PAINT_WHITE, 0.92 + 0.08 * math.sin(v * 22) ** 8), wind=lambda u, v: (0.12 * u * (1 - v), 0.1))

    def jib(u, v):
        x0, x1 = mast_x + 0.06, L / 2 - 0.12
        x = x0 + (x1 - x0) * u * (1 - v)
        return v3(x, 0.9 + (top - 1.5) * v + (0.0 - 0.3) * u * (1 - v), 0.16 * math.sin(math.pi * u) * (1 - v))
    sheet(cloth, jib, 4, 6, lambda u, v: shade(PAINT_WHITE, 0.95), wind=lambda u, v: (0.1 * math.sin(math.pi * u) * (1 - v), 0.4))
    cyl = v3(mast_x, top, 0)
    sheet(cloth, lambda u, v: cyl + v3(-0.02 - 0.45 * u, -0.05 - 0.18 * v * (1 - u) - 0.09 * u, 0.04 * math.sin(u * 4)), 3, 1, RED, wind=lambda u, v: (0.3 + 0.6 * u, 0.7))
    out(emit, 'sailboat', canvas=canvas, solid=solid, cloth=cloth)


def kayak(emit):
    paint, solid = MB(), MB()
    L = 3.5
    n = 12
    pts = [v3(-L / 2 + L * i / n, 0.17 + 0.1 * abs(2 * i / n - 1) ** 3, 0) for i in range(n + 1)]
    radii = [0.02 + 0.3 * max(0.0, 1 - abs(2 * i / n - 1) ** 2.2) ** 0.7 for i in range(n + 1)]
    tube(paint, pts, radii, 9, lambda i, j: PAINT_WHITE if j in (2, 3) else shade(PAINT_WHITE, 0.82 if j < 5 else 0.7), [(0, 0)] * (n + 1), squash=[(0.55, 1.0)] * (n + 1), start_normal=UP)
    torus(solid, (-0.1, 0.345, 0), 0.24, 0.025, hexc('#22262a'), 12, 5, M=np.diag([1.5, 1.0, 1.0]))
    cylinder(solid, v3(-0.1, 0.3, 0), v3(-0.1, 0.33, 0), 0.3, 0.3, 10, hexc('#15181b'))
    for x in (0.9, 1.25):
        box(solid, v3(x, 0.335 - 0.03 * (x - 0.9), 0), (0.008, 0.004, 0.2 - 0.12 * (x - 0.9)), hexc('#22262a'))
    # double paddle lying across
    M = rot_y(0.5)
    cylinder(solid, M @ v3(-1.0, 0, 0) + v3(0.3, 0.36, 0), M @ v3(1.0, 0, 0) + v3(0.3, 0.36, 0), 0.016, 0.016, 5, hexc('#2b2b2b'))
    for s in (-1, 1):
        box(solid, M @ v3(s * 1.12, 0, 0) + v3(0.3, 0.36, 0), (0.16, 0.008, 0.08), YELLOW, M=M @ rot_x(0.5 * s))
    out(emit, 'kayak', paint=paint, solid=solid)


def raft(emit):
    """Bamboo raft, origin on the waterline; deck top at y = 0.2."""
    bamboo, solid, cloth = MB(), MB(), MB()
    rng = random.Random(4)
    for i in range(9):
        z = -0.96 + i * 0.24
        l = 1.75 + rng.uniform(-0.12, 0.12)
        cylinder(bamboo, v3(-l, 0.08, z), v3(l + rng.uniform(-0.1, 0.1), 0.08, z), 0.115, 0.105, 7, shade(WHITE, rng.uniform(0.85, 1.05)))
    for x in (-1.25, 0, 1.25):
        cylinder(bamboo, v3(x, 0.2, -1.12), v3(x, 0.2, 1.12), 0.06, 0.06, 6, shade(WHITE, 0.8))
        for i in range(0, 9, 2):
            torus(solid, (x, 0.14, -0.96 + i * 0.24), 0.13, 0.014, ROPE, 8, 3, M=rot_z(math.pi / 2))
    cylinder(bamboo, v3(-1.25, 0.2, 0), v3(-1.25, 2.3, 0), 0.04, 0.03, 6, WHITE)
    sheet(cloth, lambda u, v: v3(-1.22 + 0.7 * u, 2.25 - 0.4 * v * (1 - u) - 0.2 * u, 0.05 * math.sin(u * 5)), 4, 1, lambda u, v: RED, wind=lambda u, v: (0.3 + 0.6 * u, 0.2))
    cylinder(solid, v3(-0.6, 0.24, 0.5), v3(1.1, 0.24, 0.7), 0.02, 0.02, 5, WOOD)
    box(solid, v3(1.3, 0.24, 0.73), (0.25, 0.012, 0.09), WOOD_PALE, M=rot_y(-0.12))
    out(emit, 'raft', tri_bamboo=bamboo, solid=solid, canvas=cloth)


def swim_platform(emit):
    """Pile-built bathing platform: deck 4 x 4 at y = 0.85, diving board to +Z, ladder on the -X side. Origin at sea level."""
    planks, solid = MB(), MB()
    rng = random.Random(9)
    dk = 0.85
    for i in range(14):
        box(planks, v3(0, dk - 0.04, -1.86 + i * 0.286), (2.0 + rng.uniform(-0.04, 0.04), 0.04, 0.135), shade(WARM, rng.uniform(0.88, 1.05)), top_col=WHITE)
    for sx in (-1, 1):
        box(planks, v3(sx * 1.6, dk - 0.18, 0), (0.07, 0.1, 1.95), DARK)
        for sz in (-1, 1):
            tube(planks, [v3(sx * 1.8, -7.5, sz * 1.8), v3(sx * 1.8, 0.2, sz * 1.8), v3(sx * 1.8, dk + (0.75 if sz < 0 else 0.12), sz * 1.8)], [0.17, 0.16, 0.14], 8,
                 [shade(DARK, 0.7), DARK, shade(WARM, 0.8)], [(0, 0)] * 3)
    for sx in (-1, 1):
        lashing(solid, v3(sx * 1.8, dk + 0.55, -1.8), 0.16, ROPE, 0.14)
    rope(solid, v3(-1.8, dk + 0.6, -1.8), v3(1.8, dk + 0.6, -1.8), 0.22, 0.02, 8, 4)
    box(planks, v3(0, dk + 0.06, 2.6), (0.26, 0.035, 1.3), WHITE, top_col=WHITE)                         # diving board
    box(planks, v3(0, dk + 0.02, 1.75), (0.3, 0.05, 0.12), DARK)
    for sz in (-0.28, 0.28):                                                                              # ladder into the water
        cylinder(planks, v3(-2.08, -1.3, sz), v3(-2.08, dk + 0.7, sz), 0.035, 0.035, 6, WARM)
    for i in range(6):
        box(planks, v3(-2.08, dk - 0.1 - i * 0.36, 0), (0.035, 0.025, 0.28), WHITE)
    out(emit, 'swimPlatform', tri_planks=planks, solid=solid)


# ------------------------------------------------------------------ fishing gear
def net_rack(emit):
    """Fishing net hung over a ridge pole to dry."""
    planks, net, solid = MB(), MB(), MB()
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(sx * 1.75, -0.4, sz * 0.55), v3(sx * 1.6, 2.05, -sz * 0.06), 0.045, 0.035, 6, DARK)
        lashing(solid, v3(sx * 1.6, 1.93, 0), 0.06, ROPE, 0.12)
    cylinder(planks, v3(-1.95, 1.95, 0), v3(1.95, 1.95, 0), 0.04, 0.035, 6, WARM)

    def P(u, v):
        s = 2 * v - 1
        droop = 0.1 * math.sin(u * math.pi * 3) * abs(s)
        return v3(-1.45 + 2.9 * u, 0.08 + 1.9 * (1 - abs(s) ** 1.7) - droop * 0.5, 1.0 * s + droop * 0.3)
    sheet(net, P, 16, 14, lambda u, v: hexc('#d9cfae'), uv=lambda u, v: (u * 34, v * 46))
    for k in range(9):       # cork floats along both hems
        for v in (0.0, 1.0):
            sphere(solid, P(k / 8, v) + v3(0, 0.03, 0), 0.05, RED if k % 2 else PAINT_WHITE, 6)
    out(emit, 'netRack', tri_planks=planks, net=net, solid=solid)


def fish_rack(emit):
    bamboo, solid = MB(), MB()
    rng = random.Random(31)
    for sx in (-1, 1):
        post(bamboo, sx * 1.2, 0, -0.4, 2.0, 0.045, WHITE, 6)
        cylinder(bamboo, v3(sx * 1.2, 0.0, -0.5), v3(sx * 1.2, 1.3, 0), 0.03, 0.03, 5, shade(WHITE, 0.85))
    for y in (1.9, 1.35):
        cylinder(bamboo, v3(-1.4, y, 0), v3(1.4, y, 0), 0.03, 0.03, 6, WHITE)
        for i in range(7):
            x = -1.0 + i * 0.33 + rng.uniform(-0.03, 0.03)
            ln = rng.uniform(0.3, 0.42)
            cylinder(solid, v3(x, y, 0), v3(x, y - 0.1, 0), 0.005, 0.005, 3, ROPE)
            fish(solid, v3(x, y - 0.1 - ln / 2, 0), ln, rng.choice([hexc('#b89a6a'), hexc('#a8a08a'), hexc('#c4a878')]), M=rot_z(math.pi / 2) @ rot_x(rng.uniform(-0.4, 0.4)))
    out(emit, 'fishRack', tri_bamboo=bamboo, solid=solid)


def crab_pot(emit):
    planks, net, solid = MB(), MB(), MB()
    for sz in (-1, 1):
        box(planks, v3(0, 0.03, sz * 0.28), (0.42, 0.03, 0.03), WARM)
    for sx in (-1, 1):
        box(planks, v3(sx * 0.4, 0.03, 0), (0.03, 0.03, 0.3), WARM)
    for x in (-0.4, 0, 0.4):
        pts = [v3(x, 0.03 + 0.4 * math.sin(a), 0.29 * math.cos(a)) for a in np.linspace(0, math.pi, 9)]
        tube(planks, pts, [0.016] * 9, 4, [DARK] * 9, [(0, 0)] * 9, cap=False)
    sheet(net, lambda u, v: v3(-0.4 + 0.8 * u, 0.03 + 0.4 * math.sin(math.pi * v), 0.29 * math.cos(math.pi * v)), 6, 8, hexc('#bfb38f'), uv=lambda u, v: (u * 10, v * 11))
    for sx in (-1, 1):
        sheet(net, lambda u, v, sx=sx: v3(sx * 0.4, 0.03 + 0.4 * v * math.sin(math.pi * u), 0.29 * math.cos(math.pi * u) * (1 if v > 0 else 1)), 6, 2, hexc('#bfb38f'), uv=lambda u, v: (u * 8, v * 5))
    for k in range(3):       # rope coil and a float beside it
        torus(solid, (0.75, 0.03 + k * 0.045, 0.15), 0.2 - 0.02 * k, 0.025, shade(ROPE, 0.9 + 0.08 * k), 12, 5)
    sphere(solid, v3(0.72, 0.13, -0.3), 0.13, hexc('#f28c28'), 8)
    torus(solid, (0.72, 0.13, -0.3), 0.132, 0.012, PAINT_WHITE, 10, 4, M=rot_x(0.4))
    out(emit, 'crabPot', tri_planks=planks, net=net, solid=solid)


def buoys(emit):
    """A heap of net floats with a marker flag."""
    solid, cloth = MB(), MB()
    cols = [RED, YELLOW, hexc('#f28c28'), PAINT_WHITE, BLUE]
    spots = [(0, 0.2, 0, 0.22), (0.42, 0.17, 0.1, 0.19), (-0.3, 0.16, 0.3, 0.18), (0.1, 0.15, -0.38, 0.17), (0.12, 0.5, 0.06, 0.17)]
    for i, (x, y, z, r) in enumerate(spots):
        sphere(solid, v3(x, y, z), r, cols[i], 8)
        torus(solid, (x, y, z), r * 1.01, 0.012, shade(PAINT_WHITE, 0.95) if i != 3 else RED, 10, 4, M=rot_x(0.5 * i) @ rot_z(0.3 * i))
        torus(solid, (x, y + r, z), 0.035, 0.01, ROPE, 6, 3, M=rot_x(math.pi / 2))
    cylinder(solid, v3(-0.55, -0.2, -0.2), v3(-0.62, 1.9, -0.25), 0.02, 0.015, 5, WOOD_PALE)
    sphere(solid, v3(-0.58, 0.55, -0.22), 0.14, hexc('#f28c28'), 7, squash=(1, 1.4, 1))
    sheet(cloth, lambda u, v: v3(-0.62 + 0.42 * u, 1.86 - 0.3 * v, -0.25 + 0.04 * math.sin(u * 4)), 4, 2, lambda u, v: hexc('#22262a') if (u < 0.5) == (v < 0.5) else hexc('#f28c28'),
          wind=lambda u, v: (0.2 + 0.6 * u, 0.5), flat=True)
    rope(solid, v3(0.42, 0.33, 0.1), v3(-0.55, 0.3, -0.2), 0.25, 0.012, 6, 3)
    out(emit, 'buoys', solid=solid, canvas=cloth)


def anchor(emit):
    """Old iron anchor half sunk in the sand, leaning on one fluke."""
    solid = MB()
    M = rot_z(1.05) @ rot_x(0.25)
    o = v3(-0.5, 0.1, 0)
    rust = hexc('#5a4036')
    cylinder(solid, o + M @ v3(0, 0, 0), o + M @ v3(0, 1.7, 0), 0.06, 0.045, 7, IRON, col1=rust)
    torus(solid, o + M @ v3(0, 1.85, 0), 0.14, 0.025, IRON, 10, 5, M=M @ rot_x(math.pi / 2))
    cylinder(solid, o + M @ v3(0, 1.55, -0.55), o + M @ v3(0, 1.55, 0.55), 0.04, 0.04, 6, hexc('#6b5544'))     # wooden stock
    for s in (-1, 1):
        pts = [o + M @ v3(s * 0.75 * math.sin(a), 0.75 - 0.75 * math.cos(a), 0) for a in np.linspace(0, 1.25, 6)]
        tube(solid, pts, [0.06, 0.058, 0.055, 0.05, 0.045, 0.03], 6, [IRON, IRON, rust, IRON, rust, IRON], [(0, 0)] * 6)
        tip = pts[-1]
        box(solid, tip + M @ v3(s * 0.04, 0.03, 0), (0.17, 0.13, 0.018), rust, M=M @ rot_z(s * 0.6))
    out(emit, 'anchor', solid=solid)


# ------------------------------------------------------------------ comforts
def hammock(emit):
    """Hammock between two posts along X. Lying height: y = 0.6 at the middle."""
    planks, cloth, solid = MB(), MB(), MB()
    for sx in (-1, 1):
        cylinder(planks, v3(sx * 1.85, -0.6, 0), v3(sx * 1.6, 1.65, 0), 0.075, 0.06, 7, DARK)
        lashing(solid, v3(sx * 1.615, 1.5, 0), 0.075, ROPE, 0.12)

    def P(u, v):
        s = 2 * v - 1
        w = 0.46 * math.sin(math.pi * u) ** 0.55 + 0.02
        return v3(-1.2 + 2.4 * u, 1.3 - 0.72 * 4 * u * (1 - u) + 0.2 * s * s * math.sin(math.pi * u), w * s)
    sheet(cloth, P, 12, 7, lambda u, v: PAINT_WHITE if int(v * 7) % 2 == 0 else shade(PAINT_WHITE, 0.6), wind=lambda u, v: (0.04 * math.sin(math.pi * u), 0.0), flat=True)
    for sx in (-1, 1):
        u = 0.0 if sx < 0 else 1.0
        for k in range(5):
            rope(solid, v3(sx * 1.6, 1.5, 0), P(u + 0.001 * -sx, k / 4), 0.0, 0.008, 1, 3)
    sphere(solid, v3(-0.75, 0.93, 0), 0.17, hexc('#f4ead2'), 7, squash=(1.2, 0.55, 1.3))
    out(emit, 'hammock', tri_planks=planks, cloth=cloth, solid=solid)


def tiki_torch(emit):
    bamboo, solid, glow = MB(), MB(), MB()
    post(bamboo, 0, 0, -0.4, 1.55, 0.03, WHITE, 6, 0.028)
    lathe(solid, [(0.03, 1.5), (0.075, 1.62), (0.07, 1.74), (0.045, 1.76)], 7, hexc('#6b4a30'), cols=[hexc('#5a3d28'), hexc('#7a5636'), hexc('#6b4a30'), hexc('#2a201a')], cap=True)
    lashing(solid, v3(0, 1.5, 0), 0.036, ROPE, 0.07)
    lathe(glow, [(0.035, 1.75), (0.06, 1.82), (0.045, 1.93), (0.012, 2.06)], 6, FLAME, cols=[hexc('#ff7a1a'), hexc('#ffb347'), hexc('#ffd66b'), hexc('#fff0a8')], cap=True)
    out(emit, 'tikiTorch', tri_bamboo=bamboo, solid=solid, glow=glow)


def tiki_totem(emit, name, seed):
    """Carved pole of three stacked faces."""
    rng = random.Random(seed)
    solid = MB()
    wood = [hexc('#8a6444'), hexc('#7a573a'), hexc('#96704c')]
    accents = [hexc('#d9483b'), hexc('#3fb8c4'), hexc('#f2c94c'), hexc('#f4efe4')]
    y = -0.4
    lathe(solid, [(0.34, y), (0.36, 0.0), (0.3, 0.12)], 8, wood[1])
    y = 0.12
    for k in range(3):
        h = rng.uniform(0.72, 0.9)
        r = 0.3 - 0.02 * k
        w = wood[k % 3]
        acc = accents[(seed + k) % 4]
        lathe(solid, [(r * 0.92, y), (r, y + 0.08), (r * 1.04, y + h * 0.5), (r, y + h - 0.08), (r * 0.9, y + h)], 8, w, cols=[shade(w, 0.8), w, shade(w, 1.06), w, shade(w, 0.85)], M=rot_y(math.pi / 8))
        box(solid, v3(0, y + h * 0.72, r * 0.9), (r * 0.95, 0.05, 0.09), shade(w, 0.75))                              # brow
        for sx in (-1, 1):
            if k % 2 == 0:
                cylinder(solid, v3(sx * r * 0.42, y + h * 0.56, r * 0.86), v3(sx * r * 0.42, y + h * 0.56, r * 1.02), 0.085, 0.075, 8, accents[3])
                cylinder(solid, v3(sx * r * 0.42, y + h * 0.56, r * 1.0), v3(sx * r * 0.42, y + h * 0.56, r * 1.04), 0.035, 0.03, 6, hexc('#1a1614'))
            else:
                box(solid, v3(sx * r * 0.45, y + h * 0.58, r * 0.95), (0.09, 0.03, 0.05), hexc('#1a1614'), M=rot_z(-sx * 0.3))
            box(solid, v3(sx * (r + 0.06), y + h * 0.5, 0), (0.07, h * 0.26, 0.05), shade(w, 0.9))                    # ears
        box(solid, v3(0, y + h * 0.42, r * 0.98), (0.055, h * 0.16, 0.08), shade(w, 1.08))                            # nose
        mw = r * (0.75 if k % 2 == 0 else 0.6)
        box(solid, v3(0, y + h * 0.17, r * 0.93), (mw, 0.075, 0.07), acc)                                             # mouth
        box(solid, v3(0, y + h * 0.17, r * 0.95), (mw - 0.03, 0.045, 0.065), hexc('#1a1614'))
        for i in range(5):
            box(solid, v3(-mw + 0.06 + i * (2 * mw - 0.12) / 4, y + h * 0.17 + 0.02, r * 0.99), (0.022, 0.028, 0.03), accents[3])
        torus(solid, (0, y + h, 0), r * 0.93, 0.03, acc, 8, 4)
        y += h
    # crest
    for i in range(5):
        a = (i - 2) * 0.32
        box(solid, v3(math.sin(a) * 0.2, y + 0.2 + math.cos(a) * 0.1, 0), (0.045, 0.24, 0.03), accents[(i + seed) % 3], M=rot_z(-a))
    out(emit, name, solid=solid)


def tiki_parasol(emit):
    """Thatch parasol with a round table and three stump stools."""
    planks, thatch = MB(), MB()
    post(planks, 0, 0, -0.6, 2.75, 0.075, DARK, 8, 0.06)
    for k in range(3):
        r0, r1 = 1.75 * (1 - 0.3 * k), 1.75 * (1 - 0.3 * (k + 1)) - 0.12
        y0, y1 = 2.1 + 0.3 * k, 2.1 + 0.3 * (k + 1) + 0.12
        lathe(thatch, [(r0, y0 - 0.1), (r0 * 0.985, y0), (max(0.03, r1), y1)], 14, shade(WHITE, 0.8 + 0.1 * k), cols=[shade(WHITE, 0.62), shade(WHITE, 0.8 + 0.1 * k), shade(WHITE, 0.9 + 0.08 * k)])
    lathe(thatch, [(0.4, 2.9), (0.09, 3.25), (0.05, 3.4)], 8, shade(WHITE, 0.9), cap=True)
    lathe(thatch, [(0.05, 2.5), (1.72, 2.02)], 14, shade(WHITE, 0.45))
    for k in range(8):
        a = k * math.tau / 8
        cylinder(planks, v3(0, 2.62, 0), v3(math.cos(a) * 1.6, 2.1, math.sin(a) * 1.6), 0.022, 0.018, 4, DARK, cap=False)
    lathe(planks, [(0.1, 0.74), (0.62, 0.74), (0.62, 0.8), (0.08, 0.8)], 14, WARM, cols=[shade(WARM, 0.7), shade(WARM, 0.85), WHITE, WHITE])
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        lathe(planks, [(0.2, -0.2), (0.21, 0.42), (0.17, 0.46)], 9, WARM, at=(math.cos(a) * 1.08, 0, math.sin(a) * 1.08), cols=[DARK, shade(WARM, 0.9), WHITE], cap=True)
    out(emit, 'tikiParasol', tri_planks=planks, tri_thatch=thatch)


def volley_net(emit):
    planks, net, canvas, solid = MB(), MB(), MB(), MB()
    for sx in (-1, 1):
        post(planks, sx * 4.6, 0, -0.6, 2.55, 0.06, WARM, 7)
        rope(solid, v3(sx * 4.6, 2.5, 0), v3(sx * 5.6, 0.0, 0.9), 0.0, 0.01, 1, 3)
        rope(solid, v3(sx * 4.6, 2.5, 0), v3(sx * 5.6, 0.0, -0.9), 0.0, 0.01, 1, 3)
    sheet(net, lambda u, v: v3(-4.5 + 9 * u, 2.4 - 0.95 * v - 0.05 * math.sin(math.pi * u), 0), 18, 4, PAINT_WHITE, uv=lambda u, v: (u * 75, v * 8))
    for (y, h) in ((2.43, 0.035), (1.45, 0.02)):
        sheet(canvas, lambda u, v, y=y, h=h: v3(-4.5 + 9 * u, y - 0.05 * math.sin(math.pi * u) + h * (2 * v - 1), 0.004), 12, 1, PAINT_WHITE)
    for sx in (-1, 1):
        sheet(canvas, lambda u, v, sx=sx: v3(sx * 4.5 + 0.03 * (2 * u - 1), 2.43 - 0.98 * v, 0.004), 1, 2, RED)
    out(emit, 'volleyNet', tri_planks=planks, net=net, canvas=canvas, solid=solid)


def beach_toys(emit):
    # ball with six coloured gores
    ball = MB()
    cols = [RED, PAINT_WHITE, YELLOW, PAINT_WHITE, TEAL, PAINT_WHITE]
    seg, rings = 12, 6
    for j in range(seg):
        ids = []
        for i in range(rings + 1):
            th = math.pi * i / rings
            row = []
            for jj in (j, j + 1):
                ph = math.tau * jj / seg
                d = v3(math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph))
                row.append(ball.add(v3(0, 0.2, 0) + d * 0.2, d, cols[(j // 2) % 6], (-1, 0)))
            ids.append(row)
        for i in range(rings):
            ball.quad(ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0])
    emit('beachBall', 'solid', 0, ball)
    # sandcastle with a bucket and spade
    sand, solid, cloth = MB(), MB(), MB()
    lathe(sand, [(1.05, -0.05), (0.95, 0.1), (0.62, 0.2), (0.6, 0.2)], 14, SAND, cols=[shade(SAND, 0.9), SAND, SAND, shade(SAND, 1.04)], cap=True)
    def tower(x, z, r, h):
        lathe(sand, [(r * 1.08, 0.18), (r, 0.22), (r * 0.94, 0.18 + h), (r * 1.12, 0.2 + h), (r * 1.12, 0.26 + h)], 9, SAND, at=(x, 0, z), cols=[SAND, SAND, shade(SAND, 1.03), shade(SAND, 0.92), SAND], cap=True)
        for k in range(5):
            a = k * math.tau / 5
            box(sand, v3(x + math.cos(a) * r * 0.95, 0.3 + h, z + math.sin(a) * r * 0.95), (0.03, 0.04, 0.03), shade(SAND, 1.02), M=rot_y(-a))
    for sx in (-1, 1):
        for sz in (-1, 1):
            tower(sx * 0.4, sz * 0.4, 0.11, 0.36)
        box(sand, v3(sx * 0.4, 0.34, 0), (0.05, 0.14, 0.3), shade(SAND, 0.97))
        box(sand, v3(0, 0.34, sx * 0.4), (0.3, 0.14, 0.05), shade(SAND, 0.97))
    tower(0, 0, 0.17, 0.62)
    box(sand, v3(0, 0.27, 0.43), (0.07, 0.09, 0.03), hexc('#8a7350'))
    cylinder(solid, v3(0, 0.98, 0), v3(0, 1.3, 0), 0.008, 0.008, 3, WOOD_PALE)
    sheet(cloth, lambda u, v: v3(0.01 + 0.16 * u, 1.29 - 0.1 * v * (1 - u) - 0.05 * u, 0.0), 2, 1, RED, wind=lambda u, v: (0.4 * u, 0.1))
    lathe(solid, [(0.1, 0.0), (0.14, 0.26), (0.15, 0.26)], 9, TEAL, at=(1.15, 0, 0.5), cols=[shade(TEAL, 0.85), TEAL, PAINT_WHITE])
    torus(solid, (1.15, 0.3, 0.5), 0.13, 0.01, PAINT_WHITE, 8, 3, M=rot_x(math.pi / 2 - 0.5))
    Ms = rot_z(1.1) @ rot_y(0.4)
    cylinder(solid, v3(0.8, 0.03, 0.85), v3(0.8, 0.03, 0.85) + Ms @ v3(0, 0.34, 0), 0.014, 0.014, 4, YELLOW)
    box(solid, v3(0.8, 0.03, 0.85) + Ms @ v3(0, -0.07, 0), (0.06, 0.08, 0.01), RED, M=Ms)
    emit('sandcastle', 'solid', 0, sand, **HARD); emit('sandcastle', 'solid-b', 0, solid, **HARD); emit('sandcastle', 'canvas', 0, no_veins(cloth))
    # towel with flip-flops (two-tone stripes: the tint colours both)
    towel, bits = MB(), MB()
    for i in range(9):
        box(towel, v3(0, 0.012, -0.84 + i * 0.21), (0.46, 0.008, 0.105), PAINT_WHITE if i % 2 == 0 else shade(PAINT_WHITE, 0.6))
    for s in (-1, 1):
        box(bits, v3(0.66 + s * 0.07, 0.015, 0.55 + 0.05 * s), (0.045, 0.012, 0.12), hexc('#f28c28'), M=rot_y(0.15 * s))
        torus(bits, (0.66 + s * 0.07, 0.03, 0.5 + 0.05 * s), 0.035, 0.007, PAINT_WHITE, 6, 3, M=rot_x(math.pi / 2))
    emit('towel', 'paint', 0, towel, **HARD); emit('towel', 'solid', 0, bits, **HARD)
    # cooler box
    cooler = MB()
    box(cooler, v3(0, 0.19, 0), (0.3, 0.19, 0.2), hexc('#3d8fd1'))
    box(cooler, v3(0, 0.41, 0), (0.31, 0.035, 0.21), PAINT_WHITE)
    for s in (-1, 1):
        box(cooler, v3(s * 0.31, 0.3, 0), (0.012, 0.03, 0.08), PAINT_WHITE)
    emit('cooler', 'solid', 0, cooler, **HARD)
    # swim ring
    ring = MB()
    torus(ring, (0, 0.11, 0), 0.34, 0.11, RED, 16, 7, cols=[hexc('#ff6f91'), hexc('#ff6f91'), PAINT_WHITE, PAINT_WHITE])
    emit('swimRing', 'solid', 0, ring)


def clothesline(emit):
    planks, solid, canvas = MB(), MB(), MB()
    for sx in (-1, 1):
        post(planks, sx * 2.3, 0, -0.5, 1.95, 0.05, DARK, 6)
    pts = rope(solid, v3(-2.3, 1.9, 0), v3(2.3, 1.9, 0), 0.16, 0.008, 12, 3)
    items = [(-1.7, 0.7, 0.95, hexc('#ff6f91'), PAINT_WHITE), (-0.75, 0.55, 0.7, hexc('#3fb8c4'), hexc('#3fb8c4')), (0.05, 0.8, 1.05, hexc('#f2c94c'), PAINT_WHITE), (1.1, 0.5, 0.6, hexc('#f4efe4'), hexc('#f4efe4')), (1.75, 0.4, 0.8, hexc('#d9483b'), hexc('#d9483b'))]
    for (x, w, h, c1, c2) in items:
        yl = 1.9 - 0.16 * 4 * ((x + 2.3) / 4.6) * (1 - (x + 2.3) / 4.6)
        sheet(canvas, lambda u, v, x=x, w=w, h=h, yl=yl: v3(x - w / 2 + w * u, yl - h * v, 0.03 * math.sin(u * 3 + x) * v), 3, 6,
              lambda u, v, c1=c1, c2=c2: c1 if int(v * 6) % 2 == 0 else c2, wind=lambda u, v, x=x: (0.55 * v * v, 0.13 * x), flat=True)
    out(emit, 'clothesline', tri_planks=planks, solid=solid, canvas=canvas)


# ------------------------------------------------------------------ signs and seats
def welcome_arch(emit):
    """Gateway of two posts and a thatched lintel. Hanging sign: 2.5 x 0.62 centred at y = 2.5, both faces at z = ±0.04."""
    planks, thatch, solid = MB(), MB(), MB()
    for sx in (-1, 1):
        post(planks, sx * 2.1, 0, -0.8, 3.75, 0.17, DARK, 9, 0.14)
        lashing(solid, v3(sx * 2.1, 3.3, 0), 0.165, ROPE, 0.22)
        lashing(solid, v3(sx * 2.1, 2.92, 0), 0.17, ROPE, 0.14)
        cylinder(planks, v3(sx * 2.1, 2.2, 0), v3(sx * 1.35, 2.98, 0), 0.05, 0.05, 6, DARK)
    cylinder(planks, v3(-2.9, 3.38, 0), v3(2.9, 3.38, 0), 0.12, 0.11, 8, WARM)
    cylinder(planks, v3(-2.5, 3.02, 0), v3(2.5, 3.02, 0), 0.08, 0.08, 7, WARM)
    pitch = math.radians(40)
    for sgn in (1, -1):
        for k in range(2):
            wl = 0.62 * (1 - 0.3 * k)
            box(thatch, v3(0, 3.95 - math.sin(pitch) * wl / 2 + 0.06 * k, sgn * math.cos(pitch) * wl / 2), (2.95 - 0.06 * k, 0.06, wl / 2), shade(WHITE, 0.82 + 0.1 * k), M=rot_x(sgn * pitch))
    cylinder(thatch, v3(-3.0, 4.02, 0), v3(3.0, 4.02, 0), 0.1, 0.1, 6, shade(WHITE, 0.92))
    box(planks, v3(0, 2.5, 0), (1.3, 0.34, 0.03), WARM)
    for sx in (-1, 1):
        rope(solid, v3(sx * 1.05, 2.95, 0), v3(sx * 1.05, 2.82, 0), 0.0, 0.012, 1, 4)
    out(emit, 'welcomeArch', tri_planks=planks, tri_thatch=thatch, solid=solid)


def notice_board(emit):
    """Board under a little roof. Face: 1.5 x 1.05 centred at y = 1.4, z = 0.05."""
    planks, thatch = MB(), MB()
    for sx in (-1, 1):
        post(planks, sx * 0.92, 0, -0.5, 2.25, 0.065, DARK, 7)
    box(planks, v3(0, 1.4, 0), (0.86, 0.6, 0.03), WARM)
    box(planks, v3(0, 2.02, 0), (1.0, 0.04, 0.05), DARK)
    pitch = math.radians(32)
    for sgn in (1, -1):
        box(thatch, v3(0, 2.42 - math.sin(pitch) * 0.24, sgn * math.cos(pitch) * 0.24), (1.2, 0.05, 0.28), shade(WHITE, 0.88), M=rot_x(sgn * pitch))
    out(emit, 'noticeBoard', tri_planks=planks, tri_thatch=thatch)


def sign_board(emit):
    """A-frame board. Face: 0.56 x 0.8 centred at y = 0.55, leaning back 0.2 rad, z = 0.21."""
    planks = MB()
    for sgn in (1, -1):
        M = rot_x(-sgn * 0.2)
        box(planks, v3(0, 0.52, sgn * 0.1), (0.32, 0.52, 0.018), WARM, M=M)
    out(emit, 'signBoard', tri_planks=planks)


def log_bench(emit):
    planks = MB()
    cylinder(planks, v3(-0.95, 0.4, 0), v3(0.95, 0.4, 0), 0.2, 0.19, 9, shade(WARM, 0.85))
    box(planks, v3(0, 0.47, 0), (0.95, 0.025, 0.19), WHITE, top_col=WHITE)
    for sx in (-1, 1):
        lathe(planks, [(0.17, -0.3), (0.16, 0.3)], 8, DARK, at=(sx * 0.6, 0, 0))
    out(emit, 'logBench', tri_planks=planks)


def woodpile(emit):
    planks, solid = MB(), MB()
    rng = random.Random(77)
    for sx in (-1, 1):
        post(planks, sx * 0.95, -0.3, -0.3, 1.3, 0.05, DARK, 6)
        post(planks, sx * 0.95, 0.3, -0.3, 1.05, 0.05, DARK, 6)
    box(planks, v3(0, 1.22, 0), (1.15, 0.03, 0.5), WARM, M=rot_x(0.36))
    for row in range(5):
        for i in range(7 - (row % 2)):
            x = -0.78 + i * 0.26 + (0.13 if row % 2 else 0)
            y = 0.11 + row * 0.2
            c = shade(hexc('#7a5c44'), rng.uniform(0.85, 1.1))
            cylinder(solid, v3(x, y, -0.28), v3(x, y, 0.28), 0.115, 0.115, 7, c)
            cylinder(solid, v3(x, y, 0.281), v3(x, y, 0.283), 0.105, 0.0, 7, hexc('#d0b488'), cap=False)
    lathe(solid, [(0.27, -0.2), (0.25, 0.42)], 9, hexc('#7a5c44'), at=(1.6, 0, 0.2), cap=True)
    Ma = rot_z(-0.5)
    cylinder(solid, v3(1.6, 0.42, 0.2), v3(1.6, 0.42, 0.2) + Ma @ v3(0, 0.75, 0), 0.02, 0.02, 5, WOOD_PALE)
    box(solid, v3(1.6, 0.42, 0.2) + Ma @ v3(0.07, 0.08, 0), (0.1, 0.07, 0.015), IRON, M=Ma)
    out(emit, 'woodpile', tri_planks=planks, solid=solid)


# ------------------------------------------------------------------ the lighthouse
def lighthouse(emit):
    """White tower with red bands on a stone plinth. Lamp centre at y = 15.4; gallery floor at y = 13.6."""
    rk, solid, glow = MB(), MB(), MB()
    lathe(rk, [(3.7, -1.5), (3.5, 1.2), (3.2, 1.6), (0.2, 1.6)], 14, (0.66, 0.64, 0.6), cols=[(0.5, 0.48, 0.45), (0.66, 0.64, 0.6), (0.72, 0.7, 0.66), (0.7, 0.68, 0.64)])
    y0, y1, r0, r1 = 1.6, 13.3, 2.5, 1.55
    bands = 6
    for k in range(bands):
        ya, yb = y0 + (y1 - y0) * k / bands, y0 + (y1 - y0) * (k + 1) / bands
        ra, rb = r0 + (r1 - r0) * (k / bands) ** 0.8, r0 + (r1 - r0) * ((k + 1) / bands) ** 0.8
        col = RED if k % 2 == 1 else PAINT_WHITE
        lathe(solid, [(ra, ya), (rb, yb)], 16, col, cols=[shade(col, 0.93), col])
    # door and windows on the sea side (+Z)
    box(solid, v3(0, 2.75, 2.42), (0.55, 1.15, 0.12), hexc('#6b4a30'))
    box(solid, v3(0, 2.75, 2.5), (0.42, 1.0, 0.07), hexc('#4a3322'))
    box(solid, v3(0, 3.98, 2.42), (0.65, 0.09, 0.16), PAINT_WHITE)
    for k in range(3):
        box(rk, v3(0, 1.6 - 0.25 * k - 0.12, 2.9 + 0.42 * k), (0.8, 0.13, 0.24), (0.7, 0.68, 0.64))
    for (y, a) in ((6.2, 0.0), (9.4, 0.0), (7.8, math.pi), (11.4, math.pi / 2)):
        r = r0 + (r1 - r0) * ((y - y0) / (y1 - y0)) ** 0.8
        M = rot_y(a)
        box(solid, M @ v3(0, 0, r - 0.05) + v3(0, y, 0), (0.3, 0.45, 0.1), PAINT_WHITE, M=M)
        box(solid, M @ v3(0, 0, r + 0.0) + v3(0, y, 0), (0.2, 0.34, 0.07), hexc('#22303a'), M=M)
    # gallery
    lathe(solid, [(1.5, 13.1), (2.35, 13.45), (2.35, 13.6), (0.3, 13.6)], 16, PAINT_WHITE, cols=[shade(PAINT_WHITE, 0.8), shade(PAINT_WHITE, 0.9), PAINT_WHITE, shade(PAINT_WHITE, 0.92)])
    for k in range(16):
        a = k * math.tau / 16
        post(solid, math.cos(a) * 2.25, math.sin(a) * 2.25, 13.6, 14.6, 0.03, IRON, 4)
    for y in (14.6, 14.1):
        torus(solid, (0, y, 0), 2.25, 0.03, IRON, 16, 4)
    # lantern room
    lathe(solid, [(1.3, 13.6), (1.3, 14.3)], 12, PAINT_WHITE)
    for k in range(8):
        a = k * math.tau / 8
        post(solid, math.cos(a) * 1.25, math.sin(a) * 1.25, 14.3, 16.3, 0.04, IRON, 4)
    torus(solid, (0, 14.3, 0), 1.25, 0.05, IRON, 12, 4)
    torus(solid, (0, 16.3, 0), 1.25, 0.05, IRON, 12, 4)
    lathe(solid, [(1.5, 16.25), (1.45, 16.45), (0.25, 17.5), (0.12, 17.8)], 12, RED, cols=[shade(RED, 0.8), RED, shade(RED, 1.05), RED], cap=True)
    sphere(solid, v3(0, 17.95, 0), 0.18, IRON, 8)
    cylinder(solid, v3(0, 18.0, 0), v3(0, 18.9, 0), 0.02, 0.01, 4, IRON)
    lathe(glow, [(0.3, 14.5), (0.62, 14.9), (0.62, 15.8), (0.3, 16.15)], 10, hexc('#ffe9a8'), cols=[hexc('#ffc86b'), hexc('#fff3c4'), hexc('#fff3c4'), hexc('#ffc86b')], cap=True)
    lathe(solid, [(0.45, 14.3), (0.3, 14.5)], 8, IRON)
    emit('lighthouse', 'rock', 0, rk, **HARD); emit('lighthouse', 'solid', 0, solid, **HARD); emit('lighthouse', 'glow', 0, glow)


def build_beach(emit):
    cabana(emit)
    lifeguard(emit)
    stall(emit, 'stallFruit', 'fruit')
    stall(emit, 'stallFish', 'fish')
    stall(emit, 'stallDrinks', 'drinks')
    surf_shack(emit)
    board_rack(emit)
    canoe(emit)
    sailboat(emit)
    kayak(emit)
    raft(emit)
    swim_platform(emit)
    net_rack(emit)
    fish_rack(emit)
    crab_pot(emit)
    buoys(emit)
    anchor(emit)
    hammock(emit)
    tiki_torch(emit)
    tiki_totem(emit, 'tikiTotemA', 3)
    tiki_totem(emit, 'tikiTotemB', 8)
    tiki_parasol(emit)
    volley_net(emit)
    beach_toys(emit)
    clothesline(emit)
    welcome_arch(emit)
    notice_board(emit)
    sign_board(emit)
    log_bench(emit)
    woodpile(emit)
    lighthouse(emit)
