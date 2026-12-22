"""Who lives in the mangroves of 红树湾: fiddler crabs, whose one big claw is a model of its own so that it can wave, and little
egrets, standing and on the wing. In mangrove.glb; moved by src/game/mangrove/Life.ts.

  fiddler       feet on y = 0, looking along +Z; the big claw hangs at CLAW (on its left, +X)
  fiddlerClaw   its joint at the origin, held out along +Z
  egret         standing, feet on y = 0, looking along +Z
  egretFly      in the air, its middle at the origin, legs trailing; egretWingL / R: hinged at the origin, spread along ±X
"""
import math
import random

import numpy as np
from kit import MB, UP, hexc, mix, norm, shade, tube, v3
from skit import sphere

CLAW = v3(0.034, 0.036, 0.026)
Z0 = (0.0, 0.0)


def fiddler(emit):
    mb, blue, sand, orange, pale = MB(), hexc('#2f6f9a'), hexc('#c9b08a'), hexc('#e8762c'), hexc('#fff1de')
    # a shell wider than long, dark blue with a pale fringe
    n, m = 12, 6
    rings = []
    for i in range(m + 1):
        f = math.pi * i / m
        row = []
        for j in range(n):
            a = math.tau * j / n
            d = v3(math.sin(f) * math.cos(a), math.cos(f), math.sin(f) * math.sin(a))
            wide = 0.045 * (1 + 0.18 * d[2])
            p = v3(d[0] * wide, 0.036 + d[1] * (0.017 if d[1] > 0 else 0.013), d[2] * 0.03)
            c = mix(blue, hexc('#7fc4dd'), max(0, math.sin(a * 3 + f * 5)) * 0.6) if d[1] > 0.1 else sand
            row.append(mb.add(p, norm(d * v3(0.7, 1.6, 1)), c))
        rings.append(row)
    for u, v in zip(rings, rings[1:]):
        for j in range(n):
            q = (j + 1) % n
            mb.quad(u[j], u[q], v[q], v[j])
    for s in (-1, 1):                                              # eyes on stalks
        a, b = v3(s * 0.011, 0.044, 0.024), v3(s * 0.014, 0.074, 0.03)
        tube(mb, [a, b], [0.0026, 0.0022], 5, [sand, sand], [Z0] * 2)
        sphere(mb, b, 0.0046, (0.02, 0.02, 0.02), 6)
        for k in range(4):                                         # legs, knees high
            t = -0.55 + 0.36 * k
            d = v3(s * math.cos(t), 0, -math.sin(t) * 0.9)
            hip = v3(s * 0.033, 0.03, -0.014 + 0.012 * (1.5 - k))
            knee, foot = hip + d * 0.032 + UP * 0.017, hip + d * 0.062 - UP * 0.031
            tube(mb, [hip, knee, foot], [0.0052, 0.0044, 0.0013], 5, [orange, shade(orange, 1.05), shade(orange, 0.6)], [Z0] * 3)
    h, e = v3(-0.026, 0.033, 0.026), v3(-0.019, 0.026, 0.045)          # the small claw it eats with
    tube(mb, [h, (h + e) / 2 + UP * 0.004, e], [0.0042, 0.005, 0.0015], 5, [orange, pale, pale], [Z0] * 3)
    emit('fiddler', 'solid', 0, mb)
    c = MB()
    tube(c, [v3(0, 0, 0), v3(0.013, 0.007, 0.01), v3(0.008, 0.012, 0.026)], [0.0068, 0.0078, 0.0085], 7, [orange] * 3, [Z0] * 3)
    base = v3(0.004, 0.013, 0.03)
    palm = [base, base + v3(-0.012, 0.002, 0.011), base + v3(-0.03, 0.005, 0.019)]
    tube(c, palm, [0.0105, 0.0165, 0.0125], 9, [orange, mix(orange, pale, 0.5), pale], [Z0] * 3, squash=[(1, 0.6)] * 3)
    k = palm[-1]
    tube(c, [k + UP * 0.006, k + v3(-0.022, 0.017, 0.007), k + v3(-0.052, 0.008, 0.003)], [0.0075, 0.0068, 0.0012], 6, [pale] * 3, [Z0] * 3)
    tube(c, [k - UP * 0.006, k + v3(-0.022, -0.011, 0.006), k + v3(-0.049, 0.001, 0.003)], [0.0065, 0.0055, 0.001], 6, [pale] * 3, [Z0] * 3)
    emit('fiddlerClaw', 'solid', 0, c)


WHITE_, LEG, BILL = (0.97, 0.97, 0.95), hexc('#26251f'), hexc('#1d1b1a')


def body(mb, pts, radii, squash):
    tube(mb, pts, radii, 12, [shade(WHITE_, f) for f in np.linspace(0.93, 1.0, len(pts))], [Z0] * len(pts), squash=squash)


def head(mb, at, d):
    d = norm(np.array(d, float))
    sphere(mb, at, 0.03, WHITE_, 9, squash=(0.8, 0.9, 1.25))
    tube(mb, [at + d * 0.026, at + d * 0.09, at + d * 0.155], [0.0115, 0.0075, 0.0012], 6, [hexc('#c8b23a'), BILL, BILL], [Z0] * 3)
    for s in (-1, 1):
        sphere(mb, at + v3(s * 0.0215, 0.006, 0.018), 0.0055, hexc('#e9cf3c'), 6)
        sphere(mb, at + v3(s * 0.0245, 0.0065, 0.0195), 0.0032, (0.02, 0.02, 0.02), 6)
    tube(mb, [at + v3(0, 0.02, -0.02), at + v3(0, 0.012, -0.08), at + v3(0, -0.025, -0.145)], [0.006, 0.004, 0.0008], 5, [WHITE_] * 3, [Z0] * 3)


def egret(emit):
    mb = MB()
    body(mb, [v3(0, 0.5, 0.15), v3(0, 0.485, 0.1), v3(0, 0.45, 0.01), v3(0, 0.41, -0.1), v3(0, 0.365, -0.2), v3(0, 0.33, -0.28)], [0.03, 0.07, 0.098, 0.084, 0.045, 0.01], [(1, 1)] * 6)
    neck = [v3(0, 0.49, 0.11), v3(0, 0.55, 0.19), v3(0, 0.63, 0.185), v3(0, 0.7, 0.13), v3(0, 0.78, 0.115), v3(0, 0.85, 0.15), v3(0, 0.875, 0.18)]
    tube(mb, neck, [0.055, 0.036, 0.027, 0.0235, 0.022, 0.022, 0.022], 9, [WHITE_] * 7, [Z0] * 7)
    head(mb, v3(0, 0.88, 0.2), (0, -0.12, 1))
    for s in (-1, 1):                                              # folded wings, plumes over the tail
        tube(mb, [v3(s * 0.05, 0.505, 0.09), v3(s * 0.088, 0.475, 0.0), v3(s * 0.07, 0.42, -0.14), v3(s * 0.025, 0.34, -0.3)], [0.03, 0.062, 0.05, 0.006], 8, [shade(WHITE_, f) for f in (1, 0.98, 0.95, 0.9)], [Z0] * 4, squash=[(0.4, 1)] * 4)
        hip, knee, foot = v3(s * 0.035, 0.39, -0.02), v3(s * 0.037, 0.2, -0.045), v3(s * 0.04, 0.01, 0.0)
        tube(mb, [hip, (hip + knee) / 2, knee, foot], [0.016, 0.0085, 0.0085, 0.0065], 6, [WHITE_, LEG, LEG, LEG], [Z0] * 4)
        for a in (-0.5, 0, 0.5, math.pi):
            tube(mb, [foot, foot + v3(math.sin(a) * 0.055, -0.006, math.cos(a) * 0.055)], [0.005, 0.002], 4, [hexc('#c8b23a')] * 2, [Z0] * 2)
    for k in range(5):
        x = 0.012 * (k - 2)
        tube(mb, [v3(x, 0.5, -0.03), v3(x * 1.8, 0.44, -0.2), v3(x * 2.6, 0.35, -0.34)], [0.008, 0.006, 0.0008], 4, [WHITE_] * 3, [Z0] * 3)
    emit('egret', 'solid', 0, mb)
    f = MB()
    body(f, [v3(0, 0.0, 0.17), v3(0, 0.0, 0.12), v3(0, -0.005, 0.0), v3(0, 0.0, -0.12), v3(0, 0.005, -0.24), v3(0, 0.005, -0.31)], [0.03, 0.065, 0.088, 0.07, 0.045, 0.012], [(1, 1), (1, 1), (1, 1), (1, 1), (0.5, 1.2), (0.25, 1.5)])
    tube(f, [v3(0, -0.01, 0.13), v3(0, -0.06, 0.21), v3(0, -0.035, 0.27), v3(0, 0.03, 0.255), v3(0, 0.05, 0.29)], [0.05, 0.034, 0.028, 0.026, 0.024], 9, [WHITE_] * 5, [Z0] * 5)
    head(f, v3(0, 0.05, 0.32), (0, -0.05, 1))
    for s in (-1, 1):
        tube(f, [v3(s * 0.025, -0.03, -0.14), v3(s * 0.02, -0.02, -0.38), v3(s * 0.018, -0.015, -0.56), v3(s * 0.02, -0.03, -0.64)], [0.014, 0.0075, 0.006, 0.0035], 5, [WHITE_, LEG, LEG, hexc('#c8b23a')], [Z0] * 4)
    emit('egretFly', 'solid', 0, f)
    for s, name in ((1, 'egretWingL'), (-1, 'egretWingR')):
        w = MB()
        rows = []
        for i in range(8):
            t = i / 7
            x = 0.62 * t
            fore, chord = 0.1 + 0.07 * math.sin(t * 2.6) - 0.16 * t ** 3, 0.235 - 0.03 * t - 0.09 * t ** 4 + 0.012 * (i % 2)
            rows.append((x, fore, fore - chord * 0.42, fore - chord, 0.03 * math.sin(t * math.pi)))
        for face in (1, -1):
            prev = None
            for i, (x, a, b, c, h) in enumerate(rows):
                tone = shade(WHITE_, (1.0 if face > 0 else 0.86) - 0.05 * (i % 2))
                cur = [w.add(v3(s * x, h + e * face, z), norm(v3(0, face, 0.25 * k)), tone) for z, e, k in ((a, 0.0, 1), (b, 0.011 * (1 - x), 0), (c, 0.0, -0.4))]
                if prev:
                    for k in (0, 1):
                        q = (prev[k], cur[k], cur[k + 1], prev[k + 1])
                        w.quad(*(q if s * face > 0 else q[::-1]))
                prev = cur
        emit(name, 'solid', 0, w)


def hole(emit):
    """Where a fiddler crab lives: a dark round hole with the mud it has carried out in little balls."""
    rng, mb, mud = random.Random(5), MB(), hexc('#6b5138')
    ring, dark = [], [mb.add(v3(math.cos(a) * 0.036, 0.004, math.sin(a) * 0.036), UP, (0.012, 0.009, 0.007)) for a in np.linspace(0, math.tau, 13)[:-1]]
    c = mb.add(v3(0, 0.003, 0), UP, (0.006, 0.005, 0.004))
    for i in range(12):
        mb.tri(c, dark[(i + 1) % 12], dark[i])
    tube(mb, [v3(math.cos(a) * 0.044, 0.004, math.sin(a) * 0.044) for a in np.linspace(0, math.tau, 13)], [0.012] * 13, 5, [shade(mud, 0.8 + 0.25 * (i % 2)) for i in range(13)], [Z0] * 13, cap=False)
    for _ in range(26):
        a, r = rng.uniform(0, math.tau), 0.07 + 0.13 * rng.random() ** 1.5
        sphere(mb, v3(math.cos(a) * r, 0.004, math.sin(a) * r), rng.uniform(0.006, 0.011), shade(mud, rng.uniform(0.85, 1.2)), 5)
    emit('crabHole', 'solid', 0, mb)


def build_life(emit):
    hole(emit); fiddler(emit); egret(emit)
