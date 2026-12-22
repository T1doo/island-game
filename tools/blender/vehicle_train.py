"""The little steam train: a narrow-gauge engine with its tender and two open carriages.

Every node stands on the top of the rails (y = 0), +Z the way the engine looks, +X its left, the middle of the vehicle at z = 0.
train_loco, train_tender, train_coach, train_obs     the bodies          train_*_far    light models for the distance
train_drive   a pair of driving wheels (radius 0.36) round the origin    train_axle     a small pair (radius 0.24)
train_couple, train_rod, train_cross   the rods of ONE side: hinge in the origin, see SPEC below
train_door, train_regulator, train_reverser, train_needle, train_bell, train_fire, train_coal, train_cord, train_brake   moving parts, at their pivots
"""
import math

import numpy as np
from mathutils import Vector
from vkit import (PIVOT, SHARP, bolts, box, box_between, cyl, define, emit, fillet, lathe, loft, plate, rx, ry, rz, sphere, torus, tube, xf)

SPEC = dict(
    wheel=0.36, axle=0.24, crank=0.13, rod=1.16,
    drivers=[0.62, -0.46], pony=[1.6], tenderAxles=[0.52, -0.52], coachAxles=[1.95, 1.35, -1.35, -1.95],
    loco=2.25, tender=1.02, coach=2.72, gap=0.3,
    cab=dict(floor=0.78, z0=-0.62, z1=-2.12, half=0.86), coach_floor=0.72,
    cylinder=[0.645, 0.5, 1.5],
)
F = SPEC['cab']['floor']
CF = SPEC['coach_floor']
BY, BR = 1.45, 0.47          # the boiler: height of its middle, radius


def palette():
    define('train_paint', '#a8281f', metal=0.05, rough=0.3)
    define('train_lining', '#e9b949', metal=0.1, rough=0.4)
    define('train_black', '#1c1d20', metal=0.2, rough=0.5)
    define('train_frame', '#7c1f19', metal=0.05, rough=0.45)
    define('train_dark', '#0c0c0d', metal=0.1, rough=0.85)
    define('train_brass', '#d9a441', metal=1.0, rough=0.2)
    define('train_copper', '#b5653a', metal=1.0, rough=0.28)
    define('train_steel', '#96928b', metal=0.25, rough=0.45)
    define('train_teak', '#a9713f', metal=0.0, rough=0.5)
    define('train_oak', '#c99a62', metal=0.0, rough=0.55)
    define('train_cream', '#f4e8cf', metal=0.0, rough=0.4)
    define('train_teal', '#2b7c90', metal=0.05, rough=0.35)
    define('train_roof', '#5b6468', metal=0.05, rough=0.6)
    define('train_canvas', '#efe3c6', metal=0.0, rough=0.8)
    define('train_dial', '#f7f3e6', metal=0.0, rough=0.5)
    define('train_red', '#c2352b', metal=0.0, rough=0.45)
    define('train_lamp', '#fff0c4', emit=2.0)
    define('train_tail', '#ff3522', emit=1.6)
    define('train_ember', '#ff8a2a', emit=2.6)
    define('train_soot', '#17171a', metal=0.0, rough=0.7)


def ring(z, r, n=28, cy=BY, x=0.0):
    return [(x + r * math.cos(math.tau * j / n), cy + r * math.sin(math.tau * j / n), z) for j in range(n)]


# ------------------------------------------------------------------ wheels and rods
def wheelset(node, r, spokes, crank, tone):
    for s in (-1, 1):
        x = s * 0.395
        emit(node, 'train_steel', xf(lathe([(r - 0.05, -0.045), (r + 0.022, -0.045), (r + 0.026, -0.03), (r + 0.004, -0.02), (r - 0.004, 0.045), (r - 0.05, 0.045)], 36, 'Z'), M=ry(s * math.pi / 2), t=(x, 0, 0)))
        emit(node, tone, xf(lathe([(r - 0.075, -0.03), (r - 0.048, -0.034), (r - 0.048, 0.034), (r - 0.075, 0.03), (r - 0.075, -0.03)], 36, 'Z'), M=ry(s * math.pi / 2), t=(x, 0, 0)))
        emit(node, tone, cyl(0.062, 0.056, (x - s * 0.04, 0, 0), (x + s * 0.055, 0, 0), 16))
        for k in range(spokes):
            a = math.tau * (k + 0.5) / spokes
            c, n = math.cos(a), math.sin(a)
            emit(node, tone, cyl(0.02, 0.014, (x, c * 0.05, n * 0.05), (x, c * (r - 0.06), n * (r - 0.06)), 7))
        if crank:                          # a balance weight, and the pin (the right side is a quarter turn ahead)
            a = math.pi / 2 if s > 0 else 0.0
            for q in np.linspace(-0.5, 0.5, 7)[:-1] + 1 / 12:
                b = a + math.pi + q * 1.5
                emit(node, tone, box((0.05, 0.11, 0.085), (x, math.sin(b) * (r - 0.115), math.cos(b) * (r - 0.115)), 0.008, M=rx(math.pi / 2 - b)))
            p = (math.sin(a) * crank, math.cos(a) * crank)
            emit(node, tone, box((0.055, 0.12, 0.13), (x + s * 0.03, p[0] * 0.8, p[1] * 0.8), 0.02, M=rx(-a)))
            emit(node, 'train_steel', cyl(0.03, 0.03, (x + s * 0.05, p[0], p[1]), (s * 0.675, p[0], p[1]), 14))
    emit(node, 'train_steel', cyl(0.038, 0.038, (-0.4, 0, 0), (0.4, 0, 0), 12))


def rods():
    Lc = SPEC['drivers'][0] - SPEC['drivers'][1]
    # coupling rod: from the pin of the rear wheel (origin) forward to the front one
    emit('train_couple', 'train_steel', box_between((-0.017, -0.032, 0.03), (0.017, 0.032, Lc - 0.03), 0.008))
    emit('train_couple', 'train_red', box_between((0.012, -0.012, 0.12), (0.0185, 0.012, Lc - 0.12), 0.002))
    for z in (0, Lc):
        emit('train_couple', 'train_steel', cyl(0.056, 0.056, (-0.026, 0, z), (0.026, 0, z), 18)); emit('train_couple', 'train_brass', cyl(0.03, 0.026, (0.02, 0, z), (0.036, 0, z), 12))
        emit('train_couple', 'train_brass', cyl(0.014, 0.012, (0, 0.05, z), (0, 0.082, z), 8))
    # connecting rod: from the pin (origin) forward to the crosshead
    L = SPEC['rod']
    emit('train_rod', 'train_steel', loft([[(-0.015, -h, z), (0.015, -h, z), (0.015, h, z), (-0.015, h, z)] for z, h in ((0.04, 0.042), (0.3, 0.036), (L - 0.04, 0.026))]))
    emit('train_rod', 'train_steel', cyl(0.062, 0.062, (-0.026, 0, 0), (0.026, 0, 0), 18)); emit('train_rod', 'train_steel', cyl(0.042, 0.042, (-0.024, 0, L), (0.024, 0, L), 14))
    for z, r in ((0, 0.033), (L, 0.022)):
        emit('train_rod', 'train_brass', cyl(r, r * 0.9, (0.02, 0, z), (0.036, 0, z), 12))
    # crosshead with the piston rod, sliding along z
    emit('train_cross', 'train_steel', box((0.075, 0.13, 0.17), (0, 0, 0), 0.012)); emit('train_cross', 'train_brass', box((0.082, 0.022, 0.19), (0, 0.07, 0), 0.004)); emit('train_cross', 'train_brass', box((0.082, 0.022, 0.19), (0, -0.07, 0), 0.004))
    emit('train_cross', 'train_steel', cyl(0.021, 0.021, (0, 0, 0.05), (0, 0, 0.74), 12))


# ------------------------------------------------------------------ the engine
def buffers(node, a, b):
    for z, d in ((a, -1), (b, 1)):
        for s in (-1, 1):
            c = s * 0.42
            emit(node, 'train_black', cyl(0.09, 0.09, (c, 0.6, z), (c, 0.6, z + d * 0.015), 16)); emit(node, 'train_black', cyl(0.058, 0.045, (c, 0.6, z + d * 0.01), (c, 0.6, z + d * 0.09), 16))
            emit(node, 'train_steel', cyl(0.03, 0.03, (c, 0.6, z + d * 0.08), (c, 0.6, z + d * 0.12), 12)); emit(node, 'train_steel', xf(lathe([(0.095, 0.0), (0.098, 0.008), (0.07, 0.022), (0.001, 0.028)], 20, 'Z', cap0=True), M=ry(0 if d > 0 else math.pi), t=(c, 0.6, z + d * 0.12)))
            bolts(node, 'train_black', [(c + 0.07 * i, 0.6 + 0.07 * j, z + d * 0.013) for i in (-1, 1) for j in (-1, 1)], (0, 0, d), 0.009, 0.01)
        emit(node, 'train_steel', tube(fillet([(0, 0.6, z), (0, 0.6, z + d * 0.1), (0, 0.67, z + d * 0.13), (0, 0.66, z + d * 0.07)], 0.03, 3), 0.014, 7)); emit(node, 'train_black', box((0.1, 0.1, 0.012), (0, 0.6, z + d * 0.006), 0.004))


def frame(node, a, b, half=0.8, top=0.74):
    for s in (-1, 1):
        emit(node, 'train_frame', box_between((s * 0.3 - 0.018, 0.34, a + 0.06), (s * 0.3 + 0.018, top, b - 0.06), 0.006))
    top = min(0.74, top + 0.1)
    for z, d in ((a, -1), (b, 1)):
        emit(node, 'train_red', box_between((-half, 0.46, z - 0.035 - d * 0.035), (half, top, z + 0.035 - d * 0.035), 0.01))
        for y in (top - 0.04, 0.5):
            emit(node, 'train_lining', box((half * 2 - 0.09, 0.012, 0.004), (0, y, z + d * 0.001)))
        for s in (-1, 1):
            emit(node, 'train_lining', box((0.012, top - 0.54, 0.004), (s * (half - 0.05), (top + 0.46) / 2, z + d * 0.001)))
    buffers(node, a, b)


def locomotive():
    N = 'train_loco'
    SHARP[N] = 40
    L = SPEC['loco']
    frame(N, -L, L)
    x, cy, cz = SPEC['cylinder']
    # ---- boiler, smokebox, its door
    emit(N, 'train_paint', loft([ring(z, BR, 36) for z in (-0.66, 1.3)], False, False), center=(0, BY, 0.3))
    for z in (-0.6, -0.08, 0.44, 0.96, 1.29):
        emit(N, 'train_brass', loft([ring(z - 0.02, BR + 0.006, 36), ring(z - 0.016, BR + 0.009, 36), ring(z + 0.016, BR + 0.009, 36), ring(z + 0.02, BR + 0.006, 36)], False, False), center=(0, BY, z))
    R2 = BR + 0.028
    emit(N, 'train_black', lathe([(BR, 1.3), (R2, 1.302), (R2, 1.96), (R2 + 0.008, 1.965), (R2 + 0.008, 2.0), (R2 - 0.02, 2.012), (R2 - 0.075, 2.014)], 36, 'Z', at=(0, BY, 0)), center=(0, BY, 1.6))
    emit(N, 'train_black', lathe([(R2 - 0.07, 2.012), (R2 - 0.085, 2.03), (0.3, 2.075), (0.15, 2.1), (0.001, 2.108)], 36, 'Z', at=(0, BY, 0)), center=(0, BY, 1.6))
    bolts(N, 'train_black', [(math.cos(a) * (R2 - 0.035), BY + math.sin(a) * (R2 - 0.035), 2.012) for a in np.linspace(0, math.tau, 25)[:-1]], (0, 0, 1), 0.009, 0.008)
    bolts(N, 'train_black', [(math.cos(a) * R2, BY + math.sin(a) * R2, 1.33) for a in np.linspace(-0.5, math.pi + 0.5, 23)], lambda p: (p[0], p[1] - BY, 0), 0.009, 0.007)
    emit(N, 'train_steel', cyl(0.035, 0.03, (0, BY, 2.1), (0, BY, 2.15), 14))
    emit(N, 'train_brass', torus(0.408, 0.011, 40, 6, 'Z', (0, BY, 2.035)))
    for k in range(10):                             # clamps round the door
        a = math.tau * (k + 0.5) / 10
        emit(N, 'train_steel', box((0.075, 0.032, 0.022), (math.cos(a) * 0.412, BY + math.sin(a) * 0.412, 2.045), 0.006, M=rz(a))); emit(N, 'train_steel', cyl(0.012, 0.01, (math.cos(a) * 0.425, BY + math.sin(a) * 0.425, 2.05), (math.cos(a) * 0.425, BY + math.sin(a) * 0.425, 2.072), 7))
    emit(N, 'train_brass', tube(fillet([(-0.3, BY + 0.33, 2.04), (-0.3, BY + 0.33, 2.1), (0.3, BY + 0.33, 2.1), (0.3, BY + 0.33, 2.04)], 0.03, 3), 0.011, 7))
    for a in (0.9, 2.6):
        emit(N, 'train_steel', cyl(0.011, 0.009, (0, BY, 2.14), (math.cos(a) * 0.17, BY + math.sin(a) * 0.17, 2.16), 8))
    for s in (0.2, -0.2):
        emit(N, 'train_steel', tube(fillet([(-R2 + 0.03, BY + s, 2.02), (-0.24, BY + s, 2.075), (0.08, BY + s * 0.8, 2.1)], 0.05, 3), 0.014, 6))
    for s in (-1, 1):                               # saddle under the smokebox
        emit(N, 'train_black', plate([(1.38, 0.72), (1.38, 1.12), (1.92, 1.12), (1.92, 0.72)], s * 0.05, s * 0.34, 0.02))
    # ---- chimney, domes, whistle, safety valves
    emit(N, 'train_black', lathe([(0.21, 1.9), (0.17, 1.94), (0.13, 2.0), (0.118, 2.12), (0.135, 2.5), (0.15, 2.62)], 28, at=(0, 0, 1.64)), center=(0, 2.3, 1.64))
    emit(N, 'train_brass', lathe([(0.15, 2.6), (0.178, 2.625), (0.185, 2.66), (0.172, 2.7), (0.15, 2.72), (0.125, 2.71), (0.115, 2.6)], 28, at=(0, 0, 1.64)))
    emit(N, 'train_dark', lathe([(0.12, 2.7), (0.1, 2.3), (0.001, 2.25)], 20, at=(0, 0, 1.64)), flip=False)
    emit(N, 'train_brass', lathe([(0.25, 1.86), (0.2, 1.91), (0.175, 1.98), (0.172, 2.16), (0.16, 2.25), (0.12, 2.31), (0.05, 2.34), (0.001, 2.345)], 30, at=(0, 0, 0.42)), center=(0, 2, 0.42))
    emit(N, 'train_paint', lathe([(0.2, 1.86), (0.155, 1.91), (0.14, 1.96), (0.138, 2.06), (0.12, 2.12), (0.06, 2.155), (0.001, 2.16)], 26, at=(0, 0, 1.08)), center=(0, 2, 1.08))
    emit(N, 'train_brass', lathe([(0.03, 2.15), (0.036, 2.165), (0.001, 2.19)], 12, at=(0, 0, 1.08)))
    for s in (-1, 1):
        emit(N, 'train_copper', tube(fillet([(s * 0.1, 1.98, 1.08), (s * 0.3, 1.9, 1.04), (s * 0.515, 1.6, 0.95), (s * 0.52, 1.0, 0.9), (s * 0.42, 0.55, 0.92)], 0.12, 4), 0.012, 7))
    emit(N, 'train_brass', cyl(0.09, 0.085, (0, 1.88, -0.36), (0, 1.97, -0.36), 18))
    for s in (-1, 1):
        emit(N, 'train_brass', lathe([(0.026, 1.95), (0.026, 2.05), (0.034, 2.06), (0.034, 2.1), (0.018, 2.12), (0.018, 2.16), (0.001, 2.165)], 12, at=(s * 0.042, 0, -0.36)))
    emit(N, 'train_brass', lathe([(0.016, 1.9), (0.016, 2.02), (0.036, 2.03), (0.036, 2.05), (0.012, 2.055), (0.012, 2.075), (0.034, 2.08), (0.034, 2.2), (0.028, 2.215), (0.008, 2.22), (0.008, 2.24), (0.001, 2.245)], 14, at=(0.2, 0, -0.5)))
    # ---- the bell's frame
    for s in (-1, 1):
        emit(N, 'train_brass', tube(fillet([(s * 0.13, 1.88, 0.0), (s * 0.13, 2.12, 0.0), (s * 0.1, 2.16, 0)], 0.03, 3), 0.013, 7))
    # ---- running boards with their edges, steps, handrails
    for s in (-1, 1):
        emit(N, 'train_black', box_between((min(s * 0.36, s * 0.84), 0.9, -0.64), (max(s * 0.36, s * 0.84), 0.92, 2.14), 0.004)); emit(N, 'train_paint', box_between((s * 0.84 - 0.012, 0.82, -0.64), (s * 0.84 + 0.012, 0.925, 2.14), 0.004))
        emit(N, 'train_lining', box_between((s * 0.853 - 0.002, 0.838, -0.6), (s * 0.853 + 0.002, 0.846, 2.1))); emit(N, 'train_lining', box_between((s * 0.853 - 0.002, 0.9, -0.6), (s * 0.853 + 0.002, 0.908, 2.1)))
        emit(N, 'train_brass', tube([(s * 0.56, 1.72, -0.6), (s * 0.56, 1.72, 1.9), (s * 0.45, 1.72, 2.0)], 0.013, 7))
        for z in (-0.3, 0.35, 1.0, 1.65):
            emit(N, 'train_brass', cyl(0.008, 0.008, (s * 0.42, 1.68, z), (s * 0.56, 1.72, z), 6)); emit(N, 'train_brass', sphere(0.02, (s * 0.56, 1.72, z), 8))
        for z, y in ((2.02, 0.32), ):
            emit(N, 'train_black', box((0.24, 0.02, 0.18), (s * 0.68, y, z), 0.006)); emit(N, 'train_black', box((0.02, 0.36, 0.05), (s * 0.68, y + 0.18, z), 0.004))
        # cylinder with its covers and valve chest; slide bars
        c = s * x
        emit(N, 'train_paint', cyl(0.165, 0.165, (c, cy, cz - 0.24), (c, cy, cz + 0.24), 26)); emit(N, 'train_paint', box((0.24, 0.2, 0.44), (c - s * 0.01, cy + 0.2, cz), 0.02))
        for d in (-1, 1):
            emit(N, 'train_steel', cyl(0.178, 0.172, (c, cy, cz + d * 0.235), (c, cy, cz + d * 0.268), 26)); emit(N, 'train_brass', cyl(0.05, 0.04, (c, cy, cz + d * 0.26), (c, cy, cz + d * 0.3), 14))
            emit(N, 'train_brass', loft([ring(cz + d * 0.12 - 0.01, 0.169, 26, cy, c), ring(cz + d * 0.12 + 0.01, 0.169, 26, cy, c)], False, False), center=(c, cy, cz))
            bolts(N, 'train_steel', [(c + math.cos(a) * 0.14, cy + math.sin(a) * 0.14, cz + d * 0.262) for a in np.linspace(0, math.tau, 9)[:-1]], (0, 0, d), 0.01, 0.01)
            emit(N, 'train_steel', box_between((c - 0.022, cy + d * 0.1 - 0.012, 0.44), (c + 0.022, cy + d * 0.1 + 0.012, cz - 0.24), 0.004))
        emit(N, 'train_black', box((0.05, 0.36, 0.03), (c, cy + 0.12, 0.44), 0.006)); emit(N, 'train_black', box((0.4, 0.05, 0.03), (s * 0.48, cy + 0.27, 0.44), 0.006))
        emit(N, 'train_copper', tube(fillet([(s * 0.44, 1.35, 1.52), (s * 0.66, 1.15, 1.5), (s * 0.64, 0.75, 1.5)], 0.1, 4), 0.05, 10))
        for z in SPEC['drivers']:                  # splashers over the driving wheels
            pts = [(z + math.cos(a) * 0.43, 0.36 + math.sin(a) * 0.43) for a in np.linspace(math.radians(88 - 40), math.radians(92 + 40), 9)]
            pts = [p for p in pts if p[1] > 0]
            emit(N, 'train_paint', plate([(p[0], max(p[1] + 0.2, 0.92)) for p in pts] + [(pts[-1][0], 0.9), (pts[0][0], 0.9)], min(s * 0.36, s * 0.56), max(s * 0.36, s * 0.56), 0.008))
        for z in SPEC['drivers'] + SPEC['pony']:
            emit(N, 'train_black', box((0.05, 0.13, 0.16), (s * 0.3, 0.36 if z != SPEC['pony'][0] else 0.26, z), 0.01))
    # ---- lamp on the smokebox and two on the beam
    headlamp(N, (0, 2.06, 1.94), 1.25)
    for s in (-1, 1):
        headlamp(N, (s * 0.66, 0.86, L - 0.06), 0.7)
    # cow-catcher bars: a low rail guard
    for s in (-1, 1):
        for k in range(4):
            emit(N, 'train_red', cyl(0.014, 0.014, (s * (0.06 + 0.17 * k), 0.46, L - 0.02), (s * (0.04 + 0.13 * k), 0.1, L + 0.22 - 0.05 * k), 7))
        emit(N, 'train_red', cyl(0.018, 0.018, (0, 0.1, L + 0.235), (s * 0.45, 0.1, L + 0.06), 7))
    cab(N)
    # name plate on the splasher side: brass with raised rim
    for s in (-1, 1):
        emit(N, 'train_red', box((0.008, 0.15, 0.62), (s * 0.882, 1.3, -0.98), 0.003))
        for q in (-1, 1):
            emit(N, 'train_brass', box((0.01, 0.012, 0.6), (s * 0.888, 1.3 + q * 0.07, -0.98))); emit(N, 'train_brass', box((0.01, 0.15, 0.012), (s * 0.888, 1.3, -0.98 + q * 0.3)))


def headlamp(N, c, k=1.0):
    x, y, z = c
    emit(N, 'train_black', box((0.15 * k, 0.17 * k, 0.12 * k), (x, y, z), 0.015 * k)); emit(N, 'train_brass', lathe([(0.07 * k, 0.055 * k), (0.072 * k, 0.085 * k), (0.06 * k, 0.09 * k), (0.055 * k, 0.07 * k)], 20, 'Z', at=(x, y, z)))
    emit(N, 'train_lamp', lathe([(0.057 * k, 0.074 * k), (0.03 * k, 0.082 * k), (0.001, 0.084 * k)], 18, 'Z', at=(x, y, z)), center=(x, y, z - 1))
    emit(N, 'train_brass', lathe([(0.045 * k, 0.085 * k), (0.05 * k, 0.1 * k), (0.025 * k, 0.115 * k), (0.03 * k, 0.135 * k), (0.001, 0.14 * k)], 14, at=(x, y, z)))
    emit(N, 'train_brass', torus(0.045 * k, 0.006 * k, 14, 5, 'Z', (x, y + 0.15 * k, z), arc=math.pi))


def arch(half, rise, y, n=14, drop=0.0):
    """A roof line from side to side."""
    return [(-half + 2 * half * i / n, y + rise * (1 - (2 * i / n - 1) ** 2) ** 0.8 - (drop if i in (0, n) else 0)) for i in range(n + 1)]


def roof(N, half, z0, z1, y, rise, mat='train_roof', under_='train_cream'):
    a = arch(half, rise, y)
    t = 0.03
    zs = [z0, z0 + 0.02, z1 - 0.02, z1]
    emit(N, mat, loft([[(x, yy + t - (0.012 if k in (0, 3) else 0), z) for x, yy in a] for k, z in enumerate(zs)], False, False, closed=False), center=(0, y - 4, (z0 + z1) / 2))
    emit(N, under_, loft([[(x * 0.985, yy, z) for x, yy in a] for z in (z0 + 0.01, z1 - 0.01)], False, False, closed=False), center=(0, y + 60, (z0 + z1) / 2))
    for z in (z0, z1):                              # the edge all round
        emit(N, 'train_brass' if mat == 'train_black' else 'train_teak', tube([(x, yy + t * 0.5, z) for x, yy in a], 0.02, 6))
    for s in (-1, 1):
        emit(N, 'train_teak', box_between((s * half - 0.018, y - 0.02, z0), (s * half + 0.018, y + 0.05, z1), 0.006))


def cab(N):
    c = SPEC['cab']
    z0, z1, W = c['z0'], c['z1'], c['half']
    top = 2.62
    # floor of planks with a rim, the box under it
    emit(N, 'train_black', box_between((-W + 0.03, F - 0.09, z1), (W - 0.03, F - 0.02, z0), 0.006))
    for i in range(12):
        x = -W + 0.03 + (2 * W - 0.06) * (i + 0.5) / 12
        emit(N, 'train_oak', box_between((x - 0.0665, F - 0.02, z1), (x + 0.0665, F, z0), 0.003))
    # front wall with two round windows: built from strips round the boiler
    def wall(z, d):
        hole, ww = 0.215, 0.02
        for s in (-1, 1):
            cx, cy = s * 0.61, 2.26
            n = 24
            outer, turn = [], [math.tau * k / n for k in range(n)]
            for corner in (math.atan2(0.3, 0.25), math.pi - math.atan2(0.3, 0.25), math.pi + math.atan2(0.3, 0.25), math.tau - math.atan2(0.3, 0.25)):
                turn[min(range(n), key=lambda k: abs(turn[k] - corner))] = corner        # the sheet's corners are corners of the ring
            for a in turn:
                ca, sa = math.cos(a), math.sin(a)
                m = min((0.25 if ca > 0 else 0.25) / max(1e-6, abs(ca)), (0.3 if sa > 0 else 0.3) / max(1e-6, abs(sa)))
                outer.append((cx + ca * m, cy + sa * m))
            inner = [(cx + math.cos(a) * hole, cy + math.sin(a) * hole) for a in turn]
            emit(N, 'train_paint', loft([[(px, py, z - ww / 2) for px, py in outer], [(px, py, z - ww / 2) for px, py in inner], [(px, py, z + ww / 2) for px, py in inner], [(px, py, z + ww / 2) for px, py in outer], [(px, py, z - ww / 2) for px, py in outer]], False, False))
            for q in (-1, 1):
                emit(N, 'train_brass', torus(hole + 0.006, 0.012, 24, 6, 'Z', (cx, cy, z + q * 0.012)))
            emit(N, 'train_paint', box_between((min(s * 0.36, s * W), F, z - ww / 2), (max(s * 0.36, s * W), 1.97, z + ww / 2), 0.004))
            emit(N, 'train_paint', box_between((min(0, s * W), 2.55, z - ww / 2), (max(0, s * W), top + 0.02, z + ww / 2), 0.004))
        emit(N, 'train_paint', box_between((-0.37, 1.7, z - ww / 2), (0.37, 2.57, z + ww / 2), 0.004))
        a = arch(W, 0.26, top)
        emit(N, 'train_paint', plate([(x, y) for x, y in a] + [(W, top), (-W, top)], z - ww / 2, z + ww / 2, plane='xy'))
    wall(z0 - 0.012, 1)
    # painted cream inside, as cabs are: it throws the light about
    zi = z0 - 0.028
    for s in (-1, 1):
        cx, cy, n = s * 0.61, 2.26, 24
        turn = [math.tau * k / n for k in range(n)]
        for corner in (math.atan2(0.285, 0.235), math.pi - math.atan2(0.285, 0.235), math.pi + math.atan2(0.285, 0.235), math.tau - math.atan2(0.285, 0.235)):
            turn[min(range(n), key=lambda k: abs(turn[k] - corner))] = corner
        rows = []
        for t in (0.0, 0.5, 1.0):
            row = []
            for a in turn:
                ca, sa = math.cos(a), math.sin(a); m = min(0.235 / max(1e-6, abs(ca)), 0.285 / max(1e-6, abs(sa))); q = m + (0.22 - m) * t
                row.append((cx + ca * q, cy + sa * q, zi - 0.002))
            rows.append(row)
        emit(N, 'train_cream', loft(rows, False, False), center=(cx, cy, 9))
        emit(N, 'train_cream', box_between((min(s * 0.373, s * (W - 0.024)), F, zi - 0.002), (max(s * 0.373, s * (W - 0.024)), 1.973, zi + 0.004), 0.001))
    emit(N, 'train_cream', box_between((-W + 0.024, 2.547, zi - 0.002), (W - 0.024, top + 0.02, zi + 0.004), 0.001)); emit(N, 'train_cream', box_between((-0.373, 1.7, zi - 0.002), (0.373, 2.545, zi + 0.004), 0.001))
    emit(N, 'train_cream', plate([(x, y - 0.012) for x, y in arch(W, 0.26, top, 28)[1:-1] if y - 0.012 > top + 0.024], zi - 0.002, zi + 0.004, plane='xy'))
    for s in (-1, 1):
        X = s * W
        lo, hi = min(X, X - s * 0.022), max(X, X - s * 0.022)
        # side sheet up to the elbow, with a curved cut towards the doorway
        prof = [(z0 - 0.02, F - 0.09), (z0 - 0.02, top), (z0 - 0.13, top)] + [(z0 - 0.13 - 0.12 * (1 - math.cos(a)), 1.8 - 0.14 * math.sin(a) + 0.14) for a in np.linspace(0, math.pi / 2, 6)] + [(z0 - 0.7, 1.8)] + [(z0 - 0.7 - 0.1 * math.sin(a), 1.7 + 0.1 * math.cos(a)) for a in np.linspace(0, math.pi / 2, 5)] + [(z0 - 0.8, F - 0.09)]
        emit(N, 'train_paint', plate(prof, lo, hi, 0.004))
        inner = X - s * 0.026
        emit(N, 'train_cream', plate([(min(z, z0 - 0.035) + (0.02 if z < z0 - 0.75 else 0), max(y, F) if y < 1 else y - 0.02) for z, y in prof], min(inner, inner + s * 0.004), max(inner, inner + s * 0.004), 0.001))
        out = X + s * 0.002
        for a, b in (((z0 - 0.07, 0.86), (z0 - 0.75, 0.86)), ((z0 - 0.07, 1.74), (z0 - 0.7, 1.74)), ((z0 - 0.07, 0.86), (z0 - 0.07, 1.74)), ((z0 - 0.75, 0.86), (z0 - 0.75, 1.69))):
            emit(N, 'train_lining', box_between((out - 0.002, min(a[1], b[1]) - 0.005, min(a[0], b[0]) - 0.005), (out + 0.002, max(a[1], b[1]) + 0.005, max(a[0], b[0]) + 0.005)))
        emit(N, 'train_teak', box_between((X - 0.035, 1.8, z0 - 0.74), (X + 0.035, 1.825, z0 - 0.2), 0.008))
        # rear corner: a post, a short sheet, brass grab rails on both sides of the doorway
        emit(N, 'train_paint', box_between((X - 0.03, F - 0.09, z1), (X + 0.03, top + 0.01, z1 + 0.05), 0.006))
        for z in (z0 - 0.87, z1 + 0.12):
            emit(N, 'train_brass', tube(fillet([(X - s * 0.01, 0.95, z), (X + s * 0.03, 0.98, z), (X + s * 0.03, 1.62, z), (X - s * 0.01, 1.65, z)], 0.02, 3), 0.012, 7))
        for y in (0.3, -0.02):
            emit(N, 'train_black', box((0.24, 0.022, 0.42), (s * (W - 0.04), y, z0 - 1.12), 0.006))
        for q in (-1, 1):
            emit(N, 'train_black', box((0.02, F + 0.02 - 0.05, 0.05), (s * (W - 0.1), (F - 0.02) / 2 - 0.03, z0 - 1.12 + q * 0.19), 0.004))
        # a folding seat for the driver on the right, a locker on the left
        if s < 0:
            emit(N, 'train_teak', box((0.3, 0.03, 0.32), (s * 0.67, F + 0.5, z0 - 0.52), 0.01)); emit(N, 'train_black', box((0.04, 0.5, 0.04), (s * 0.67, F + 0.25, z0 - 0.52), 0.005))
    emit(N, 'train_paint', box_between((-W, F - 0.09, z1 - 0.0), (-0.42, 1.35, z1 + 0.022), 0.004)); emit(N, 'train_paint', box_between((0.42, F - 0.09, z1), (W, 1.35, z1 + 0.022), 0.004))
    emit(N, 'train_teak', box_between((-W, 1.35, z1 - 0.01), (-0.42, 1.375, z1 + 0.034), 0.006)); emit(N, 'train_teak', box_between((0.42, 1.35, z1 - 0.01), (W, 1.375, z1 + 0.034), 0.006))
    emit(N, 'train_steel', box_between((-0.4, F - 0.012, z1 - 0.5), (0.4, F + 0.004, z1 + 0.06), 0.004))
    for k in range(8):
        emit(N, 'train_steel', box_between((-0.36, F + 0.003, z1 - 0.47 + 0.06 * k), (0.36, F + 0.008, z1 - 0.455 + 0.06 * k), 0.001))
    roof(N, W + 0.12, z1 - 0.12, z0 + 0.16, top, 0.27, 'train_black')
    # ---- the backhead: what the driver sees
    zb = -0.86
    emit(N, 'train_black', loft([[(px, py, z) for px, py, _ in backhead(k)] for z, k in ((z0, 1.0), (zb + 0.03, 1.0), (zb, 0.95))], True, True))
    bolts(N, 'train_steel', [(p[0] * 0.91, (p[1] - BY) * 0.91 + BY, zb) for p in backhead(1.0)[::2]], (0, 0, -1), 0.011, 0.01)
    # fire hole: a deep round opening with a brass rim (the door is a node of its own)
    H = (0.0, F + 0.44)
    emit(N, 'train_steel', xf(lathe([(0.17, 0.0), (0.172, 0.022), (0.147, 0.03), (0.135, 0.002)], 26, 'Z'), M=ry(math.pi), t=(H[0], H[1], zb)))
    emit(N, 'train_steel', box((0.34, 0.018, 0.11), (0, H[1] - 0.2, zb - 0.055), 0.005))
    # gauges: pressure in the middle, water glasses beside it
    emit(N, 'train_brass', xf(lathe([(0.001, 0.0), (0.105, 0.0), (0.112, 0.012), (0.112, 0.045), (0.1, 0.055), (0.094, 0.05)], 28, 'Z'), M=ry(math.pi), t=(0, 1.83, zb + 0.005)))
    emit(N, 'train_dial', xf(lathe([(0.095, 0.045), (0.001, 0.046)], 28, 'Z'), M=ry(math.pi), t=(0, 1.83, zb + 0.005)), center=(0, 1.83, 0))
    for k in range(11):
        a = math.radians(225 - 27 * k)
        # seen from behind, left is +x
        emit(N, 'train_red' if k > 8 else 'train_dark', box((0.018 if k % 2 == 0 else 0.011, 0.005, 0.002), (-math.cos(a) * 0.078, 1.83 + math.sin(a) * 0.078, zb - 0.043), M=rz(-a)))
    for s in (-1, 1):
        emit(N, 'train_brass', tube([(s * 0.24, 1.52, zb - 0.05), (s * 0.24, 1.74, zb - 0.05)], 0.012, 8)); emit(N, 'train_dial', tube([(s * 0.24, 1.55, zb - 0.05), (s * 0.24, 1.71, zb - 0.05)], 0.0145, 8))
        for y in (1.53, 1.73):
            emit(N, 'train_brass', cyl(0.018, 0.018, (s * 0.24, y, zb), (s * 0.24, y, zb - 0.06), 9)); emit(N, 'train_brass', cyl(0.02, 0.02, (s * 0.24, y, zb - 0.06), (s * 0.24, y, zb - 0.07), 10))
        emit(N, 'train_copper', tube(fillet([(s * 0.12, 1.92, zb + 0.04), (s * 0.3, 2.0, zb), (s * 0.5, 1.95, zb + 0.12), (s * 0.7, 1.7, z0 - 0.06), (s * 0.7, F + 0.1, z0 - 0.06)], 0.07, 4), 0.013, 7))
        emit(N, 'train_brass', torus(0.045, 0.008, 16, 6, 'Z', (s * 0.35, 1.52, zb - 0.06))); emit(N, 'train_brass', cyl(0.01, 0.01, (s * 0.35, 1.52, zb), (s * 0.35, 1.52, zb - 0.07), 7))
        for a in range(3):
            q = a * math.pi / 3
            emit(N, 'train_brass', cyl(0.005, 0.005, (s * 0.35 - math.cos(q) * 0.043, 1.52 - math.sin(q) * 0.043, zb - 0.06), (s * 0.35 + math.cos(q) * 0.043, 1.52 + math.sin(q) * 0.043, zb - 0.06), 5))
    # the stand of the reverser on the right, the column of the hand brake on the left
    emit(N, 'train_black', plate([(-1.0, F), (-1.0, F + 0.06), (-0.88, F + 0.36), (-0.8, F + 0.36), (-0.72, F + 0.06), (-0.72, F)], -0.62, -0.585, 0.006))
    emit(N, 'train_steel', tube([(-0.6, F + 0.46 - 0.32 + 0.35 * math.sin(a) + 0.13, -0.86 + 0.42 * math.cos(a)) for a in np.linspace(1.0, 2.14, 9)], 0.012, 6))
    emit(N, 'train_brass', cyl(0.022, 0.018, (0.66, F, -0.8), (0.66, F + 0.72, -0.8), 12))
    # a shelf over the fire for the oil can and the tea can
    emit(N, 'train_brass', tube([(-0.3, 2.06, zb - 0.1), (0.3, 2.06, zb - 0.1)], 0.008, 6)); emit(N, 'train_steel', box((0.64, 0.012, 0.12), (0, 2.02, zb - 0.05), 0.004))
    emit(N, 'train_copper', lathe([(0.045, 2.03), (0.05, 2.04), (0.05, 2.11), (0.03, 2.14), (0.008, 2.15), (0.008, 2.17)], 14, at=(-0.2, 0, zb - 0.05), cap0=True)); emit(N, 'train_copper', tube(fillet([(-0.2, 2.1, zb - 0.09), (-0.2, 2.13, zb - 0.16), (-0.2, 2.17, zb - 0.18)], 0.02, 2), 0.006, 5))
    emit(N, 'train_steel', lathe([(0.055, 2.03), (0.055, 2.13), (0.045, 2.145), (0.02, 2.15), (0.02, 2.17), (0.001, 2.175)], 14, at=(0.18, 0, zb - 0.05), cap0=True))


def backhead(k):
    """The outline of the firebox where it comes into the cab: a boiler above, straight sides below."""
    r = (BR + 0.02) * k
    pts = [(math.cos(a) * r, BY + math.sin(a) * r, 0) for a in np.linspace(0, math.pi, 17)]
    low = F + 0.12
    return pts + [(-r, 1.2, 0), (-r * 0.96, low, 0), (r * 0.96, low, 0), (r, 1.2, 0)]


def moving():
    zb = -0.86
    # fire door: hinged on the left (+x), a round plate with a handle
    PIVOT['train_door'] = (0.185, F + 0.44, zb - 0.035)
    emit('train_door', 'train_black', xf(lathe([(0.001, 0.016), (0.1, 0.012), (0.158, 0.002), (0.158, -0.014), (0.001, -0.014)], 26, 'Z'), M=ry(math.pi), t=(0, F + 0.44, zb - 0.042)))
    emit('train_door', 'train_steel', box((0.24, 0.03, 0.012), (0.09, F + 0.44, zb - 0.06), 0.004)); emit('train_door', 'train_steel', cyl(0.014, 0.014, (0.185, F + 0.38, zb - 0.045), (0.185, F + 0.5, zb - 0.045), 9))
    emit('train_door', 'train_brass', tube(fillet([(-0.1, F + 0.47, zb - 0.055), (-0.1, F + 0.47, zb - 0.11), (-0.1, F + 0.38, zb - 0.11)], 0.02, 3), 0.01, 7))
    # the fire behind it
    PIVOT['train_fire'] = (0, F + 0.44, zb)
    emit('train_fire', 'train_ember', xf(lathe([(0.14, 0.0), (0.001, 0.002)], 26, 'Z'), M=ry(math.pi), t=(0, F + 0.44, zb - 0.006)), center=(0, F + 0.44, 0.5))
    # regulator: a long handle on the backhead that swings across
    PIVOT['train_regulator'] = (0, 1.62, zb - 0.05)
    emit('train_regulator', 'train_steel', cyl(0.035, 0.03, (0, 1.62, zb + 0.01), (0, 1.62, zb - 0.075), 14)); emit('train_regulator', 'train_steel', tube([(0.03, 1.62, zb - 0.062), (-0.16, 1.645, zb - 0.07), (-0.3, 1.66, zb - 0.09)], 0.013, 8))
    emit('train_regulator', 'train_red', cyl(0.02, 0.016, (-0.29, 1.659, zb - 0.088), (-0.41, 1.672, zb - 0.108), 10))
    # reverser: an upright lever on the right
    PIVOT['train_reverser'] = (-0.6, F + 0.06, -0.86)
    emit('train_reverser', 'train_steel', box_between((-0.61, F + 0.06, -0.88), (-0.59, F + 0.72, -0.84), 0.006)); emit('train_reverser', 'train_red', cyl(0.018, 0.021, (-0.6, F + 0.7, -0.86), (-0.6, F + 0.86, -0.86), 10))
    emit('train_reverser', 'train_steel', tube([(-0.6, F + 0.44, -0.89), (-0.6, F + 0.78, -0.905)], 0.006, 5))
    # hand brake wheel on the column at the left
    PIVOT['train_brake'] = (0.66, F + 0.74, -0.8)
    emit('train_brake', 'train_brass', torus(0.13, 0.013, 26, 7, 'Y', (0.66, F + 0.75, -0.8))); emit('train_brake', 'train_brass', cyl(0.028, 0.024, (0.66, F + 0.71, -0.8), (0.66, F + 0.77, -0.8), 12))
    for k in range(4):
        a = k * math.pi / 2
        emit('train_brake', 'train_brass', cyl(0.009, 0.009, (0.66, F + 0.745, -0.8), (0.66 + math.cos(a) * 0.13, F + 0.75, -0.8 + math.sin(a) * 0.13), 6))
    # pressure needle, turning about z
    PIVOT['train_needle'] = (0, 1.83, zb - 0.046)
    emit('train_needle', 'train_red', box((0.007, 0.075, 0.003), (0, 1.83 + 0.028, zb - 0.047))); emit('train_needle', 'train_dark', cyl(0.01, 0.009, (0, 1.83, zb - 0.04), (0, 1.83, zb - 0.052), 10))
    # whistle cord: hangs from the roof, pulled downwards
    PIVOT['train_cord'] = (0.3, 2.62, -1.02)
    emit('train_cord', 'train_canvas', tube([(0.3, 2.74, -1.02), (0.3, 2.26, -1.02)], 0.007, 6)); emit('train_cord', 'train_red', lathe([(0.001, 2.14), (0.018, 2.15), (0.022, 2.19), (0.014, 2.24), (0.012, 2.27), (0.001, 2.28)], 10, at=(0.3, 0, -1.02)))
    # bell in front of the cab, swinging about x
    PIVOT['train_bell'] = (0, 2.14, 0.0)
    emit('train_bell', 'train_brass', cyl(0.012, 0.012, (-0.12, 2.14, 0), (0.12, 2.14, 0), 8)); emit('train_bell', 'train_brass', lathe([(0.02, 2.14), (0.035, 2.12), (0.052, 2.08), (0.058, 2.02), (0.072, 1.965), (0.088, 1.95), (0.084, 1.947), (0.05, 2.0), (0.001, 2.1)], 20))
    emit('train_bell', 'train_steel', sphere(0.018, (0, 1.95, 0), 8))
    # the heap of coal in the tender, its foot in the origin; scaled in height by what is left
    rng = np.random.default_rng(5)
    PIVOT['train_coal'] = (0, 1.12, 0)
    heap = lambda x, z: 1.12 + 0.34 * max(0, 1 - (x / 0.78) ** 2) * (0.55 + 0.45 * math.cos((z - 0.05) * 1.6))
    n, m = 9, 11
    rows = [[(-0.68 + 1.36 * i / n, heap(-0.68 + 1.36 * i / n, z) - 0.02, z) for i in range(n + 1)] for z in np.linspace(-0.55, 0.86, m)]
    emit('train_coal', 'train_dark', loft(rows, False, False, closed=False), center=(0, -5, 0))
    for _ in range(150):
        x, z = rng.uniform(-0.64, 0.64), rng.uniform(-0.52, 0.84)
        s = rng.uniform(0.05, 0.12)
        emit('train_coal', 'train_soot', box((s, s * rng.uniform(0.6, 0.9), s * rng.uniform(0.7, 1.1)), (x, heap(x, z) + s * 0.12, z), s * 0.16, 1, M=ry(rng.uniform(0, 6)) @ rx(rng.uniform(0, 6))))


# ------------------------------------------------------------------ tender and carriages
def spring_boxes(N, axles, out=0.5):
    for z in axles:
        for s in (-1, 1):
            emit(N, 'train_black', box((0.09, 0.15, 0.17), (s * out, 0.24, z), 0.015)); emit(N, 'train_brass', box((0.012, 0.07, 0.1), (s * (out + 0.048), 0.24, z), 0.006))
            for k in range(4):                      # leaf spring
                h = 0.27 - 0.055 * k
                emit(N, 'train_steel', tube([(s * out, 0.36 + 0.018 * k + 0.05 * (q ** 2) * (h / 0.27) ** 2, z + q * h) for q in np.linspace(-1, 1, 5)], 0.011, 5))
            emit(N, 'train_black', box((0.05, 0.22, 0.03), (s * (out - 0.02), 0.42, z - 0.1), 0.004)); emit(N, 'train_black', box((0.05, 0.22, 0.03), (s * (out - 0.02), 0.42, z + 0.1), 0.004))


def tender():
    N = 'train_tender'
    SHARP[N] = 40
    L = SPEC['tender']
    W = 0.84
    frame(N, -L, L)
    spring_boxes(N, SPEC['tenderAxles'])
    emit(N, 'train_black', box_between((-W, 0.74, -L + 0.02), (W, 0.8, L - 0.02), 0.006))
    out = [(-W, 0.8), (-W, 1.34), (-W - 0.05, 1.42), (-W - 0.05, 1.45), (-W + 0.025, 1.45), (-W + 0.025, 1.12), (W - 0.025, 1.12), (W - 0.025, 1.45), (W + 0.05, 1.45), (W + 0.05, 1.42), (W, 1.34), (W, 0.8)]
    emit(N, 'train_paint', plate(out, -L + 0.06, L - 0.04, 0.004, plane='xy'))
    emit(N, 'train_paint', box_between((-W, 0.8, -L + 0.04), (W, 1.44, -L + 0.07), 0.004)); emit(N, 'train_paint', box_between((-W + 0.02, 1.12, -0.62), (W - 0.02, 1.52, -0.6), 0.004))
    emit(N, 'train_black', box_between((-W + 0.03, 1.118, -0.598), (W - 0.03, 1.126, L - 0.045), 0.0))       # (sooty where the coal lies)
    # the front: coal doors
    emit(N, 'train_paint', box_between((-W + 0.02, 0.8, L - 0.07), (W - 0.02, 1.13, L - 0.045), 0.004))
    for s in (-1, 1):
        emit(N, 'train_teak', box_between((min(s * 0.36, s * (W - 0.03)), 1.12, L - 0.075), (max(s * 0.36, s * (W - 0.03)), 1.45, L - 0.045), 0.005))
        X = s * (W + 0.002)
        for a, b in (((-L + 0.12, 0.86), (L - 0.1, 0.86)), ((-L + 0.12, 1.28), (L - 0.1, 1.28)), ((-L + 0.12, 0.86), (-L + 0.12, 1.28)), ((L - 0.1, 0.86), (L - 0.1, 1.28))):
            emit(N, 'train_lining', box_between((X - 0.002, min(a[1], b[1]) - 0.005, min(a[0], b[0]) - 0.005), (X + 0.002, max(a[1], b[1]) + 0.005, max(a[0], b[0]) + 0.005)))
        bolts(N, 'train_paint', [(X, 1.32, z) for z in np.linspace(-L + 0.1, L - 0.08, 20)], (s, 0, 0), 0.008, 0.005)
        for z in (-L + 0.05, L - 0.06):
            emit(N, 'train_brass', tube(fillet([(s * W, 0.88, z), (s * (W + 0.05), 0.9, z), (s * (W + 0.05), 1.3, z), (s * W, 1.32, z)], 0.02, 3), 0.011, 6))
        emit(N, 'train_brass', tube([(s * (W + 0.02), 1.62, -L + 0.08), (s * (W + 0.02), 1.62, L - 0.06)], 0.012, 7))
        for z in (-L + 0.08, -0.2, L - 0.06):
            emit(N, 'train_brass', cyl(0.01, 0.01, (s * (W + 0.02), 1.44, z), (s * (W + 0.02), 1.62, z), 6))
    emit(N, 'train_brass', tube([(-W - 0.02, 1.62, -L + 0.08), (W + 0.02, 1.62, -L + 0.08)], 0.012, 7))
    # the tank's top behind the coal, with the filler and its lid, a tool box
    emit(N, 'train_black', box_between((-W + 0.02, 1.38, -L + 0.06), (W - 0.02, 1.4, -0.6), 0.003))
    emit(N, 'train_black', cyl(0.17, 0.17, (-0.6, 1.4, -0.8), (-0.6, 1.47, -0.8), 24)); emit(N, 'train_brass', torus(0.17, 0.012, 24, 6, 'Y', (-0.6, 1.47, -0.8)))
    emit(N, 'train_steel', cyl(0.165, 0.16, (-0.6, 1.475, -0.8), (-0.6, 1.495, -0.8), 24)); emit(N, 'train_brass', tube(fillet([(-0.66, 1.49, -0.8), (-0.66, 1.54, -0.8), (-0.54, 1.54, -0.8), (-0.54, 1.49, -0.8)], 0.02, 3), 0.009, 6))
    emit(N, 'train_teak', box((0.4, 0.14, 0.22), (0.52, 1.47, -0.8), 0.012)); emit(N, 'train_brass', box((0.05, 0.04, 0.012), (0.52, 1.5, -0.685), 0.004))


def carriage(N, obs):
    """An open carriage: a veranda at either end, benches facing each other. `obs`: the last one, half of it an open platform."""
    SHARP[N] = 40
    L, W = SPEC['coach'], 1.0
    frame(N, -L, L, 0.86, CF - 0.13)
    spring_boxes(N, SPEC['coachAxles'], 0.52)
    for z in (1.65, -1.65):                         # the bogie frames
        for s in (-1, 1):
            emit(N, 'train_black', box_between((s * 0.5 - 0.02, 0.4, z - 0.62), (s * 0.5 + 0.02, 0.5, z + 0.62), 0.006))
    for s in (-1, 1):                               # truss rods under the floor
        emit(N, 'train_steel', tube([(s * 0.7, 0.6, 1.0), (s * 0.7, 0.36, 0.45), (s * 0.7, 0.36, -0.45), (s * 0.7, 0.6, -1.0)], 0.012, 6))
        for z in (0.45, -0.45):
            emit(N, 'train_black', cyl(0.02, 0.016, (s * 0.7, 0.6, z), (s * 0.7, 0.35, z), 8))
    emit(N, 'train_black', box_between((-W + 0.02, CF - 0.1, -L + 0.02), (W - 0.02, CF - 0.03, L - 0.02), 0.01))
    n = 14
    for i in range(n):
        x = -W + 2 * W * (i + 0.5) / n
        emit(N, 'train_oak', box_between((x - W / n + 0.002, CF - 0.03, -L), (x + W / n - 0.002, CF, L), 0.003, 1))
    for e in ((1,) if obs else (1, -1)):            # the plate one steps over on, and the chain across it when nothing is coupled there
        emit(N, 'train_steel', box_between((-0.38, CF - 0.01, min(e * (L - 0.06), e * (L + 0.148))), (0.38, CF + 0.005, max(e * (L - 0.06), e * (L + 0.148))), 0.003))
        for k in range(3):
            emit(N, 'train_steel', box_between((-0.34, CF + 0.004, min(e * (L - 0.03 + 0.055 * k), e * (L - 0.015 + 0.055 * k))), (0.34, CF + 0.009, max(e * (L - 0.03 + 0.055 * k), e * (L - 0.015 + 0.055 * k))), 0.001))
    za, zb = (1.78, -0.12) if obs else (1.78, -1.78)       # the seated part
    top = CF + 2.04
    posts = [za, (za + zb) / 2, zb] if not obs else [za, zb]
    for s in (-1, 1):
        X = s * (W - 0.03)
        lo, hi = min(X, X - s * 0.03), max(X, X - s * 0.03)
        emit(N, 'train_teal', box_between((lo, CF - 0.12, zb), (hi, CF + 0.5, za), 0.006)); emit(N, 'train_cream', box_between((lo, CF + 0.5, zb), (hi, CF + 0.8, za), 0.006))
        emit(N, 'train_teak', box_between((X - 0.05, CF + 0.8, zb - 0.01), (X + 0.035, CF + 0.835, za + 0.01), 0.01)); emit(N, 'train_teak', box_between((X - 0.02 + s * 0.012, CF + 0.485, zb), (X + 0.02 + s * 0.008, CF + 0.515, za), 0.006))
        out = X + s * 0.002
        m = 4 if not obs else 2
        for k in range(m):
            u, v = zb + (za - zb) * k / m + 0.07, zb + (za - zb) * (k + 1) / m - 0.07
            for a, b in (((u, CF - 0.05), (v, CF - 0.05)), ((u, CF + 0.42), (v, CF + 0.42)), ((u, CF - 0.05), (u, CF + 0.42)), ((v, CF - 0.05), (v, CF + 0.42))):
                emit(N, 'train_lining', box_between((out - 0.002, a[1] - 0.005, a[0] - 0.005), (out + 0.002, b[1] + 0.005, b[0] + 0.005)))
        for z in posts + ([zb - 0.9] if obs else []):
            emit(N, 'train_teak', box((0.055, 2.06 if z >= zb else 2.06, 0.07), (X, CF + 1.02, z), 0.012))
            for d in (-1, 1):                       # a scroll under the roof
                if (z == za and d > 0) or (z == posts[-1] and d < 0 and not obs):
                    pass
                emit(N, 'train_brass', tube([(X, top - 0.02 - 0.24 * (1 - math.sin(a)), z + d * (0.03 + 0.24 * (1 - math.cos(a)))) for a in np.linspace(0, math.pi / 2, 6)], 0.01, 6))
        # rolled blinds under the eaves, tied with straps
        for a, b in zip(posts, posts[1:]):
            emit(N, 'train_canvas', cyl(0.045, 0.045, (X - s * 0.03, top - 0.1, a - 0.06), (X - s * 0.03, top - 0.1, b + 0.06), 12))
            for t in (0.2, 0.8):
                emit(N, 'train_teal', torus(0.048, 0.008, 14, 5, 'Z', (X - s * 0.03, top - 0.1, a + (b - a) * t)))
        # corner posts of the verandas and the end railings with a passage between them
        for e in (-1, 1):
            z = e * (L - 0.04)
            emit(N, 'train_teak', cyl(0.032, 0.028, (X, CF, z), (X, top + 0.02, z), 12)); emit(N, 'train_brass', torus(0.034, 0.008, 14, 5, 'Y', (X, CF + 0.95, z)))
            if obs and e < 0:
                continue
            for y, r in ((0.95, 0.016), (0.12, 0.01)):
                emit(N, 'train_brass', tube([(X, CF + y, z), (s * 0.4, CF + y, z)], r, 7))
            for k in range(6):
                q = X + (s * 0.4 - X) * k / 5
                emit(N, 'train_black', cyl(0.008, 0.008, (q, CF, z), (q, CF + 0.95, z), 6))
            emit(N, 'train_brass', sphere(0.028, (s * 0.4, CF + 0.97, z), 10)); emit(N, 'train_brass', cyl(0.016, 0.016, (s * 0.4, CF, z), (s * 0.4, CF + 0.96, z), 8))
        # steps on both sides
        for e in (-1, 1):
            z = e * (L - 0.48)
            if obs and e < 0:
                z = zb - 0.46
            for y in (0.3, -0.02):                      # (the lower one for whoever gets on from the ballast)
                emit(N, 'train_oak', box((0.2, 0.024, 0.6), (s * 0.95, y, z), 0.006))
            for q in (-1, 1):
                emit(N, 'train_black', box((0.022, 0.7, 0.045), (s * 0.9, 0.32, z + q * 0.27), 0.004))
    # ends of the seated part: a wall on either side of the aisle, with a window
    for z in (za, zb):
        for s in (-1, 1):
            a, b = min(s * 0.45, s * (W - 0.05)), max(s * 0.45, s * (W - 0.05))
            emit(N, 'train_teal', box_between((a, CF, z - 0.015), (b, CF + 0.5, z + 0.015), 0.005)); emit(N, 'train_cream', box_between((a, CF + 0.5, z - 0.015), (b, CF + 0.8, z + 0.015), 0.005))
            emit(N, 'train_teak', box_between((a, CF + 0.8, z - 0.028), (b, CF + 0.832, z + 0.028), 0.008)); emit(N, 'train_teak', box((0.05, 2.04, 0.055), (s * 0.45, CF + 1.02, z), 0.01))
            emit(N, 'train_brass', tube(fillet([(s * 0.42, CF + 0.85, z + 0.03), (s * 0.42, CF + 0.87, z + 0.06), (s * 0.42, CF + 1.25, z + 0.06), (s * 0.42, CF + 1.27, z + 0.03)], 0.02, 3), 0.01, 6))
        emit(N, 'train_teak', box_between((-W + 0.03, top - 0.12, z - 0.022), (W - 0.03, top - 0.02, z + 0.022), 0.008))
    # benches: slats on turned legs, back to the wall or back to back
    def bench(z, face):
        for s in (-1, 1):
            c = s * 0.715
            for k in range(4):
                emit(N, 'train_teak', box((0.5, 0.02, 0.095), (c, CF + 0.44, z + face * (0.08 + 0.105 * k)), 0.006))
            for k in range(4):
                emit(N, 'train_teak', box((0.5, 0.085, 0.018), (c, CF + 0.56 + 0.105 * k, z + face * (0.035 - 0.012 * k)), 0.006, M=rx(-face * 0.1)))
            for q in (-0.2, 0.2):
                emit(N, 'train_black', box((0.03, 0.43, 0.035), (c + q, CF + 0.215, z + face * 0.38), 0.006)); emit(N, 'train_black', box((0.03, 0.03, 0.4), (c + q, CF + 0.415, z + face * 0.22), 0.005))
                emit(N, 'train_black', box((0.03, 0.95, 0.03), (c + q, CF + 0.475, z + face * 0.012), 0.006))
            emit(N, 'train_brass', tube(fillet([(c - s * 0.25, CF + 0.95, z), (c - s * 0.25, CF + 1.02, z), (c - s * 0.12, CF + 1.02, z)], 0.03, 3), 0.01, 6))
    if obs:
        bench(za - 0.03, -1); bench(zb + 0.03, 1)
    else:
        m = (za + zb) / 2
        bench(za - 0.03, -1); bench(m + 0.02, 1); bench(m - 0.02, -1); bench(zb + 0.03, 1)
    # the roof: slats underneath, canvas on top, a lamp in the middle of every bay
    roof(N, W + 0.1, -L - 0.06, L + 0.06, top, 0.2)
    for z in np.linspace(-L + 0.3, L - 0.3, 9):
        emit(N, 'train_teak', tube([(x * 0.98, y - 0.012, z) for x, y in arch(W + 0.1, 0.2, top)], 0.014, 5))
    for z in (0.0, -1.75) if obs else (0.9, -0.9):
        y = top + 0.13
        emit(N, 'train_brass', cyl(0.05, 0.02, (0, y + 0.05, z), (0, y - 0.03, z), 12)); emit(N, 'train_brass', torus(0.062, 0.007, 16, 5, 'Y', (0, y - 0.05, z)))
        emit(N, 'train_lamp', lathe([(0.03, y - 0.04), (0.058, y - 0.07), (0.055, y - 0.13), (0.02, y - 0.16), (0.001, y - 0.162)], 14, at=(0, 0, z))); emit(N, 'train_brass', torus(0.057, 0.005, 14, 5, 'Y', (0, y - 0.11, z)))
    if obs:                                         # the platform at the tail: a rail in a bow, a bench along either side, the tail lamp
        z = -L + 0.04
        for y, r in ((0.98, 0.022), (0.55, 0.012), (0.12, 0.012)):
            pts = [(-W + 0.03, CF + y, zb - 0.92), (-W + 0.03, CF + y, z), (W - 0.03, CF + y, z), (W - 0.03, CF + y, zb - 0.92)]
            emit(N, 'train_brass', tube(fillet(pts, 0.22, 5), r, 8))
        for s in (-1, 1):
            for k in range(8):
                q = zb - 0.95 + (z - zb + 0.95) * k / 8
                emit(N, 'train_black', cyl(0.009, 0.009, (s * (W - 0.03), CF, q), (s * (W - 0.03), CF + 0.98, q), 6))
            for k in range(3):
                emit(N, 'train_teak', box((0.095, 0.02, 1.42), (s * (W - 0.13 - 0.105 * k), CF + 0.44, (zb - 0.95 + z) / 2 - 0.06), 0.006))
            for q in (zb - 1.2, z + 0.2):
                emit(N, 'train_black', box((0.3, 0.03, 0.03), (s * (W - 0.24), CF + 0.415, q), 0.005)); emit(N, 'train_black', box((0.03, 0.42, 0.03), (s * (W - 0.36), CF + 0.21, q), 0.005))
        for k in range(1, 10):
            q = -W + 0.03 + (2 * W - 0.06) * k / 10
            emit(N, 'train_black', cyl(0.009, 0.009, (q, CF, z), (q, CF + 0.98, z), 6))
        emit(N, 'train_teal', xf(lathe([(0.001, 0.02), (0.2, 0.018), (0.235, 0.01), (0.235, -0.01), (0.001, -0.01)], 30, 'Z'), M=ry(math.pi), t=(0, CF + 0.54, z - 0.02)))
        emit(N, 'train_brass', torus(0.225, 0.012, 30, 6, 'Z', (0, CF + 0.54, z - 0.035)))
        for k in range(8):                          # a compass rose on it
            a = k * math.pi / 4
            r = 0.17 if k % 2 == 0 else 0.1
            emit(N, 'train_lining', plate([(math.sin(a) * r, CF + 0.54 + math.cos(a) * r), (math.sin(a + 0.5) * 0.035, CF + 0.54 + math.cos(a + 0.5) * 0.035), (math.sin(a - 0.5) * 0.035, CF + 0.54 + math.cos(a - 0.5) * 0.035)], z - 0.046, z - 0.04, plane='xy'))
        for s in (-1, 1):
            c = (s * 0.62, 0.84, -L - 0.03)
            emit(N, 'train_black', box((0.1, 0.13, 0.08), c, 0.012)); emit(N, 'train_tail', xf(lathe([(0.036, 0.042), (0.001, 0.055)], 14, 'Z'), M=ry(math.pi), t=c), center=(c[0], c[1], c[2] + 1))
            emit(N, 'train_brass', torus(0.038, 0.007, 16, 5, 'Z', (c[0], c[1], c[2] - 0.042)))


def shovel():
    """The fireman's shovel: grip in the origin, the blade towards -Y; coal lies on it (a node of its own)."""
    N = 'train_shovel'
    emit(N, 'train_oak', cyl(0.017, 0.015, (0, 0.0, 0), (0, -0.62, 0), 9)); emit(N, 'train_oak', cyl(0.015, 0.015, (-0.055, 0.01, 0), (0.055, 0.01, 0), 9))
    pan = lambda u, v: ((u - 0.5) * 0.25 * (1 - 0.12 * v), -0.62 - 0.3 * v, 0.03 * (abs(u - 0.5) * 2) ** 2 + 0.012 * (1 - v))
    rows = [[pan(i / 6, j / 4) for i in range(7)] for j in range(5)]
    emit(N, 'train_steel', loft(rows, False, False, closed=False), center=(0, -0.7, -3)); emit(N, 'train_steel', loft([[(p[0], p[1], p[2] - 0.004) for p in r] for r in rows], False, False, closed=False), center=(0, -0.7, 3))
    rng = np.random.default_rng(2)
    for _ in range(16):
        s = rng.uniform(0.045, 0.08)
        emit('train_lump', 'train_soot', box((s, s * 0.8, s), (rng.uniform(-0.08, 0.08), rng.uniform(-0.88, -0.68), 0.04 + rng.uniform(0, 0.05)), s * 0.16, 1, M=ry(rng.uniform(0, 6)) @ rx(rng.uniform(0, 6))))


def build_train():
    palette()
    wheelset('train_drive', SPEC['wheel'], 10, SPEC['crank'], 'train_red')
    wheelset('train_axle', SPEC['axle'], 8, 0, 'train_red')
    rods()
    locomotive()
    moving()
    tender()
    carriage('train_coach', False)
    carriage('train_obs', True)
    shovel()
    return SPEC
