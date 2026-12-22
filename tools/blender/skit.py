"""Extra shape helpers for the scenery models (tools/blender/scenery_*.py), on top of kit.py."""
import math

import numpy as np
from kit import UP, box, cylinder, hexc, mix, norm, shade, tube, v3

WHITE = (1.0, 1.0, 1.0)
WARM = (1.0, 0.94, 0.84)
DARK = (0.55, 0.52, 0.5)
WOOD = hexc('#a07c55')
WOOD_OLD = hexc('#8a7560')
WOOD_PALE = hexc('#c2ad8d')
WOOD_DARK = hexc('#5e4a3a')
ROPE = hexc('#cdb98c')
PAINT_WHITE = hexc('#f4efe4')
RED = hexc('#d9483b')
TEAL = hexc('#3fb8c4')
YELLOW = hexc('#ffd447')
BLUE = hexc('#2d6f8e')
IRON = hexc('#3b3d40')
STONE = (0.62, 0.6, 0.56)
FLAME = hexc('#ffb347')


def lathe(mb, profile, sides, col, at=(0, 0, 0), cols=None, cap=False, wind=(0.0, 0.0), M=None, uv=(-1.0, 0.0)):
    """Surface of revolution about Y. profile: [(radius, y), ...] from bottom to top."""
    c0 = np.array(at, dtype=float)
    n = len(profile)
    rings = []
    from kit import grain_offset
    ga, gl = grain_offset(c0 + v3(0, profile[0][1], 0))
    run = 0.0
    for i, (r, y) in enumerate(profile):
        if i:
            run += math.hypot(r - profile[i - 1][0], y - profile[i - 1][1])
        a_, b_ = profile[max(0, i - 1)], profile[min(n - 1, i + 1)]
        dr, dy = b_[0] - a_[0], b_[1] - a_[1]
        l = math.hypot(dr, dy) or 1.0
        nr, ny = dy / l, -dr / l
        cc = cols[i] if cols else col
        ring = []
        for j in range(sides):
            a = math.tau * j / sides
            p = v3(r * math.cos(a), y, r * math.sin(a))
            nn = v3(nr * math.cos(a), ny, nr * math.sin(a))
            if M is not None:
                p = M @ p; nn = M @ nn
            ring.append(mb.add(c0 + p, nn, cc, uv, wind, (ga + math.pi * r * (1 - abs(2 * j / sides - 1)), gl + run)))
        rings.append(ring)
    for i in range(n - 1):
        for j in range(sides):
            k = (j + 1) % sides
            mb.quad(rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k])
    if cap:
        top = v3(0, profile[-1][1], 0)
        nn = UP
        if M is not None:
            top = M @ top; nn = M @ UP
        c = mb.add(c0 + top, nn, cols[-1] if cols else col, uv, wind)
        for j in range(sides):
            mb.tri(c, rings[-1][(j + 1) % sides], rings[-1][j])
    return rings


def sphere(mb, c, r, col, seg=8, wind=(0.0, 0.0), squash=(1, 1, 1), col_top=None, uv=(-1.0, 0.0)):
    rings = max(3, seg // 2 + 1)
    ids = []
    for i in range(rings + 1):
        th = math.pi * i / rings
        row = []
        for j in range(seg):
            ph = math.tau * j / seg
            d = v3(math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph))
            cc = col if col_top is None else mix(col, col_top, (d[1] + 1) / 2)
            cc = shade(cc, 0.8 + 0.2 * (d[1] + 1) / 2)
            row.append(mb.add(np.array(c) + d * r * np.array(squash), d, cc, uv, wind))
        ids.append(row)
    for i in range(rings):
        for j in range(seg):
            mb.quad(ids[i][j], ids[i][(j + 1) % seg], ids[i + 1][(j + 1) % seg], ids[i + 1][j])


def torus(mb, center, R, r, col, seg=14, sides=6, M=None, cols=None):
    """Ring lying in the XZ plane (rotate with M)."""
    pts = []
    for i in range(seg + 1):
        a = math.tau * i / seg
        p = v3(math.cos(a) * R, 0, math.sin(a) * R)
        if M is not None:
            p = M @ p
        pts.append(np.array(center, dtype=float) + p)
    cc = [cols[i % len(cols)] if cols else col for i in range(seg + 1)]
    start = UP if M is None else M @ UP
    tube(mb, pts, [r] * (seg + 1), sides, cc, [(0, 0)] * (seg + 1), cap=False, start_normal=start)


def rope(mb, p0, p1, sag=0.0, r=0.015, segs=6, sides=4, col=ROPE, wind=0.0, phase=0.0):
    """Hanging rope between two points."""
    p0, p1 = np.array(p0, dtype=float), np.array(p1, dtype=float)
    pts = [p0 + (p1 - p0) * (i / segs) - UP * sag * 4 * (i / segs) * (1 - i / segs) for i in range(segs + 1)]
    winds = [(wind * math.sin(math.pi * i / segs), phase) for i in range(segs + 1)]
    tube(mb, pts, [r] * (segs + 1), sides, [shade(col, 0.9 + 0.2 * (i % 2)) for i in range(segs + 1)], winds, cap=False)
    return pts


def sheet(mb, P, nu, nv, col, uv=None, wind=None, flip=False, flat=False):
    """Grid surface. P(u, v) → point for u, v in 0..1; col(u, v), uv(u, v), wind(u, v) are optional callables.
    flat: every quad gets its own corners and one colour (taken at its centre), for crisp stripes."""
    e = 1e-3
    from kit import grain_offset
    P0 = np.array(P(0, 0), dtype=float)
    ga, gl = grain_offset(P0)
    long_u = np.linalg.norm(np.array(P(1, 0), dtype=float) - P0) > np.linalg.norm(np.array(P(0, 1), dtype=float) - P0)

    def vert(u, v, cu, cv):
        p = np.array(P(u, v), dtype=float)
        du = np.array(P(min(1, u + e), v), dtype=float) - np.array(P(max(0, u - e), v), dtype=float)
        dv = np.array(P(u, min(1, v + e)), dtype=float) - np.array(P(u, max(0, v - e)), dtype=float)
        n = norm(np.cross(dv, du))
        if flip:
            n = -n
        c = col(cu, cv) if callable(col) else col
        du_, dv_ = float(np.linalg.norm(p - np.array(P(0, v), dtype=float))), float(np.linalg.norm(p - np.array(P(u, 0), dtype=float)))
        g = (ga + dv_, gl + du_) if long_u else (ga + du_, gl + dv_)
        return mb.add(p, n, c, uv(u, v) if uv else (-1.0, 0.0), wind(u, v) if wind else (0.0, 0.0), g)

    def face(a, b, c, d):
        if flip:
            mb.quad(a, b, c, d)
        else:
            mb.quad(a, d, c, b)
    if flat:
        for j in range(nv):
            for i in range(nu):
                cu, cv = (i + 0.5) / nu, (j + 0.5) / nv
                face(vert(i / nu, j / nv, cu, cv), vert((i + 1) / nu, j / nv, cu, cv), vert((i + 1) / nu, (j + 1) / nv, cu, cv), vert(i / nu, (j + 1) / nv, cu, cv))
        return None
    ids = [[vert(i / nu, j / nv, i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            face(ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i])
    return ids


def post(mb, x, z, y0, y1, r=0.07, col=DARK, sides=7, r1=None):
    cylinder(mb, v3(x, y0, z), v3(x, y1, z), r, r1 if r1 is not None else r * 0.88, sides, col)


def lashing(mb, p, r, col=ROPE, h=0.1):
    """Rope wrapped round a pole at point p."""
    p = np.array(p, dtype=float)
    cylinder(mb, p - UP * h / 2, p + UP * h / 2, r, r, 7, col, cap=False)


def cone(mb, base, top, r, sides, col, col_top=None):
    cylinder(mb, base, top, r, 0.001, sides, col, col1=col_top or col, cap=False)


def gable_roof(mb, cx, eave_y, cz, half_w, half_len, rise, thick=0.05, col=WHITE, over=0.25, axis='z'):
    """Two roof slabs with the ridge along Z (or X)."""
    from kit import rot_x, rot_z
    pitch = math.atan2(rise, half_w)
    W = (half_w + over) / math.cos(pitch)
    for sgn in (1, -1):
        if axis == 'z':
            c = v3(cx + sgn * (half_w + over) / 2, eave_y + rise - math.sin(pitch) * W / 2 + thick, cz)
            box(mb, c, (W / 2, thick, half_len + over), shade(col, 0.95 if sgn > 0 else 0.86), M=rot_z(-sgn * pitch), top_col=col if sgn > 0 else shade(col, 0.9))
        else:
            c = v3(cx, eave_y + rise - math.sin(pitch) * W / 2 + thick, cz + sgn * (half_w + over) / 2)
            box(mb, c, (half_len + over, thick, W / 2), shade(col, 0.95 if sgn > 0 else 0.86), M=rot_x(sgn * pitch), top_col=col if sgn > 0 else shade(col, 0.9))


def no_veins(mb):
    """Cloth parts use the double-sided leaf material: uv.x < 0 switches its leaf veins off."""
    mb.uv = [(-1.0, 0.0)] * len(mb.uv)
    return mb


def boards(mb, a, b, y0, y1, n, col, thick=0.03, alt=None, altmb=None, gap=0.004, vary=0.06, seed=1, skip=None):
    """Wall of vertical boards from a to b ((x, z) pairs). Every other board can go to `altmb` or take colour `alt`; skip(i) leaves a hole."""
    import random
    from kit import rot_y
    rng = random.Random(seed)
    (ax, az), (bx, bz) = a, b
    L = math.hypot(bx - ax, bz - az)
    M = rot_y(-math.atan2(bz - az, bx - ax))
    bw = L / n
    for i in range(n):
        if skip and skip(i):
            continue
        t = (i + 0.5) / n
        c = col if i % 2 == 0 or alt is None else alt
        tgt = mb if i % 2 == 0 or altmb is None else altmb
        box(tgt, v3(ax + (bx - ax) * t, (y0 + y1) / 2, az + (bz - az) * t), (bw / 2 - gap, (y1 - y0) / 2, thick), shade(c, 1 - vary / 2 + vary * rng.random()), M=M)


def shingle_roof(mb, cx, eave_y, cz, half_w, half_len, rise, rows=5, col=WHITE, over=0.22, axis='z', thick=0.022):
    """Gable roof laid in overlapping courses, ridge along Z (or X)."""
    from kit import rot_x, rot_z
    pitch = math.atan2(rise, half_w)
    W = (half_w + over) / math.cos(pitch)
    cw = W / rows
    for sgn in (1, -1):
        for k in range(rows):
            d = (k + 0.5) * cw                      # distance from the ridge along the slope
            lift = thick * 1.2 + 0.012
            c2 = shade(col, (0.9 if sgn > 0 else 0.8) + 0.07 * (k % 2))
            if axis == 'z':
                c = v3(cx + sgn * math.cos(pitch) * d, eave_y + rise - math.sin(pitch) * d + lift, cz)
                box(mb, c, (cw / 2 + 0.03, thick, half_len + over), c2, M=rot_z(-sgn * (pitch - 0.07)), top_col=shade(c2, 1.08))
            else:
                c = v3(cx, eave_y + rise - math.sin(pitch) * d + lift, cz + sgn * math.cos(pitch) * d)
                box(mb, c, (half_len + over, thick, cw / 2 + 0.03), c2, M=rot_x(sgn * (pitch - 0.07)), top_col=shade(c2, 1.08))
