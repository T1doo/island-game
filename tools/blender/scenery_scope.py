"""The telescope of the lookouts, in three parts that turn against each other (put together in src/game/Places.ts).

scopeStand   feet at y = 0, 0.44 out; legs of varnished timber with brass clamps, a little round tray between them, the hub with
             its ring of degrees up to y = 1.33
scopeFork    turns about Y on the hub: column and the two cheeks that carry the tube at y = 1.44, the lens cap on its chain
scopeTube    pivots at the origin, looks along +Z: glass at z = 0.565, eyepiece at z = -0.47

In place of a picture the uv of every corner say what it is made of: u how much of a metal, v how rough.
"""
import math

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from shore_kit import pipe
from skit import lathe, sphere, torus

BRASS, BRASS_D = hexc('#d3a552'), hexc('#8e6a30')
WOOD, WOOD_D = hexc('#7a4526'), hexc('#54301b')
HIDE, SEAM = hexc('#1f4a4d'), hexc('#d8c49a')
BLACK, GLASS = hexc('#15171a'), hexc('#1c2f52')
Z = rot_x(math.pi / 2)                      # what is turned about Y now lies along +Z


class Kit:
    """One heap of geometry per stuff, put into a single part at the end."""

    def __init__(self):
        self.brass, self.satin, self.wood, self.hide, self.glass, self.black = (MB() for _ in range(6))

    def part(self):
        out = MB()
        for mb, stuff in ((self.brass, (0.95, 0.24)), (self.satin, (0.9, 0.46)), (self.wood, (0.0, 0.36)), (self.hide, (0.0, 0.62)), (self.glass, (0.6, 0.05)), (self.black, (0.1, 0.4))):
            mb.uv = [stuff] * len(mb.v)
            out.merge(mb)
        return out


def knurled(mb, z0, z1, r, col, n=36, M=Z, at=(0, 0, 0)):
    """A ring one takes hold of: fine ridges all round between two smooth lips."""
    lathe(mb, [(r - 0.004, z0 - 0.004), (r + 0.001, z0 - 0.002), (r + 0.001, z0 + 0.002)], 24, col, at=at, M=M)
    lathe(mb, [(r + 0.001, z1 - 0.002), (r + 0.001, z1 + 0.002), (r - 0.004, z1 + 0.004)], 24, col, at=at, M=M)
    rows = []
    for y in (z0 + 0.002, z1 - 0.002):
        row = []
        for j in range(n * 2):
            a = math.tau * j / (n * 2)
            q = r + (0.0012 if j % 2 else -0.0022)
            row.append(mb.add(np.array(at) + M @ v3(q * math.cos(a), y, q * math.sin(a)), M @ v3(math.cos(a), 0, math.sin(a)), shade(col, 1.05 if j % 2 else 0.6)))
        rows.append(row)
    for j in range(n * 2):
        k = (j + 1) % (n * 2)
        mb.quad(rows[0][j], rows[1][j], rows[1][k], rows[0][k])


def screw(mb, p, n, r=0.009):
    """A round screw head with its slot, looking along n."""
    n = norm(np.array(n, dtype=float))
    cylinder(mb, p, p + n * 0.004, r, r * 0.8, 10, BRASS)
    side = norm(np.cross(n, UP if abs(n[1]) < 0.9 else v3(1, 0, 0)))
    box(mb, p + n * 0.0058, (r * 0.75, 0.0008, 0.0012), BRASS_D, M=np.column_stack([side, n, np.cross(side, n)]))


def turned(mb, a, b, prof, col, sides=12):
    """Something turned on a lathe between a and b. prof: (share of the way, radius)."""
    d = b - a
    y = norm(d)
    x = norm(np.cross(y, v3(0.3, 0, 1)))
    M = np.column_stack([x, y, np.cross(x, y)])
    L = float(np.linalg.norm(d))
    lathe(mb, [(r, t * L) for t, r in prof], sides, col, at=a, M=M, cols=[shade(col, 0.9 + 0.2 * ((i * 7) % 5) / 4) for i in range(len(prof))])


def stand(emit):
    k = Kit()
    for i in range(3):
        a = math.tau * i / 3 + 0.5
        R = rot_y(a)
        P = lambda x, y, z: R @ v3(x, y, z)
        top, foot = v3(0, 1.235, 0.075), v3(0, 0.03, 0.435)
        d = norm(foot - top)
        L = float(np.linalg.norm(foot - top))
        n = norm(np.cross(v3(1, 0, 0), d))
        M = R @ np.column_stack([v3(1, 0, 0), -d, -n])
        at = lambda t, x=0.0, o=0.0: R @ (top + d * (L * t) + v3(x, 0, 0) + n * o)
        # two long cheeks above, the leg proper sliding between them
        for sx in (-1, 1):
            box(k.wood, at(0.29, sx * 0.0225), (0.0075, L * 0.275, 0.0165), shade(WOOD, 1.0 + 0.06 * sx), M=M, ch=0.004)
            for t in (0.05, 0.25, 0.42):
                screw(k.brass, at(t, sx * 0.03), R @ v3(sx, 0, 0), 0.0065)
        turned(k.wood, at(0.36), at(0.965), [(0, 0.0135), (0.25, 0.0145), (0.36, 0.0155), (0.375, 0.02), (0.4, 0.021), (0.42, 0.0165), (0.7, 0.0185), (0.86, 0.0155), (0.9, 0.019), (0.93, 0.0195), (0.96, 0.015), (1, 0.0145)], WOOD)
        # clamp with a wing screw, ferrule, spiked foot on a disc
        box(k.brass, at(0.555), (0.034, 0.024, 0.021), BRASS, M=M, ch=0.005)
        cylinder(k.brass, at(0.555, 0, 0.02), at(0.555, 0, 0.046), 0.005, 0.005, 8, BRASS_D)
        for s in (-1, 1):
            c = at(0.555, s * 0.013, 0.054)
            sphere(k.brass, c, 0.011, BRASS, 8, squash=(1, 1, 0.55))
        turned(k.brass, at(0.95), at(1.0), [(0, 0.0165), (0.1, 0.0195), (0.5, 0.0185), (0.9, 0.012), (1, 0.009)], BRASS, 14)
        cylinder(k.satin, R @ foot, P(0, 0.006, 0.442), 0.009, 0.004, 8, BRASS_D)
        lathe(k.brass, [(0.034, 0.0), (0.036, 0.004), (0.03, 0.009), (0.012, 0.014), (0.001, 0.0145)], 18, BRASS, at=P(0, 0, 0.44))
        # brace to the tray
        q = at(0.555, 0, -0.016)
        pipe(k.satin, [q, P(0, 0.622, 0.2), P(0, 0.612, 0.1)], 0.0055, BRASS_D, 7, bend=0.05)
        # hinge under the hub
        box(k.brass, at(0.0), (0.0125, 0.03, 0.014), BRASS, M=M, ch=0.004)
        cylinder(k.brass, at(0.012, -0.036), at(0.012, 0.036), 0.0075, 0.0075, 10, BRASS_D)
        for sx in (-1, 1):
            sphere(k.brass, at(0.012, sx * 0.037), 0.0105, BRASS, 8, squash=(0.7, 1, 1))
    # tray: a turned dish of the same timber with a brass rail
    lathe(k.wood, [(0.001, 0.598), (0.1, 0.598), (0.116, 0.603), (0.118, 0.612), (0.11, 0.616), (0.104, 0.611), (0.001, 0.611)], 28, WOOD, cols=[WOOD_D, WOOD_D, WOOD, shade(WOOD, 1.15), WOOD, shade(WOOD, 0.9), shade(WOOD, 1.05)])
    torus(k.brass, (0, 0.63, 0), 0.109, 0.0032, BRASS, 28, 6)
    for j in range(9):
        c = v3(math.cos(math.tau * j / 9) * 0.109, 0, math.sin(math.tau * j / 9) * 0.109)
        cylinder(k.brass, c + UP * 0.612, c + UP * 0.63, 0.0028, 0.0028, 6, BRASS)
    # a plumb bob over the middle of it
    cylinder(k.hide, v3(0, 1.21, 0), v3(0, 0.735, 0), 0.0016, 0.0016, 5, SEAM)
    lathe(k.brass, [(0.0008, 0.645), (0.004, 0.655), (0.014, 0.69), (0.015, 0.703), (0.011, 0.712), (0.005, 0.716), (0.005, 0.726), (0.007, 0.731), (0.003, 0.737)], 14, BRASS)
    # hub and the ring of degrees
    lathe(k.brass, [(0.001, 1.195), (0.03, 1.2), (0.045, 1.212), (0.05, 1.24), (0.058, 1.262), (0.05, 1.272), (0.047, 1.285), (0.052, 1.29)], 26, BRASS)
    lathe(k.satin, [(0.05, 1.29), (0.082, 1.292), (0.086, 1.297), (0.086, 1.307), (0.082, 1.311), (0.05, 1.312)], 40, mix(BRASS, (0.95, 0.93, 0.86), 0.45))
    lathe(k.brass, [(0.05, 1.311), (0.046, 1.32), (0.044, 1.33), (0.001, 1.33)], 26, BRASS)
    for j in range(36):
        a = math.tau * j / 36
        l = 0.008 if j % 3 == 0 else 0.0045
        box(k.black, v3(math.sin(a) * (0.0805 - l), 1.3118, math.cos(a) * (0.0805 - l)), (0.0006, 0.0006, l), BLACK, M=rot_y(a))
    emit('scopeStand', 'solid', 0, k.part())


def fork(emit):
    k = Kit()
    lathe(k.brass, [(0.04, 1.33), (0.042, 1.336), (0.03, 1.346), (0.024, 1.356), (0.03, 1.366), (0.034, 1.37), (0.001, 1.372)], 24, BRASS)
    # the pointer on the ring of degrees
    box(k.brass, v3(0, 1.3265, 0.06), (0.004, 0.0035, 0.024), BRASS, ch=0.0015)
    # a U of brass, its cheeks closing on the trunnions
    for sx in (-1, 1):
        pipe(k.brass, [v3(0, 1.374, 0), v3(sx * 0.074, 1.374, 0), v3(sx * 0.074, 1.43, 0)], 0.0105, BRASS, 10, bend=0.035, steps=6)
        lathe(k.brass, [(0.001, -0.011), (0.021, -0.011), (0.024, -0.008), (0.024, 0.008), (0.021, 0.011), (0.001, 0.011)], 20, BRASS, at=(sx * 0.074, 1.44, 0), M=rot_z(math.pi / 2))
        cylinder(k.satin, v3(sx * 0.082, 1.44, 0), v3(sx * 0.1, 1.44, 0), 0.007, 0.007, 10, BRASS_D)
        knurled(k.brass, 0.0, 0.011, 0.019, BRASS, 18, M=rot_z(-sx * math.pi / 2), at=(sx * 0.1, 1.44, 0))
        lathe(k.brass, [(0.019, 0.013), (0.012, 0.0165), (0.001, 0.0175)], 18, shade(BRASS, 1.08), at=(sx * 0.1, 1.44, 0), M=rot_z(-sx * math.pi / 2))
    # the handle for turning it slowly
    pipe(k.satin, [v3(-0.03, 1.36, -0.008), v3(-0.052, 1.355, -0.05), v3(-0.062, 1.335, -0.16)], 0.0045, BRASS_D, 8, bend=0.03)
    turned(k.wood, v3(-0.0617, 1.336, -0.155), v3(-0.0665, 1.3245, -0.232), [(0, 0.006), (0.08, 0.0095), (0.3, 0.0125), (0.6, 0.011), (0.85, 0.0135), (0.96, 0.0105), (1, 0.002)], WOOD)
    # the lens cap on its chain, hung from the right-hand knob
    c, face = v3(0.1135, 1.44, 0), rot_z(-math.pi / 2)
    for i in range(9):
        torus(k.brass, c + UP * (-0.012 - 0.0092 * i), 0.0058, 0.0013, BRASS, 10, 5, M=(rot_y(math.pi / 2) if i % 2 else np.eye(3)) @ rot_x(math.pi / 2))
    torus(k.brass, c - UP * 0.093, 0.0065, 0.0016, BRASS, 10, 5, M=face)
    lathe(k.brass, [(0.066, 0.017), (0.0695, 0.016), (0.0705, 0.0), (0.067, -0.004), (0.05, -0.0052), (0.048, -0.0038), (0.02, -0.0045), (0.017, -0.0062), (0.001, -0.0065)][::-1], 30, BRASS, at=c - UP * 0.168, M=rot_z(math.pi / 2))
    lathe(k.hide, [(0.001, -0.001), (0.0665, -0.001), (0.066, 0.017)][::-1], 30, hexc('#5b2430'), at=c - UP * 0.168, M=rot_z(math.pi / 2))
    emit('scopeFork', 'solid', 0, k.part())


def scope(emit):
    k = Kit()
    on = lambda mb, prof, col, sides=28, **kw: lathe(mb, [(r, z) for z, r in prof], sides, col, M=Z, **kw)
    # the barrel in stitched hide between two brass bands
    on(k.hide, [(-0.188, 0.0478), (-0.186, 0.0496), (-0.05, 0.0512), (0.1, 0.0526), (0.262, 0.0542), (0.264, 0.0524)], HIDE, cols=[shade(HIDE, c) for c in (0.7, 1.0, 1.12, 0.96, 1.06, 0.7)])
    for i in range(26):                                         # the seam runs along the underside, thread over thread
        z = -0.176 + 0.0168 * i
        r = 0.0496 + (z + 0.186) * 0.0103
        for s in (-1, 1):
            a, b = v3(s * 0.0042, -r - 0.0004, z), v3(-s * 0.0042, -r - 0.0004, z + 0.0085)
            tube(k.hide, [a, (a + b) / 2 - UP * 0.0012, b], [0.0011] * 3, 4, [SEAM] * 3, [(0, 0)] * 3, cap=False)
    on(k.brass, [(-0.206, 0.044), (-0.204, 0.0535), (-0.2, 0.0555), (-0.188, 0.0555), (-0.184, 0.0535), (-0.182, 0.048)], BRASS)
    on(k.brass, [(0.258, 0.052), (0.26, 0.0575), (0.264, 0.06), (0.274, 0.06), (0.278, 0.0575), (0.29, 0.0575), (0.294, 0.0605), (0.305, 0.0605), (0.309, 0.056)], BRASS)
    # hood: flares, ends in a rolled lip; the glass sits a little inside it
    on(k.brass, [(0.306, 0.0575), (0.35, 0.0582), (0.43, 0.0605), (0.52, 0.0655), (0.548, 0.0675), (0.556, 0.0705), (0.563, 0.071), (0.568, 0.0685), (0.567, 0.0655)], BRASS, 32)
    on(k.black, [(0.567, 0.0655), (0.545, 0.0625), (0.538, 0.058)], BLACK, 32)
    on(k.brass, [(0.538, 0.06), (0.544, 0.0575), (0.544, 0.055), (0.539, 0.053)], BRASS_D, 32)
    on(k.glass, [(0.539, 0.0535), (0.5435, 0.045), (0.5475, 0.032), (0.5498, 0.016), (0.5505, 0.0005)], GLASS, 32, cols=[hexc('#3a2b5e'), GLASS, hexc('#1d3f6b'), hexc('#27577f'), hexc('#2f6a90')])
    # draw tubes, the ring that focuses, the eyepiece with its cup
    on(k.brass, [(-0.206, 0.0415), (-0.3, 0.0405), (-0.302, 0.0425)][::-1], BRASS)
    on(k.satin, [(-0.313, 0.036), (-0.312, 0.0445), (-0.302, 0.0445)], BRASS_D)
    knurled(k.brass, -0.246, -0.222, 0.0475, BRASS, 44)
    on(k.brass, [(-0.4, 0.034), (-0.313, 0.0345)], shade(BRASS, 1.05))
    for z in (-0.335, -0.35, -0.365):                           # marks of how far it is drawn out
        on(k.black, [(z - 0.0007, 0.03435), (z, 0.0348), (z + 0.0007, 0.03435)], BLACK, 20)
    on(k.brass, [(-0.442, 0.034), (-0.44, 0.0375), (-0.412, 0.0385), (-0.404, 0.0375), (-0.4, 0.034)], BRASS)
    on(k.black, [(-0.463, 0.021), (-0.471, 0.027), (-0.473, 0.033), (-0.468, 0.0375), (-0.452, 0.038), (-0.442, 0.036)], BLACK)
    on(k.glass, [(-0.466, 0.0005), (-0.464, 0.013), (-0.462, 0.0215)], GLASS, 20)
    # trunnion band, wheel and worm on the right cheek's side
    on(k.brass, [(-0.022, 0.0505), (-0.02, 0.0565), (-0.016, 0.058), (0.016, 0.058), (0.02, 0.0565), (0.022, 0.0525)], BRASS)
    for sx in (-1, 1):
        cylinder(k.brass, v3(sx * 0.055, 0, 0), v3(sx * 0.068, 0, 0), 0.015, 0.0125, 16, BRASS)
    arc = [v3(0.0505, -0.0 + math.cos(a) * -0.078, math.sin(a) * 0.078) for a in np.linspace(-1.15, 1.15, 15)]
    tube(k.satin, arc, [0.0048] * 15, 6, [BRASS_D] * 15, [(0, 0)] * 15)
    for a in np.linspace(-1.1, 1.1, 27):
        box(k.satin, v3(0.0505, math.cos(a) * -0.0835, math.sin(a) * 0.0835), (0.004, 0.0022, 0.0016), BRASS, M=rot_x(-a))
    for a in (-1.15, 1.15):
        cylinder(k.satin, v3(0.0505, math.cos(a) * -0.078, math.sin(a) * 0.078), v3(0.035, -0.036, math.sin(a) * 0.052), 0.0042, 0.0042, 7, BRASS_D)
    # finder: a small glass on two rings above
    c = v3(0, 0.083, 0)
    on(k.brass, [(-0.135, 0.0105), (-0.133, 0.0135), (-0.118, 0.0135), (-0.112, 0.011), (0.05, 0.0115), (0.06, 0.0145), (0.1, 0.0165), (0.104, 0.0175), (0.107, 0.0165), (0.106, 0.0145)], BRASS, 18, at=c)
    on(k.black, [(-0.134, 0.0105), (-0.131, 0.0075), (-0.13, 0.0005)][::-1], BLACK, 14, at=c)
    on(k.glass, [(0.099, 0.015), (0.1025, 0.008), (0.1035, 0.0005)], GLASS, 16, at=c)
    for z in (-0.075, 0.035):
        on(k.satin, [(z - 0.006, 0.0115), (z - 0.006, 0.0165), (z + 0.006, 0.0165), (z + 0.006, 0.0115)], BRASS_D, 18, at=c)
        cylinder(k.satin, v3(0, 0.048, z), v3(0, 0.069, z), 0.0055, 0.0042, 10, BRASS_D)
        screw(k.brass, v3(0.0165, 0.083, z), (1, 0, 0), 0.0055)
    # maker's plate on the band in front, and the cap on its chain below the hood
    box(k.satin, v3(0, 0.0598, 0.284), (0.017, 0.0008, 0.0045), hexc('#efe3bf'), ch=0.0004)
    for z in (0.2825, 0.2855):
        box(k.black, v3(0, 0.0607, z), (0.0125, 0.0002, 0.0005), BLACK)
    emit('scopeTube', 'solid', 0, k.part())


def build_scope(emit):
    stand(emit); fork(emit); scope(emit)
