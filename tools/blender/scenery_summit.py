"""The top of the island, 望海峰: a two-storey look-out pavilion with golden roofs, the stone railing of the terrace, the
stone that bears the name of the peak, weather-shaped pines, azaleas, the chain where couples hang their locks, and the
lectern with the guest book. The terrace itself (paving and walls) is laid in the game by src/world/Summit.ts, which also
says where each of these stands. Everything has its origin on the terrace floor.

The pavilion is square, its middle at the origin, with steps on the +Z and the -X side. Ground floor at PLINTH, upper floor at UPPER.
"""
import math
import random

import numpy as np
from forest_plants import BAMBOO, BOUGAIN, PINK, lobe
from kit import MB, UP, box as kit_box, cylinder, fnoise, hexc, mix, norm, rot_axis, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD
from scenery_camp import BRASS
from scenery_finery import CREAM
from scenery_stone import Stone, block, smax
from scenery_tower import beam
from scenery_trail import S as GRANITE, S2 as GRANITE_2, S3 as GRANITE_3, frame as trail_frame, scroll as trail_scroll
from skit import DARK, IRON, WARM, WHITE, lathe, sheet, sphere, torus

PLINTH, UPPER = 0.5, 4.4
LOWER_RING, UPPER_RING, SLAB = 3.25, 2.45, 3.6          # half the distance between the outer columns, and of the upper floor
RED, RED_D = hexc('#bf3a2b'), hexc('#8c3227')
GILT, GOLD_T, GOLD_L, GOLD_D = hexc('#e2b13c'), hexc('#d9921f'), hexc('#f0b43c'), hexc('#8f5a16')
GREEN_T, BLUE, JADE = hexc('#1f7a55'), hexc('#1f4f8f'), hexc('#23805f')
Z0 = (0.0, 0.0)
FINE = True                                             # False while the models for the distance are built: no carving, no worn edges


def box(mb, c, half, col, M=None, top_col=None, ch=None):
    kit_box(mb, c, half, col, M=M, top_col=top_col, ch=ch if FINE else 0)


def frame(*a, **k):
    if FINE:
        trail_frame(*a, **k)


def scroll(*a, **k):
    if FINE:
        trail_scroll(*a, **k)


# ------------------------------------------------------------------ the pavilion
def hip_roof(base, tiles, ye, re, ra, rise, lift, step=0.2, power=1.6, rafters_to=0.5):
    """Four curved slopes from half-width `re` at the eaves (height `ye`) to `ra` at the top, corners swept up and out:
    `base` gets the shell that keeps the rain out (and that one bumps into), `tiles` everything that lies on it or hangs
    under it. Only the +Z side is made, with the ridge at its +X corner; the game sets it four times."""
    def P(u, t, dy=0.0):
        """u -1..1 along the eave, t 0 (eave) .. 1 (top)"""
        c = abs(u) ** 3.6 * (1 - t) ** 2
        h = (re + (ra - re) * t) * (1 + 0.055 * c)
        return v3(u * h, ye + rise * t ** power + lift * c + dy, h)

    def side(b, tl):
        sheet(b, lambda u, v: P(u * 2 - 1, v), 16, 9, lambda u, v: shade(GOLD_D, 0.75 + 0.2 * v))
        sheet(b, lambda u, v: P(u * 2 - 1, v, -0.1), 16, 6, lambda u, v: shade(RED_D, 0.75), flip=True)
        sheet(tl, lambda u, v: P(u * 2 - 1, 0.0, -0.1 + 0.1 * v), 24, 1, GREEN_T)
        n = int(2 * re / step)
        for i in range(n + 1):
            x = -re + 0.03 + (2 * re - 0.06) * i / n
            stop = min(0.985, (re - abs(x)) / (re - ra) - 0.012) if re - abs(x) < re - ra else 0.985
            tone = 0.92 + 0.16 * (abs(math.sin(i * 12.9)) % 1)
            if stop > 0.05:
                laps = max(2, int(round(stop * (re - ra) / (0.33 if FINE else 0.6))))
                pts, rad, col = [], [], []
                for q in range(laps):
                    for f, r in (((0.03, 0.046), (1.0, 0.056)) if FINE else ((0.03, 0.052), (1.0, 0.052)) if q == 0 else ((1.0, 0.052),)):
                        t = stop * (1 - (q + f) / laps)
                        h = (re + (ra - re) * t)
                        pts.append(P(x / h, t, 0.012)); rad.append(r)
                        c = GREEN_T if q == laps - 1 else mix(GOLD_T, GOLD_L, 0.15 + 0.75 * (f == 1.0))
                        col.append(shade(c, tone * (1.0 if f == 1.0 else 0.86)))
                tube(tl, pts, rad, 5 if FINE else 3, col, [Z0] * len(pts), cap=False, start_normal=UP)
                d = norm(pts[-1] - pts[-2])
                if FINE:
                    lathe(tl, [(0.0, 0.012), (0.036, 0.012), (0.05, 0.004), (0.058, -0.012)], 8, GOLD_L, at=pts[-1], M=rot_x(math.pi / 2 + math.asin(max(-1, min(1, -d[1])))), cols=[GOLD_L, GOLD_T, GREEN_T, shade(GREEN_T, 1.2)])
            if i < n and FINE:                                              # a pointed drip tile between two rows
                a, b_ = P((x + 0.05) / re, 0), P((x + (2 * re - 0.06) / n - 0.05) / re, 0)
                m = (a + b_) / 2 - UP * 0.085 + v3(0, 0, 0.012)
                for q in ((a, b_, m), (b_, a, m)):
                    nn = norm(np.cross(q[1] - q[0], q[2] - q[0]))
                    tl.tri(*[tl.add(p, nn, shade(GREEN_T, 1.15)) for p in q])
        m = int(2 * re / 0.27)                                            # two layers of rafters with bright ends
        for i in range(m + 1 if FINE else 0):
            u = -0.97 + 1.94 * i / m
            for t0, t1, dy, r in ((rafters_to, 0.16, -0.175, 0.036), (0.3, 0.025, -0.125, 0.03)):
                a, b_ = P(u, t0, dy), P(u, t1, dy)
                cylinder(tl, a, b_, r, r, 6, shade(JADE, 0.85), cap=False)
                d = norm(b_ - a)
                k0 = tl.add(b_ + d * 0.004, d, GILT)
                ring = [tl.add(b_ + (v3(math.cos(g), math.sin(g), 0)) * r * 1.02, d, GILT) for g in np.linspace(0, math.tau, 7)[:-1]]
                for q in range(6):
                    tl.tri(k0, ring[q], ring[(q + 1) % 6])
    side(base, tiles)
    for k in range(1):                                                    # the ridges over the corners, with a row of small beasts, curling up at the end
        M = rot_y(k * math.pi / 2)
        pts = [M @ (P(1, t) + UP * 0.07) for t in np.linspace(0.98, 0, 11)]
        d = norm((pts[-1] - pts[-2]) * v3(1, 0, 1))
        tail = [pts[-1] + d * 0.16 + UP * 0.1, pts[-1] + d * 0.26 + UP * 0.25, pts[-1] + d * 0.27 + UP * 0.4]
        tube(tiles, pts + tail, [0.085] * 11 + [0.07, 0.045, 0.015], 8, [GOLD_L if i % 2 else GOLD_T for i in range(11)] + [GREEN_T] * 3, [Z0] * 14, start_normal=UP)
        tube(tiles, [p + UP * 0.085 for p in pts], [0.036] * 11, 6, [shade(GOLD_L, 1.1)] * 11, [Z0] * 11, start_normal=UP)
        for q in range(4 if FINE else 0):
            c = pts[10] * (1 - 0.055 * (q + 0.6)) * v3(1, 0, 1)
            i = 10 - (q + 0.6) * 0.055 * re / max(0.01, (re - ra) / 10)
            i = max(0.0, min(9.99, i))
            c = pts[int(i)] + (pts[int(i) + 1] - pts[int(i)]) * (i - int(i)) + UP * 0.12
            lathe(tiles, [(0.05, 0), (0.034, 0.05), (0.045, 0.1), (0.03, 0.15), (0.001, 0.16)], 7, GOLD_L, at=c)
            sphere(tiles, c + UP * 0.175 + d * 0.025, 0.04, GOLD_L, 7)
        # a bronze bell under the corner
        c = M @ P(0.985, 0.01, -0.13)
        cylinder(tiles, c, c - UP * 0.1, 0.006, 0.006, 4, BRASS)
        lathe(tiles, [(0.075, -0.3), (0.062, -0.26), (0.052, -0.17), (0.035, -0.11), (0.001, -0.095)], 12, BRASS, at=c)
        cylinder(tiles, c - UP * 0.26, c - UP * 0.4, 0.004, 0.004, 4, BRASS); box(tiles, c - UP * 0.42, (0.028, 0.03, 0.002), BRASS, ch=0)
    return P


def bracket(mb, x, y, z, reach=0.55, k=1.0, corner=False):
    """A bracket set (dougong) over a beam: blocks and curved arms, blue and green with white edges, stepping out twice."""
    M = rot_y(math.pi / 4 * (1 if x > 0 else -1)) if corner else np.eye(3)
    at = v3(x, y, z)

    def arm(c, half, along, col):
        """an arm with ends cut upwards; `along`: 0 = X, 2 = Z"""
        h = 0.045 * k
        prof = [(-half, 0.3 * h), (-half * 0.8, -h), (half * 0.8, -h), (half, 0.3 * h), (half, h), (-half, h)]
        for s in (-1, 1):
            w = 0.034 * k * s
            ids = [mb.add(at + M @ (c + (v3(a, b, w) if along == 0 else v3(w, b, a))), M @ (v3(0, 0, s) if along == 0 else v3(s, 0, 0)), shade(col, 1.0)) for a, b in prof]
            flip = (s > 0) == (along == 0)
            for q in range(1, 5):
                mb.tri(*((ids[0], ids[q], ids[q + 1]) if flip else (ids[0], ids[q + 1], ids[q])))
        for q in range(6):
            (a0, b0), (a1, b1) = prof[q], prof[(q + 1) % 6]
            n = norm(v3(b1 - b0, -(a1 - a0), 0))
            n = M @ (n if along == 0 else v3(0, n[1], n[0]))
            w = 0.034 * k
            p = [v3(a0, b0, w), v3(a0, b0, -w), v3(a1, b1, -w), v3(a1, b1, w)]
            if along == 2:
                p = [v3(-p_[2], p_[1], p_[0]) for p_ in p]
            mb.quad(*[mb.add(at + M @ (c + p_), n, CREAM if q in (0, 2) else shade(col, 1.25)) for p_ in p])

    def cube(c, w=0.05):
        if not FINE:
            return
        box(mb, at + M @ c, (w * k, 0.026 * k, w * k), shade(BLUE, 1.15), M=M, ch=0)
    box(mb, at + UP * 0.04 * k, (0.085 * k, 0.04 * k, 0.085 * k), BLUE, M=M, ch=0.008)
    if not corner:
        arm(v3(0, 0.125 * k, 0), 0.24 * k, 0, JADE)
        for q in (-0.2, 0.2):
            cube(v3(q * k, 0.195 * k, 0))
    arm(v3(0, 0.125 * k, reach * 0.18), reach * 0.55, 2, BLUE)
    cube(v3(0, 0.195 * k, reach * 0.62))
    arm(v3(0, 0.265 * k, reach * 0.62), 0.27 * k, 0, JADE)
    for q in (-0.23, 0, 0.23):
        cube(v3(q * k, 0.335 * k, reach * 0.62))
    arm(v3(0, 0.265 * k, reach * 0.4), reach * 0.75, 2, BLUE)


def column(solid, stone, x, z, y0, y1, r):
    if stone is not None:                                                 # drum base with a ring of lotus petals
        lathe(stone, [(r + 0.13, y0 - 0.02), (r + 0.13, y0 + 0.05), (r + 0.1, y0 + 0.06), (r + 0.115, y0 + 0.12), (r + 0.07, y0 + 0.19), (r + 0.02, y0 + 0.21)], 20 if FINE else 8, GRANITE, at=(x, 0, z))
        for k in range(10 if FINE else 0):
            a = k / 10 * math.tau
            sphere(stone, v3(x + math.cos(a) * (r + 0.09), y0 + 0.115, z + math.sin(a) * (r + 0.09)), 0.048, GRANITE_2, 6)
        y0 += 0.2
    lathe(solid, [(r * 1.02, y0), (r * 1.02, y0 + 0.5), (r, (y0 + y1) / 2), (r * 0.94, y1)], 18 if FINE else 8, RED, at=(x, 0, z), cols=[shade(RED, 0.8), RED, RED, RED])
    for a, b in ((y0, 0.06), (y1 - 0.46, 0.05), (y1 - 0.3, 0.05)):
        lathe(solid, [(r * 0.98, a), (r * 1.1, a + 0.008), (r * 1.1, a + b - 0.008), (r * 0.98, a + b)], 18 if FINE else 8, GILT, at=(x, 0, z))
    lathe(solid, [(r * 1.0, y1 - 0.245), (r * 1.04, y1 - 0.24), (r * 1.04, y1 - 0.02), (r, y1)], 18 if FINE else 8, JADE, at=(x, 0, z))


def painted_beam(mb, x0, x1, y, z, h, d):
    """A lintel painted in blue and green panels with gold lines, seen from both sides."""
    c, L = (x0 + x1) / 2, x1 - x0
    box(mb, v3(c, y, z), (L / 2, h, d), RED, ch=0.012)
    for s in (-1, 1):
        zz = z + s * (d + 0.004)
        n = max(3, int(round(L / 0.62)) | 1)
        for i in range(n):
            a, b = x0 + 0.14 + (L - 0.28) * i / n + 0.02, x0 + 0.14 + (L - 0.28) * (i + 1) / n - 0.02
            m = (a + b) / 2
            box(mb, v3(m, y, zz), ((b - a) / 2, h * 0.74, 0.004), GILT, ch=0)
            box(mb, v3(m, y, zz + s * 0.003), ((b - a) / 2 - 0.014, h * 0.74 - 0.014, 0.004), BLUE if i % 2 else JADE, ch=0)
            for q in (-1, 1):
                scroll(mb, m + q * (b - a) * 0.22, y, zz + s * 0.009, h * 0.42, 1.1, q, 0.4, 0.008, GILT, s)
            if FINE:
                lathe(mb, [(0.0, 0.006), (h * 0.18, 0.004), (h * 0.22, 0.0)], 8, CREAM, at=(m, y, zz + s * 0.006), M=rot_x(s * math.pi / 2))


def fretwork(mb, x0, x1, y0, y1, z, col=RED, cell=0.2, t=0.013):
    """Openwork of thin bars, small squares set inside a frame, every other one with a smaller square."""
    nx, ny = max(1, round((x1 - x0) / cell)), max(1, round((y1 - y0) / cell))
    for i in range(nx + 1):
        box(mb, v3(x0 + (x1 - x0) * i / nx, (y0 + y1) / 2, z), (t, (y1 - y0) / 2, t * 1.3), col, ch=0)
    for j in range(ny + 1):
        box(mb, v3((x0 + x1) / 2, y0 + (y1 - y0) * j / ny, z), ((x1 - x0) / 2, t, t * 1.3), col, ch=0)
    dx, dy = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            c = v3(x0 + dx * (i + 0.5), y0 + dy * (j + 0.5), z)
            if (i + j) % 2 == 0 and FINE:
                box(mb, c, (dx / 2, t * 0.6, t * 0.8), col, ch=0)
                box(mb, c, (dx * 0.17, dx * 0.17, t * 1.1), GILT if (i + j) % 4 == 0 else JADE, M=rot_z(math.pi / 4), ch=0)


def board(solid, x, y, z, w, h, sz=1):
    """The board for a gilt inscription of w x h; its face lies at z + sz * 0.045."""
    box(solid, v3(x, y, z), (w / 2 + 0.02, h / 2 + 0.02, 0.04), hexc('#1c2530'), ch=0.006)
    for sy in (-1, 1):
        box(solid, v3(x, y + sy * (h / 2 + 0.05), z), (w / 2 + 0.1, 0.04, 0.065), RED, ch=0.01)
        box(solid, v3(x, y + sy * (h / 2 + 0.012), z), (w / 2 + 0.02, 0.008, 0.052), GILT, ch=0)
    for sx in (-1, 1):
        box(solid, v3(x + sx * (w / 2 + 0.05), y, z), (0.04, h / 2 + 0.06, 0.065), RED, ch=0.01)
        box(solid, v3(x + sx * (w / 2 + 0.012), y, z), (0.008, h / 2, 0.052), GILT, ch=0)
        for sy in (-1, 1):
            sphere(solid, v3(x + sx * (w / 2 + 0.09), y + sy * (h / 2 + 0.09), z), 0.04, GILT, 8)


def red_lantern(solid, glow, p, r=0.2):
    """A round silk lantern with gilt caps and a tassel; `p`: where its cord is tied."""
    y = p[1] - 0.22 - r
    cylinder(solid, p, v3(p[0], y + r, p[2]), 0.006, 0.006, 4, IRON, cap=False)
    n = 14
    for k in range(n):                                                    # ribs of silk, each a little puffed
        a0, a1 = k / n * math.tau, (k + 1) / n * math.tau
        rows = []
        for t in np.linspace(0.32, math.pi - 0.32, 9):
            row = []
            for q, f in ((0, 0.95), (0.5, 1.0), (1, 0.95)):
                a = a0 + (a1 - a0) * q
                d = v3(math.cos(a) * math.sin(t), math.cos(t) * 0.86, math.sin(a) * math.sin(t))
                row.append(glow.add(v3(p[0], y, p[2]) + d * r * f, d, mix(hexc('#c8261c'), hexc('#ff6a3a'), (1 - abs(math.cos(t))) * (0.35 + 0.65 * (f == 1.0)))))
            rows.append(row)
        for u, w in zip(rows, rows[1:]):
            for q in range(2):
                glow.quad(u[q], u[q + 1], w[q + 1], w[q])
    for s in (-1, 1):
        lathe(solid, [(r * 0.36, y + s * r * 0.8 - 0.02), (r * 0.38, y + s * r * 0.8), (r * 0.34, y + s * r * 0.8 + 0.025)], 14, GILT, at=(p[0], 0, p[2]), cap=True)
    lathe(solid, [(0.004, y - r - 0.3), (0.03, y - r - 0.28), (0.022, y - r - 0.08), (0.03, y - r - 0.04), (0.012, y - r + 0.03)], 9, hexc('#d9361f'), at=(p[0], 0, p[2]))


STAIR = dict(x0=1.15, x1=2.2, z0=1.93, zc=-1.15, z1=-2.2, run=0.28, n1=12, n2=10)      # up northwards, a corner, then west
HOLE_S, HOLE_W = 0.25, 1.15 - 9 * 0.28                                                  # the opening above it reaches this far south and west


def stair(wood, solid):
    """Two flights round a corner, 22 steps from the ground floor to the upper one."""
    q = STAIR
    rise = (UPPER - PLINTH) / (q['n1'] + q['n2'])
    xm, zm = (q['x0'] + q['x1']) / 2, (q['zc'] + q['z1']) / 2
    half = (q['x1'] - q['x0']) / 2
    H = lambda level: PLINTH + rise * level
    for i in range(1, q['n1']):
        z = q['z0'] - q['run'] * (i - 0.5)
        box(wood, v3(xm, H(i) - 0.022, z + 0.012), (half, 0.022, q['run'] / 2 + 0.018), WARM, ch=0.008)
        box(wood, v3(xm, H(i) - rise / 2 - 0.02, z + q['run'] / 2 - 0.012), (half, rise / 2, 0.012), DARK, ch=0)
    box(wood, v3(xm, H(q['n1'] - 0.5) - 0.02, q['zc'] - 0.012), (half, rise / 2, 0.012), DARK, ch=0)
    for i in range(5):                                                    # the corner
        z = q['zc'] - (i + 0.5) * (q['zc'] - q['z1']) / 5
        box(wood, v3(xm, H(q['n1']) - 0.022, z), (half, 0.022, (q['zc'] - q['z1']) / 10 - 0.003), shade(WARM, 0.94 + 0.04 * (i % 2)), ch=0.005)
    box(wood, v3(xm, H(q['n1']) - 0.1, zm), (half, 0.05, half), DARK, ch=0.01)
    for sx in (q['x0'] + 0.06, q['x1'] - 0.06):
        for sz in (q['zc'] - 0.06, q['z1'] + 0.06):
            box(solid, v3(sx, (PLINTH + H(q['n1'])) / 2 - 0.07, sz), (0.055, (H(q['n1']) - PLINTH) / 2 - 0.07, 0.055), RED, ch=0.01)
    for j in range(1, q['n2']):
        x = q['x0'] - q['run'] * (j - 0.5)
        box(wood, v3(x + 0.012, H(q['n1'] + j) - 0.022, zm), (q['run'] / 2 + 0.018, 0.022, half), WARM, ch=0.008)
        box(wood, v3(x + q['run'] / 2 - 0.012, H(q['n1'] + j) - rise / 2 - 0.02, zm), (0.012, rise / 2, half), DARK, ch=0)
    box(wood, v3(HOLE_W - 0.012, UPPER - rise / 2 - 0.02, zm), (0.012, rise / 2, half), DARK, ch=0)
    sl = rise / q['run']
    # stringers and handrails
    for x in (q['x0'] + 0.0, q['x1'] - 0.0):
        a, b = v3(x, H(0) + 0.02, q['z0'] + 0.03), v3(x, H(q['n1'] - 1) + 0.02, q['zc'] + 0.0)
        beam(wood, a, b, 0.025, 0.13, DARK)
        rail(solid, v3(x, H(1) - 0.02, q['z0'] - 0.02), v3(x, H(q['n1']) - 0.02, q['zc']), 0.92, 6)
    for z in (q['zc'] + 0.0, q['z1'] - 0.0):
        a, b = v3(q['x0'] + 0.03, H(q['n1']) + 0.02, z), v3(HOLE_W, H(q['n1'] + q['n2'] - 1) + 0.02, z)
        beam(wood, a, b, 0.025, 0.13, DARK)
        rail(solid, v3(q['x0'] - (0.04 if z == q['zc'] else 0), H(q['n1'] + 1) - 0.02, z), v3(HOLE_W, UPPER, z), 0.92, 6)
    rail(solid, v3(q['x1'], H(q['n1']), q['zc']), v3(q['x1'], H(q['n1']), q['z1']), 0.92, 3)
    rail(solid, v3(q['x1'], H(q['n1']), q['z1']), v3(q['x0'], H(q['n1']), q['z1']), 0.92, 3)


def rail(mb, a, b, h, n, ends=True):
    """A lacquered handrail between two points of the floor, with square bars and small gilt knobs on its posts."""
    beam(mb, a + UP * h, b + UP * h, 0.035, 0.028, RED)
    beam(mb, a + UP * (h * 0.78), b + UP * (h * 0.78), 0.018, 0.016, RED)
    beam(mb, a + UP * 0.16, b + UP * 0.16, 0.018, 0.02, RED)
    for i in range(1, n):
        p = a + (b - a) * i / n
        box(mb, p + UP * (0.16 + h * 0.78) / 2, (0.013, (h * 0.78 - 0.16) / 2, 0.013), RED_D, ch=0)
        sphere(mb, p + UP * h * 0.89, 0.024, GILT, 6)
    if ends:
        for p in (a, b):
            box(mb, p + UP * (h + 0.06) / 2, (0.042, (h + 0.06) / 2, 0.042), RED, ch=0.01)
            sphere(mb, p + UP * (h + 0.1), 0.05, GILT, 9)


def tower(emit, lod):
    """In pieces, so that what is alike is stored once: `summitSide` stands on all four sides (made as the +Z side),
    `summitFront` on the two with steps, `summitBack` on the two with benches, `summitTower` is the rest."""
    stone, wood, solid, tiles, glow = MB(), MB(), MB(), MB(), MB()
    s_stone, s_solid, s_tiles, s_glow = MB(), MB(), MB(), MB()
    f_stone, f_tiles, b_stone, b_solid = MB(), MB(), MB(), MB()
    # ---- the plinth: a moulded base of granite, steps to the south and to the west, slabs on top
    H = 4.05
    for y0, y1, out in ((-0.1, 0.1, 0.07), (0.1, 0.16, 0.03), (0.16, 0.36, -0.02), (0.36, 0.42, 0.02), (0.42, PLINTH - 0.005, 0.05)):
        box(stone, v3(0, (y0 + y1) / 2, 0), (H + out, (y1 - y0) / 2, H + out), GRANITE_2 if out > 0 else GRANITE_3, ch=0.012)

    for i in range(7):
            x = -3.48 + 1.16 * i
            st = b_stone if abs(x) < 1.3 else s_stone
            frame(st, x, 0.26, H - 0.02, 0.52, 0.09, 0.02, 0.014, GRANITE)
            scroll(st, x - 0.16, 0.26, H - 0.012, 0.055, 1.5, 1, 0.3, 0.009, GRANITE, 1, 0.12)
            scroll(st, x + 0.16, 0.26, H - 0.012, 0.055, 1.5, -1, math.pi - 0.3, 0.009, GRANITE, 1, 0.12)
    n = 9
    for i in range(n):
        for j in range(n):
            w = 2 * (H + 0.02) / n
            t = (0.84, 0.86, 0.86) if (i + j) % 2 else (0.95, 0.93, 0.88)
            box(stone, v3(-H - 0.02 + w * (i + 0.5), PLINTH - 0.02, -H - 0.02 + w * (j + 0.5)), (w / 2 - 0.004, 0.022, w / 2 - 0.004), shade(t, 0.97 + 0.05 * ((i * 7 + j * 3) % 3)), ch=0.005)
    for t in (f_stone,):
        for q in range(2):
            box(t, v3(0, PLINTH * (2 - q) / 3 - 0.13, H + 0.05 + 0.33 * (q + 0.5)), (1.2, 0.13, 0.185), GRANITE, ch=0.015)
        for sx in (-1, 1):                                                # sloping side stones
            for (z0, z1, y) in ((0, 0.36, 0.52), (0.36, 0.76, 0.3)):
                box(t, v3(sx * 1.33, y / 2 - 0.05, H + 0.05 + (z0 + z1) / 2), (0.13, y / 2 + 0.05, (z1 - z0) / 2), GRANITE_2, ch=0.02)
            lathe(t, [(0.12, 0.26), (0.13, 0.3), (0.09, 0.34), (0.12, 0.42), (0.13, 0.5), (0.08, 0.58), (0.001, 0.62)], 14, GRANITE, at=(sx * 1.33, 0.02, H + 0.62))
    # ---- ground floor
    R, top = LOWER_RING, 3.44
    ring = [-R, -1.15, 1.15, R]
    for x in ring[1:]:
        column(s_solid, s_stone, x, R, PLINTH, top, 0.155)

    def ground(so, ti):
        for a, b in zip(ring, ring[1:]):
            painted_beam(ti, a + 0.12, b - 0.12, top - 0.14, R, 0.13, 0.085)
            box(so, v3((a + b) / 2, top - 0.14, R), ((b - a) / 2 - 0.1, 0.12, 0.08), RED, ch=0)
            fretwork(ti, a + 0.17, b - 0.17, top - 0.62, top - 0.32, R, cell=0.16)
            for s, c in ((1, a), (-1, b)):                                # curled corner pieces
                for q in range(3):
                    scroll(ti, c + s * (0.24 + 0.1 * q), top - 0.72 - 0.0 * q + 0.06 * q, R, 0.075 - 0.014 * q, 1.3, s, 0.5, 0.012, GILT, 1)
        box(so, v3(0, top + 0.02, R), (R + 0.3, 0.025, 0.12), RED, ch=0.006)
        for x in (-2.2, -1.15, 0, 1.15, 2.2):
            bracket(ti, x, top + 0.045, R, 0.62)
        bracket(ti, R, top + 0.045, R, 0.86, corner=True)
        for so in (b_solid,):                                             # benches with a leaning back (美人靠) on the two sides without steps
            for a, b in ((ring[0], ring[1]), (ring[1], ring[2]), (ring[2], ring[3])):
                a, b = a + 0.17, b - 0.17
                box(so, v3((a + b) / 2, PLINTH + 0.44, R - 0.14), ((b - a) / 2, 0.028, 0.21), shade(RED, 1.05), ch=0.01)
                fretwork(so, a + 0.03, b - 0.03, PLINTH + 0.06, PLINTH + 0.4, R - 0.0, cell=0.17)
                for i in range(int((b - a) / 0.13) + 1):
                    x = a + 0.03 + (b - a - 0.06) * i / int((b - a) / 0.13)
                    tube(so, [v3(x, PLINTH + 0.46, R + 0.03), v3(x, PLINTH + 0.66, R + 0.07), v3(x, PLINTH + 0.86, R + 0.19)], [0.013] * 3, 5, [RED] * 3, [Z0] * 3, cap=False)
                beam(so, v3(a, PLINTH + 0.88, R + 0.2), v3(b, PLINTH + 0.88, R + 0.2), 0.035, 0.03, RED)
    ground(s_solid, s_tiles)
    # ---- the upper floor: beams, boards with an opening over the stair, a carved edge
    e = SLAB
    for s in (-1, 1):
        box(solid, v3(s * UPPER_RING, 4.0, 0), (0.09, 0.12, R + 0.1), RED, ch=0.01); box(solid, v3(0, 4.0, s * UPPER_RING), (R + 0.1, 0.12, 0.09), RED, ch=0.01)
        box(solid, v3(s * R, 3.98, 0), (0.1, 0.14, R + 0.1), RED, ch=0.01); box(solid, v3(0, 3.98, s * R), (R + 0.1, 0.14, 0.1), RED, ch=0.01)
    q = STAIR
    hx0, hx1, hz0 = q['x0'] - 0.03, q['x1'] + 0.05, q['z1'] - 0.05
    floors = [(-e, e, HOLE_S, e), (-e, e, -e, hz0), (-e, HOLE_W, hz0, q['zc'] + 0.03), (-e, hx0, q['zc'] + 0.03, HOLE_S), (hx1, e, hz0, HOLE_S)]
    for (x0, x1, z0, z1) in floors:
        m = max(1, round((z1 - z0) / 0.19))
        for i in range(m):
            w = (z1 - z0) / m
            L, cuts = x1 - x0, [x0]
            while cuts[-1] < x1 - 2.6:
                cuts.append(cuts[-1] + 1.5 + 0.9 * (abs(math.sin(i * 5.1 + len(cuts) * 2.3)) % 1))
            cuts.append(x1)
            for a, b in zip(cuts, cuts[1:]):
                box(wood, v3((a + b) / 2, UPPER - 0.02, z0 + w * (i + 0.5)), ((b - a) / 2 - 0.002, 0.02, w / 2 - 0.0025), shade(WARM, 0.88 + 0.12 * (abs(math.sin(i * 9.7 + a)) % 1)), ch=0.004)
        box(solid, v3((x0 + x1) / 2, UPPER - 0.115, (z0 + z1) / 2), ((x1 - x0) / 2, 0.072, (z1 - z0) / 2), RED, ch=0)
        for i in range(int((x1 - x0) / 0.42)):                            # joists and pale boards: the ceiling below
            for j in range(max(1, int((z1 - z0) / 0.62))):
                w, d = (x1 - x0) / int((x1 - x0) / 0.42), (z1 - z0) / max(1, int((z1 - z0) / 0.62))
                box(tiles, v3(x0 + w * (i + 0.5), UPPER - 0.19, z0 + d * (j + 0.5)), (w / 2 - 0.035, 0.006, d / 2 - 0.03), hexc('#e8cf9d') if (i + j) % 2 else hexc('#d8b67c'), ch=0)

    def gallery(so, ti):
        box(so, v3(0, UPPER - 0.1, e + 0.02), (e + 0.04, 0.085, 0.03), RED, ch=0.008)
        for i in range(13):
            x = -e + 0.27 + (2 * e - 0.54) * i / 12
            box(ti, v3(x, UPPER - 0.1, e + 0.052), (0.22, 0.05, 0.004), GILT, ch=0); box(ti, v3(x, UPPER - 0.1, e + 0.055), (0.205, 0.036, 0.004), JADE if i % 2 else BLUE, ch=0)
        g, m = e - 0.1, 6
        for i in range(m):
            a, b = v3(-g + 2 * g * i / m, UPPER, g), v3(-g + 2 * g * (i + 1) / m, UPPER, g)
            beam(so, a + UP * 1.0, b + UP * 1.0, 0.045, 0.035, RED)
            beam(so, a + UP * 0.72, b + UP * 0.72, 0.022, 0.022, RED); beam(so, a + UP * 0.1, b + UP * 0.1, 0.022, 0.03, RED)
            fretwork(so, a[0] + 0.06, b[0] - 0.06, UPPER + 0.14, UPPER + 0.7, g, cell=0.19)
            for f in (0.25, 0.5, 0.75):
                lathe(ti, [(0.03, 0.74), (0.045, 0.8), (0.025, 0.88), (0.04, 0.95)], 8, GILT, at=a + (b - a) * f)
            box(so, a + UP * 0.58, (0.055, 0.58, 0.055), RED, ch=0.012)
            lathe(ti, [(0.05, 1.16), (0.062, 1.2), (0.05, 1.24), (0.065, 1.3), (0.03, 1.37), (0.001, 1.4)], 10, GILT, at=a)
    gallery(s_solid, s_tiles)
    # rails round the opening
    for a, b, m in (((hx0, q['zc'] + 0.03), (hx0, HOLE_S), 5), ((hx0, HOLE_S), (hx1, HOLE_S), 5), ((hx1, HOLE_S), (hx1, hz0), 9), ((hx1, hz0), (HOLE_W, hz0), 13), ((HOLE_W, q['zc'] + 0.03), (hx0, q['zc'] + 0.03), 9)):
        rail(solid, v3(a[0], UPPER, a[1]), v3(b[0], UPPER, b[1]), 1.0, m)
    # ---- upper storey
    r, high = UPPER_RING, 7.3
    ring2 = [-r, -0.9, 0.9, r]
    for x in ring2[1:]:
        column(s_solid, None, x, r, UPPER, high, 0.12)

    def upper(so, ti):
        for a, b in zip(ring2, ring2[1:]):
            painted_beam(ti, a + 0.09, b - 0.09, high - 0.12, r, 0.11, 0.07)
            box(so, v3((a + b) / 2, high - 0.12, r), ((b - a) / 2 - 0.08, 0.1, 0.065), RED, ch=0)
            fretwork(ti, a + 0.13, b - 0.13, high - 0.54, high - 0.28, r, cell=0.14)
        box(so, v3(0, high + 0.02, r), (r + 0.25, 0.025, 0.1), RED, ch=0.006)
        for x in (-1.65, -0.9, 0, 0.9, 1.65):
            bracket(ti, x, high + 0.045, r, 0.8)
        bracket(ti, r, high + 0.045, r, 1.12, corner=True)
        box(so, v3(0, high + 0.4, r), (r + 0.1, 0.05, 0.05), RED, ch=0)
    upper(s_solid, s_tiles)
    box(solid, v3(0, high + 0.42, 0), (r, 0.02, r), hexc('#d8b67c'), ch=0)          # a coffered ceiling, a gilt sun in the middle
    for i in range(7):
        t = -r + 2 * r * i / 6
        box(tiles, v3(t, high + 0.36, 0), (0.03, 0.05, r), JADE, ch=0); box(tiles, v3(0, high + 0.36, t), (r, 0.05, 0.03), JADE, ch=0)
    for i in range(6):
        for j in range(6):
            c = (-r + 2 * r * (i + 0.5) / 6, high + 0.395, -r + 2 * r * (j + 0.5) / 6)
            lathe(tiles, [(0.001, -0.03), (0.1, -0.024), (0.12, -0.012), (0.2, -0.012), (0.26, 0.0)], 12, GILT, at=c, cols=[GILT, CREAM, GILT, BLUE, JADE])
    # ---- roofs
    hip_roof(s_solid, s_tiles, 3.42, 5.02, 3.3, 0.72, 0.5, power=1.45, rafters_to=0.95)
    hip_roof(s_solid, s_tiles, 7.42, 4.45, 0.2, 2.75, 0.75, power=1.62, rafters_to=0.46)
    apex = 7.42 + 2.75
    lathe(tiles, [(0.4, apex - 0.12), (0.42, apex + 0.0), (0.3, apex + 0.08), (0.2, apex + 0.16), (0.3, apex + 0.24), (0.36, apex + 0.42), (0.3, apex + 0.6), (0.14, apex + 0.72), (0.2, apex + 0.8), (0.24, apex + 0.94), (0.16, apex + 1.08),
                  (0.06, apex + 1.16), (0.035, apex + 1.4), (0.001, apex + 1.62)], 22, GILT, cols=[GREEN_T, GREEN_T, GOLD_T, GOLD_T] + [GILT] * 10)
    # ---- lanterns: four under the lower eaves, one inside, one upstairs
    red_lantern(s_tiles, s_glow, v3(3.72, 3.5, 3.72), 0.23)
    red_lantern(tiles, glow, v3(-1.0, 4.18, 1.0), 0.26)
    red_lantern(tiles, glow, v3(-0.6, high + 0.36, 0.7), 0.24)
    # ---- boards for the writing (see TOWER in src/world/Summit.ts)
    for t in (f_tiles,):
        board(t, 0, 2.98, R + 0.14, 1.5, 0.46); board(t, 0, high - 0.24, r + 0.16, 1.3, 0.36)
        for sx in (-1, 1):
            board(t, sx * 1.15, 1.72, R + 0.2, 0.25, 1.75)
    t = MB(); board(t, 0, 0, 0, 1.0, 0.24); tiles.merge(t, t=v3((q['x0'] + q['x1']) / 2, 3.7, HOLE_S + 0.14))
    stair(wood, solid)
    for name, parts in (('summitTower', (stone, wood, solid, tiles, glow)), ('summitSide', (s_stone, MB(), s_solid, s_tiles, s_glow)), ('summitFront', (f_stone, MB(), MB(), f_tiles, MB())), ('summitBack', (b_stone, MB(), b_solid, MB(), MB()))):
        for kind, mb in zip(('tri-stone', 'tri-wood', 'solid', 'solid-deco', 'glow'), parts):
            emit(name, kind, lod, mb, **HARD)


# ------------------------------------------------------------------ the railing of the terrace
def railing(emit, lod):
    """`summitPost`: a post with a cloud-wrapped bud, 1.2 m. `summitPanel`: the railing between two posts, 1.5 m from
    middle to middle along +X (the game stretches it to fit)."""
    st = MB()
    box(st, v3(0, 0.45, 0), (0.095, 0.47, 0.095), GRANITE, ch=0.014)
    for k in range(4):
        t = MB(); frame(t, 0, 0.5, 0.095, 0.066, 0.36, 0.013, 0.008, GRANITE); scroll(t, 0, 0.55, 0.1, 0.045, 1.3, 1 if k % 2 else -1, 0.5, 0.009, GRANITE)
        st.merge(t, M=rot_y(k * math.pi / 2))
    box(st, v3(0, 0.935, 0), (0.112, 0.02, 0.112), GRANITE_2, ch=0.006)
    lathe(st, [(0.07, 0.95), (0.065, 0.98), (0.1, 1.01), (0.108, 1.06), (0.1, 1.12), (0.082, 1.18), (0.05, 1.23), (0.016, 1.26), (0.0, 1.262)], 12 if FINE else 6, GRANITE)
    for k in range(6 if FINE else 0):
        a = k / 6 * math.tau
        pts = [v3(math.cos(a + 0.5 * t) * (0.108 - 0.03 * t), 1.02 + 0.15 * t, math.sin(a + 0.5 * t) * (0.108 - 0.03 * t)) for t in np.linspace(0, 1, 5)]
        tube(st, pts, [0.02, 0.022, 0.02, 0.015, 0.006], 5, [GRANITE_2] * 5, [Z0] * 5)
    emit('summitPost', 'tri-stone', lod, st, **HARD)
    st = MB()
    L = 1.5
    box(st, v3(L / 2, 0.05, 0), (L / 2 - 0.09, 0.05, 0.085), GRANITE_2, ch=0.012)
    box(st, v3(L / 2, 0.32, 0), (L / 2 - 0.09, 0.23, 0.05), GRANITE_2, ch=0.01)
    for s in (-1, 1):
        frame(st, L / 2, 0.32, s * 0.05, L / 2 - 0.13, 0.2, 0.026, 0.014, GRANITE, s)
        for x in (-1, 1):                                                 # waves roll in from both sides under a sun
            for q, (dx, r, y) in enumerate(((0.42, 0.1, 0.27), (0.2, 0.075, 0.235))):
                scroll(st, L / 2 + x * dx, y, s * 0.055, r, 1.35, -x, math.pi / 2, 0.013, GRANITE, s, 0.05)
        lathe(st, [(0.0, 0.014), (0.05, 0.012), (0.062, 0.0)], 10, GRANITE, at=(L / 2, 0.4, s * 0.052), M=rot_x(s * math.pi / 2))
    for x in (0.28, L / 2, L - 0.28):                                     # vases that carry the handrail
        lathe(st, [(0.045, 0.54), (0.05, 0.57), (0.03, 0.6), (0.055, 0.66), (0.06, 0.7), (0.035, 0.75), (0.07, 0.8)], 8 if FINE else 4, GRANITE, at=(x, 0, 0))
        for s in (-1, 1):
            box(st, v3(x + s * 0.07, 0.785, 0), (0.06, 0.018, 0.035), GRANITE_2, M=rot_z(s * 0.3), ch=0.004)
    box(st, v3(L / 2, 0.845, 0), (L / 2 - 0.09, 0.045, 0.06), GRANITE, ch=0.02)
    emit('summitPanel', 'tri-stone', lod, st, **HARD)


# ------------------------------------------------------------------ the stone with the name of the peak
def name_stone(emit):
    """A tall weathered stone on a low bed of rock. Its two faces, at z = +-0.33, are dressed flat for writing about 0.8 m wide and 1.75 m high round y = 1.5."""
    def sdf(p):
        lean = p @ rot_z(-0.05)
        a = block(lean, v3(0.02, 1.35, 0), v3(0.62, 1.42, 0.46), 0.3)
        b = block(p @ rot_z(0.13), v3(0.42, 0.75, 0.02), v3(0.42, 0.95, 0.4), 0.26)
        c = block(p @ rot_z(-0.16), v3(-0.42, 0.55, -0.03), v3(0.4, 0.7, 0.42), 0.24)
        tip = p @ rot_z(0.5)
        e = np.minimum(np.minimum(a, b), c)
        e = smax(e, tip[..., 1] - 2.72, 0.12)                             # the top is broken off at a slant
        return smax(e, np.abs(p[..., 2]) - 0.36, 0.07)
    s = Stone(sdf, seed=12, rough=0.06, chip=0.026, scale=1.05, strata=0.016)
    st = s.skin((0, -0.25, 0), (0, 2.2, 0), 64, 44, front=0.12, col=(0.9, 0.89, 0.86))
    for i, p in enumerate(st.v):
        for f in (-1, 1):
            if abs(p[2] - f * 0.36) < 0.1 and abs(p[0]) < 0.62:
                st.v[i] = (p[0], p[1], f * 0.36 + (p[2] - f * 0.36) * 0.1)
    rng = random.Random(3)
    for (x, z, w, h, d) in ((-0.95, 0.1, 0.42, 0.3, 0.4), (0.98, -0.12, 0.46, 0.36, 0.42), (0.5, 0.62, 0.36, 0.2, 0.26), (-0.42, 0.66, 0.42, 0.17, 0.26), (-0.3, -0.62, 0.5, 0.22, 0.28), (0.55, -0.6, 0.34, 0.27, 0.24)):
        q = Stone(lambda p, w=w, h=h, d=d: block(p, v3(0, 0, 0), v3(w, h, d), min(w, h, d) * 0.75), seed=int(x * 100) + 200, rough=0.07, chip=0.024, scale=1.7)
        st.merge(q.skin((0, -h * 0.3, 0), (0, h * 0.35, 0), 20, 12, cap=0.36, col=shade((0.86, 0.85, 0.8), rng.uniform(0.85, 1.05))), M=rot_y(rng.uniform(-0.5, 0.5)), t=v3(x, h * 0.35, z))
    emit('summitStone', 'tri-stone-whole', 0, st)


# ------------------------------------------------------------------ pines shaped by the wind
def pine(emit, name, seed, spine, r0, pads, roots=0.0):
    """A pine: `spine` the line of its trunk, `pads` (x, y, z, rx, rz) flat shelves of needles, each on a limb of its own."""
    NEEDLE, NEEDLE_L, BARK = hexc('#2c5a2f'), hexc('#6f9a45'), (0.95, 0.72, 0.6)
    S = [v3(*p) for p in spine]
    line = []
    for i in range(len(S) - 1):                                           # a smooth line through the points
        a, b, c, d = S[max(0, i - 1)], S[i], S[i + 1], S[min(len(S) - 1, i + 2)]
        for t in np.linspace(0, 1, 7)[:-1]:
            line.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    line.append(S[-1])
    for lod in (0, 2):
        rng = random.Random(seed)
        bark, frond = MB(), MB()
        L = line if lod == 0 else line[::3] + [line[-1]]
        m = len(L)
        rad = [r0 * (1 - 0.72 * (i / (m - 1)) ** 0.9) * (1 + 0.7 * max(0, 1 - i / (m * 0.14)) ** 2) * (1 + (0.07 * math.sin(i * 2.7) if lod == 0 else 0)) for i in range(m)]
        tube(bark, L, rad, 12 if lod == 0 else 6, [shade(BARK, 0.72 + 0.34 * i / m) for i in range(m)], [(0.02 * i / m, 0) for i in range(m)])
        if roots and lod == 0:                                            # roots that grip the rock
            for k in range(6):
                a = k / 6 * math.tau + 0.4
                d = v3(math.cos(a), 0, math.sin(a))
                f = roots * rng.uniform(0.7, 1.2)
                tube(bark, [L[0] + UP * 0.3 + d * r0 * 0.5, L[0] + d * f * 0.45 + UP * 0.1, L[0] + d * f + UP * -0.06, L[0] + d * f * 1.35 - UP * 0.4], [r0 * 0.6, r0 * 0.42, r0 * 0.26, r0 * 0.1], 7, [shade(BARK, 0.8)] * 4, [Z0] * 4)
        for pi, (x, y, z, rx, rz) in enumerate(pads):
            c, ph = v3(x, y, z), rng.random()
            j = min(range(len(L)), key=lambda i: np.linalg.norm((L[i] - c) * v3(1, 1.7, 1)) + (0.6 if L[i][1] > y else 0))
            a = L[j]
            mid = (a + c) / 2 + UP * (0.12 - 0.16 * (pi % 2)) + v3(rng.uniform(-0.1, 0.1), 0, rng.uniform(-0.1, 0.1))
            rr = min(r0 * 0.42, rad[j] * 0.75)
            tube(bark, [a, a + (mid - a) * 0.5 + UP * 0.05, mid, c - UP * 0.1], [rr, rr * 0.75, rr * 0.6, rr * 0.4], 8 if lod == 0 else 4, [shade(BARK, 0.9)] * 4, [(0.02, 0), (0.05, ph), (0.1, ph), (0.16, ph)])
            for k in range(7 if lod == 0 else 3):                         # twigs spread under the shelf
                g = k / 7 * math.tau + ph * 6 if lod == 0 else k / 3 * math.tau
                e = c + v3(math.cos(g) * rx * 0.72, 0.02, math.sin(g) * rz * 0.72)
                tube(bark, [c - UP * 0.1, (c + e) / 2 - UP * 0.03 + v3(0, rng.uniform(-0.03, 0.05), 0), e], [rr * 0.36, rr * 0.26, rr * 0.1], 5 if lod == 0 else 3, [shade(BARK, 0.85)] * 3, [(0.16, ph), (0.2, ph), (0.26, ph)], cap=False)
            count = int(rx * rz * math.pi * (78 if lod == 0 else 20))
            below = count * 3 // 10                                       # needles in the shade under the shelf, which hide its inside from below
            for k in range(count + below):
                low = k >= count
                f = math.sqrt((k - count + 0.5) / below) * 0.86 if low else math.sqrt((k + 0.5) / count)
                g = k * 2.39996
                wob = 1 + 0.16 * math.sin(g * 3 + pi * 2) + 0.1 * math.sin(g * 5 + pi)
                p = c + v3(math.cos(g) * rx * f * wob, 0.06 + 0.13 * (1 - f * f) + 0.05 * fnoise(v3(math.cos(g) * f * 3 + x, y, math.sin(g) * f * 3 + z), 1.0, 2), math.sin(g) * rz * f * wob)
                out = norm(v3(math.cos(g) * f * 1.5, 1.05 - 0.55 * f, math.sin(g) * f * 1.5) + v3(rng.uniform(-0.3, 0.3), rng.uniform(-0.1, 0.1), rng.uniform(-0.3, 0.3)))
                if low:
                    p[1] = y + 0.03
                    out = norm(v3(math.cos(g) * (0.5 + f), 0.12, math.sin(g) * (0.5 + f)) + v3(rng.uniform(-0.4, 0.4), rng.uniform(-0.25, 0.2), rng.uniform(-0.4, 0.4)))
                s1 = norm(np.cross(out, v3(0.3, 0.2, 1.0)))
                s2 = np.cross(out, s1)
                size = rng.uniform(0.17, 0.24) * (1.0 if lod == 0 else 1.25)
                tint = mix(NEEDLE, NEEDLE_L, max(0, min(1, 0.32 + 0.3 * (1 - f) + rng.uniform(-0.3, 0.35))))
                if low:
                    tint = shade(NEEDLE, rng.uniform(0.62, 0.85))
                needles, width = (11, 0.0135) if lod == 0 else (6, 0.034)
                w = (0.24 + 0.12 * f, ph)
                nn = norm(out * 0.55 + UP * 0.7)
                for q in range(needles):
                    h = q / needles * math.tau + k
                    lean = 0.35 + 0.75 * ((q * 7 + k) % 5) / 4
                    d = norm(out + (s1 * math.cos(h) + s2 * math.sin(h)) * lean)
                    side = norm(np.cross(d, out + v3(0.01, 0, 0.02))) * width
                    b = p - out * 0.02
                    frond.tri(frond.add(b - side, nn, shade(tint, 0.62), (-1, 0), w), frond.add(b + side, nn, shade(tint, 0.62), (-1, 0), w), frond.add(b + d * size, nn, shade(tint, 1.12), (-1, 0), (w[0] + 0.05, ph)))
        emit(name, 'bark', lod, bark); emit(name, 'frond', lod, frond)


def pines(emit):
    # the greeting pine: it leans out of its bed over the edge and holds one long arm out to those who arrive
    pine(emit, 'greetPine', 5, [(0, -0.2, 0), (-0.12, 0.7, 0.1), (-0.5, 1.5, 0.05), (-0.62, 2.3, -0.2), (-0.25, 3.1, -0.35), (-0.05, 3.8, -0.2), (-0.3, 4.4, -0.1)], 0.2,
         [(1.75, 2.35, 0.55, 1.15, 0.72), (2.85, 2.15, 0.85, 0.72, 0.5), (0.85, 2.95, 0.55, 0.85, 0.7), (-1.55, 2.5, -0.35, 0.95, 0.72), (-2.3, 2.15, 0.15, 0.7, 0.52), (-0.5, 2.75, -1.35, 0.85, 0.75),
          (0.75, 3.6, -0.5, 0.85, 0.7), (-1.0, 3.55, 0.2, 0.9, 0.7), (-0.2, 4.15, -0.75, 0.75, 0.62), (0.15, 4.4, 0.25, 0.7, 0.6), (-0.4, 4.72, -0.12, 0.72, 0.62)])
    # one that hangs over the drop from a crack in the rock, and a small stout one
    pine(emit, 'cliffPine', 9, [(0, -0.3, 0), (0.05, 0.4, 0.3), (0.1, 0.8, 0.95), (0.0, 1.05, 1.7), (-0.1, 1.55, 2.2), (0.0, 2.1, 2.4)], 0.17,
         [(0.15, 1.0, 2.7, 0.8, 0.95), (-0.75, 1.25, 1.75, 0.75, 0.65), (0.8, 1.35, 1.6, 0.8, 0.65), (-0.25, 1.9, 2.95, 0.7, 0.6), (0.45, 2.1, 2.05, 0.62, 0.55), (-0.15, 2.45, 2.35, 0.65, 0.6), (0.05, 1.35, 0.75, 0.55, 0.45)], 0.55)
    pine(emit, 'rockPine', 14, [(0, -0.3, 0), (0.1, 0.5, 0), (-0.05, 1.1, 0.12), (0.15, 1.7, 0.05), (0.05, 2.2, -0.05)], 0.13,
         [(0.75, 1.0, 0.1, 0.6, 0.48), (-0.7, 1.25, 0.25, 0.62, 0.5), (0.15, 1.5, -0.6, 0.55, 0.5), (0.65, 1.85, 0.2, 0.52, 0.45), (-0.35, 1.95, -0.05, 0.5, 0.45), (0.1, 2.4, -0.02, 0.5, 0.45)], 0.45)


def azaleas(emit):
    """Low cushions of azalea in full flower, 1.1 m across: `azaleaPink` and `azaleaRed`."""
    for name, seed, cells, lo, hi in (('azaleaRed', 3, [BOUGAIN], (0.72, 0.5, 0.55), (1.0, 0.86, 0.9)), ('azaleaPink', 8, [PINK], (0.8, 0.62, 0.72), (1.0, 0.94, 0.98))):
        for lod in (0, 2):
            rng = random.Random(seed)
            leaf, none = MB(), MB()
            for k, (x, y, z, r, h) in enumerate(((0, 0.24, 0, 0.42, 0.3), (0.34, 0.17, 0.16, 0.3, 0.22), (-0.3, 0.19, 0.2, 0.32, 0.24), (0.02, 0.17, -0.33, 0.32, 0.22), (-0.32, 0.14, -0.2, 0.24, 0.18))):
                # small dark leaves inside, seen between the flowers
                lobe(leaf, none, rng, v3(x, y - 0.02, z), (r * 0.78, h * 0.8, r * 0.78), 0.2 if lod == 0 else 0.36, 30 if lod == 0 else 7, (0.42, 0.5, 0.4), (0.66, 0.78, 0.58), [BAMBOO], rng.random(), None, 0, lod, up=0.5, under=0.4)
                lobe(leaf, none, rng, v3(x, y, z), (r, h, r), 0.24 if lod == 0 else 0.42, 40 if lod == 0 else 10, lo, hi, cells, rng.random(), None, 0, lod, up=0.5, under=0.9)
            emit(name, 'leaf-bloom', lod, leaf)


# ------------------------------------------------------------------ the chain of locks
SPAN, CHAINS = 1.95, ((1.0, 0.12), (0.72, 0.12), (0.44, 0.1))             # length of one span, height and sag of its chains: also in src/game/play/Peak.ts


def padlock(mb, c, s, yaw, col, tilt=0.0, heart=False):
    """A small lock hanging by its shackle from `c`, its face along +Z before `yaw`."""
    M = rot_y(yaw) @ rot_z(tilt)
    P = lambda x, y, z: c + M @ (v3(x, y, z) * s)
    tube(mb, [P(math.cos(a) * 0.3, -0.42 + math.sin(a) * 0.42, 0) for a in np.linspace(-0.15, math.pi + 0.15, 8)], [0.075 * s] * 8, 5, [hexc('#c9ccd0')] * 8, [Z0] * 8)
    if heart:
        pts = []
        for a in np.linspace(0, math.tau, 19)[:-1]:
            pts.append((0.055 * 16 * math.sin(a) ** 3 * 0.72, -0.95 + 0.052 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) * 0.78))
    else:
        pts = [(-0.5, -0.5), (-0.5, -1.2), (-0.36, -1.36), (0.36, -1.36), (0.5, -1.2), (0.5, -0.5), (0.4, -0.42), (-0.4, -0.42)]
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    if area < 0:
        pts = pts[::-1]
    for f in (-1, 1):
        k = mb.add(P(0, -0.92, 0.2 * f), M @ v3(0, 0, f), shade(col, 1.12))
        ids = [mb.add(P(x * 0.9, -0.92 + (y + 0.92) * 0.9, 0.2 * f), M @ v3(x * 0.4, 0, f), col) for x, y in pts]
        for i in range(n):
            j = (i + 1) % n
            mb.tri(*((k, ids[i], ids[j]) if f > 0 else (k, ids[j], ids[i])))
    a = [mb.add(P(x, y, 0.13), M @ norm(v3(x, y + 0.92, 0.3)), shade(col, 0.9)) for x, y in pts]
    b = [mb.add(P(x, y, -0.13), M @ norm(v3(x, y + 0.92, -0.3)), shade(col, 0.8)) for x, y in pts]
    a2 = [mb.add(P(x * 0.9, -0.92 + (y + 0.92) * 0.9, 0.2), M @ norm(v3(x, y + 0.92, 0.6)), col) for x, y in pts]
    b2 = [mb.add(P(x * 0.9, -0.92 + (y + 0.92) * 0.9, -0.2), M @ norm(v3(x, y + 0.92, -0.6)), col) for x, y in pts]
    for i in range(n):
        j = (i + 1) % n
        mb.quad(b[i], b[j], a[j], a[i]); mb.quad(a[i], a[j], a2[j], a2[i]); mb.quad(b2[i], b2[j], b[j], b[i])
    if not heart:                                                         # the keyhole
        lathe(mb, [(0.0, 0.01), (0.09, 0.008), (0.1, 0.0)], 8, hexc('#2a2320'), at=P(0, -0.88, 0.2), M=M @ rot_x(math.pi / 2) * s)


def lock_rail(emit):
    """Two spans of three chains between iron posts along +X, middle at the origin, grown over with locks and red ribbons. The front (+Z) is where one hangs one's own."""
    ir, deco, cloth = MB(), MB(), MB()
    rng = random.Random(21)
    COLS = [hexc('#c8983a'), hexc('#d9b04c'), hexc('#a9782c'), hexc('#b9bcc0'), hexc('#c23a2c'), hexc('#8a5a34'), hexc('#3f6f8f')]
    for i in range(3):
        x = (i - 1) * SPAN
        lathe(ir, [(0.09, 0.0), (0.09, 0.04), (0.055, 0.07), (0.05, 0.12), (0.038, 0.16), (0.036, 1.02), (0.055, 1.05), (0.055, 1.1), (0.035, 1.13)], 14, IRON, at=(x, 0, 0))
        sphere(ir, v3(x, 1.19, 0), 0.07, BRASS, 12)
    for i in range(2):
        for y0, sag in CHAINS:
            def at(t):
                return v3((i - 1) * SPAN + 0.04 + (SPAN - 0.08) * t, y0 - sag * 4 * t * (1 - t), 0)
            n = 24
            for k in range(n):
                a, b = at(k / n), at((k + 1) / n)
                c, d = (a + b) / 2, norm(b - a)
                h = float(np.linalg.norm(b - a)) / 2 + 0.013
                sd = v3(0, 0, 1) if k % 2 else norm(np.cross(v3(0, 0, 1), d))
                ring = []
                for q in range(7):
                    g = q / 6 * math.tau
                    ring.append(c + d * (math.cos(g) * 0.02 + (1 if math.cos(g) > 0 else -1) * (h - 0.02)) + sd * math.sin(g) * 0.022)
                tube(deco, ring, [0.0065] * 7, 3, [shade(IRON, 1.2)] * 7, [Z0] * 7, cap=False)
            for k in range(22):                                           # (every fourth place on the front is left for the player)
                t = (k + 0.5 + rng.uniform(-0.25, 0.25)) / 22
                front = k % 2 == 0
                if front and k % 4 == 0:
                    continue
                if rng.random() < 0.12:
                    continue
                padlock(deco, at(t) + v3(0, -0.004, 0.012 if front else -0.012), rng.uniform(0.055, 0.08), rng.uniform(-0.35, 0.35) + (0 if front else math.pi), rng.choice(COLS), rng.uniform(-0.16, 0.16), rng.random() < 0.3)
            for k in range(3):                                            # ribbons, tied and faded by the sun
                t = rng.uniform(0.08, 0.92)
                p, L, ph = at(t), rng.uniform(0.2, 0.36), rng.random()
                col = rng.choice([hexc('#d2281e'), hexc('#c8322a'), hexc('#e0563f')])
                sphere(cloth, p, 0.018, col, 6)
                for s in (-1, 1):
                    sheet(cloth, lambda u, v, s=s, p=p, L=L: p + v3(s * (0.012 + 0.03 * v) + 0.016 * (u - 0.5) * 2, -L * v, 0.02 + 0.02 * math.sin(v * 5 + s)), 1, 6, col, wind=lambda u, v, ph=ph: (0.7 * v, ph))
    emit('lockRail', 'solid', 0, ir); emit('lockRail', 'solid-deco', 0, deco, **HARD); emit('lockRail', 'canvas', 0, cloth)
    for name, heart in (('loveLock', True),):
        mb = MB(); padlock(mb, v3(0, 0, 0), 0.085, 0, WHITE, 0, heart)
        emit(name, 'paint', 0, mb, **HARD)


def lectern(emit):
    """The guest book on its sloping desk under a small shingled roof. It faces +Z, where the reader stands."""
    m, s = MB(), MB()
    lathe(m, [(0.16, 0.0), (0.16, 0.05), (0.09, 0.09), (0.06, 0.16), (0.055, 0.5), (0.075, 0.56), (0.055, 0.62), (0.055, 0.9), (0.09, 0.96)], 14, DARK)
    slope = rot_x(math.radians(24))
    at = v3(0, 1.0, 0.02)
    P = lambda x, y, z: at + slope @ v3(x, y, z)
    box(m, at, (0.36, 0.018, 0.25), WARM, M=slope, ch=0.008)
    for sx in (-1, 1):
        box(m, P(sx * 0.35, 0.03, 0), (0.014, 0.03, 0.25), DARK, M=slope)
    box(m, P(0, 0.035, 0.245), (0.36, 0.035, 0.013), DARK, M=slope)
    LEATHER, PAPER = hexc('#7a3b2a'), hexc('#f3ead2')
    box(s, P(0, 0.028, 0), (0.262, 0.008, 0.19), LEATHER, M=slope, ch=0.004)
    for sx in (-1, 1):                                                    # two blocks of pages that arch up from the spine
        def page(u, v, sx=sx):
            x = u * 0.245
            return P(sx * x, 0.04 + 0.03 * math.sin(math.pi * min(1, u * 1.25 + 0.12)) * (1 - 0.35 * u), -0.17 + 0.34 * v)
        sheet(s, page, 10, 6, lambda u, v: shade(PAPER, 0.8 + 0.2 * min(1, u * 5)), flip=sx < 0)
        sheet(s, lambda u, v, sx=sx: page(u, 1.0) * v + P(sx * u * 0.25, 0.034, 0.172) * (1 - v), 10, 1, shade(PAPER, 0.8), flip=sx < 0)
        sheet(s, lambda u, v, sx=sx: page(1.0, u) * v + P(sx * 0.25, 0.034, -0.17 + 0.34 * u) * (1 - v), 6, 1, shade(PAPER, 0.75), flip=sx > 0)
        rng = random.Random(4 + sx)
        for i in range(9):                                                # lines of writing
            if (sx > 0 and i > 5):
                break
            v, u0 = 0.12 + 0.088 * i, 0.16 + (0.1 if i % 4 == 0 else 0)
            u1 = 0.88 - rng.random() * 0.25
            for q in range(5):
                a, b = u0 + (u1 - u0) * q / 5, u0 + (u1 - u0) * (q + 0.82) / 5
                pa, pb = page(a, v) + UP * 0.0016, page(b, v) + UP * 0.0016
                dz = slope @ v3(0, 0, 0.0035)
                ids = [s.add(w, slope @ UP, hexc('#3d3a4a')) for w in (pa - dz, pb - dz, pb + dz, pa + dz)]
                s.quad(*(ids if sx < 0 else ids[::-1])); s.quad(*[s.add(s.v[i_], slope @ UP, hexc('#3d3a4a')) for i_ in (ids[::-1] if sx < 0 else ids)])
    tube(s, [P(0.0, 0.05, -0.17), P(0.004, 0.056, 0.0), P(0.01, 0.05, 0.19), P(0.014, 0.02, 0.27), P(0.018, -0.03, 0.285)], [0.007] * 5, 4, [hexc('#c8352f')] * 5, [(0, 0)] * 5, squash=[(1, 0.25)] * 5)      # ribbon
    lathe(s, [(0.028, 0.0), (0.034, 0.012), (0.03, 0.04), (0.018, 0.048), (0.018, 0.06), (0.012, 0.058), (0.001, 0.045)], 14, hexc('#26323a'), at=tuple(P(0.305, 0.018, -0.15)))
    q0 = P(0.305, 0.06, -0.15)                                            # the quill leans in the ink
    tube(s, [q0, q0 + v3(0.02, 0.09, -0.02), q0 + v3(0.05, 0.2, -0.05)], [0.002, 0.0025, 0.0015], 5, [CREAM] * 3, [(0, 0)] * 3)
    sheet(s, lambda u, v: q0 + v3(0.012 + 0.043 * u, 0.06 + 0.17 * u, -0.012 - 0.045 * u) + v3(0.7, -0.2, 0.3) * 0.03 * (v - 0.5) * 2 * math.sin(math.pi * min(1, u * 0.93 + 0.07)) , 8, 2, WHITE)
    sheet(s, lambda u, v: q0 + v3(0.012 + 0.043 * u, 0.06 + 0.17 * u, -0.012 - 0.045 * u) + v3(0.7, -0.2, 0.3) * 0.03 * (v - 0.5) * 2 * math.sin(math.pi * min(1, u * 0.93 + 0.07)) , 8, 2, WHITE, flip=True)
    for sx in (-1, 1):                                                    # the roof on two posts
        beam(m, v3(sx * 0.42, 0.9, -0.16), v3(sx * 0.42, 1.98, -0.16), 0.026, 0.026, DARK)
        beam(m, v3(sx * 0.42, 0.94, -0.16), v3(sx * 0.3, 0.94, 0.0), 0.02, 0.02, DARK)
        beam(m, v3(sx * 0.42, 1.92, -0.42), v3(sx * 0.42, 1.92, 0.2), 0.02, 0.025, DARK)
    beam(m, v3(-0.42, 0.94, -0.16), v3(0.42, 0.94, -0.16), 0.022, 0.03, DARK)
    rng = random.Random(8)
    for sg in (-1, 1):
        for r in range(4):
            for c in range(9):
                f = 0.06 + 0.105 * r
                x = -0.52 + 1.04 * (c + 0.5 + 0.25 * (r % 2) - 0.12) / 9
                box(m, v3(x, 2.17 - f * 0.62 + 0.014 * (r % 2 == 0) * 0, -0.11 + sg * f * 0.86), (0.055, 0.007, 0.075), shade(WARM, rng.uniform(0.7, 1.0)), M=rot_x(sg * math.radians(31)), ch=0.002)
    beam(m, v3(-0.55, 2.18, -0.11), v3(0.55, 2.18, -0.11), 0.03, 0.022, DARK)
    emit('summitBook', 'tri-planks', 0, m, **HARD); emit('summitBook', 'solid', 0, s, **HARD)



def build_summit(emit):
    global FINE
    for lod in (0, 2):
        FINE = lod == 0
        tower(emit, lod)
        railing(emit, lod)
    FINE = True
    name_stone(emit)
    pines(emit)
    azaleas(emit)
    lock_rail(emit)
    lectern(emit)
