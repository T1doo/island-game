"""The concert grand of the villas and the restaurant.

The game lays its own moving keys over this model (src/game/play/Piano.ts): the ones built here stand at the height of a
pressed key, a few millimetres lower, so a moving key covers them until it goes down. KEYS below is shared with that file.
"""
import math

import bmesh
from mathutils import Matrix, Vector

from furniture import legs
from kit import item

# 36 white keys, C2 to C7: left end, width of one, back and front of the white ones, front of the black ones
X0, W, BACK, FRONT, BLACK_FRONT = -0.62, 1.24 / 36, 0.322, 0.47, 0.415
WHITE_DOWN, BLACK_DOWN = 0.817, 0.8295          # tops of pressed keys (at rest 0.826 and 0.838)
RIM, TOP, BED = 0.70, 1.0, 0.80


def _spline(pts, n=5):
    """Smooth curve through the points (Catmull-Rom)."""
    out = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return out + [pts[-1]]


# seen from above, x and z: up the straight bass side, round the tail, along the bent side back to the keyboard
_BENT = [(-0.76, -1.28), (-0.735, -1.45), (-0.64, -1.565), (-0.47, -1.6), (-0.29, -1.555), (-0.14, -1.42), (-0.01, -1.2), (0.13, -0.97), (0.33, -0.81), (0.55, -0.69), (0.69, -0.53), (0.745, -0.33), (0.76, -0.1)]


def _outline(front):
    """The case from its front edge at z = `front` all the way round."""
    return [(-0.76, front)] + _spline(_BENT) + [(0.76, front)]


def _inset(pts, d):
    """The outline moved inwards by d (outwards when negative); the front edge stays where it is."""
    out = []
    n = len(pts)
    for i, (x, z) in enumerate(pts):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, n - 1)]
        tx, tz = b[0] - a[0], b[1] - a[1]
        if i in (0, n - 1):
            out.append((x + (d if x < 0 else -d), z))
            continue
        ln = math.hypot(tx, tz)
        out.append((x - tz / ln * d, z + tx / ln * d))
    return out


def _wall(k, a, b, ya, yb, mat, flat=False):
    """A wall or a ring between two outlines."""
    k.strip([[(x, ya, z) for (x, z) in a], [(x, yb, z) for (x, z) in b]], mat, flat=flat)


def _plate(k, pts, y0, y1, mat, turn=None):
    """A board cut to an outline."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y0, z)) for (x, z) in pts]
    hi = [bm.verts.new((x, y1, z)) for (x, z) in pts]
    n = len(pts)
    for i in range(n):
        bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if turn:
        bmesh.ops.rotate(bm, cent=Vector(turn[0]), matrix=Matrix.Rotation(turn[1], 3, 'Z'), verts=list(bm.verts))
    k.emit(bm, mat)


def _sheet(k, pts, y, mat):
    """A flat face looking up."""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, y, z)) for (x, z) in pts])
    f.normal_update()
    if f.normal.y < 0:
        f.normal_flip()
    k.emit(bm, mat, flat=True)


def _back_at(pts, x):
    """How far back the outline reaches at x."""
    zs = [a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) for a, b in zip(pts, pts[1:]) if min(a[0], b[0]) <= x <= max(a[0], b[0]) and abs(a[0] - b[0]) > 1e-6]
    return min(zs)


@item('piano')
def piano(k):
    """Concert grand: lid up on its prop, the gold frame and the strings to be seen, and a stool."""
    case, inner = _outline(0.30), _inset(_outline(0.28), 0.034)
    # ---- the case: bent rim, its floor, and the inside
    _wall(k, case, case, RIM, TOP - 0.006, 'lacquer')
    _wall(k, case, _inset(case, 0.006), TOP - 0.006, TOP, 'lacquer')
    _wall(k, _inset(case, 0.006), inner, TOP, TOP, 'lacquer')
    _wall(k, inner, inner, TOP, 0.862, 'walnut')
    _plate(k, _inset(case, 0.004), RIM - 0.012, RIM + 0.002, 'lacquer')
    _sheet(k, inner, 0.866, 'oak')
    # iron frame: a band round the edge, the pin block at the front, and braces
    edge, bay = _inset(inner, 0.004), _inset(inner, 0.075)
    _wall(k, edge, bay, 0.905, 0.905, 'brass')
    _wall(k, bay, bay, 0.905, 0.866, 'brass')
    k.box(-0.72, 0.866, 0.02, 0.72, 0.91, 0.24, 'brass', r=0.006)
    for x in (-0.36, -0.1, 0.16, 0.42):
        z = _back_at(inner, x) + 0.05
        k.box(x - 0.012, 0.9, z, x + 0.012, 0.932, 0.06, 'brass', r=0.006)
    # strings: steel ones straight back, copper bass ones crossing over them
    for i in range(46):
        x = -0.40 + i * 1.08 / 45
        z = _back_at(inner, x) + 0.07
        k.quad((x - 0.0011, 0.922, z), (x - 0.0011, 0.922, 0.17), (x + 0.0011, 0.922, 0.17), (x + 0.0011, 0.922, z), 'steel')
    for i in range(16):
        x, e = -0.70 + i * 0.021, -0.64 + i * 0.026
        z = max(_back_at(inner, e) + 0.07, -1.46)
        k.quad((e - 0.002, 0.94, z), (x - 0.002, 0.94, 0.17), (x + 0.002, 0.94, 0.17), (e + 0.002, 0.94, z), 'brass')
    for i in range(62):          # tuning pins in two rows, dampers in one
        x = -0.70 + i * 1.40 / 61
        k.cyl(x, 0.91, 0.185 + (i % 2) * 0.022, 0.0035, 0.018, 'steel', seg=5)
    for i in range(44):
        x = -0.69 + i * 1.2 / 43
        k.box(x - 0.008, 0.944, -0.09, x + 0.008, 0.965, -0.015, 'black', flat=True)
    k.box(-0.71, 0.93, -0.012, 0.6, 0.95, 0.0, 'felt_red', flat=True)
    # ---- the lid, hinged on the straight side; its front part is folded back on top
    up = ((-0.76, TOP, 0), math.radians(36))
    lid = _inset(_outline(-0.04), -0.012)
    _plate(k, lid, TOP + 0.002, TOP + 0.02, 'lacquer', up)
    _plate(k, [(-0.70, -0.045), (-0.70, -0.37), (0.71, -0.37), (0.745, -0.2), (0.75, -0.045)], TOP + 0.021, TOP + 0.036, 'lacquer', up)
    c, s = math.cos(up[1]), math.sin(up[1])
    k.tube([(0.7, TOP - 0.02, -0.4), (-0.76 + 1.28 * c, TOP + 1.28 * s, -0.4)], 0.011, 'lacquer', seg=8)
    k.ball(-0.76 + 1.28 * c, TOP + 1.28 * s, -0.4, 0.016, 'brass', seg=8)
    for z in (-0.18, -0.62, -1.06):
        k.cyl(-0.764, TOP + 0.002, z - 0.05, 0.007, 0.1, 'brass', seg=8, axis='z')
    # ---- the keyboard
    k.box(-0.76, RIM - 0.012, 0.28, 0.76, 0.795, 0.505, 'lacquer', r=0.008)
    for s in (-1, 1):          # the arms beside the keys, sweeping down from the rim to the front
        side = _spline([(0.262, 0.999), (0.31, 0.985), (0.345, 0.93), (0.385, 0.885), (0.45, 0.873), (0.494, 0.862), (0.508, 0.835)], 4) + [(0.508, 0.686), (0.262, 0.686)]
        bm = bmesh.new()
        faces = [[bm.verts.new((s * x, y, z)) for (z, y) in side] for x in (0.628, 0.7605)]
        for i in range(len(side)):
            j = (i + 1) % len(side)
            bm.faces.new((faces[0][i], faces[0][j], faces[1][j], faces[1][i]))
        for f in faces:
            bm.faces.new(f)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        k.emit(bm, 'lacquer')
    k.box(-0.632, 0.79, 0.476, 0.632, 0.812, 0.502, 'lacquer', r=0.006)
    with k.push(0, 0.838, 0.312, 0, -8):          # the fall, leaning back above the keys, with the maker's line in brass
        k.box(-0.628, 0.0, -0.022, 0.628, 0.155, 0.0, 'lacquer', r=0.006)
        k.box(-0.085, 0.075, 0.0, 0.085, 0.078, 0.0012, 'brass', flat=True)
        k.box(-0.05, 0.088, 0.0, 0.05, 0.099, 0.0012, 'brass', flat=True)
        k.box(-0.628, 0.148, 0.0, 0.628, 0.152, 0.0012, 'brass', flat=True)
    k.box(-0.76, 0.98, 0.262, 0.76, TOP, 0.302, 'lacquer', r=0.006)
    k.box(-0.626, 0.822, 0.312, 0.626, 0.842, 0.3215, 'felt_red', flat=True)
    for i in range(36):
        x = X0 + i * W
        k.box(x + 0.0007, 0.79, BACK, x + W - 0.0007, WHITE_DOWN, FRONT, 'ceramic', flat=True)
        if i % 7 in (0, 1, 3, 4, 5):
            k.box(x + W - 0.0095, 0.80, BACK, x + W + 0.0095, BLACK_DOWN, BLACK_FRONT, 'black', flat=True)
    # ---- music desk with an open score
    k.box(-0.7, TOP, 0.03, -0.66, TOP + 0.012, 0.262, 'lacquer', flat=True)
    k.box(0.66, TOP, 0.03, 0.7, TOP + 0.012, 0.262, 'lacquer', flat=True)
    k.box(-0.7, TOP + 0.01, 0.12, 0.7, TOP + 0.026, 0.25, 'lacquer', r=0.005)
    with k.push(0, TOP + 0.026, 0.195, 0, -20):
        k.box(-0.36, 0, -0.016, 0.36, 0.255, 0, 'lacquer', r=0.012, seg=3)
        k.box(-0.36, 0, 0, 0.36, 0.014, 0.03, 'lacquer', r=0.004)
        for s in (-1, 1):
            a, b = (0.004, 0.2) if s > 0 else (-0.2, -0.004)
            k.strip([[(a + (b - a) * t, y, 0.004 + 0.012 * math.sin(math.pi * (t if s > 0 else 1 - t)) ** 2 * (1 - (t if s > 0 else 1 - t))) for t in (0, 0.15, 0.3, 0.5, 0.75, 1)] for y in (0.016, 0.262)], 'paper')
            for r in range(5):
                y = 0.05 + r * 0.043
                for q in range(5):
                    k.quad((a + 0.05, y + q * 0.0035, 0.0105), (b - 0.012, y + q * 0.0035, 0.0105), (b - 0.012, y + q * 0.0035 + 0.0007, 0.0105), (a + 0.05, y + q * 0.0035 + 0.0007, 0.0105), 'black') if s > 0 else \
                        k.quad((a + 0.012, y + q * 0.0035, 0.0105), (b - 0.05, y + q * 0.0035, 0.0105), (b - 0.05, y + q * 0.0035 + 0.0007, 0.0105), (a + 0.012, y + q * 0.0035 + 0.0007, 0.0105), 'black')
    # ---- legs with brass casters, and the lyre with its three pedals
    for (x, z) in ((-0.64, 0.33), (0.64, 0.33), (-0.40, -1.22)):
        k.box(x - 0.065, RIM - 0.06, z - 0.065, x + 0.065, RIM - 0.01, z + 0.065, 'lacquer', r=0.008)
        k.lathe([(0.0, 0.075), (0.036, 0.075), (0.036, 0.1), (0.03, 0.115), (0.034, 0.2), (0.052, 0.52), (0.058, 0.585), (0.046, 0.6), (0.046, 0.615), (0.062, 0.63), (0.062, 0.645), (0, 0.645)], 'lacquer', x, z, seg=20)
        k.cyl(x, 0.06, z, 0.027, 0.02, 'brass', seg=16)
        k.cyl(x - 0.012, 0.032, z, 0.032, 0.024, 'brass', seg=16, axis='x')
    for s in (-1, 1):
        k.tube([(s * 0.05, RIM - 0.01, 0.08), (s * 0.085, 0.5, 0.09), (s * 0.075, 0.33, 0.1), (s * 0.1, 0.17, 0.11)], 0.014, 'lacquer', seg=8)
        k.tube([(s * 0.06, 0.12, 0.04), (s * 0.06, RIM - 0.01, -0.28)], 0.006, 'brass', seg=6)
        k.tube([(s * 0.02, 0.17, 0.11), (s * 0.02, RIM - 0.01, 0.1)], 0.0035, 'brass', seg=5)
    k.box(-0.15, 0.095, 0.03, 0.15, 0.17, 0.16, 'lacquer', r=0.012, seg=3)
    for x in (-0.085, 0, 0.085):
        k.box(x - 0.011, 0.105, 0.15, x + 0.011, 0.113, 0.19, 'brass', flat=True)
        k.box(x - 0.018, 0.102, 0.185, x + 0.018, 0.112, 0.262, 'brass', r=0.0045, seg=2)
    # ---- the stool: buttoned leather on turned legs
    with k.push(0, 0, 0.95):
        legs(k, 0.68, 0.32, 0.43, 'lacquer', r=0.02)
        k.box(-0.375, 0.40, -0.185, 0.375, 0.45, 0.185, 'lacquer', r=0.008)
        k.box(-0.38, 0.445, -0.19, 0.38, 0.52, 0.19, 'leather_black', r=0.028, seg=4)
        for x in (-0.24, -0.08, 0.08, 0.24):
            for z in (-0.07, 0.07):
                k.ball(x, 0.5195, z, 0.009, 'leather_black', sy=0.4, seg=8)
        for s in (-1, 1):
            k.cyl(s * 0.376, 0.425, 0.0, 0.022, s * 0.03 if s > 0 else 0.03, 'brass', seg=14, axis='x') if s > 0 else k.cyl(-0.406, 0.425, 0.0, 0.022, 0.03, 'brass', seg=14, axis='x')
        k.seat('chair', 0, 0.52, -0.19, 180, '坐下弹钢琴')
    k.col(-0.76, 0, -1.6, 0.76, 1.05, 0.52)
    k.col(-0.38, 0, 0.76, 0.38, 0.6, 1.14)
