"""Surfing gear for the east beach: three shaped and glassed surfboards, the self-service rack and the marker buoy of
the break. Exported as public/models/surf.glb (see build_scenery.py); src/game/surf/ brings them to life.

A board lies flat: nose to +Z, deck up, the bottom of the hull at y = 0 in the middle. `paint` takes the board's tint.
"""
import math

import numpy as np
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import HARD, out
from skit import (BLUE, IRON, PAINT_WHITE, RED, ROPE, TEAL, WHITE, WOOD, WOOD_DARK, WOOD_PALE, YELLOW, lashing, lathe, no_veins, rope, sheet, torus)

RESIN = hexc('#f7f3e8')
BLACK = hexc('#22262a')


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Shape:
    """Outline, rocker and foil of a board. t runs 0 (tail) to 1 (nose)."""

    def __init__(self, length, width, thick, nose, tail, nose_rocker, tail_rocker, wide=0.52):
        self.L, self.W, self.T, self.nose, self.tail, self.nr, self.tr, self.wide = length, width, thick, nose, tail, nose_rocker, tail_rocker, wide

    def half(self, t):
        if t > self.wide:
            u = (t - self.wide) / (1 - self.wide)
            return self.W / 2 * max(0.0, 1 - u ** self.nose) ** 0.62
        u = (self.wide - t) / self.wide
        return self.W / 2 * (max(0.0, 1 - u ** 7.0) ** 0.5) * (1 - (1 - self.tail) * u ** 1.9)

    def z(self, t):
        return (t - 0.5) * self.L

    def rocker(self, t):
        return self.nr * max(0.0, (t - 0.45) / 0.55) ** 2.4 + self.tr * max(0.0, (0.4 - t) / 0.4) ** 2.0

    def thick(self, t):
        return self.T * (1 - 0.72 * abs(2 * t - 1) ** 2.6)

    def deck(self, t, s):
        """Point on the deck, s from -1 (right rail) to 1 (left rail)."""
        w, k, r = self.half(t), self.thick(t), self.rocker(t)
        return v3(s * w, r + k * (0.42 + 0.58 * (1 - abs(s) ** 2.6) ** 0.75), self.z(t))

    def bottom(self, t, s):
        w, k, r = self.half(t), self.thick(t), self.rocker(t)
        concave = 0.006 * (1 - s * s) * smooth(0.05, 0.3, t) * (1 - smooth(0.75, 0.95, t))
        return v3(s * w, r + k * 0.42 * abs(s) ** 3.2 + concave, self.z(t))


def skin(shape, paint_of, nu=22, nv=70, warp=None):
    """The glassed hull in two meshes: what takes the tint, and what keeps its own colour. paint_of(t, s, top) → (tinted?, colour).
    warp(t, s) bends the rows of the grid (not the paint's coordinates), so a painted edge can curve and stay crisp."""
    tinted, plain, seen = MB(), MB(), {}
    # columns crowd towards the rails, rows towards nose and tail, so the outline stays round
    S = [math.sin((i / nu * 2 - 1) * math.pi / 2) for i in range(nu + 1)]
    R = [0.5 - 0.5 * math.cos(math.pi * j / nv) for j in range(nv + 1)]
    for top in (True, False):
        base = shape.deck if top else shape.bottom
        fn = (lambda t, s: base(min(1, max(0, warp(t, s))), s)) if warp else base

        def normal(t, s):
            e = 2e-3
            a = np.array(fn(t, min(1, s + e))) - np.array(fn(t, max(-1, s - e)))
            b = np.array(fn(min(1, t + e), s)) - np.array(fn(max(0, t - e), s))
            n = np.cross(b, a)
            l = np.linalg.norm(n)
            n = n / l if l > 1e-9 else v3(0, 1, 0)
            if (n[1] < 0) == top:
                n = -n
            # the rail is round: lean the normal outwards at the edge
            k = smooth(0.82, 1.0, abs(s))
            return norm(n * (1 - 0.8 * k) + v3(math.copysign(1, s), 0, 0) * k)
        for j in range(nv):
            for i in range(nu):
                tc, sc = (R[j] + R[j + 1]) / 2, (S[i] + S[i + 1]) / 2
                is_t, col = paint_of(tc, sc, top)
                mb = tinted if is_t else plain
                ids = []
                for a, c in ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)):
                    key = (top, a, c, is_t) + tuple(round(x, 3) for x in col)
                    if key not in seen:
                        seen[key] = mb.add(fn(R[a], S[c]), normal(R[a], S[c]), col)
                    ids.append(seen[key])
                if top:
                    mb.quad(ids[0], ids[3], ids[2], ids[1])
                else:
                    mb.quad(ids[0], ids[1], ids[2], ids[3])
    return tinted, plain


def glassed(emit, name, tinted, plain):
    """Boards keep the normals they were made with: the hull is one smooth surface whatever the paint does."""
    emit(name, 'paint', 0, tinted)
    emit(name, 'solid', 0, plain)


def fin(mb, x, z, h, chord, cant, toe, col, rk=0.0):
    """A foiled fin under the tail, swept back."""
    n, m = 7, 8
    M = rot_y(toe) @ rot_z(cant)
    grid = []
    for side in (1, -1):
        rows = []
        for i in range(n + 1):
            u = i / n
            c = chord * (1 - u ** 2.2) ** 0.55 * (1 - 0.25 * u)
            back = 0.55 * chord * u ** 1.5
            row = []
            for j in range(m + 1):
                w = j / m
                th = 0.0085 * (1 - u * 0.7) * 2.6 * math.sqrt(max(w, 0)) * (1 - w)
                p = v3(side * th, -h * u, chord * 0.5 - back - c * w)
                row.append(mb.add(v3(x, rk + 0.004, z) + M @ p, M @ norm(v3(side, 0, 0.35 * (0.4 - w))), shade(col, 1.05 - 0.2 * u)))
            rows.append(row)
        grid.append(rows)
    for k, rows in enumerate(grid):
        for i in range(n):
            for j in range(m):
                a, b, c, d = rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]
                if k == 0:
                    mb.quad(a, b, c, d)
                else:
                    mb.quad(a, d, c, b)


def fittings(plain, sh, fins, pad=True):
    """Traction pad, leash plug and coiled leash, fin boxes and fins."""
    if pad:
        for k in range(5):                      # five pieces of grooved foam and a kick at the tail
            t0 = 0.055 + 0.032 * k
            for sx in (-1, 0, 1):
                w = sh.half(t0) * 0.27
                c = np.array(sh.deck(t0 + 0.014, sx * 0.55)) + v3(0, 0.003, 0)
                box(plain, c, (w, 0.004 + (0.012 if k == 0 else 0.0), 0.028), shade(BLACK, 1.15 + 0.15 * (k % 2)), top_col=shade(BLACK, 1.5 + 0.25 * (k % 2)))
    p = np.array(sh.deck(0.03, 0))
    cylinder(plain, p, p + v3(0, 0.006, 0), 0.016, 0.014, 10, BLACK)
    for x, z_t, h, c, cant, toe in fins:
        fin(plain, x, sh.z(z_t), h, c, cant, toe, BLACK if abs(x) > 0.01 else hexc('#2c3136'), rk=sh.rocker(z_t))


def strip(mb, sh, x0, x1, z0, z1, col, n=48):
    """A line inlaid along the deck between x0 and x1 (metres from the middle)."""
    prev = None
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        t = z / sh.L + 0.5
        w = max(sh.half(t), 1e-4)
        row = [mb.add(np.array(sh.deck(t, max(-1, min(1, x / w)))) + v3(0, 0.0012, 0), UP, col) for x in (x0, x1)]
        if prev:
            mb.quad(prev[0], row[0], row[1], prev[1])
        prev = row


def arc(mb, sh, cz, r0, r1, a0, a1, col, n=40, m=5):
    """Part of a disc or ring painted on the deck round (0, cz)."""
    rows = []
    for j in range(m + 1):
        r = r0 + (r1 - r0) * j / m
        row = []
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            x, z = r * math.cos(a), cz + r * math.sin(a)
            t = z / sh.L + 0.5
            row.append(mb.add(np.array(sh.deck(t, x / sh.half(t))) + v3(0, 0.0015, 0), UP, col))
        rows.append(row)
    for j in range(m):
        for i in range(n):
            mb.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i])


def sun_board(emit):
    """A 6'8" round-tail: the lower half fades through a sunset, a sun half set on the deck."""
    sh = Shape(2.05, 0.54, 0.068, 2.15, 0.62, 0.115, 0.045)

    def paint(t, s, top):
        z, horizon = sh.z(t), -0.02
        if z < horizon:
            band = (horizon - z) / 0.085
            return (True, shade(WHITE, 0.98 - 0.045 * int(band))) if band % 1 < 0.72 - 0.05 * int(band) else (False, RESIN)
        return False, mix(hexc('#ffe9c4'), RESIN, smooth(0.1, 0.7, z))
    tinted, plain = skin(sh, paint)
    arc(tinted, sh, 0.012, 0.0, 0.135, 0, math.pi, shade(WHITE, 1.0))
    for r in (0.158, 0.186, 0.209):
        arc(tinted, sh, 0.012, r, r + 0.03 - 0.1 * (r - 0.158) - 0.012, 0, math.pi, WHITE, m=1)
    strip(plain, sh, -0.0035, 0.0035, -0.55, 0.94, shade(WOOD_DARK, 1.3))
    fittings(plain, sh, [(0.0, 0.06, 0.115, 0.115, 0, 0), (0.13, 0.17, 0.105, 0.11, 0.1, -0.05), (-0.13, 0.17, 0.105, 0.11, -0.1, 0.05)])
    glassed(emit, 'surfboardSun', tinted, plain)


def wave_board(emit):
    """A 6'2" shortboard with a painted wave rolling up from the tail."""
    sh = Shape(1.9, 0.5, 0.06, 1.75, 0.55, 0.14, 0.055)

    # the crest line of the painted wave, as a shift of the grid rows: a curl on the left, a long back to the right
    def warp(t, s):
        crest = 0.075 * math.sin(s * 2.6 + 0.4) + 0.05 * math.sin(s * 5.2 + 1.2)
        return t + crest * smooth(0.12, 0.44, t) * (1 - smooth(0.5, 0.72, t))

    def paint(t, s, top):
        d = 0.46 - t
        if d > 0:
            if d < 0.016:
                return False, WHITE
            if 0.055 < d < 0.07 or 0.12 < d < 0.13 or 0.19 < d < 0.196:
                return False, hexc('#e8fbff')
            return True, shade(WHITE, 1.0 - 0.4 * smooth(0.0, 0.3, d))
        if 0.505 < t < 0.52 or 0.83 < t < 0.87:
            return True, WHITE
        return False, RESIN
    tinted, plain = skin(sh, paint, warp=warp)
    strip(plain, sh, -0.0032, 0.0032, 0.01, 0.86, shade(WOOD_DARK, 1.3))
    fittings(plain, sh, [(0.0, 0.05, 0.11, 0.11, 0, 0), (0.12, 0.17, 0.11, 0.11, 0.1, -0.05), (-0.12, 0.17, 0.11, 0.11, -0.1, 0.05)])
    glassed(emit, 'surfboardWave', tinted, plain)


def classic_board(emit):
    """A 9' longboard in cream and wood with cross bands, a wide round nose and one big fin."""
    sh = Shape(2.62, 0.58, 0.075, 3.4, 0.7, 0.1, 0.03, wide=0.55)

    def paint(t, s, top):
        z = sh.z(t)
        for a, b in ((0.62, 0.74), (0.77, 0.79), (-0.62, -0.5), (-0.47, -0.45)):
            if a < z < b:
                return True, WHITE
        if abs(s) > 0.84:
            return True, shade(WHITE, 0.95)
        return False, hexc('#f5e6c6')
    tinted, plain = skin(sh, paint, nv=80)
    for x0, x1, c in ((-0.02, 0.02, WOOD), (-0.03, -0.0225, WOOD_DARK), (0.0225, 0.03, WOOD_DARK), (-0.003, 0.003, WOOD_PALE)):
        strip(plain, sh, x0, x1, -1.2, 1.24, c)
    fittings(plain, sh, [(0.0, 0.1, 0.2, 0.19, 0, 0)], pad=False)
    glassed(emit, 'surfboardClassic', tinted, plain)


def rack(emit):
    """A rack for five boards standing on their tails. Open side to +Z; the boards lean back against the upper rail at
    x = -1.6, -0.8, 0, 0.8, 1.6 (z = 0.18 at the foot). A hand-painted shelter sign on top; the game letters it."""
    planks, solid, paint = MB(), MB(), MB()
    W = 2.15
    for sx in (-1, 1):
        cylinder(planks, v3(sx * W, -0.5, -0.32), v3(sx * W, 2.74, -0.32), 0.075, 0.058, 9, shade(WOOD, 0.95))
        cylinder(planks, v3(sx * W, -0.4, 0.5), v3(sx * W, 1.25, -0.3), 0.05, 0.045, 8, shade(WOOD, 0.85))
        for y in (0.42, 1.32, 2.55):
            lashing(solid, v3(sx * W, y, -0.32), 0.082, ROPE, 0.13)
        # a sand-worn cap on each post
        cylinder(solid, v3(sx * W, 2.74, -0.32), v3(sx * W, 2.82, -0.32), 0.075, 0.03, 9, shade(TEAL, 0.8))
    for y, z in ((1.32, -0.24), (0.42, -0.24)):
        cylinder(planks, v3(-W - 0.12, y, z), v3(W + 0.12, y, z), 0.045, 0.045, 8, WOOD_PALE)
    # padded pegs between the boards, and a slatted foot board to keep the tails out of the sand
    for k in range(6):
        x = -2.0 + 0.8 * k
        cylinder(solid, v3(x, 1.32, -0.24), v3(x, 1.37, 0.16), 0.024, 0.02, 7, WOOD_DARK)
        cylinder(solid, v3(x, 1.335, -0.1), v3(x, 1.37, 0.15), 0.034, 0.034, 8, shade(BLUE, 1.1))
    for k in range(4):
        box(planks, v3(0, 0.055, -0.05 + 0.13 * k), (W - 0.05, 0.02, 0.055), shade(WOOD_PALE, 0.92 + 0.05 * (k % 2)))
    for x in (-1.9, 0, 1.9):
        box(solid, v3(x, 0.015, 0.14), (0.05, 0.03, 0.3), WOOD_DARK)
    # the sign
    box(paint, v3(0, 2.46, -0.27), (1.35, 0.2, 0.022), shade(WHITE, 0.98), top_col=WHITE)
    for y in (2.24, 2.68):
        box(solid, v3(0, y, -0.262), (1.4, 0.022, 0.034), shade(WOOD_PALE, 0.9))
    for x in (-1.39, 1.39):
        box(solid, v3(x, 2.46, -0.262), (0.022, 0.24, 0.034), shade(WOOD_PALE, 0.86))
    rope(solid, (-W, 2.64, -0.32), (-1.38, 2.64, -0.27), 0.05, 0.014)
    rope(solid, (W, 2.64, -0.32), (1.38, 2.64, -0.27), 0.05, 0.014)
    # a tin of wax and a coiled leash on the foot board
    lathe(solid, [(0.055, 0.075), (0.055, 0.115), (0.03, 0.125)], 12, hexc('#e8b04a'), at=(1.98, 0, 0.3), cap=True)
    for r, y in ((0.12, 0.085), (0.1, 0.1), (0.11, 0.115)):
        torus(solid, (-1.95, y, 0.26), r, 0.009, BLACK, 16, 5)
    out(emit, 'surfRack', tri_planks=planks, solid=solid, paint=paint)


def buoy(emit):
    """Marker of the break: a striped spar buoy with a flag. Floats with the origin at the waterline."""
    paint, solid, cloth = MB(), MB(), MB()
    prof = [(0.05, -0.9), (0.16, -0.75), (0.3, -0.3), (0.42, -0.02), (0.44, 0.1), (0.36, 0.24), (0.2, 0.34), (0.05, 0.4)]
    cols = [WHITE, WHITE, WHITE, shade(WHITE, 0.9), WHITE, WHITE, WHITE, WHITE]
    lathe(paint, prof, 20, WHITE, cols=cols)
    lathe(solid, [(0.445, 0.02), (0.455, 0.05), (0.45, 0.085)], 20, PAINT_WHITE)
    cylinder(solid, v3(0, 0.38, 0), v3(0, 1.75, 0), 0.028, 0.02, 8, PAINT_WHITE)
    for k in range(4):
        cylinder(solid, v3(0, 0.5 + 0.3 * k, 0), v3(0, 0.62 + 0.3 * k, 0), 0.031 - 0.001 * k, 0.031 - 0.001 * k, 8, RED)
    lathe(solid, [(0.0, 1.74), (0.045, 1.77), (0.045, 1.81), (0.0, 1.85)], 10, YELLOW)

    def P(u, v):
        return v3(0.02 + 0.62 * u, 1.7 - 0.36 * (v * (1 - 0.55 * u) + 0.275 * u), 0.03 * math.sin(u * 7) * u)
    sheet(cloth, P, 10, 5, lambda u, v: WHITE if (int(u * 4) % 2 == 0) else shade(WHITE, 0.78), wind=lambda u, v: (0.55 * u, 0.4))
    no_veins(cloth)
    torus(solid, (0, 0.36, 0.0), 0.12, 0.014, IRON, 12, 5)
    out(emit, 'surfBuoy', paint=paint, solid=solid, cloth=cloth)


def build_surf(emit):
    sun_board(emit)
    wave_board(emit)
    classic_board(emit)
    rack(emit)
    buoy(emit)
