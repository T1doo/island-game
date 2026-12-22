"""What belongs to the raft trip down the river: the bamboo raft and its pole (also on the forest lake), the landing under
the forest, the stage near the sea, the bent poles with bamboo bells that hang over the water, and the old trunk that lies
across it.

The game relies on (src/world/RiverTrip.ts, src/game/play/Raft.ts): a raft floats with y = 0 on the water, bow to +Z, its
deck at y = DECK, the raftsman at (0, STAND), two chairs whose seats are at (±0.31, SEAT, CHAIR). The stages have y = 0 on
the water and look at the river along +Z; tops at LAND. A bell pole stands at its origin and hangs its bells at BELL.
"""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, fnoise, hexc, mix, norm, rot_y, shade, tube, v3
from scenery_beach import HARD
from scenery_props import bind
from scenery_tower import beam
from skit import DARK, IRON, ROPE, WARM, lathe, sphere, torus
from wood_kit import OLD, PEELED, bolt, coil_round, deck, fern, pole, rail, stem, vine
from wood_pool import posts, shelter
from wood_treehouse import lantern

DECK, STAND, CHAIR, SEAT = 0.135, -1.15, 0.45, 0.47
LAND = 0.5
BELL = v3(0.0, 2.95, 2.9)
STRAW, GREEN, AGED = hexc('#a98e55'), hexc('#74803f'), hexc('#84693e')
Z0 = (0.0, 0.0)


def bamboo(mb, pts, r, seed, col=STRAW, sides=10, node=0.46, r1=None, open_ends=True, fine=False):
    """A pole as it is cut: a pale bloom under every node, the ring itself dark, stains and green left along it, its ends
    sawn off and hollow."""
    rng = random.Random(seed)
    P = [np.array(p, float) for p in pts]
    if len(P) > 2:                                         # an even curve through the points
        Q = []
        for i in range(len(P) - 1):
            a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
            Q += [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for t in (0, 0.33, 0.67)]
        P = Q + [P[-1]]
    S = [0.0]
    for a, b in zip(P, P[1:]):
        S.append(S[-1] + float(np.linalg.norm(b - a)))
    L = S[-1]
    r1 = r if r1 is None else r1

    def at(s):
        for i in range(len(P) - 1):
            if s <= S[i + 1] or i == len(P) - 2:
                return P[i] + (P[i + 1] - P[i]) * ((s - S[i]) / (S[i + 1] - S[i] or 1))
    marks, s = [(0.0, 1.0, 0.0)], node * rng.uniform(0.25, 0.8)
    while s < L - 0.05:
        marks += [(s - 0.02, 1.0, 0.25), (s, 1.1, 1.0), (s + 0.02, 1.0, -0.5)] if fine else [(s - 0.014, 1.0, 0.3), (s, 1.09, 1.0), (s + 0.014, 1.0, 0.1)]
        s += node * rng.uniform(0.9, 1.1)
    marks = [m for m in marks if m[0] <= L - 0.02] + [(L, 1.0, 0.0)]
    for i in range(len(marks) - 1, 0, -1):                 # bends between two nodes
        a, b = marks[i - 1][0], marks[i][0]
        if len(P) > 2 and b - a > 0.2:
            marks.insert(i, ((a + b) / 2, 0.985, 0.0))
    ref, rings = v3(0.31, 0.92, 0.2), []
    for s, f, k in marks:
        d = norm(at(min(L, s + 0.02)) - at(max(0, s - 0.02)))
        a = norm(ref - d * float(np.dot(ref, d)))
        ref, b, c = a, np.cross(d, a), at(s)
        ring = []
        for j in range(sides):
            t = math.tau * j / sides
            o = a * math.cos(t) + b * math.sin(t)
            streak = fnoise(v3(math.cos(t) * 1.7 + seed, s * 0.5, math.sin(t) * 1.7), 1.0, 2)
            base = mix(mix(col, GREEN, max(0.0, min(0.55, streak * 1.5))), AGED, max(0.0, min(0.7, -streak * 1.6 + 0.1)))
            tone = 1.0 + 0.1 * fnoise(v3(s * 2.2, seed, t), 1.0, 2) - 0.12 * (o[1] < -0.3)
            base = shade(mix(base, hexc('#5d4426'), 0.62 * k) if k > 0 else mix(base, hexc('#efe6c4'), -0.55 * k), tone)
            ring.append(mb.add(c + o * (r + (r1 - r) * s / L) * f, norm(o), base))
        rings.append(ring)
    for u, v in zip(rings, rings[1:]):
        for j in range(sides):
            mb.quad(u[j], u[(j + 1) % sides], v[(j + 1) % sides], v[j])
    for end, ring in ((0, rings[0]), (1, rings[-1])):
        c = at(0 if end == 0 else L)
        d = norm(at(0.02) - at(0)) * -1 if end == 0 else norm(at(L) - at(L - 0.02))
        wall = [mb.add(c + (np.array(mb.v[k]) - c) * 0.74, d, hexc('#e4d6a4')) for k in ring]
        rim = [mb.add(np.array(mb.v[k]), d, hexc('#d9c88f')) for k in ring]
        inner = [mb.add(c + (np.array(mb.v[k]) - c) * 0.72 - d * (0.05 if open_ends else 0.004), d, hexc('#3d2d1a')) for k in ring]
        mid = mb.add(c - d * (0.05 if open_ends else 0.004), d, hexc('#2c2013'))
        for j in range(sides):
            q = (j + 1) % sides
            f = [(rim[j], rim[q], wall[q], wall[j]), (wall[j], wall[q], inner[q], inner[j]), (inner[j], inner[q], mid)]
            for face in f:
                mb.f.append(face if end else face[::-1])


def raft(emit):
    solid, glow = MB(), MB()
    rng = random.Random(5)
    # nine poles, thick ends astern; they were bent over a fire, the bow high, the stern a little
    for k in range(-4, 5):
        x, a = k * 0.15, abs(k)
        up, e = 0.46 - 0.011 * k * k, rng.uniform(-0.05, 0.05)
        bamboo(solid, [v3(x, 0.17 - 0.004 * k * k, -2.5 + e + 0.03 * a), v3(x, 0.075, -1.95), v3(x, 0.05, -1.2), v3(x, 0.05, 0.2), v3(x, 0.055, 1.35), v3(x * 0.99, 0.15, 1.95), v3(x * 0.96, up, 2.55 + e)],
               0.0745, 11 + k * 3, sides=9, node=0.52, r1=0.064, fine=True)
    ends = []
    for z, y, r in ((-2.1, 0.185, 0.03), (-1.62, 0.15, 0.034), (-0.42, 0.146, 0.034), (0.98, 0.15, 0.034), (1.92, 0.24, 0.03), (2.32, 0.385, 0.026)):
        half = 0.75 if z < 1.5 else 0.7
        bamboo(solid, [v3(-half, y, z), v3(half, y, z)], r, int(z * 100) + 700, AGED, 7, 0.34)
        ends.append((z, y))
        for k in range(-4, 5):                             # every pole is tied to it, crosswise
            for s in (-1, 1):
                x = k * 0.15
                a, b = v3(x - 0.055 * s, y - 0.055, z + 0.043), v3(x + 0.055 * s, y - 0.055, z - 0.043)
                m = v3(x, y + r + 0.007, z)
                tube(solid, [a, (a + m) / 2 + UP * 0.024, (b + m) / 2 + UP * 0.024, b], [0.008] * 4, 4, [shade(ROPE, 0.78 + 0.16 * ((k + s) % 2))] * 4, [Z0] * 4, cap=False)
    # low rails to keep things aboard, lashed on short uprights
    for s in (-1, 1):
        bamboo(solid, [v3(s * 0.69, 0.3, -1.6), v3(s * 0.69, 0.3, 0.98)], 0.021, 40 + s, GREEN, 7, 0.36)
        for z in (-1.62, -0.42, 0.98):
            bamboo(solid, [v3(s * 0.69, 0.12, z), v3(s * 0.69, 0.345, z)], 0.019, int(z * 9) + 60 + s, AGED, 6, 0.3)
            bind(solid, v3(s * 0.69, 0.3, z), UP, 0.021, 3, 0.006)
    # a mat of split cane where the raftsman stands
    for i in range(17):
        z = STAND - 0.36 + i * 0.045
        t = 0.9 + 0.16 * rng.random()
        box(solid, v3(0, 0.1295, z), (0.47, 0.0055, 0.0195), shade(mix(STRAW, AGED, rng.random() * 0.7), t), ch=0)
    for x in (-0.36, 0, 0.36):
        tube(solid, [v3(x, 0.137 + 0.004 * (i % 2), STAND - 0.375 + i * 0.045) for i in range(18)], [0.005] * 18, 4, [shade(ROPE, 0.85)] * 18, [Z0] * 18, cap=False)
    # two reclining chairs of cane, looking ahead
    for sx in (-1, 1):
        c = sx * 0.31
        for x in (c - 0.235, c + 0.235):
            bamboo(solid, [v3(x, 0.12, CHAIR + 0.22), v3(x, SEAT + 0.19, CHAIR + 0.2)], 0.017, int(x * 99) + 91, AGED, 6, 0.2)
            bamboo(solid, [v3(x, 0.12, CHAIR - 0.2), v3(x, SEAT + 0.02, CHAIR - 0.22), v3(x, SEAT + 0.55, CHAIR - 0.42)], 0.018, int(x * 99) + 191, AGED, 6, 0.24)
            bamboo(solid, [v3(x, SEAT + 0.2, CHAIR + 0.27), v3(x, SEAT + 0.215, CHAIR - 0.3)], 0.021, int(x * 99) + 291, STRAW, 6, 0.25)
            bamboo(solid, [v3(x, 0.27, CHAIR + 0.23), v3(x, 0.27, CHAIR - 0.23)], 0.012, int(x * 99) + 391, AGED, 6, 0.25)
            bind(solid, v3(x, SEAT + 0.2, CHAIR + 0.2), v3(0, 0, 1), 0.021, 3, 0.006)
        for z in (CHAIR + 0.2, CHAIR - 0.22):
            bamboo(solid, [v3(c - 0.25, SEAT - 0.035, z), v3(c + 0.25, SEAT - 0.035, z)], 0.017, int(z * 77) + sx, AGED, 6, 0.2)
        for i in range(11):                                # seat and back of split cane
            z = CHAIR + 0.225 - i * 0.043
            box(solid, v3(c, SEAT - 0.012 - 0.008 * math.sin(i / 10 * math.pi), z), (0.222, 0.005, 0.018), shade(mix(STRAW, AGED, rng.random() * 0.6), 0.95 + 0.12 * rng.random()), ch=0)
        for i in range(11):
            t = i / 10
            y, z = SEAT + 0.07 + 0.46 * t, CHAIR - 0.225 - 0.185 * t
            M = np.column_stack([v3(1, 0, 0), norm(v3(0, 0.9, -0.38)), norm(v3(0, 0.38, 0.9))])
            box(solid, v3(c, y, z), (0.222, 0.018, 0.005), shade(mix(STRAW, AGED, rng.random() * 0.6), 0.95 + 0.12 * rng.random()), M=M, ch=0)
        bamboo(solid, [v3(c - 0.26, SEAT + 0.55, CHAIR - 0.42), v3(c + 0.26, SEAT + 0.55, CHAIR - 0.42)], 0.02, 61 + sx, STRAW, 6, 0.24)
    # a creel tied to the rail, a coil of rope, the lantern on its rod over the bow
    cx, cz = -0.5, -0.68
    P = [(0.09, 0.135), (0.125, 0.19), (0.13, 0.27), (0.1, 0.34), (0.075, 0.37), (0.088, 0.395)]
    lathe(solid, P, 16, AGED, at=(cx, 0, cz), cols=[shade(AGED, f) for f in (0.7, 0.95, 1.1, 0.95, 0.85, 1.1)], cap=True)
    for i in range(10):
        a = i * math.tau / 10
        for tw in (-1, 1):
            tube(solid, [v3(cx + math.cos(a + tw * 0.2 * j) * (P[j][0] + 0.003), P[j][1], cz + math.sin(a + tw * 0.2 * j) * (P[j][0] + 0.003)) for j in range(5)], [0.004] * 5, 3, [shade(STRAW, 0.9 + 0.1 * tw)] * 5, [Z0] * 5, cap=False)
    coil_round(solid, (0.48, 0.17, -0.72), 0.1, 4, 0.013)
    rod = [v3(-0.55, 0.1, 1.35), v3(-0.55, 0.9, 1.45), v3(-0.54, 1.45, 1.72), v3(-0.52, 1.62, 2.1)]
    bamboo(solid, rod, 0.018, 81, GREEN, 8, 0.3, r1=0.009, open_ends=False)
    bind(solid, v3(-0.55, 0.16, 1.36), UP, 0.019, 4, 0.006)
    lantern(solid, glow, v3(-0.52, 1.3, 2.08), 1.05, 0.08)
    emit('bambooRaft', 'solid', 0, solid, **HARD); emit('bambooRaft', 'glow', 0, glow)
    p = MB()
    bamboo(p, [v3(0, 0, 0), v3(0, 3.7, 0)], 0.026, 23, GREEN, 9, 0.38, r1=0.019)
    emit('raftPole', 'solid', 0, p, **HARD)


def mooring(wood, solid, x, z, top, foot=-1.6, turns=5):
    pole(wood, v3(x, foot, z), v3(x, top, z), 0.095, shade(DARK, 1.25), 0.085, 10, 0.004, x, 3)
    sphere(wood, v3(x, top, z), 0.088, shade(OLD, 0.9), 10, squash=(1, 0.5, 1))
    coil_round(solid, (x, LAND + 0.3, z), 0.09, turns, 0.02)


def spare_poles(wood, solid, x, z):
    """A trestle against the back rail with punting poles in it, and straw hats on pegs."""
    for s in (-1, 1):
        beam(wood, v3(x + s * 0.55, LAND, z), v3(x + s * 0.55, LAND + 1.75, z), 0.035, 0.035, shade(DARK, 1.4), ch=0.008)
        beam(wood, v3(x + s * 0.55, LAND, z + 0.4), v3(x + s * 0.55, LAND + 1.1, z + 0.02), 0.026, 0.03, shade(DARK, 1.4), ch=0.008)
    for y in (0.35, 1.45):
        beam(wood, v3(x - 0.62, LAND + y, z + 0.03), v3(x + 0.62, LAND + y, z + 0.03), 0.028, 0.035, shade(WARM, 0.9), ch=0.008)
    for i in range(4):
        q = x - 0.36 + i * 0.17
        bamboo(solid, [v3(q, LAND + 0.01, z + 0.2), v3(q + 0.05 * (i - 1.5), LAND + 3.0 - 0.2 * (i % 3), z - 0.06)], 0.024, 300 + i, (GREEN, STRAW, AGED, GREEN)[i], 8, 0.36, r1=0.018)
    for i, q in enumerate((0.3, 0.47)):
        c = v3(x + q, LAND + 1.32 - 0.34 * i, z + 0.085 + 0.02 * i)
        cylinder(solid, c + v3(0, 0.03, -0.05), c + v3(0, 0.05, 0.06), 0.01, 0.01, 6, hexc('#b98146'))
        # (a hat hangs flat against the poles, its crown towards the river)
        M = np.column_stack([v3(1, 0, 0), v3(0, 0.1, 1) / math.hypot(0.1, 1), v3(0, -1, 0.1) / math.hypot(0.1, 1)])
        lathe(solid, [(0.205, -0.006), (0.2, 0.004), (0.13, 0.012), (0.088, 0.02), (0.08, 0.075), (0.045, 0.1), (0.0, 0.104)], 22, STRAW, at=c, cols=[shade(STRAW, f) for f in (0.8, 0.95, 1.05, 0.7, 1.0, 1.1, 1.05)], M=M)
        lathe(solid, [(0.0905, 0.022), (0.0855, 0.045)], 22, hexc('#b8452f' if i else '#27788a'), at=c, M=M)


def landing(emit):
    """听竹渡: a deck along the bank, a shingled shelter with a bench, mooring posts, spare poles. +X is upstream."""
    rng = random.Random(9)
    wood, solid, glow, bloom = MB(), MB(), MB(), MB()
    X, Z = 3.5, 1.5
    posts(wood, solid, (-3.3, -1.1, 1.1, 3.3), (-1.3, 1.3), LAND - 0.26, -1.8)
    for z in (-1.3, 1.3):
        beam(wood, v3(-X, LAND - 0.18, z), v3(X, LAND - 0.18, z), 0.055, 0.075, shade(DARK, 1.2), ch=0.012)
    for x in np.linspace(-3.4, 3.4, 9):
        beam(wood, v3(x, LAND - 0.09, -1.45), v3(x, LAND - 0.09, 1.45), 0.03, 0.036, shade(DARK, 1.25), ch=0)
    deck(wood, solid, [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], LAND, 21, w=0.16, joints=(-1.3, 0.0, 1.3))
    for (ax, az), (bx, bz) in (((-X, Z), (X, Z)), ((-X, -Z), (X, -Z)), ((X, -Z), (X, Z)), ((-X, -Z), (-X, Z))):
        o = v3(0, 0, math.copysign(1, az)) if az == bz else v3(math.copysign(1, ax), 0, 0)
        beam(wood, v3(ax, LAND - 0.08, az) + o * 0.018, v3(bx, LAND - 0.08, bz) + o * 0.018, 0.019, 0.08, shade(DARK, 1.6), ch=0.006)
    # two broad steps up to the path at the back
    for k in range(1, 3):
        for dz in (-0.076, 0.076):
            box(wood, v3(0.95, LAND + 0.17 * k - 0.024, -Z - 0.16 - 0.3 * (k - 1) + dz), (0.8, 0.024, 0.072), shade(WARM, 0.88 + 0.07 * k), ch=0.008)
        for x in (0.25, 1.65):
            box(wood, v3(x, LAND + 0.17 * k - 0.38, -Z - 0.16 - 0.3 * (k - 1)), (0.04, 0.33, 0.13), shade(DARK, 1.2), ch=0.008)
    e, F = 0.09, lambda x, z: v3(x, LAND, z)
    rail(wood, solid, F(X - e, -Z + e), F(X - e, Z - e), 31)
    rail(wood, solid, F(-X + e, -Z + e), F(-X + e, Z - e), 32)
    rail(wood, solid, F(1.85, -Z + e), F(X - e, -Z + e), 33, posts=(True, False))
    rail(wood, solid, F(-X + e, -Z + e), F(-3.3 + 0.25, -Z + e), 34, posts=(False, False))
    house, lit = MB(), MB()
    bits = MB()
    shelter(house, bits, lit, rng)
    t = v3(-2.45, LAND - 0.45, -1.42)
    wood.merge(house, t=t); solid.merge(bits, t=t); glow.merge(lit, t=t)
    spare_poles(wood, solid, 2.62, -1.16)
    mooring(wood, solid, 2.75, Z + 0.1, LAND + 0.62)
    mooring(wood, solid, -2.75, Z + 0.1, LAND + 1.3)
    p = v3(-2.75, LAND + 1.36, Z + 0.1)
    lathe(solid, [(0.0, 0.0), (0.09, 0.0), (0.085, 0.025), (0.0, 0.03)], 12, IRON, at=p - UP * 0.03)
    lantern(solid, glow, p + UP * 0.13, 1.15, 0.01)
    for q, s in ((v3(-3.9, 0.35, -1.0), 0.6), (v3(3.95, 0.4, -0.9), 0.55), (v3(-0.9, 0.55, -1.95), 0.5), (v3(2.4, 0.6, -1.95), 0.6)):
        fern(bloom, rng, q, s, 9)
    vine(bloom, rng, [v3(-0.62, LAND, -1.5), v3(-0.6, LAND + 1.0, -1.49), v3(-0.66, LAND + 2.0, -1.5), v3(-1.1, LAND + 2.42, -1.5), v3(-2.0, LAND + 2.5, -1.5)], 0.012, 46, 0.08, [hexc('#e0479a'), hexc('#f7b7d5')])
    emit('raftLanding', 'tri-wood', 0, wood, **HARD); emit('raftLanding', 'solid', 0, solid, **HARD); emit('raftLanding', 'glow', 0, glow); emit('raftLanding', 'solid-deco', 0, bloom)


def stage(emit):
    """潮音渡: where the trip ends. A low stage with a gate of two poles that carries the name, a bench and a rail."""
    rng = random.Random(19)
    wood, solid, glow = MB(), MB(), MB()
    X, Z = 2.7, 1.25
    posts(wood, solid, (-2.5, 0.0, 2.5), (-1.05, 1.05), LAND - 0.26, -1.4)
    for z in (-1.05, 1.05):
        beam(wood, v3(-X, LAND - 0.18, z), v3(X, LAND - 0.18, z), 0.055, 0.075, shade(DARK, 1.2), ch=0.012)
    for x in np.linspace(-2.6, 2.6, 7):
        beam(wood, v3(x, LAND - 0.09, -1.2), v3(x, LAND - 0.09, 1.2), 0.03, 0.036, shade(DARK, 1.25), ch=0)
    deck(wood, solid, [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], LAND, 27, w=0.16, joints=(-1.05, 0.0, 1.05))
    for (ax, az), (bx, bz) in (((-X, Z), (X, Z)), ((-X, -Z), (X, -Z)), ((X, -Z), (X, Z)), ((-X, -Z), (-X, Z))):
        o = v3(0, 0, math.copysign(1, az)) if az == bz else v3(math.copysign(1, ax), 0, 0)
        beam(wood, v3(ax, LAND - 0.08, az) + o * 0.018, v3(bx, LAND - 0.08, bz) + o * 0.018, 0.019, 0.08, shade(DARK, 1.6), ch=0.006)
    for dz in (-0.076, 0.076):                             # one step down to the sand behind
        box(wood, v3(0, LAND - 0.2, -Z - 0.17 + dz), (0.85, 0.024, 0.072), shade(WARM, 0.92), ch=0.008)
    for x in (-0.7, 0.7):
        box(wood, v3(x, LAND - 0.42, -Z - 0.17), (0.04, 0.2, 0.13), shade(DARK, 1.2), ch=0.008)
    e, F = 0.09, lambda x, z: v3(x, LAND, z)
    rail(wood, solid, F(X - e, -Z + e), F(X - e, Z - e), 41)
    rail(wood, solid, F(-X + e, -Z + e), F(-X + e, Z - e), 42)
    rail(wood, solid, F(1.15, -Z + e), F(X - e, -Z + e), 43, posts=(False, False))
    rail(wood, solid, F(-X + e, -Z + e), F(-1.15, -Z + e), 44, posts=(False, False))
    # the gate over the way ashore
    for s in (-1, 1):
        pole(wood, v3(s * 1.08, -0.6, -Z + e), v3(s * 1.0, LAND + 2.75, -Z + e), 0.075, OLD, 0.06, 10, 0.006, s + 3, 4)
        sphere(wood, v3(s * 1.0, LAND + 2.75, -Z + e), 0.062, OLD, 9, squash=(1, 0.5, 1))
    pole(wood, v3(-1.5, LAND + 2.55, -Z + e), v3(1.5, LAND + 2.6, -Z + e), 0.062, PEELED, 0.055, 10, 0.012, 2.2, 6)
    for s in (-1, 1):
        bind(solid, v3(s * 1.0, LAND + 2.57, -Z + e), v3(1, 0, 0), 0.075, 5, 0.014)
        cylinder(solid, v3(s * 0.42, LAND + 2.2, -Z + e + 0.01), v3(s * 0.42, LAND + 2.55, -Z + e + 0.01), 0.007, 0.007, 5, IRON)
    box(wood, v3(0, LAND + 2.09, -Z + e + 0.01), (0.54, 0.135, 0.022), shade(WARM, 0.86), ch=0.012)
    lantern(solid, glow, v3(1.36, LAND + 2.12, -Z + e), 1.1, 0.2)
    mooring(wood, solid, 2.1, Z + 0.1, LAND + 0.6)
    mooring(wood, solid, -2.1, Z + 0.1, LAND + 0.6)
    # a bench along the upstream rail
    for k, x in enumerate((2.02, 2.14, 2.26)):
        box(wood, v3(x, LAND + 0.43, -0.05), (0.054, 0.02, 0.78), shade(WARM, (0.95, 1.02, 0.9)[k]), ch=0.008)
    for z in (-0.65, 0.55):
        for x in (2.03, 2.25):
            box(wood, v3(x, LAND + 0.2, z), (0.03, 0.21, 0.03), shade(DARK, 1.3), ch=0.006)
        box(wood, v3(2.14, LAND + 0.385, z), (0.15, 0.025, 0.03), shade(DARK, 1.3), ch=0.006)
    emit('raftStage', 'tri-wood', 0, wood, **HARD); emit('raftStage', 'solid', 0, solid, **HARD); emit('raftStage', 'glow', 0, glow)


def bells(emit):
    solid = MB()
    path = [v3(0, -0.9, -0.12), v3(0, 0.4, -0.02), v3(0, 1.7, 0.35), v3(0, 2.75, 1.15), v3(0, 3.18, 2.1), BELL + v3(0, 0.05, 0.1)]
    bamboo(solid, path, 0.045, 501, GREEN, 9, 0.38, r1=0.014, open_ends=False)
    bamboo(solid, [v3(0.42, -0.8, -0.5), v3(0.04, 1.05, 0.1)], 0.028, 502, AGED, 8, 0.36)
    bamboo(solid, [v3(-0.42, -0.8, -0.5), v3(-0.04, 1.05, 0.1)], 0.028, 503, AGED, 8, 0.36)
    bind(solid, v3(0, 1.02, 0.12), UP, 0.055, 6, 0.012)
    bind(solid, BELL + v3(0, 0.055, 0.0), v3(0, -0.12, 1), 0.017, 4, 0.006)
    rng = random.Random(3)
    for i in range(16):                                    # some leaves were left on the tip
        c = v3(0, 2.75, 1.15) + (BELL - v3(0, 2.75, 1.15)) * rng.uniform(0.1, 1.0) + UP * 0.2
        d = norm(v3(rng.uniform(-1, 1), rng.uniform(-0.7, 0.4), rng.uniform(-0.2, 1)))
        s = norm(np.cross(d, UP)) * 0.012
        L = rng.uniform(0.13, 0.22)
        g = shade(hexc('#7d9a44'), rng.uniform(0.8, 1.2))
        n = norm(np.cross(s, d))
        k = [solid.add(c, n, g), solid.add(c + d * L * 0.4 + s, n, g), solid.add(c + d * L - UP * 0.03, n, shade(g, 1.1)), solid.add(c + d * L * 0.4 - s, n, g)]
        solid.quad(*k); solid.quad(*k[::-1])
    emit('bellPole', 'solid', 0, solid, **HARD)
    # what swings: hangs from its origin, a small bronze bell with four tubes of bamboo round it, a red ribbon
    b = MB()
    tube(b, [v3(0, 0, 0), v3(0, -0.36, 0)], [0.006, 0.006], 5, [ROPE] * 2, [Z0] * 2, cap=False)
    lathe(b, [(0.0, -0.33), (0.13, -0.345), (0.135, -0.362), (0.0, -0.37)], 18, hexc('#a97c45'), at=(0, 0, 0))
    BR = hexc('#c79a3c')
    lathe(b, [(0.0, -0.4), (0.03, -0.405), (0.05, -0.44), (0.058, -0.51), (0.078, -0.57), (0.074, -0.572), (0.05, -0.52), (0.0, -0.47)], 18, BR, at=(0, 0, 0), cols=[shade(BR, f) for f in (0.9, 1.0, 1.1, 1.0, 1.2, 0.8, 0.5, 0.4)])
    sphere(b, v3(0, -0.575, 0), 0.016, shade(BR, 0.7), 8)
    cylinder(b, v3(0, -0.36, 0), v3(0, -0.41, 0), 0.005, 0.005, 5, IRON)
    for i in range(5):
        a = i * math.tau / 5 + 0.3
        x, z, L = math.cos(a) * 0.112, math.sin(a) * 0.112, 0.3 + 0.055 * ((i * 2) % 5)
        cylinder(b, v3(x, -0.35, z), v3(x, -0.42, z), 0.003, 0.003, 4, ROPE)
        bamboo(b, [v3(x, -0.41, z), v3(x, -0.41 - L, z)], 0.017, 520 + i, STRAW, 8, 0.17)
    for f in (1, -1):
        pts = [(0.0, -0.59), (0.012, -0.7), (-0.01, -0.82), (0.012, -0.94), (0.0, -1.02)]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            q = [b.add(v3(x - 0.028 * s, y, x * 1.2), v3(0, 0, f), shade(hexc('#c8332b'), 1.0 + 6 * x)) for x, y, s in ((x0, y0, 1), (x0, y0, -1), (x1, y1, -1), (x1, y1, 1))]
            b.f.append(tuple(q[::-1] if f > 0 else q))
    emit('riverBell', 'solid', 0, b, **HARD)


def trunk(emit):
    """An old giant that fell across: along X, its underside about 1.42 over the water in the middle, low enough to have to duck.
    The root end lies on +X. People have flattened its top and walk over it."""
    rng = random.Random(12)
    bark, wood, bloom, solid = MB(), MB(), MB(), MB()
    path = [(6.6, 1.35, 0.0), (5.2, 1.62, 0.02), (2.6, 1.82, 0.05), (0.0, 1.86, 0.0), (-2.6, 1.84, -0.06), (-5.0, 1.72, -0.12), (-7.2, 1.42, 0.05), (-9.4, 1.02, 0.4), (-11.0, 0.86, 0.6)]
    P, R = stem(bark, path, [0.7, 0.54, 0.46, 0.42, 0.39, 0.37, 0.33, 0.27, 0.2], 18, 8, 0.13, 7, 5, moss=1.4)
    for a in range(9):                                     # the torn-out roots
        t = a * math.tau / 9 + rng.uniform(-0.2, 0.2)
        d = v3(0.35, math.sin(t), math.cos(t))
        q = v3(6.5, 1.35, 0)
        L = rng.uniform(0.7, 1.25)
        stem(bark, [q + d * 0.3, q + d * (0.3 + 0.5 * L) + v3(0.15, 0, 0), q + d * (0.3 + L) + v3(rng.uniform(0.1, 0.5), rng.uniform(-0.2, 0.2), 0)], [0.17, 0.1, 0.03], 7, a, 0.12, 3, 3, moss=0.6)
    for x, d, L, r in ((-3.6, v3(-0.3, 0.6, 0.8), 0.7, 0.1), (1.5, v3(0.2, 0.35, -0.95), 0.6, 0.09), (-5.4, v3(-0.4, 0.8, -0.5), 0.9, 0.08), (-8.6, v3(-0.6, 0.35, -0.8), 1.5, 0.12), (-9.8, v3(-0.7, 0.5, 0.7), 1.3, 0.1)):
        p = v3(x, 1.75 if x > -6 else 1.1, 0 if x > -6 else 0.35) + d * 0.2
        stem(bark, [p, p + d * L * 0.6, p + d * L + UP * 0.05], [r, r * 0.8, r * 0.6], 8, x, 0.08, 4, 2, moss=0.8)
    # treads pegged on to its top, a hand line on one side
    top = lambda x: float(np.interp(x, [-6.8, -5.0, -2.6, 0.0, 2.6, 5.2, 6.6], [1.6, 1.98, 2.23, 2.28, 2.27, 2.14, 2.01]))
    for i in range(33):
        x = -5.6 + i * 0.335
        box(wood, v3(x, top(x) + 0.028, 0.0), (0.145, 0.026, 0.4 + rng.uniform(-0.03, 0.03)), shade(WARM, rng.uniform(0.75, 0.95)), M=rot_y(rng.uniform(-0.03, 0.03)), ch=0.008)
    line = []
    for x in (-5.4, -3.3, -1.1, 1.1, 3.3, 5.2):
        a, b = v3(x, top(x) - 0.12, 0.36), v3(x + 0.02, top(x) + 0.98, 0.46)
        pole(wood, a, b, 0.036, OLD, 0.03, 8, 0.008, x, 2)
        sphere(wood, b, 0.034, OLD, 8, squash=(1, 0.5, 1))
        line.append(b - UP * 0.05)
    for a, b in zip(line, line[1:]):
        tube(solid, [a + (b - a) * k / 8 - UP * 0.1 * 4 * (k / 8) * (1 - k / 8) for k in range(9)], [0.014] * 9, 6, [shade(ROPE, 0.85 + 0.15 * (k % 2)) for k in range(9)], [Z0] * 9, cap=False)
    for x in (-5.1, -3.9, -2.3, -0.6, 0.9, 2.4, 4.0, 5.4):
        s = -1 if int(x * 10) % 2 else 1
        fern(bloom, rng, v3(x, top(x) - 0.22, s * 0.36), rng.uniform(0.35, 0.55), 8)
    for x, L in ((-3.0, 0.55), (-1.7, 0.75), (0.5, 0.5), (1.9, 0.8), (3.1, 0.6)):
        vine(bloom, rng, [v3(x, 1.75, -0.4), v3(x + 0.05, 1.75 - L * 0.5, -0.44), v3(x, 1.75 - L, -0.42)], 0.01, int(14 * L), 0.09, None, 1.0)
    emit('riverTrunk', 'bark', 0, bark); emit('riverTrunk', 'tri-wood', 0, wood, **HARD); emit('riverTrunk', 'solid', 0, solid, **HARD); emit('riverTrunk', 'solid-deco', 0, bloom)


def build_river(emit):
    raft(emit); landing(emit); stage(emit); bells(emit); trunk(emit)
