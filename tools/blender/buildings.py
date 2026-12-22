"""Island buildings: thatched stilt hut, fisherman's shed, lookout pavilion, beach bar.

Every building is something you can walk into: a plank deck on joists, framed walls with real door and window
openings, a layered thatch roof on rafters, stairs with treads you climb one by one, and furniture inside.

Geometry only; the surfaces are textured at runtime with tiling photographed materials (kinds `tri-thatch`,
`tri-bamboo`, `tri-wood`, projected from three sides in object space), so vertex colours here are just tints:
white keeps the texture as is, grey darkens it. Cloth, glass and painted things use the plain `solid` kind.
All buildings are axis aligned, front towards +Z, origin on the ground at the centre.

Alongside the meshes each building records its collision as boxes (floors, treads, walls, furniture); they are
written to src/world/buildings.gen.ts and registered with World.addBlock by src/world/Scenery.ts.
"""
import json
import math
import os
import random

import numpy as np

from kit import MB, box, cylinder, hexc, norm, shade, tube, v3

UP = v3(0, 1, 0)
WHITE = (1.0, 1.0, 1.0)
WARM = (1.0, 0.94, 0.84)
DIM = (0.74, 0.7, 0.66)
DARK = (0.55, 0.52, 0.5)

LINEN = hexc('#efe6d2')
TEAL = hexc('#2f8f8a')
CORAL = hexc('#d8644a')
MUSTARD = hexc('#d9a441')
INDIGO = hexc('#34507a')
CLAY = hexc('#b5673f')
GLASS_G = hexc('#4f8a5b')
GLASS_A = hexc('#b9772b')
IRON = hexc('#2b2a29')
CREAM = hexc('#f4ecd8')
RED = hexc('#c8392f')


class Site:
    """Mesh buffers and collision boxes of one building."""

    def __init__(self, seed):
        self.planks, self.bamboo, self.thatch, self.solid = MB(), MB(), MB(), MB()
        self.blocks, self.floors = [], []
        self.rng = random.Random(seed)

    def block(self, x0, x1, z0, z1, y0, y1):
        """A solid box: stand on its top, stopped by its sides."""
        self.blocks.append([round(v, 3) for v in (min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1), y0, y1)])

    def floor(self, x0, x1, z0, z1, y):
        """A wooden floor (also a block down to the ground, so nobody walks under it)."""
        self.floors.append([round(v, 3) for v in (x0, x1, z0, z1, y)])
        self.block(x0, x1, z0, z1, -3.0, y)

    def emit(self, name, emit):
        emit(name, 'tri-wood', 0, self.planks, custom_normals=False, sharp_angle=40)
        emit(name, 'tri-bamboo', 0, self.bamboo, custom_normals=False, sharp_angle=40)
        emit(name, 'tri-thatch', 0, self.thatch, custom_normals=False, sharp_angle=40)
        emit(name, 'solid', 0, self.solid, custom_normals=False, sharp_angle=40)


# ------------------------------------------------------------------ primitives
def obox(mb, c, ex, ez, half, col, top_col=None):
    """Box with its X axis along ex and its Z axis along ez (made square to ex); its Y axis comes out pointing up."""
    ex = norm(np.array(ex, dtype=float))
    ez = np.array(ez, dtype=float)
    ez = norm(ez - ex * float(np.dot(ez, ex)))
    ey = np.cross(ez, ex)
    if ey[1] < 0:
        ex, ey = -ex, -ey
    box(mb, c, half, col, M=np.column_stack([ex, ey, ez]), top_col=top_col)


def beam(mb, p0, p1, w, h, col):
    """Squared timber from p0 to p1, w wide and h deep."""
    p0, p1 = np.array(p0, dtype=float), np.array(p1, dtype=float)
    d = p1 - p0
    L = float(np.linalg.norm(d))
    side = np.cross(UP, d)
    side = v3(1, 0, 0) if float(np.linalg.norm(side)) < 1e-6 else norm(side)
    ex = norm(side)
    ez = d / L
    ey = np.cross(ez, ex)
    box(mb, (p0 + p1) / 2, (w / 2, h / 2, L / 2), col, M=np.column_stack([ex, ey, ez]))


def pole(mb, p0, p1, r, col, sides=7):
    cylinder(mb, p0, p1, r, r * 0.9, sides, col)


def ball(mb, c, r, col, squash=(1.0, 1.0, 1.0), rings=5, sides=8):
    """Low ellipsoid: radius r scaled by squash along x, y, z."""
    pts, radii = [], []
    for i in range(rings + 1):
        a = math.pi * i / rings
        pts.append(np.array(c, dtype=float) + v3(0, -math.cos(a) * r * squash[1], 0))
        radii.append(max(0.004, math.sin(a) * r))
    tube(mb, pts, radii, sides, [shade(col, 0.8 + 0.25 * i / rings) for i in range(rings + 1)], [(0.0, 0.0)] * (rings + 1), cap=False,
         start_normal=v3(1, 0, 0), squash=[(squash[0], squash[2])] * (rings + 1))


# ------------------------------------------------------------------ thatch
def fringe(mb, rng, p0, p1, down, nrm, thick, tint, step=0.12, long=1.0, both=True):
    """Ragged ends of the straw hanging past a course's lower edge, from p0 to p1: flat tapering blades, two-sided."""
    p0, p1 = np.array(p0, dtype=float), np.array(p1, dtype=float)
    L = float(np.linalg.norm(p1 - p0))
    if L < 0.05:
        return
    along = (p1 - p0) / L
    n = max(1, int(L / step))
    for i in range(n):
        u = (i + 0.5 + rng.uniform(-0.3, 0.3)) / n
        tl = rng.uniform(0.08, 0.28) * long
        droop = rng.uniform(0.0, 0.5) if both else rng.uniform(-0.02, 0.16)
        ez = norm(down * math.cos(droop) - nrm * math.sin(droop))
        w = rng.uniform(0.02, 0.05)
        base = p0 + along * (u * L) - ez * 0.06 + nrm * thick * (rng.uniform(-0.5, 0.35) if both else rng.uniform(0.1, 0.5))
        tip = base + ez * (tl + 0.06)
        up = norm(np.cross(along, ez))
        if float(np.dot(up, nrm)) < 0:
            up = -up
        col = shade(tint, rng.uniform(0.72, 1.05))
        quad = [base - along * w, base + along * w, tip + along * w * 0.45, tip - along * w * 0.45]
        flip = float(np.dot(np.cross(quad[1] - quad[0], quad[2] - quad[0]), up)) < 0
        for nn, c2, rev in ((up, col, flip), (-up, shade(col, 0.6), not flip))[:2 if both else 1]:
            ids = [mb.add(q, nn, c2) for q in quad]
            mb.quad(*(ids[::-1] if rev else ids))


def thatch_plane(mb, rng, top_mid, along, down, length, run, courses, thick=0.15, tint=WHITE):
    """One rectangular roof slope laid in overlapping courses, each a slab whose lower edge stands proud and frays."""
    along, down = norm(np.array(along, dtype=float)), norm(np.array(down, dtype=float))
    nrm = np.cross(down, along)
    if nrm[1] < 0:
        nrm = -nrm
    clen = run / courses
    bundles(mb, rng, np.array(top_mid, dtype=float), along, down, nrm, run, courses, lambda s_: length / 2, thick, tint)


def bundles(mb, rng, top, along, down, nrm, run, courses, half, thick=0.15, tint=WHITE):
    """Straw laid on a slope in courses, bundle by bundle: each a little thicker, longer and further out than its
    neighbour. `half(s)`: half the width of the slope at the distance s below its upper edge."""
    clen = run / courses
    for k in range(courses):                       # k = 0 is the eave
        s1 = run - k * clen
        s0 = max(-0.03, s1 - clen * 1.45)
        hw = half(s0 * 0.35 + s1 * 0.65) + rng.uniform(-0.02, 0.02)
        tone = 0.86 + 0.14 * (k / max(1, courses - 1))
        x = -hw
        while x < hw - 0.02:
            w = min(rng.uniform(0.24, 0.42), hw - x)
            if hw - x - w < 0.14:
                w = hw - x
            th = thick * rng.uniform(0.95, 1.07)
            e = s1 + rng.uniform(-0.022, 0.025)
            L = e - s0
            tilt = math.atan2(thick * 0.8, L)
            ez = norm(down * math.cos(tilt) + nrm * math.sin(tilt))
            c = top + along * (x + w / 2) + down * ((s0 + e) / 2) + nrm * (th * 0.5 + math.sin(tilt) * L * 0.5 + rng.uniform(-0.006, 0.006))
            col = shade(tint, tone + rng.uniform(-0.05, 0.05))
            obox(mb, c, along, ez, (w / 2 + 0.012, th / 2, L / 2), col)
            edge = c + ez * (L / 2)
            fringe(mb, rng, edge - along * (w / 2), edge + along * (w / 2), ez, nrm, th, col, step=0.06 if k == 0 else 0.05, long=1.0 if k == 0 else 0.75, both=k == 0)
            x += w


def bonnet(mb, rng, prof, courses, thick=0.12, tint=WHITE):
    """Straw laid bundle by bundle round a roof that is round in plan. `prof`: (radius, height) from the eave to the top."""
    P = [np.array(p, float) for p in prof]
    ln = [0.0]
    for a, b in zip(P, P[1:]):
        ln.append(ln[-1] + float(np.linalg.norm(b - a)))

    def at(s):                                     # s: distance along the profile above the eave
        s = min(max(s, 0.0), ln[-1])
        k = max(i for i in range(len(P) - 1) if ln[i] <= s + 1e-9)
        return P[k] + (P[k + 1] - P[k]) * (s - ln[k]) / (ln[k + 1] - ln[k])
    clen = ln[-1] / courses
    for k in range(courses):
        lo, hi = at(k * clen), at((k + 1.5) * clen)
        n = max(7, int(math.tau * lo[0] / 0.33))
        off = rng.random()
        for i in range(n):
            a = (i + off + rng.uniform(-0.05, 0.05)) * math.tau / n
            o, along = v3(math.cos(a), 0, math.sin(a)), v3(-math.sin(a), 0, math.cos(a))
            foot, head = o * lo[0] + UP * lo[1], o * hi[0] + UP * hi[1]
            down = norm(foot - head)
            nrm = norm(np.cross(along, down)) * (1 if np.dot(np.cross(along, down), o + UP) > 0 else -1)
            foot = foot + nrm * thick * 0.6 + down * rng.uniform(-0.02, 0.03)
            L = float(np.linalg.norm(foot - head))
            ez = norm(foot - head)
            nn = norm(np.cross(along, ez)) * (1 if np.dot(np.cross(along, ez), o + UP) > 0 else -1)
            w, th = math.tau * lo[0] / n * 0.53 + 0.01, thick * rng.uniform(0.95, 1.07)
            col = shade(tint, 0.84 + 0.16 * k / max(1, courses - 1) + rng.uniform(-0.05, 0.05))
            obox(mb, (foot + head) / 2 + nn * th * 0.5, along, ez, (w, th / 2, L / 2), col)
            edge = foot + nn * th * 0.5
            fringe(mb, rng, edge - along * w, edge + along * w, ez, nn, th, col, step=0.06, long=1.0 if k == 0 else 0.75, both=k == 0)


def gable_roof(site, cx, ridge_y, cz, length, half_span, pitch, courses=7, tint=WHITE, wall_len=None):
    """Thatched gable roof, ridge along X, on rafters and purlins, with a bound ridge roll and crossed ridge poles."""
    rng = site.rng
    run = half_span / math.cos(pitch)
    ridge = v3(cx, ridge_y, cz)
    wl = wall_len if wall_len is not None else length - 1.0
    for sgn in (1, -1):
        down = v3(0, -math.sin(pitch), sgn * math.cos(pitch))
        nrm = v3(0, math.cos(pitch), sgn * math.sin(pitch))
        thatch_plane(site.thatch, rng, ridge, v3(1, 0, 0), down, length, run, courses, tint=tint)
        n = max(3, int(round(wl / 0.85)) + 1)
        for i in range(n):                          # rafters
            x = cx - wl / 2 + wl * i / (n - 1)
            a = v3(x, ridge_y, cz) - nrm * 0.07
            pole(site.planks, a, a + down * (run - 0.12), 0.045, DIM, 6)
        for f in (0.3, 0.62, 0.92):                 # purlins
            c = ridge + down * (run * f) - nrm * 0.14
            box(site.planks, c, (length / 2 - 0.25, 0.03, 0.035), DARK)
    box(site.planks, ridge - UP * 0.16, (length / 2 - 0.2, 0.07, 0.06), DARK)          # ridge beam
    x = cx - length / 2 - 0.06
    while x < cx + length / 2 + 0.05:
        w = min(rng.uniform(0.35, 0.6), cx + length / 2 + 0.06 - x)
        r0 = rng.uniform(0.185, 0.215)
        cylinder(site.thatch, v3(x, ridge_y + 0.15, cz), v3(x + w + 0.02, ridge_y + 0.15 + rng.uniform(-0.01, 0.01), cz), r0, r0 * rng.uniform(0.95, 1.03), 10, shade(tint, rng.uniform(0.76, 0.9)))
        x += w
    m = max(3, int(round(length / 1.3)) + 1)
    for i in range(m):
        x = cx - length / 2 + 0.22 + (length - 0.44) * i / (m - 1)
        cylinder(site.bamboo, v3(x - 0.05, ridge_y + 0.15, cz), v3(x + 0.05, ridge_y + 0.15, cz), 0.222, 0.222, 10, DIM)          # bindings
        for sgn in (1, -1):                         # scissor poles holding the ridge down
            pole(site.planks, v3(x, ridge_y - 0.3, cz - sgn * 0.5), v3(x, ridge_y + 0.62, cz + sgn * 0.3), 0.03, DARK, 5)


# ------------------------------------------------------------------ carpentry
def deck(site, x0, x1, z0, z1, y, bw=0.17, solid=True):
    """Plank floor with its top at y: boards along X on joists, a rim beam all round."""
    rng = site.rng
    n = max(1, int(round((z1 - z0) / bw)))
    w = (z1 - z0) / n
    for i in range(n):
        f = rng.uniform(0.8, 1.0)
        cuts = [x0, x1] if x1 - x0 < 2.6 else [x0, x0 + (x1 - x0) * rng.uniform(0.28, 0.72), x1]
        for a, b in zip(cuts, cuts[1:]):
            f = rng.uniform(0.8, 1.02)
            box(site.planks, v3((a + b) / 2, y - 0.025 + rng.uniform(-0.002, 0.002), z0 + (i + 0.5) * w), ((b - a) / 2 - 0.004, 0.025, w / 2 - 0.006), shade(WARM, f), top_col=shade(WHITE, f))
    m = max(2, int(round((x1 - x0) / 0.9)) + 1)
    for i in range(m):
        x = x0 + 0.12 + (x1 - x0 - 0.24) * i / (m - 1)
        box(site.planks, v3(x, y - 0.13, (z0 + z1) / 2), (0.05, 0.08, (z1 - z0) / 2 - 0.02), DARK)
    for z in (z0 + 0.03, z1 - 0.03):
        box(site.planks, v3((x0 + x1) / 2, y - 0.1, z), ((x1 - x0) / 2 + 0.02, 0.1, 0.035), DARK)
    for x in (x0 + 0.03, x1 - 0.03):
        box(site.planks, v3(x, y - 0.1, (z0 + z1) / 2), (0.035, 0.1, (z1 - z0) / 2 + 0.02), DARK)
    if solid:
        site.floor(x0, x1, z0, z1, y)


def stairs(site, xc, width, z0, top_y, n, rise=0.15, depth=0.3, rails=True):
    """Open stairs going down towards +Z from a floor edge at z0. Every tread is a step you stand on."""
    P = site.planks
    for k in range(1, n + 1):
        y = top_y - rise * k
        f = site.rng.uniform(0.85, 1.0)
        box(P, v3(xc, y - 0.025, z0 + depth * (k - 0.5)), (width / 2, 0.025, depth / 2 + 0.02), shade(WARM, f), top_col=shade(WHITE, f))
        site.block(xc - width / 2 - 0.06, xc + width / 2 + 0.06, z0 + depth * (k - 1), z0 + depth * k, -3.0, y)
    zt, zb = z0 - 0.05, z0 + depth * n + 0.08
    yt, yb = top_y - 0.16, top_y - rise * n - 0.2
    for sx in (-1, 1):
        x = xc + sx * (width / 2 + 0.05)
        beam(P, v3(x, yt, zt), v3(x, yb, zb), 0.06, 0.2, DARK)
        if rails:
            a, b = v3(x, top_y - rise + 0.0, z0 + 0.12), v3(x, top_y - rise * (n - 2), z0 + depth * (n - 2.4))
            pole(P, a - UP * 0.2, a + UP * 0.92, 0.04, DARK, 6)
            pole(P, b - UP * 0.9, b + UP * 0.92, 0.04, DARK, 6)
            beam(P, a + UP * 0.9, b + UP * 0.9, 0.06, 0.05, WARM)
            beam(P, a + UP * 0.45, b + UP * 0.45, 0.035, 0.035, WARM)


def railing(site, p0, p1, y, h=0.9, coll=True):
    """Handrail with balusters between two points on a floor at height y (runs along X or along Z)."""
    P = site.planks
    p0, p1 = v3(p0[0], y, p0[1]), v3(p1[0], y, p1[1])
    L = float(np.linalg.norm(p1 - p0))
    d = (p1 - p0) / L
    beam(P, p0 + UP * h, p1 + UP * h, 0.09, 0.05, WARM)
    beam(P, p0 + UP * 0.14, p1 + UP * 0.14, 0.05, 0.04, WARM)
    n = max(1, int(L / 0.2))
    for i in range(n + 1):
        q = p0 + d * (L * i / n)
        pole(P, q + UP * 0.14, q + UP * h, 0.022, WARM, 5)
    if coll:
        t = 0.16
        site.block(min(p0[0], p1[0]) - t, max(p0[0], p1[0]) + t, min(p0[2], p1[2]) - t, max(p0[2], p1[2]) + t, y - 0.5, y + h + 0.03)


def wall(site, axis, fixed, a0, a1, y0, y1, face, openings=(), infill='bamboo', stud=1.0):
    """Framed wall: plates top and bottom, studs, woven or boarded panels between, and real openings.

    axis 'x': runs along X at z = fixed; axis 'z': runs along Z at x = fixed. face (+1 / -1) is the outside.
    openings: (ua, ub, ya, yb, kind) with kind 'door' (open doorway, leaf swung out) or 'window' (shutter propped up).
    """
    P = site.planks
    I = site.bamboo if infill == 'bamboo' else site.planks

    def pt(u, y, t):
        return v3(u, y, fixed + t * face) if axis == 'x' else v3(fixed + t * face, y, u)

    def pbox(mb, u0, u1, ya, yb, t0, t1, col):
        hu, hy, ht = (u1 - u0) / 2, (yb - ya) / 2, (t1 - t0) / 2
        if hu <= 0.002 or hy <= 0.002:
            return
        box(mb, pt((u0 + u1) / 2, (ya + yb) / 2, (t0 + t1) / 2), (hu, hy, ht) if axis == 'x' else (ht, hy, hu), col)

    rng = site.rng

    def panel(u0, u1, ya, yb):
        """Infill between u0 and u1: standing canes with their joints, or upright boards."""
        if u1 - u0 <= 0.01 or yb - ya <= 0.01:
            return
        n = max(1, round((u1 - u0) / (0.085 if infill == 'bamboo' else 0.19)))
        w = (u1 - u0) / n
        for i in range(n):
            u, g = u0 + (i + 0.5) * w, rng.uniform(0.84, 1.08)
            if infill != 'bamboo':
                pbox(I, u - w / 2 + 0.003, u + w / 2 - 0.003, ya, yb, -0.022 + rng.uniform(-0.004, 0.004), 0.022 + rng.uniform(-0.004, 0.006), shade(WHITE, g))
                continue
            t = rng.uniform(-0.006, 0.006)
            cylinder(I, pt(u, ya, t), pt(u, yb, t), w * 0.52, w * rng.uniform(0.48, 0.52), 6, shade(WHITE, g), cap=False)
            y = ya + rng.uniform(0.1, 0.4)
            while y < yb - 0.05:                    # the joints of the cane
                cylinder(I, pt(u, y - 0.012, t), pt(u, y + 0.012, t), w * 0.58, w * 0.58, 6, shade(DIM, g), cap=False)
                y += rng.uniform(0.36, 0.5)

    ops = sorted(openings)
    # panels
    u = a0
    for (ua, ub, ya, yb, kind) in ops:
        panel(u, ua, y0, y1)
        panel(ua, ub, y0, ya)
        panel(ua, ub, yb, y1)
        u = ub
    panel(u, a1, y0, y1)
    if infill != 'bamboo':                          # boarded wall: cover strips over the joints
        k = int((a1 - a0) / 0.28)
        for i in range(1, k):
            uu = a0 + (a1 - a0) * i / k
            if any(ua - 0.04 < uu < ub + 0.04 for (ua, ub, _, _, _) in ops):
                continue
            pbox(P, uu - 0.02, uu + 0.02, y0 + 0.1, y1 - 0.1, 0.02, 0.045, DIM)
    # frame
    pbox(P, a0 - 0.04, a1 + 0.04, y0, y0 + 0.1, -0.06, 0.06, DARK)
    pbox(P, a0 - 0.04, a1 + 0.04, y1 - 0.1, y1, -0.06, 0.06, DARK)
    k = max(1, int(round((a1 - a0) / stud)))
    for i in range(k + 1):
        uu = a0 + (a1 - a0) * i / k
        if any(ua - 0.08 < uu < ub + 0.08 for (ua, ub, _, _, _) in ops):
            continue
        pbox(P, uu - 0.045, uu + 0.045, y0 + 0.1, y1 - 0.1, -0.055, 0.055, DARK)
    u = a0
    for (ua, ub, ya, yb, kind) in list(ops) + [(a1, a1, 0, 0, '')]:           # waist rail on the outside
        pbox(P, u + 0.04, ua - 0.04, y0 + 0.98, y0 + 1.04, 0.02, 0.06, DIM)
        u = ub
    eu = pt(1, 0, 0) - pt(0, 0, 0)
    out = pt(0, 0, 1) - pt(0, 0, 0)
    for (ua, ub, ya, yb, kind) in ops:
        pbox(P, ua - 0.07, ua, ya, yb + 0.08, -0.07, 0.07, WARM)
        pbox(P, ub, ub + 0.07, ya, yb + 0.08, -0.07, 0.07, WARM)
        pbox(P, ua - 0.07, ub + 0.07, yb, yb + 0.08, -0.08, 0.08, WARM)
        w, h = ub - ua, yb - ya
        if kind == 'window':
            pbox(P, ua - 0.1, ub + 0.1, ya - 0.06, ya, -0.07, 0.14, WARM)                 # sill
            ang = math.radians(58)
            ep = -UP * math.cos(ang) + out * math.sin(ang)
            hinge = pt((ua + ub) / 2, yb + 0.02, 0.09)
            obox(I, hinge + ep * (h / 2), eu, ep, (w / 2 + 0.03, 0.018, h / 2), WARM)      # shutter, hinged at the top
            for (du, dv) in ((-1, 0), (1, 0)):
                obox(P, hinge + ep * (h / 2) + eu * du * (w / 2), eu, ep, (0.03, 0.028, h / 2), DIM)
            for f in (0.03, 0.97):
                obox(P, hinge + ep * (h * f), eu, ep, (w / 2 + 0.03, 0.028, 0.03), DIM)
            tip = hinge + ep * (h - 0.06) + eu * (w / 2 - 0.08)
            pole(P, pt(ub - 0.1, ya + 0.02, 0.1), tip, 0.014, DARK, 4)                     # prop stick
        else:
            pbox(P, ua - 0.05, ub + 0.05, ya - 0.02, ya + 0.03, -0.1, 0.1, DARK)           # threshold
            lw = w * 0.96                                                                  # leaf swung right out against the wall
            hu = ua - 0.03
            for i in range(4):
                f = site.rng.uniform(0.85, 1.0)
                pbox(P, hu - 0.02, hu + 0.02, ya + 0.04, yb - 0.03, 0.08 + lw * i / 4 + 0.004, 0.08 + lw * (i + 1) / 4 - 0.004, shade(WARM, f))
            for yy in (ya + 0.3, yb - 0.35):
                pbox(P, hu - 0.045, hu - 0.015, yy, yy + 0.09, 0.1, 0.06 + lw, DARK)
            pbox(site.solid, hu - 0.07, hu - 0.02, (ya + yb) / 2 - 0.02, (ya + yb) / 2 + 0.1, 0.0 + lw - 0.04, 0.02 + lw + 0.03, IRON)
    # collision: everything but the doorways
    u = a0
    spans = []
    for (ua, ub, ya, yb, kind) in ops:
        if kind == 'door':
            spans.append((u, ua))
            u = ub
    spans.append((u, a1))
    for (s0, s1) in spans:
        if s1 - s0 < 0.02:
            continue
        if axis == 'x':
            site.block(s0 - 0.05, s1 + 0.05, fixed - 0.17, fixed + 0.17, y0 - 0.2, y1)
        else:
            site.block(fixed - 0.17, fixed + 0.17, s0 - 0.05, s1 + 0.05, y0 - 0.2, y1)


def gable_end(site, x, y, hz, pitch, face):
    """Woven triangle closing the roof space above an end wall at x, with a king post and battens."""
    rise = math.tan(pitch) * hz
    n = v3(face, 0, 0)
    for t, col in ((0.0, WHITE),):
        a = site.bamboo.add(v3(x, y, -hz), n, col)
        b = site.bamboo.add(v3(x, y, hz), n, col)
        c = site.bamboo.add(v3(x, y + rise, 0), n, col)
        (site.bamboo.tri(a, b, c) if face > 0 else site.bamboo.tri(b, a, c))
        a = site.bamboo.add(v3(x - face * 0.03, y, -hz), -n, shade(col, 0.8))
        b = site.bamboo.add(v3(x - face * 0.03, y, hz), -n, shade(col, 0.8))
        c = site.bamboo.add(v3(x - face * 0.03, y + rise, 0), -n, shade(col, 0.8))
        (site.bamboo.tri(b, a, c) if face > 0 else site.bamboo.tri(a, b, c))
    box(site.planks, v3(x + face * 0.03, y + rise / 2 - 0.05, 0), (0.035, rise / 2 - 0.05, 0.05), DARK)
    for sz in (-1, 1):
        zz = sz * hz * 0.5
        box(site.planks, v3(x + face * 0.03, y + rise / 4, zz), (0.03, rise / 4, 0.035), DARK)
        beam(site.planks, v3(x + face * 0.04, y + 0.03, sz * hz), v3(x + face * 0.04, y + rise + 0.02, 0), 0.05, 0.09, DARK)        # barge board


# ------------------------------------------------------------------ furniture
def bed(site, x0, x1, z0, z1, y, blanket=TEAL):
    """Low bed, head towards +X. Its top is low enough to step up on and lie down."""
    P, S = site.planks, site.solid
    for x in (x0 + 0.05, x1 - 0.05):
        for z in (z0 + 0.05, z1 - 0.05):
            box(P, v3(x, y + 0.16, z), (0.045, 0.16, 0.045), DARK)
    box(P, v3((x0 + x1) / 2, y + 0.26, (z0 + z1) / 2), ((x1 - x0) / 2, 0.05, (z1 - z0) / 2), WARM)
    box(P, v3(x1 - 0.03, y + 0.5, (z0 + z1) / 2), (0.035, 0.3, (z1 - z0) / 2), WARM)                   # headboard
    box(S, v3((x0 + x1) / 2, y + 0.37, (z0 + z1) / 2), ((x1 - x0) / 2 - 0.04, 0.06, (z1 - z0) / 2 - 0.04), LINEN)
    xb = x0 + (x1 - x0) * 0.62
    box(S, v3((x0 + xb) / 2, y + 0.4, (z0 + z1) / 2), ((xb - x0) / 2, 0.055, (z1 - z0) / 2 - 0.01), blanket, top_col=shade(blanket, 1.15))
    for i in range(3):                                                                                 # woven stripes
        xs = x0 + 0.12 + i * 0.16
        box(S, v3(xs, y + 0.457, (z0 + z1) / 2), (0.025, 0.002, (z1 - z0) / 2 - 0.01), CREAM)
    box(S, v3(xb + 0.05, y + 0.445, (z0 + z1) / 2), (0.06, 0.012, (z1 - z0) / 2 - 0.01), CREAM)        # turned-down sheet
    ball(S, v3(x1 - 0.3, y + 0.47, (z0 + z1) / 2), 0.2, CREAM, squash=(0.85, 0.32, 1.5))               # pillow
    site.block(x0, x1, z0, z1, y, y + 0.45)


def table(site, xc, zc, y, w, d, h=0.72):
    P = site.planks
    box(P, v3(xc, y + h - 0.025, zc), (w / 2, 0.025, d / 2), WARM, top_col=WHITE)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(P, v3(xc + sx * (w / 2 - 0.06), y + (h - 0.05) / 2, zc + sz * (d / 2 - 0.06)), (0.035, (h - 0.05) / 2, 0.035), DARK)
    box(P, v3(xc, y + h - 0.11, zc), (w / 2 - 0.07, 0.04, d / 2 - 0.07), DARK)
    site.block(xc - w / 2, xc + w / 2, zc - d / 2, zc + d / 2, y, y + h)


def stool(site, xc, zc, y, h=0.44, coll=True):
    P = site.planks
    cylinder(P, v3(xc, y + h - 0.05, zc), v3(xc, y + h, zc), 0.19, 0.19, 10, WARM)
    for k in range(3):
        a = k * math.tau / 3 + 0.4
        pole(P, v3(xc + math.cos(a) * 0.16, y, zc + math.sin(a) * 0.16), v3(xc + math.cos(a) * 0.09, y + h - 0.04, zc + math.sin(a) * 0.09), 0.025, DARK, 5)
    if coll:
        site.block(xc - 0.2, xc + 0.2, zc - 0.2, zc + 0.2, y, y + h)


def bench(site, x0, x1, z0, z1, y, h=0.44, cushion=None):
    """Plank bench; the long side is whichever of x or z is longer."""
    P = site.planks
    box(P, v3((x0 + x1) / 2, y + h - 0.025, (z0 + z1) / 2), ((x1 - x0) / 2, 0.025, (z1 - z0) / 2), WARM, top_col=WHITE)
    for x in (x0 + 0.07, x1 - 0.07):
        for z in (z0 + 0.07, z1 - 0.07):
            box(P, v3(x, y + (h - 0.05) / 2, z), (0.035, (h - 0.05) / 2, 0.035), DARK)
    if cushion is not None:
        long_x = (x1 - x0) > (z1 - z0)
        n = 2
        for i in range(n):
            f0, f1 = i / n + 0.03, (i + 1) / n - 0.03
            if long_x:
                c = v3(x0 + (x1 - x0) * (f0 + f1) / 2, y + h + 0.035, (z0 + z1) / 2)
                hs = ((x1 - x0) * (f1 - f0) / 2, 0.035, (z1 - z0) / 2 - 0.03)
            else:
                c = v3((x0 + x1) / 2, y + h + 0.035, z0 + (z1 - z0) * (f0 + f1) / 2)
                hs = ((x1 - x0) / 2 - 0.03, 0.035, (z1 - z0) * (f1 - f0) / 2)
            box(site.solid, c, hs, cushion[i % len(cushion)], top_col=shade(cushion[i % len(cushion)], 1.12))
    site.block(x0, x1, z0, z1, y, y + h)


def chest(site, xc, zc, y, w=0.8, d=0.45, h=0.42):
    P, S = site.planks, site.solid
    box(P, v3(xc, y + h * 0.36, zc), (w / 2, h * 0.36, d / 2), WARM)
    box(P, v3(xc, y + h * 0.86, zc), (w / 2 + 0.015, h * 0.14, d / 2 + 0.015), DIM, top_col=WARM)
    for sx in (-0.3, 0.3):
        box(S, v3(xc + sx * w, y + h * 0.5, zc), (0.025, h * 0.5 + 0.005, d / 2 + 0.02), IRON)
    box(S, v3(xc, y + h * 0.66, zc + d / 2 + 0.02), (0.04, 0.05, 0.012), MUSTARD)
    site.block(xc - w / 2, xc + w / 2, zc - d / 2, zc + d / 2, y, y + h)


def rug(site, xc, zc, y, w, d, base=MUSTARD, stripe=CORAL):
    S = site.solid
    box(S, v3(xc, y + 0.008, zc), (w / 2, 0.008, d / 2), base, top_col=base)
    for f in (-0.36, -0.22, 0.22, 0.36):
        box(S, v3(xc + f * w, y + 0.018, zc), (w * 0.035, 0.003, d / 2 - 0.01), stripe, top_col=stripe)
    box(S, v3(xc, y + 0.018, zc), (w * 0.05, 0.003, d / 2 - 0.01), INDIGO, top_col=INDIGO)
    for sx in (-1, 1):                                                                 # tassels
        for i in range(int(d / 0.09)):
            box(S, v3(xc + sx * (w / 2 + 0.035), y + 0.006, zc - d / 2 + 0.05 + i * 0.09), (0.035, 0.004, 0.012), CREAM)


def jar(site, x, y, z, r, h, col):
    S = site.solid
    cylinder(S, v3(x, y, z), v3(x, y + h * 0.7, z), r, r, 8, col)
    cylinder(S, v3(x, y + h * 0.7, z), v3(x, y + h, z), r, r * 0.45, 8, col)
    cylinder(S, v3(x, y + h, z), v3(x, y + h + 0.03, z), r * 0.5, r * 0.5, 6, shade(hexc('#c9a36b'), 0.9))


def shelf(site, axis, u0, u1, fixed, y, depth, into, items=True):
    """Wall shelf on brackets with jars and bottles. axis 'x': board runs along X at z = fixed, sticking out towards `into`."""
    P = site.planks
    c = v3((u0 + u1) / 2, y, fixed + into * depth / 2) if axis == 'x' else v3(fixed + into * depth / 2, y, (u0 + u1) / 2)
    box(P, c, ((u1 - u0) / 2, 0.02, depth / 2) if axis == 'x' else (depth / 2, 0.02, (u1 - u0) / 2), WARM, top_col=WHITE)
    for u in (u0 + 0.12, u1 - 0.12):
        a = v3(u, y - 0.02, fixed + into * 0.02) if axis == 'x' else v3(fixed + into * 0.02, y - 0.02, u)
        b = v3(u, y - 0.02, fixed + into * (depth - 0.03)) if axis == 'x' else v3(fixed + into * (depth - 0.03), y - 0.02, u)
        beam(P, a - UP * 0.22, b, 0.035, 0.035, DARK)
    if items:
        cols = [GLASS_G, CLAY, GLASS_A, CREAM, INDIGO, CLAY, GLASS_G]
        n = int((u1 - u0 - 0.2) / 0.19)
        for i in range(n):
            u = u0 + 0.14 + i * 0.19 + site.rng.uniform(-0.02, 0.02)
            r, h = site.rng.uniform(0.045, 0.07), site.rng.uniform(0.13, 0.26)
            q = (u, y + 0.02, fixed + into * depth * 0.5) if axis == 'x' else (fixed + into * depth * 0.5, y + 0.02, u)
            jar(site, q[0], q[1], q[2], r, h, cols[i % len(cols)])


def fruit_bowl(site, x, y, z):
    S = site.solid
    cylinder(S, v3(x, y, z), v3(x, y + 0.06, z), 0.09, 0.17, 10, CLAY)
    for (dx, dz, col) in ((0.05, 0.02, MUSTARD), (-0.05, 0.03, hexc('#d98a2b')), (0.0, -0.06, hexc('#7aa53a')), (0.0, 0.0, RED)):
        ball(S, v3(x + dx, y + 0.1 + (0.04 if dx == 0 and dz == 0 else 0), z + dz), 0.05, col, rings=4, sides=7)


def candle(site, x, y, z):
    S = site.solid
    cylinder(S, v3(x, y, z), v3(x, y + 0.012, z), 0.07, 0.07, 8, IRON)
    cylinder(S, v3(x, y + 0.012, z), v3(x, y + 0.13, z), 0.022, 0.02, 6, CREAM)
    cylinder(S, v3(x, y + 0.13, z), v3(x, y + 0.19, z), 0.014, 0.002, 5, hexc('#ffb347'))


def bunting(site, p0, p1, sag=0.25, n=9):
    """String of pennants between two points."""
    S = site.solid
    p0, p1 = np.array(p0, dtype=float), np.array(p1, dtype=float)
    cols = [CORAL, MUSTARD, TEAL, CREAM, INDIGO]
    side = norm(np.cross(UP, p1 - p0))
    prev = p0
    for i in range(1, n * 2 + 1):
        t = i / (n * 2)
        q = p0 + (p1 - p0) * t - UP * sag * math.sin(math.pi * t)
        pole(S, prev, q, 0.006, IRON, 4)
        if i % 2 == 0:
            col = cols[(i // 2) % len(cols)]
            a, b = prev, q
            tip = (a + b) / 2 - UP * 0.2
            for nn in (side, -side):
                ia, ib, ic = S.add(a, nn, col), S.add(b, nn, col), S.add(tip, nn, shade(col, 0.85))
                (S.tri(ia, ic, ib) if float(np.dot(np.cross(tip - a, b - a), nn)) > 0 else S.tri(ia, ib, ic))
        prev = q


# ------------------------------------------------------------------ the buildings
def hut(name, emit):
    """Stilt hut at the camp: a room at the back, a covered porch in front, eight steps up from the grass."""
    s = Site(11)
    P = s.planks
    hx, hz, F, wh = 2.7, 2.5, 0.6, 2.15
    zr = 0.3                                    # wall between room and porch
    xi, zi = hx - 0.08, hz - 0.08               # wall lines
    plate = F + wh
    # stilts and posts
    for x in (-xi, 0.0, xi):
        for z in (-zi, zr, zi):
            full = x != 0.0
            pole(P, v3(x, -1.4, z), v3(x, plate + 0.1 if full else F - 0.12, z), 0.1, DARK, 8)
    for z in (-zi, zi):                         # cross bracing under the floor
        beam(P, v3(-xi, -0.05, z), v3(0, F - 0.2, z), 0.05, 0.07, DARK)
        beam(P, v3(xi, -0.05, z), v3(0, F - 0.2, z), 0.05, 0.07, DARK)
    deck(s, -hx - 0.08, hx + 0.08, -hz - 0.08, hz + 0.12, F)
    # walls of the room
    wall(s, 'x', -zi, -xi, xi, F, plate, -1, [(-0.55, 0.55, F + 0.95, F + 1.8, 'window')])
    wall(s, 'z', -xi, -zi, zr, F, plate, -1, [(-1.65, -0.75, F + 0.95, F + 1.8, 'window')])
    wall(s, 'z', xi, -zi, zr, F, plate, 1, [(-1.65, -0.75, F + 0.95, F + 1.8, 'window')])
    wall(s, 'x', zr, -xi, xi, F, plate, 1, [(-0.55, 0.55, F, F + 1.95, 'door'), (1.2, 2.05, F + 0.95, F + 1.8, 'window')])
    # wall plates and tie beams
    for z in (-zi, zr, zi):
        box(P, v3(0, plate + 0.07, z), (hx + 0.3, 0.07, 0.07), DARK)
    for x in (-xi, 0.0, xi):
        box(P, v3(x, plate + 0.07, 0), (0.07, 0.07, hz + 0.3), DARK)
    pitch = math.radians(38)
    for x, face in ((-xi, -1), (xi, 1)):
        gable_end(s, x, plate + 0.14, hz, pitch, face)
    gable_roof(s, 0, plate + 0.2 + math.tan(pitch) * hz, 0, 2 * hx + 1.3, hz + 0.8, pitch, courses=7, wall_len=2 * hx)
    # porch
    railing(s, (-xi, zr + 0.1), (-xi, zi), F)
    railing(s, (xi, zr + 0.1), (xi, zi), F)
    railing(s, (-xi, zi), (-0.85, zi), F)
    railing(s, (0.85, zi), (xi, zi), F)
    for x in (-0.85, 0.85):
        pole(P, v3(x, F, zi), v3(x, F + 0.98, zi), 0.05, DARK, 6)
    stairs(s, 0, 1.5, hz + 0.12, F, 8)
    bench(s, 1.75, 2.35, 0.75, 2.15, F, cushion=[CORAL, MUSTARD])
    table(s, -1.9, 1.5, F, 0.6, 0.6, h=0.5)
    cylinder(s.solid, v3(-1.9, F + 0.5, 1.5), v3(-1.9, F + 0.66, 1.5), 0.1, 0.13, 9, CLAY)             # plant pot on the porch table
    for k in range(7):
        a = k * math.tau / 7
        tipp = v3(-1.9 + math.cos(a) * 0.3, F + 0.95 + 0.08 * math.sin(k * 2.1), 1.5 + math.sin(a) * 0.3)
        nn = norm(v3(math.cos(a), 0.6, math.sin(a)))
        side = norm(np.cross(UP, tipp - v3(-1.9, F + 0.66, 1.5))) * 0.07
        base = v3(-1.9, F + 0.66, 1.5)
        mid = (base + tipp) / 2 + UP * 0.1
        for sgn in (1, -1):
            col = hexc('#3f8f3a')
            i0, i1, i2, i3 = s.solid.add(base, nn * sgn, col), s.solid.add(mid + side, nn * sgn, col), s.solid.add(tipp, nn * sgn, shade(col, 1.2)), s.solid.add(mid - side, nn * sgn, col)
            (s.solid.quad(i0, i1, i2, i3) if sgn > 0 else s.solid.quad(i3, i2, i1, i0))
    # inside
    bed(s, 0.7, 2.5, -2.3, -1.35, F)
    chest(s, -2.3, -0.35, F, w=0.45, d=0.8)
    table(s, -1.85, -1.95, F, 1.15, 0.7)
    fruit_bowl(s, -2.05, F + 0.72, -1.95)
    candle(s, -1.5, F + 0.72, -2.1)
    box(s.solid, v3(-1.6, F + 0.735, -1.75), (0.11, 0.015, 0.08), INDIGO, top_col=shade(INDIGO, 1.2))    # a book
    stool(s, -1.85, -1.25, F)
    stool(s, -0.95, -1.95, F)
    shelf(s, 'z', -0.6, 0.15, -xi, F + 1.45, 0.22, 1)
    rug(s, 0.0, -0.75, F, 1.9, 1.2)
    s.emit(name, emit)
    return s


def shed(name, emit):
    """Fisherman's shed by the pier: boarded walls, a workbench and shelves inside, gear hung outside."""
    s = Site(12)
    P = s.planks
    hx, hz, F, wh = 1.9, 1.6, 0.2, 2.05
    xi, zi = hx - 0.06, hz - 0.06
    plate = F + wh
    for x in (-xi, xi):
        for z in (-zi, zi):
            box(P, v3(x, plate / 2 - 0.4, z), (0.08, plate / 2 + 0.45, 0.08), DARK)
    for x in (-hx + 0.3, 0, hx - 0.3):          # foundation stones
        for z in (-hz + 0.3, hz - 0.3):
            ball(s.solid, v3(x, -0.02, z), 0.3, hexc('#8a8378'), squash=(1.0, 0.55, 1.0), rings=4, sides=7)
    deck(s, -hx - 0.05, hx + 0.05, -hz - 0.05, hz + 0.05, F)
    wall(s, 'x', -zi, -xi, xi, F, plate, -1, [], infill='planks')
    wall(s, 'z', -xi, -zi, zi, F, plate, -1, [(-0.45, 0.45, F + 0.95, F + 1.7, 'window')], infill='planks')
    wall(s, 'z', xi, -zi, zi, F, plate, 1, [], infill='planks')
    wall(s, 'x', zi, -xi, xi, F, plate, 1, [(-0.2, 0.9, F, F + 1.95, 'door'), (-1.45, -0.7, F + 0.95, F + 1.7, 'window')], infill='planks')
    for z in (-zi, zi):
        box(P, v3(0, plate + 0.06, z), (hx + 0.2, 0.06, 0.07), DARK)
    for x in (-xi, xi):
        box(P, v3(x, plate + 0.06, 0), (0.07, 0.06, hz + 0.2), DARK)
    pitch = math.radians(36)
    for x, face in ((-xi, -1), (xi, 1)):
        gable_end(s, x, plate + 0.12, hz, pitch, face)
    gable_roof(s, 0, plate + 0.18 + math.tan(pitch) * hz, 0, 2 * hx + 1.0, hz + 0.6, pitch, courses=5, wall_len=2 * hx, tint=(0.92, 0.9, 0.86))
    stairs(s, 0.35, 1.3, hz + 0.05, F, 5, rails=False)
    # inside: workbench along the back, shelf above it, crates, oars in the corner
    table(s, 0.2, -zi + 0.42, F, 2.3, 0.6, h=0.85)
    shelf(s, 'x', -0.9, 1.3, -zi, F + 1.5, 0.24, 1)
    box(s.solid, v3(-0.4, F + 0.89, -zi + 0.45), (0.2, 0.04, 0.1), hexc('#7d3b2a'))                       # tackle box
    box(s.solid, v3(-0.4, F + 0.935, -zi + 0.45), (0.21, 0.008, 0.11), IRON)
    for i, col in enumerate((RED, CREAM, MUSTARD)):                                                        # floats on the bench
        ball(s.solid, v3(0.35 + i * 0.26, F + 0.94, -zi + 0.4), 0.09, col, rings=4, sides=7)
    for i in range(3):                                                                                     # coil of rope
        cylinder(s.solid, v3(1.0, F + 0.85 + i * 0.045, -zi + 0.5), v3(1.0, F + 0.895 + i * 0.045, -zi + 0.5), 0.17 - i * 0.012, 0.17 - i * 0.012, 10, hexc('#c7a56a'))
    for i in range(2):                                                                                     # oars leaning in the corner
        x = -xi + 0.22 + i * 0.16
        pole(P, v3(x, F, -zi + 0.5 + i * 0.1), v3(-xi + 0.14, F + 1.9, -zi + 0.16 + i * 0.1), 0.025, WARM, 6)
        obox(P, v3(-xi + 0.14, F + 1.72, -zi + 0.17 + i * 0.1), v3(0, 0, 1), v3(0.04, 1, -0.18), (0.085, 0.012, 0.24), WARM)
    chest(s, -1.2, 0.9, F, w=0.5, d=0.6)
    # outside: buoys and a life ring on the side wall, rods by the door, a lobster pot
    for i, (col, yy) in enumerate(((RED, 1.5), (CREAM, 1.25), (MUSTARD, 1.55))):
        z = -0.9 + i * 0.5
        pole(s.solid, v3(xi + 0.1, F + yy + 0.35, z), v3(xi + 0.16, F + yy + 0.1, z), 0.008, IRON, 4)
        ball(s.solid, v3(xi + 0.2, F + yy, z), 0.13, col, squash=(1.0, 1.25, 1.0), rings=5, sides=8)
    ring_c = v3(xi + 0.1, F + 1.35, 0.85)
    for k in range(12):                                                                                    # life ring
        a0, a1 = k * math.tau / 12, (k + 1) * math.tau / 12
        p0 = ring_c + v3(0, math.cos(a0) * 0.3, math.sin(a0) * 0.3)
        p1 = ring_c + v3(0, math.cos(a1) * 0.3, math.sin(a1) * 0.3)
        cylinder(s.solid, p0, p1, 0.065, 0.065, 6, RED if k % 3 == 0 else CREAM, cap=False)
    for i in range(3):                                                                                     # fishing rods
        x = 1.15 + i * 0.13
        pole(P, v3(x, -0.3, zi + 0.5), v3(x + 0.04, F + 1.65 + i * 0.07, zi + 0.09), 0.012, DARK, 5)
    lx, lz = -1.3, hz + 0.75                                                                               # lobster pot
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(P, v3(lx + sx * 0.3, 0.2, lz + sz * 0.22), (0.02, 0.2, 0.02), WARM)
    for yy in (0.03, 0.2, 0.38):
        for sz in (-1, 1):
            box(P, v3(lx, yy, lz + sz * 0.22), (0.32, 0.015, 0.015), WARM)
        for sx in (-1, 1):
            box(P, v3(lx + sx * 0.3, yy, lz), (0.015, 0.015, 0.22), WARM)
    for k in range(5):
        box(P, v3(lx - 0.24 + k * 0.12, 0.39, lz), (0.012, 0.01, 0.22), WARM)
    s.block(lx - 0.32, lx + 0.32, lz - 0.24, lz + 0.24, -1.0, 0.4)
    s.emit(name, emit)
    return s


def pavilion(name, emit, r=2.4):
    """Lookout pavilion: plank deck one step up, four posts, benches on three sides, a tiered thatch roof."""
    s = Site(13)
    P, T = s.planks, s.thatch
    F = 0.3
    deck(s, -r - 0.3, r + 0.3, -r - 0.3, r + 0.3, F)
    stairs(s, 0, 1.9, r + 0.3, F, 7, rails=False)                                                     # the path arrives at the open front
    for sx in (-1, 1):
        for sz in (-1, 1):
            pole(P, v3(sx * r, -1.0, sz * r), v3(sx * r, F + 2.5, sz * r), 0.11, DARK, 8)
            s.block(sx * r - 0.17, sx * r + 0.17, sz * r - 0.17, sz * r + 0.17, F - 0.3, F + 2.5)
            for (dx, dz) in ((-sx, 0), (0, -sz)):                                                          # knee braces
                beam(P, v3(sx * r, F + 1.95, sz * r), v3(sx * r + dx * 0.55, F + 2.42, sz * r + dz * 0.55), 0.06, 0.06, DARK)
    for sx in (-1, 1):
        box(P, v3(sx * r, F + 2.5, 0), (0.07, 0.08, r + 0.35), DARK)
        box(P, v3(0, F + 2.5, sx * r), (r + 0.35, 0.08, 0.07), DARK)
    railing(s, (-r, -r), (r, -r), F)
    railing(s, (-r, -r), (-r, r), F)
    railing(s, (r, -r), (r, r), F)
    bench(s, -r + 0.35, r - 0.35, -r + 0.14, -r + 0.6, F, cushion=[TEAL, CREAM])
    bench(s, -r + 0.14, -r + 0.6, -r + 0.85, r - 0.5, F, cushion=[CORAL, MUSTARD])
    bench(s, r - 0.6, r - 0.14, -r + 0.85, r - 0.5, F, cushion=[MUSTARD, CORAL])
    table(s, 0, -0.15, F, 0.9, 0.9, h=0.46)
    cylinder(s.solid, v3(0, F + 0.46, -0.15), v3(0, F + 0.6, -0.15), 0.09, 0.07, 8, CLAY)                  # teapot and cups
    ball(s.solid, v3(0, F + 0.6, -0.15), 0.085, CLAY, rings=4, sides=8)
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        cylinder(s.solid, v3(math.cos(a) * 0.28, F + 0.46, -0.15 + math.sin(a) * 0.28), v3(math.cos(a) * 0.28, F + 0.52, -0.15 + math.sin(a) * 0.28), 0.03, 0.04, 7, CREAM)
    rug(s, 0, -0.15, F, 2.2, 1.5, base=TEAL, stripe=CREAM)
    # roof: four slopes in five tiers, each tier's edge frayed, on hip rafters
    apex_y, eave_y, over = F + 4.75, F + 2.5, 1.0
    rng = s.rng
    E = r + over
    slope = math.hypot(E, apex_y - eave_y)
    for i in range(4):
        am = i * math.pi / 2
        o = v3(math.cos(am), 0, math.sin(am))
        down = norm(o * E - UP * (apex_y - eave_y))
        nrm = norm(o * (apex_y - eave_y) + UP * E)
        bundles(T, rng, v3(0, apex_y, 0), v3(-math.sin(am), 0, math.cos(am)), down, nrm, slope, 8, lambda s_: max(0.12, E * s_ / slope), 0.15)
        d = norm(o + v3(-math.sin(am), 0, math.cos(am)))            # the hip between this slope and the next
        for k in range(8):
            q0, q1 = k / 8, (k + 1.12) / 8
            at = lambda q: d * (E * 1.4142 * q) + UP * (apex_y - (apex_y - eave_y) * q + 0.13)
            cylinder(T, at(q0), at(min(1.03, q1)), 0.15, 0.19, 10, shade(WHITE, rng.uniform(0.76, 0.92)))
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        pole(P, v3(math.cos(a) * 1.4142 * (r + over - 0.15), eave_y - 0.2, math.sin(a) * 1.4142 * (r + over - 0.15)), v3(0, apex_y - 0.25, 0), 0.055, DARK, 6)
        am = a + math.pi / 4
        pole(P, v3(math.cos(am) * (r + over - 0.15), eave_y - 0.2, math.sin(am) * (r + over - 0.15)), v3(0, apex_y - 0.3, 0), 0.04, DIM, 6)
    cylinder(T, v3(0, apex_y - 0.25, 0), v3(0, apex_y + 0.25, 0), 0.34, 0.16, 8, shade(WHITE, 0.8))        # top knot
    cylinder(s.bamboo, v3(0, apex_y + 0.02, 0), v3(0, apex_y + 0.12, 0), 0.25, 0.22, 8, DIM)
    pole(P, v3(0, apex_y + 0.2, 0), v3(0, apex_y + 0.85, 0), 0.03, DARK, 5)
    s.emit(name, emit)
    return s


def beach_bar(name, emit):
    """Tiki bar on the sand: bamboo counter on three sides, bottles on the back shelves, stools, bunting, a thatch roof."""
    s = Site(14)
    P, B = s.planks, s.bamboo
    hw, F = 2.1, 0.12
    zf, zb = 0.75, -1.25                         # counter front, back wall
    deck(s, -hw - 0.1, hw + 0.1, zb - 0.1, zf + 0.15, F)
    # counter: front and two returns
    box(B, v3(0, F + 0.5, zf), (hw, 0.5, 0.06), WHITE)
    for sx in (-1, 1):
        box(B, v3(sx * hw, F + 0.5, zf - 0.55), (0.06, 0.5, 0.55), shade(WHITE, 0.92))
    for i in range(9):                           # bamboo canes across the front
        x = -hw + 0.15 + i * (2 * hw - 0.3) / 8
        pole(B, v3(x, F, zf + 0.07), v3(x, F + 1.0, zf + 0.07), 0.035, DIM, 6)
    box(P, v3(0, F + 1.03, zf - 0.02), (hw + 0.2, 0.04, 0.3), WARM, top_col=WHITE)
    for sx in (-1, 1):
        box(P, v3(sx * hw, F + 1.03, zf - 0.6), (0.24, 0.04, 0.5), WARM, top_col=WHITE)
    s.block(-hw - 0.2, hw + 0.2, zf - 0.3, zf + 0.3, -1.0, F + 1.07)
    for sx in (-1, 1):
        s.block(sx * hw - 0.24, sx * hw + 0.24, zf - 1.1, zf - 0.3, -1.0, F + 1.07)
    # back wall with shelves
    wall(s, 'x', zb, -hw, hw, F, F + 2.0, -1, [])
    for yy in (0.85, 1.3, 1.72):
        shelf(s, 'x', -hw + 0.25, hw - 0.25, zb, F + yy, 0.24, 1)
    table(s, 0, zb + 0.45, F, 2 * hw - 0.9, 0.5, h=0.8)
    for i, col in enumerate((hexc('#6b4a2a'), hexc('#6b4a2a'), hexc('#7aa53a'))):                         # coconuts and a lime bowl
        ball(s.solid, v3(-1.2 + i * 0.3, F + 0.9, zb + 0.45), 0.1, col, rings=4, sides=7)
    fruit_bowl(s, 0.9, F + 0.8, zb + 0.45)
    # posts and roof
    for sx in (-1, 1):
        for z in (zb, zf):
            pole(P, v3(sx * hw, -0.9, z), v3(sx * hw, F + 2.5, z), 0.085, DARK, 8)
            s.block(sx * hw - 0.16, sx * hw + 0.16, z - 0.16, z + 0.16, -1.0, F + 2.5)
        box(P, v3(sx * hw, F + 2.5, (zb + zf) / 2), (0.06, 0.07, (zf - zb) / 2 + 0.3), DARK)
    for z in (zb, zf):
        box(P, v3(0, F + 2.5, z), (hw + 0.3, 0.07, 0.06), DARK)
    pitch = math.radians(30)
    half = (zf - zb) / 2
    for x, face in ((-hw, -1), (hw, 1)):
        g = Site(0)
        gable_end(g, x, F + 2.57, half, pitch, face)
        s.bamboo.merge(g.bamboo, t=v3(0, 0, (zb + zf) / 2))
        s.planks.merge(g.planks, t=v3(0, 0, (zb + zf) / 2))
    gable_roof(s, 0, F + 2.63 + math.tan(pitch) * half, (zb + zf) / 2, 2 * hw + 1.3, half + 0.85, pitch, courses=5, wall_len=2 * hw)
    bunting(s, v3(-hw - 0.3, F + 2.3, zf + 0.55), v3(hw + 0.3, F + 2.3, zf + 0.55), sag=0.3, n=11)
    # stools on the sand, a surfboard against the side, a chalkboard
    for k in range(4):
        x = -1.5 + k * 1.0
        stool(s, x, zf + 0.75, 0.0, h=0.72)
    bx = hw + 0.42
    brd = Site(0)
    ball(brd.solid, v3(0, 0, 0), 0.26, CREAM, squash=(1.0, 3.9, 0.12), rings=8, sides=10)
    ball(brd.solid, v3(0, 0, 0.012), 0.05, CORAL, squash=(1.0, 19.0, 0.4), rings=6, sides=6)
    lean = math.radians(-14)
    M = np.array([[math.cos(lean), -math.sin(lean), 0], [math.sin(lean), math.cos(lean), 0], [0, 0, 1]])
    s.solid.merge(brd.solid, M=M, t=v3(bx, 1.02, zf - 0.6))
    s.block(bx - 0.2, bx + 0.4, zf - 0.8, zf - 0.4, -1.0, 2.0)
    cb = v3(-hw - 0.55, 0, zf + 0.5)             # chalkboard on an easel
    for sx in (-1, 1):
        pole(P, cb + v3(sx * 0.28, -0.1, 0.18), cb + v3(sx * 0.22, 1.25, -0.02), 0.022, DARK, 5)
    pole(P, cb + v3(0, -0.1, -0.35), cb + v3(0, 1.2, -0.03), 0.022, DARK, 5)
    obox(s.solid, cb + v3(0, 0.82, 0.04), v3(1, 0, 0), v3(0, -1, 0.16), (0.3, 0.012, 0.36), hexc('#26302c'))
    for i, (w, col) in enumerate(((0.36, CREAM), (0.26, MUSTARD), (0.3, CREAM))):
        obox(s.solid, cb + v3(-0.02, 0.98 - i * 0.14, 0.03 + i * 0.022), v3(1, 0, 0), v3(0, -1, 0.16), (w / 2, 0.016, 0.02), col)
    s.block(cb[0] - 0.33, cb[0] + 0.33, cb[2] - 0.3, cb[2] + 0.25, -1.0, 1.2)
    s.emit(name, emit)
    return s


def build_buildings(emit):
    sites = {'hut': hut('hut', emit), 'shed': shed('shed', emit), 'pavilion': pavilion('pavilion', emit), 'beachBar': beach_bar('beachBar', emit)}
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'world', 'buildings.gen.ts')
    data = {k: {'blocks': s.blocks, 'floors': s.floors} for k, s in sites.items()}
    with open(out, 'w', encoding='utf8') as f:
        f.write('// Generated by tools/blender/buildings.py: collision of the buildings, in each model\'s own space (metres, origin on the ground).\n')
        f.write('// blocks: [minX, maxX, minZ, maxZ, y0, y1]   floors: [minX, maxX, minZ, maxZ, y]\n')
        f.write('export const BUILDINGS: Record<string, { blocks: number[][]; floors: number[][] }> = ')
        f.write(json.dumps(data, separators=(',', ':')))
        f.write(';\n')
    print('  building collision:', {k: len(s.blocks) for k, s in sites.items()})
