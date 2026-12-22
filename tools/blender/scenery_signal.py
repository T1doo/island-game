"""The brass signal lamp upstairs in the pavilion on the summit, and what belongs to it.

`signalLamp`: origin on the floor between the feet of the tripod, the light looks to +Z and 15 degrees down; the lens is at (0, 1.36, 0.2).
`signalStool`: a small stool with the oil can and the matches, seat at y = 0.46.
`signalMug`: an enamel mug on a folded note; origin on the seat of the stool.
"""
import math

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, v3
from scenery_beach import out
from scenery_camp import BRASS, BRASS_D
from scenery_finery import STEEL, pipe
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, WARM, WOOD_PALE, lathe, rope, sheet, sphere, torus

TILT = math.radians(15)
HEAD = 1.4
BLACK = hexc('#1d1c1b')
CREAM = hexc('#f0ead9')
NAVY = hexc('#27436b')


def knob(mb, p, axis, r, col=BRASS):
    """A milled brass knob at p, looking along `axis`."""
    ax = norm(np.array(axis, dtype=float))
    cylinder(mb, p, p + ax * r * 0.9, r * 0.45, r * 0.45, 10, BRASS_D)
    q = p + ax * r * 0.9
    cylinder(mb, q, q + ax * r * 0.7, r, r, 18, col)
    side = norm(np.cross(ax, v3(0.2, 0.9, 0.4)))
    other = np.cross(ax, side)
    for k in range(12):
        a = k * math.tau / 12
        d = side * math.cos(a) + other * math.sin(a)
        cylinder(mb, q + d * r + ax * r * 0.06, q + d * r + ax * r * 0.64, r * 0.1, r * 0.1, 4, BRASS_D)
    sphere(mb, q + ax * r * 0.72, r * 0.3, col, 8)


def signal_lamp(emit):
    solid, planks, glow = MB(), MB(), MB()
    # ---- tripod: every leg two rails that take a sliding foot between them
    crown = 1.06
    lathe(solid, [(0.03, crown - 0.07), (0.075, crown - 0.06), (0.082, crown - 0.03), (0.082, crown), (0.06, crown + 0.012), (0.034, crown + 0.02)], 24, BRASS)
    torus(solid, (0, crown - 0.03, 0), 0.083, 0.006, BRASS_D, 24, 6)
    for k in range(3):
        a = k * math.tau / 3 + math.pi
        d, s = v3(math.sin(a), 0, math.cos(a)), v3(math.cos(a), 0, -math.sin(a))
        top, foot = d * 0.085 + UP * (crown - 0.045), d * 0.46 + UP * 0.02
        ax = norm(foot - top)
        low = top + (foot - top) * 0.62
        for t in (-1, 1):
            beam(planks, top + s * t * 0.026, low + s * t * 0.026, 0.0095, 0.015, WARM)
        beam(planks, top + (foot - top) * 0.4, foot - ax * 0.05, 0.0125, 0.0125, shade(WARM, 0.86))
        cylinder(solid, foot - ax * 0.09, foot - ax * 0.03, 0.02, 0.018, 12, BRASS)
        cylinder(solid, foot - ax * 0.03, foot + ax * 0.018, 0.012, 0.003, 10, IRON)
        for f in (0.0, 0.6):                                               # hinge at the crown, clamp at the slide
            c = top + (foot - top) * f
            M = np.column_stack([s, ax, np.cross(s, ax)])
            box(solid, c, (0.043, 0.02, 0.021), BRASS, M=M, ch=0.004)
            cylinder(solid, c - s * 0.05, c + s * 0.05, 0.007, 0.007, 10, BRASS_D)
        c = top + (foot - top) * 0.6 + np.cross(s, ax) * -0.02
        knob(solid, c, np.cross(s, ax) * -1, 0.015)
        # the chain that keeps the legs from sliding apart
        m = top + (foot - top) * 0.72
        n = 13
        hub = UP * 0.3
        for i in range(n):
            f0, f1 = i / n, (i + 1) / n
            p, q = [m + (hub - m) * f - UP * 0.05 * 4 * f * (1 - f) for f in (f0, f1)]
            lk = norm(q - p)
            sd = norm(np.cross(lk, UP)) if i % 2 else norm(np.cross(np.cross(lk, UP), lk))
            torus(solid, (p + q) / 2, 0.0105, 0.0024, BRASS_D, 10, 5, M=np.column_stack([lk, np.cross(sd, lk), sd]))
    torus(solid, (0, 0.3, 0), 0.02, 0.004, BRASS, 16, 6)
    # ---- pillar and yoke
    lathe(solid, [(0.034, crown + 0.015), (0.03, crown + 0.03), (0.022, crown + 0.05), (0.022, crown + 0.085), (0.036, crown + 0.095), (0.036, crown + 0.115), (0.02, crown + 0.125)], 20, BRASS, cap=True)
    knob(solid, v3(0.02, crown + 0.068, 0), (1, 0, 0), 0.016)
    W = 0.205
    y0 = crown + 0.118
    arc = [v3(0, y0, 0), v3(0.1, y0 + 0.005, 0), v3(0.17, y0 + 0.045, 0), v3(W, y0 + 0.13, 0), v3(W, HEAD, 0)]
    for t in (-1, 1):
        pipe(solid, [p * v3(t, 1, 1) for p in arc], 0.0115, BRASS, 10, 5)
        cylinder(solid, v3(t * (W - 0.03), HEAD, 0), v3(t * (W + 0.014), HEAD, 0), 0.026, 0.026, 18, BRASS)
        knob(solid, v3(t * (W + 0.014), HEAD, 0), (t, 0, 0), 0.026)
    # ---- the head: a drum lying along +Z, tilted down; h(...) places things in its own space
    R = rot_x(TILT)
    c0 = v3(0, HEAD, 0)
    Z = R @ rot_x(math.pi / 2)                                              # +Y of a lathe becomes the way the light goes

    def h(x, y, z):
        return c0 + R @ v3(x, y, z)
    lathe(solid, [(0.0, -0.175), (0.05, -0.172), (0.1, -0.155), (0.14, -0.125), (0.157, -0.09), (0.16, -0.085), (0.16, 0.1), (0.17, 0.104), (0.176, 0.112), (0.176, 0.15), (0.17, 0.158),
                  (0.152, 0.158), (0.146, 0.15), (0.144, 0.128)], 40, BRASS, at=tuple(c0), M=Z,
          cols=[BRASS] * 5 + [BRASS_D, BRASS, BRASS_D, BRASS, BRASS, BRASS, BRASS, BRASS_D, BRASS_D])
    for z in (-0.085, 0.0, 0.098):
        torus(solid, h(0, 0, z), 0.161, 0.005, shade(BRASS, 1.08), 40, 6, M=Z)
    for k in range(12):                                                     # rivets round the front ring
        a = (k + 0.5) * math.tau / 12
        sphere(solid, h(0.177 * math.cos(a), 0.177 * math.sin(a), 0.131), 0.006, BRASS_D, 6)
    # lens in rings, a step lower at each: warm glass that glows when it is dark
    steps = [(0.144, 0.128), (0.118, 0.137), (0.1175, 0.129), (0.09, 0.141), (0.0895, 0.132), (0.06, 0.146), (0.0595, 0.137), (0.03, 0.15), (0.0, 0.153)]
    GL = hexc('#ffd9a0')
    lathe(glow, steps, 40, GL, at=tuple(c0), M=Z, cols=[mix(hexc('#d9924a'), hexc('#fff1cf'), i / (len(steps) - 1)) for i in range(len(steps))])
    # shutter: slats across the front, half open, in a frame with its lever and rod
    for k in range(7):
        y = (k - 3) * 0.041
        w = math.sqrt(max(0.0, 0.14 ** 2 - y * y))
        box(solid, h(0, y, 0.176), (w, 0.0145, 0.0022), BLACK, M=R @ rot_x(-1.12), ch=0)
        cylinder(solid, h(-w - 0.012, y, 0.176), h(w + 0.012, y, 0.176), 0.0036, 0.0036, 8, STEEL)
        cylinder(solid, h(0.0, y, 0.176), h(0.0, y + 0.008, 0.196), 0.0028, 0.0028, 6, STEEL)
    cylinder(solid, h(0, -0.13, 0.199), h(0, 0.13, 0.199), 0.0042, 0.0042, 8, BRASS_D)
    torus(solid, h(0, 0, 0.176), 0.156, 0.0095, BRASS, 40, 8, M=Z)
    lathe(solid, [(0.176, 0.15), (0.166, 0.168), (0.16, 0.176)], 40, BRASS, at=tuple(c0), M=Z)
    pipe(solid, [h(0, 0.13, 0.199), h(0.07, 0.172, 0.199), h(0.155, 0.13, 0.19), h(0.2, 0.07, 0.15), h(0.214, 0.03, 0.03), h(0.216, 0.02, -0.09)], 0.0052, BRASS_D, 8, 6)
    lathe(planks, [(0.0, 0.0), (0.012, 0.004), (0.017, 0.03), (0.014, 0.065), (0.018, 0.09), (0.0, 0.1)], 14, DARK, at=tuple(h(0.216, 0.02, -0.085)), M=R @ rot_x(-math.pi / 2))
    # chimney: two hoods one over the other, with the slits between them
    lathe(solid, [(0.075, 0.13), (0.07, 0.166), (0.066, 0.17), (0.066, 0.2)], 28, BRASS, at=tuple(c0), M=R)
    for k in range(10):
        a = k * math.tau / 10
        box(solid, h(0.0665 * math.cos(a), 0.186, 0.0665 * math.sin(a)), (0.0016, 0.009, 0.0105), BLACK, M=R @ rot_y(-a), ch=0)
    lathe(solid, [(0.066, 0.198), (0.094, 0.2), (0.096, 0.206), (0.075, 0.226), (0.046, 0.24), (0.044, 0.262), (0.062, 0.264), (0.063, 0.27), (0.04, 0.287), (0.0, 0.293)], 28, BRASS, at=tuple(c0), M=R,
          cols=[BRASS_D, BRASS_D, BRASS, BRASS, BRASS_D, BRASS_D, BRASS, BRASS, BRASS, BRASS])
    for t in (-1, 1):                                                       # carrying handle
        cylinder(solid, h(t * 0.105, 0.115, -0.03), h(t * 0.112, 0.15, -0.03), 0.009, 0.007, 10, BRASS_D)
    pipe(solid, [h(-0.112, 0.15, -0.03), h(-0.12, 0.25, -0.045), h(-0.07, 0.33, -0.06), h(0.07, 0.33, -0.06), h(0.12, 0.25, -0.045), h(0.112, 0.15, -0.03)], 0.005, BRASS_D, 8, 6)
    cylinder(planks, h(-0.05, 0.331, -0.06), h(0.05, 0.331, -0.06), 0.0125, 0.0125, 14, DARK)
    # door for the burner on the left with hinge, latch and a red peep glass; the sight on top of the drum
    for i in range(6):
        for j, col in ((0, BRASS_D), (1, shade(BRASS, 1.05))):
            a = math.pi + (i - 2.5) * 0.17
            rr = 0.1605 + 0.003 * j
            box(solid, h(rr * math.cos(a), rr * math.sin(a), 0.0), (0.002, 0.0145 - 0.0 * j, 0.062 - 0.007 * j), col, M=R @ rot_z(a), ch=0)
    for t in (-1, 1):
        cylinder(solid, h(-0.158, 0.075 * t, -0.03) + 0 * UP, h(-0.158, 0.075 * t, 0.03), 0.006, 0.006, 10, BRASS_D)
    torus(solid, h(-0.167, 0.0, 0.0), 0.017, 0.0045, BRASS, 18, 6, M=R @ rot_z(math.pi / 2))
    sphere(glow, h(-0.164, 0, 0), 0.0155, hexc('#c8321c'), 12, squash=(0.5, 1, 1))
    for z in (-0.06, 0.085):
        cylinder(solid, h(0.085, 0.13, z), h(0.092, 0.17, z), 0.0035, 0.003, 8, BRASS_D)
        torus(solid, h(0.0935, 0.18, z), 0.0095, 0.0022, BRASS, 14, 5, M=Z)
    # oil tank under the drum with its filler, and a maker's plate behind
    lathe(solid, [(0.0, -0.215), (0.05, -0.214), (0.055, -0.208), (0.055, -0.165), (0.045, -0.15)], 24, BRASS_D, at=tuple(c0), M=R)
    knob(solid, h(0, -0.19, -0.054), R @ v3(0, 0, -1), 0.013)
    lathe(solid, [(0.045, 0.0), (0.045, 0.004), (0.041, 0.006), (0.0, 0.0065)], 24, shade(BRASS, 1.1), at=tuple(h(0, 0, -0.176)), M=R @ rot_x(-math.pi / 2), cols=[BRASS_D, BRASS, NAVY, NAVY])
    for k in range(8):                                                      # a compass star on it
        a, L = k * math.tau / 8, 0.034 if k % 2 == 0 else 0.018
        p = h(0, 0, -0.1835)
        cylinder(solid, p, p + R @ v3(math.cos(a) * L, math.sin(a) * L, 0), 0.0036, 0.0006, 4, BRASS)
    out(emit, 'signalLamp', tri_planks=planks, solid=solid, glow=glow)


def signal_stool(emit):
    solid, planks = MB(), MB()
    H = 0.46
    n = 5
    for i in range(n):                                                      # seat of narrow boards, a gap between each
        z = (i - (n - 1) / 2) * 0.062
        box(planks, v3(0, H - 0.011, z), (0.19, 0.011, 0.0285), shade(WARM, 0.92 + 0.05 * (i % 3)), ch=0.004)
    for t in (-1, 1):
        box(planks, v3(t * 0.13, H - 0.036, 0), (0.016, 0.014, 0.14), DARK, ch=0.004)
        for i in range(n):
            z = (i - (n - 1) / 2) * 0.062
            for q in (-0.012, 0.012):
                sphere(solid, (t * 0.13, H + 0.0005, z + q), 0.0042, BRASS_D, 6, squash=(1, 0.35, 1))
        for s in (-1, 1):
            lathe(planks, [(0.012, 0.0), (0.016, 0.02), (0.013, 0.05), (0.018, 0.2), (0.0145, 0.24), (0.0185, 0.28), (0.016, H - 0.03)], 12, WARM,
                  at=(t * 0.165, 0, s * 0.125), M=rot_z(t * 0.085) @ rot_x(-s * 0.06))
        cylinder(planks, v3(t * 0.15, 0.15, -0.115), v3(t * 0.15, 0.15, 0.115), 0.0095, 0.0095, 10, DARK)
    cylinder(planks, v3(-0.15, 0.15, 0), v3(0.15, 0.15, 0), 0.0095, 0.0095, 10, DARK)
    # under it, on the floor: a brass oil can with a long spout, and a folded cloth
    C = (0.0, 0.0, 0.03)
    lathe(solid, [(0.0, 0.002), (0.056, 0.0), (0.06, 0.005), (0.06, 0.05), (0.054, 0.066), (0.024, 0.1), (0.018, 0.106), (0.018, 0.116), (0.0, 0.119)], 28, BRASS, at=(0, 0.165, 0), cols=[BRASS_D, BRASS_D, BRASS, BRASS, BRASS, BRASS, BRASS_D, BRASS, BRASS])
    box(planks, v3(0, 0.157, 0), (0.14, 0.006, 0.09), DARK, ch=0.003)
    pipe(solid, [v3(0.045, 0.215, 0), v3(0.085, 0.235, 0), v3(0.115, 0.29, 0), v3(0.15, 0.318, 0)], 0.0042, BRASS, 8, 6)
    pipe(solid, [v3(-0.05, 0.225, 0), v3(-0.098, 0.262, 0), v3(-0.1, 0.205, 0), v3(-0.06, 0.182, 0)], 0.004, BRASS_D, 8, 6)
    # a box of matches on the seat's edge
    M = rot_y(0.5)
    b = v3(0.13, H + 0.0085, 0.085)
    box(solid, b, (0.026, 0.0085, 0.0175), hexc('#a8301f'), M=M, ch=0.001)
    box(solid, b + UP * 0.0087, (0.021, 0.0004, 0.0125), CREAM, M=M, ch=0)
    box(solid, b + M @ v3(0, 0, 0.0177), (0.025, 0.006, 0.0004), hexc('#3b2a22'), M=M, ch=0)
    out(emit, 'signalStool', tri_planks=planks, solid=solid)


def signal_mug(emit):
    solid = MB()
    # the note: a sheet folded once, lying half open, with lines of writing; a corner is under the mug
    Mn = rot_y(-0.35)
    at = v3(-0.075, 0, 0.055)

    def paper(u, v):
        x, z = (u - 0.5) * 0.105, (v - 0.5) * 0.15
        lift = 0.012 * max(0.0, v - 0.5) ** 1.4 * 2.2 + 0.0025 * abs(math.sin(v * math.pi * 2)) + 0.004 * max(0.0, 0.3 - u) * (v > 0.4)
        return at + Mn @ v3(x, 0.0015 + lift, z)
    sheet(solid, paper, 6, 14, lambda u, v: shade(CREAM, 0.9 if abs(v - 0.5) < 0.04 else 1.0))
    INK = hexc('#2f3f5c')
    for k, w in enumerate((0.32, 0.72, 0.66, 0.7, 0.4)):
        v0 = 0.2 + k * 0.135
        for i in range(int(w * 14)):
            u0 = 0.14 + i / 14
            p, q = paper(u0, v0) + UP * 0.0009, paper(u0 + 0.042, v0 + 0.012 * (-1) ** i) + UP * 0.0009
            cylinder(solid, p, q, 0.0011, 0.0008, 4, INK)
    # the mug: white enamel, navy rim and handle, chipped in two places
    C = v3(-0.005, 0.0032, -0.045)
    prof = [(0.0, 0.0), (0.034, 0.0), (0.039, 0.003), (0.0405, 0.012), (0.041, 0.074), (0.043, 0.079), (0.0445, 0.082), (0.043, 0.0845), (0.0405, 0.082), (0.0385, 0.076), (0.038, 0.012), (0.034, 0.006), (0.0, 0.006)]
    W = hexc('#f4f2ea')
    lathe(solid, prof, 32, W, at=tuple(C), cols=[NAVY, NAVY, NAVY, W, W, W, NAVY, NAVY, NAVY, W, W, shade(W, 0.8), shade(W, 0.75)])
    lathe(solid, [(0.0382, 0.052), (0.0, 0.0521)], 28, hexc('#5c3316'), at=tuple(C))              # tea in it
    pipe(solid, [C + v3(0.04, 0.066, 0), C + v3(0.066, 0.068, 0), C + v3(0.072, 0.042, 0), C + v3(0.06, 0.02, 0), C + v3(0.039, 0.018, 0)], 0.0042, NAVY, 10, 6)
    for a, y in ((2.2, 0.03), (0.9, 0.012)):
        sphere(solid, C + v3(0.0405 * math.cos(a), y, 0.0405 * math.sin(a)), 0.0042, BLACK, 7, squash=(0.6, 1, 0.6))
    # a little lighthouse painted on its side
    a0 = math.pi / 2

    def on(u, y, r=0.0414):
        a = a0 + u / r
        return C + v3(r * math.cos(a), y, r * math.sin(a))
    for i in range(6):
        y0, y1 = 0.02 + i * 0.006, 0.026 + i * 0.006
        w = 0.0075 - i * 0.0007
        col = NAVY if i % 2 == 0 else hexc('#b9352a')
        ids = [solid.add(on(x, y), norm(on(x, y) - (C + UP * y)), col) for x, y in ((w, y0), (-w, y0), (-w + 0.0007, y1), (w - 0.0007, y1))]
        solid.quad(*ids)
    for t in (-1, 1):
        cylinder(solid, on(t * 0.005, 0.0605), on(t * 0.02, 0.066), 0.0009, 0.0005, 4, hexc('#d9a640'))
        cylinder(solid, on(t * 0.005, 0.0585), on(t * 0.021, 0.0575), 0.0009, 0.0005, 4, hexc('#d9a640'))
    sphere(solid, on(0, 0.0595), 0.0032, hexc('#d9a640'), 8)
    out(emit, 'signalMug', solid=solid)


def build_signal(emit):
    signal_lamp(emit)
    signal_stool(emit)
    signal_mug(emit)
