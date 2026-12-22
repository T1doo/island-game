"""Thatch and timber for the packs of set pieces: planks, poles, and roofs laid of reed bundles."""
import math
import random

import numpy as np

from kit import box, cylinder, norm, shade, tube, v3

UP = v3(0, 1, 0)
WHITE = (1.0, 1.0, 1.0)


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
