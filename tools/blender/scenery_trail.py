"""What stands along the stone path up the mountain (src/world/Trail.ts): the memorial gate at the trailhead, railing
posts and their iron chain, distance stones, benches and boulders for inscriptions.
All dressed stone is `tri-stone`: colours here only multiply the photograph (white = as it is)."""
import math

import numpy as np
from kit import MB, UP, box, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_stone import Stone, block, smax
from skit import lathe, sheet, sphere

HARD = dict(custom_normals=False, sharp_angle=38)
S = (0.93, 0.92, 0.89)          # pale granite of the carved pieces
S2 = (0.84, 0.84, 0.82)
S3 = (0.72, 0.73, 0.72)
TILE = (0.5, 0.55, 0.57)
TILE_L = (0.62, 0.66, 0.67)
IRON = hexc('#34312e')


def prism(mb, poly, z0, z1, col, ch=0.012, M=None, t=(0, 0, 0)):
    """`poly` (x, y, against the clock seen from +Z) drawn out from z0 to z1, its front and back edges worn by `ch`."""
    P = np.array(poly, float)
    n = len(P)
    e = np.roll(P, -1, 0) - P
    e = e / np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
    o = np.stack([e[:, 1], -e[:, 0]], 1)
    b = o + np.roll(o, 1, 0)
    b = b / np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)
    t = np.array(t, float)

    def ring(Q, z, c):
        out = []
        for i in range(n):
            p = v3(Q[i, 0], Q[i, 1], z)
            if M is not None:
                p = M @ p
            out.append(mb.add(p + t, UP, c))
        return out
    r = [ring(P - b * ch, z1, col), ring(P, z1 - ch, col), ring(P, z0 + ch, shade(col, 0.9)), ring(P - b * ch, z0, shade(col, 0.9))]
    for a, c in ((r[1], r[0]), (r[2], r[1]), (r[3], r[2])):
        for i in range(n):
            j = (i + 1) % n
            mb.quad(a[i], a[j], c[j], c[i])
    # fans from the middle: the outlines used here are all visible from there
    for ids, z, flip in ((r[0], z1, False), (r[3], z0, True)):
        m = P.mean(0)
        p = v3(m[0], m[1], z)
        if M is not None:
            p = M @ p
        k = mb.add(p + t, UP, col)
        for i in range(n):
            j = (i + 1) % n
            mb.tri(*((k, ids[j], ids[i]) if flip else (k, ids[i], ids[j])))


def frame(mb, cx, cy, z, hw, hh, w=0.022, d=0.012, col=S, sz=1):
    """A raised border on a face looking along +Z (sz = -1: along -Z)."""
    for sx in (-1, 1):
        box(mb, v3(cx + sx * (hw - w / 2), cy, z + sz * d / 2), (w / 2, hh, d / 2), col, ch=0.004 if w > 0.03 else 0)
    for sy in (-1, 1):
        box(mb, v3(cx, cy + sy * (hh - w / 2), z + sz * d / 2), (hw - w, w / 2, d / 2), col, ch=0.004 if w > 0.03 else 0)


def scroll(mb, cx, cy, z, r, turns, flip=1, a0=0.0, w=0.014, col=S, sz=1, tail=0.0):
    """A cloud curl in low relief."""
    pts = []
    n = int(7 * turns) + 1
    for i in range(n + 1):
        t = i / n
        a = a0 + flip * t * turns * math.tau
        q = r * (1 - 0.82 * t)
        pts.append(v3(cx + math.cos(a) * q, cy + math.sin(a) * q, z))
    if tail:
        d = norm(pts[0] - pts[1])
        pts = [pts[0] + d * tail + v3(0, -tail * 0.25, 0), pts[0] + d * tail * 0.5] + pts
    tube(mb, pts, [w * (0.55 if i == 0 else 1.0) for i in range(len(pts))], 4, [col] * len(pts), [(0, 0)] * len(pts), start_normal=v3(0, 0, sz), cap=False)


def cloud_band(mb, x0, x1, cy, z, h, sz):
    n = max(2, round((x1 - x0) / (h * 2.5)))
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n
        f = 1 if i % 2 else -1
        scroll(mb, x, cy, z, h * 0.42, 1.5, f, math.pi / 2 * f, 0.011, S, sz, h * 0.5)


def drum(mb, x, z, col):
    """Drum stone that props a pillar: a scrolled foot, the drum on it, rings and studs on both its faces."""
    box(mb, v3(x, 0.11, z), (0.17, 0.13, 0.33), S2)
    box(mb, v3(x, 0.27, z), (0.145, 0.045, 0.28), S)
    R, y, T = 0.27, 0.58, 0.105
    M = rot_z(math.pi / 2)
    lathe(mb, [(0.0, -T - 0.012), (R * 0.3, -T - 0.012), (R * 0.36, -T - 0.002), (R * 0.72, -T), (R * 0.78, -T - 0.014), (R * 0.92, -T - 0.012), (R, -T + 0.02), (R * 1.03, 0),
               (R, T - 0.02), (R * 0.92, T + 0.012), (R * 0.78, T + 0.014), (R * 0.72, T), (R * 0.36, T + 0.002), (R * 0.3, T + 0.012), (0.0, T + 0.012)], 26, col, at=(x, y, z), M=M)
    for sx in (-1, 1):
        for k in range(10):
            a = k / 10 * math.tau
            sphere(mb, v3(x + sx * (T + 0.012), y + math.sin(a) * R * 0.85, z + math.cos(a) * R * 0.85), 0.014, S, 6)
        for k in range(6):          # a flower in the middle
            a = k / 6 * math.tau
            sphere(mb, v3(x + sx * (T + 0.004), y + math.sin(a) * R * 0.5, z + math.cos(a) * R * 0.5), 0.05, S, 7, squash=(0.3, 1, 1))


def gate(emit):
    """Stone memorial gate (paifang): two pillars, one bay of 3.1 m, a tiled hip roof on brackets. Front and back alike."""
    st, tl = MB(), MB()
    W, D = 1.76, 0.205
    for sx in (-1, 1):
        x = sx * W
        box(st, v3(x, -0.18, 0), (0.42, 0.24, 0.86), S3)
        box(st, v3(x, 0.1, 0), (0.34, 0.06, 0.3), S2)
        box(st, v3(x, 2.05, 0), (D, 2.1, D), S, ch=0.03)
        for sz in (-1, 1):
            frame(st, x, 1.98, sz * D, 0.15, 1.04, 0.02, 0.014, S, sz)
            drum(st, x, sz * 0.52, S)
        # a lotus collar where the pillar leaves its foot
        for k in range(3):
            for s in (-1, 1):
                for ax in (0, 1):
                    o = (k - 1) * 0.13
                    c = v3(x + (o if ax == 0 else s * D), 0.24, s * D if ax == 0 else o)
                    sphere(st, c, 0.07, S2, 8, squash=(1, 1.25, 0.32) if ax == 0 else (0.32, 1.25, 1))
        # the head of the pillar above the beam
        lathe(st, [(0.2, 4.1), (0.23, 4.15), (0.2, 4.2)], 4, S, at=(x, 0, 0), M=rot_y(math.pi / 4))
    # lower beam with cloud scrolls, brackets in the corners
    box(st, v3(0, 2.86, 0), (W - D, 0.16, 0.14), S)
    box(st, v3(0, 3.045, 0), (W - D, 0.03, 0.17), S2)
    for sz in (-1, 1):
        frame(st, 0, 2.86, sz * 0.14, 1.5, 0.135, 0.018, 0.012, S, sz)
        cloud_band(st, -1.4, 1.4, 2.86, sz * 0.146, 0.2, sz)
    for sx in (-1, 1):
        # the bracket is cut in steps and curls, 0.55 m out along the beam
        prof = [(0, 0), (0.6, 0), (0.6, -0.07), (0.5, -0.12), (0.44, -0.11), (0.38, -0.2), (0.28, -0.2), (0.22, -0.32), (0.13, -0.33), (0.1, -0.48), (0, -0.52)]
        pts = [(sx * (-(W - D) + a), 2.7 + b) for a, b in prof]
        if sx > 0:
            pts = pts[::-1]
        # (a bracket is not visible whole from its middle: three convex pieces)
        def piece(ks):
            q = [(sx * (-(W - D) + a), 2.7 + b) for a, b in ks]
            area = sum(q[i][0] * q[(i + 1) % len(q)][1] - q[(i + 1) % len(q)][0] * q[i][1] for i in range(len(q)))
            prism(st, q if area > 0 else q[::-1], -0.06, 0.06, S2, 0.008)
        piece([(0, 0), (0.6, 0), (0.6, -0.07), (0.5, -0.12), (0, -0.12)])
        piece([(0, -0.12), (0.42, -0.12), (0.38, -0.2), (0.28, -0.22), (0, -0.22)])
        piece([(0, -0.22), (0.26, -0.22), (0.22, -0.32), (0.12, -0.34), (0.09, -0.48), (0, -0.52)])
        for sz in (-1, 1):
            scroll(st, sx * (-(W - D) + 0.17), 2.57, sz * 0.062, 0.075, 1.4, -sx, 0.4, 0.012, S, sz)
    # the plaque between the beams, carved panels beside it
    box(st, v3(0, 3.36, 0), (W - D, 0.29, 0.07), S3)
    box(st, v3(0, 3.36, 0), (0.86, 0.29, 0.115), S)
    for sz in (-1, 1):
        frame(st, 0, 3.36, sz * 0.115, 0.86, 0.29, 0.045, 0.022, S, sz)
        for sx in (-1, 1):
            cx = sx * 1.2
            frame(st, cx, 3.36, sz * 0.07, 0.31, 0.27, 0.03, 0.02, S, sz)
            scroll(st, cx - 0.09, 3.36, sz * 0.076, 0.1, 1.6, 1, 0.3, 0.013, S, sz, 0.06)
            scroll(st, cx + 0.09, 3.36, sz * 0.076, 0.1, 1.6, -1, math.pi - 0.3, 0.013, S, sz, 0.06)
    # upper beam, running out past the pillars
    box(st, v3(0, 3.83, 0), (W + 0.42, 0.17, 0.155), S)
    for sz in (-1, 1):
        frame(st, 0, 3.83, sz * 0.155, 1.5, 0.14, 0.018, 0.012, S, sz)
        cloud_band(st, -1.4, 1.4, 3.83, sz * 0.161, 0.21, sz)
        for sx in (-1, 1):
            scroll(st, sx * (W + 0.02), 3.83, sz * 0.161, 0.1, 1.7, sx, 0, 0.014, S, sz)
    box(st, v3(0, 4.045, 0), (W + 0.5, 0.045, 0.25), S2)
    # brackets under the eaves
    for i in range(9):
        x = -2.0 + i * 0.5
        box(st, v3(x, 4.125, 0), (0.075, 0.04, 0.075), S3)
        box(st, v3(x, 4.2, 0), (0.035, 0.04, 0.24), S)
        box(st, v3(x, 4.2, 0), (0.15, 0.035, 0.04), S)
        for q in (-0.2, 0, 0.2):
            box(st, v3(x, 4.265, q), (0.05, 0.028, 0.05), S3)
        box(st, v3(x, 4.33, 0), (0.035, 0.04, 0.42), S)
        for q in (-0.38, 0.38):
            box(st, v3(x, 4.395, q), (0.05, 0.028, 0.05), S3)
    for z in (-0.38, 0, 0.38):
        box(st, v3(0, 4.45, z), (W + 0.62, 0.035, 0.045), S2)
    roof(st, tl)
    emit('trailGate', 'tri-stone', 0, st, **HARD)
    emit('trailGate', 'tri-stone-b', 0, tl, **HARD)


def roof(st, tl):
    """Hip roof with upturned corners: round tiles in rows, a tall ridge with fish-tail ends, ridges along the hips."""
    X, Z, R, ye, yr, LIFT = 2.72, 0.95, 1.85, 4.46, 5.12, 0.3

    def P(side, u, v, dy=0.0):
        """u -1..1 along the eave, v 0 (ridge) .. 1 (eave)"""
        w = v ** 0.85
        lift = LIFT * abs(u) ** 5 * v ** 2
        y = yr + (ye - yr) * (1 - (1 - v) ** 1.55) + lift + dy
        if side in (0, 2):          # the long sides
            s = 1 if side == 0 else -1
            return v3(s * u * (R + (X - R) * w), y, s * Z * w)
        s = 1 if side == 1 else -1
        return v3(s * (R + (X - R) * w), y, -s * u * Z * w)
    for side in range(4):
        long = side in (0, 2)
        nu = 24 if long else 10
        sheet(tl, lambda u, v: P(side, u * 2 - 1, v), nu, 7, lambda u, v: shade(TILE, 0.72 + 0.12 * v))
        sheet(tl, lambda u, v: P(side, u * 2 - 1, v, -0.05), nu, 4, lambda u, v: shade(TILE, 0.45), flip=True)
        rows = 27 if long else 9
        for i in range(rows):
            u = (i + 0.5) / rows * 2 - 1
            pts, rad = [], []
            # a row keeps its place along the eave and ends at the hip
            ex = u * (X if long else Z)
            for k in range(6):
                v = 1 - k / 5 * 0.97
                w = v ** 0.85
                reach = (R + (X - R) * w) if long else Z * w
                q = ex / max(reach, 1e-3)
                if abs(q) > 0.995:
                    break
                pts.append(P(side, q, v, 0.012)); rad.append(0.036)
            if len(pts) < 2:
                continue
            tube(tl, pts, rad, 5, [mix(TILE, TILE_L, 0.3 + 0.7 * ((i * 7 + k * 3) % 5) / 4) for k in range(len(pts))], [(0, 0)] * len(pts), start_normal=UP)
            # the round end tile, and the drip tile beside it
            out = v3(0, 0, 1 if side == 0 else -1) if long else v3(1 if side == 1 else -1, 0, 0)
            lathe(tl, [(0.0, 0.016), (0.03, 0.016), (0.044, 0.008), (0.046, -0.02)], 7, TILE_L, at=pts[0] + out * 0.012, M=rot_x(math.pi / 2 * out[2]) if long else rot_z(-math.pi / 2 * out[0]))
            box(st, pts[0] + v3(0, -0.095, 0) - out * 0.17, (0.022, 0.022, 0.2) if long else (0.2, 0.022, 0.022), S3, ch=0)
        ed = [P(side, i / nu * 2 - 1, 1, -0.03) for i in range(nu + 1)]
        tube(tl, ed, [0.03] * len(ed), 4, [shade(TILE, 0.8)] * len(ed), [(0, 0)] * len(ed))
    # main ridge
    box(tl, v3(0, yr + 0.06, 0), (R + 0.02, 0.1, 0.06), TILE_L)
    box(tl, v3(0, yr + 0.185, 0), (R + 0.06, 0.03, 0.085), TILE)
    for sz in (-1, 1):
        for i in range(12):
            scroll(tl, -1.6 + i * 3.2 / 11, yr + 0.07, sz * 0.062, 0.05, 1.3, 1 if i % 2 else -1, 0, 0.009, TILE_L, sz)
    sphere(tl, v3(0, yr + 0.33, 0), 0.1, TILE_L, 12); lathe(tl, [(0.11, yr + 0.2), (0.07, yr + 0.25), (0.1, yr + 0.27)], 10, TILE)
    cone_pts = [v3(0, yr + 0.42, 0), v3(0, yr + 0.55, 0)]
    tube(tl, cone_pts, [0.045, 0.008], 8, [TILE_L] * 2, [(0, 0)] * 2)
    for sx in (-1, 1):                  # fish tails biting the ridge
        pts = [v3(sx * (R - 0.1), yr + 0.12, 0), v3(sx * (R + 0.09), yr + 0.17, 0), v3(sx * (R + 0.16), yr + 0.34, 0), v3(sx * (R + 0.06), yr + 0.5, 0), v3(sx * (R - 0.09), yr + 0.55, 0), v3(sx * (R - 0.13), yr + 0.47, 0)]
        tube(tl, pts, [0.13, 0.135, 0.105, 0.075, 0.045, 0.02], 8, [TILE_L] * 6, [(0, 0)] * 6, squash=[(1, 0.6)] * 6)
        # its fins: one scalloped blade along the back, a scroll for the eye
        back = [(0.13, 0.12), (0.25, 0.17), (0.29, 0.27), (0.31, 0.37), (0.25, 0.44), (0.2, 0.54), (0.08, 0.57), (-0.02, 0.63), (-0.05, 0.52), (0.04, 0.45), (0.1, 0.34), (0.06, 0.2)]
        fin = [(sx * (R - 0.02 + a), yr + b) for a, b in back]
        prism(tl, fin[::-1] if sx < 0 else fin, -0.028, 0.028, TILE, 0.008)
        for sz in (-1, 1):
            scroll(tl, sx * (R + 0.06), yr + 0.24, sz * 0.082, 0.06, 1.5, sx, 0, 0.012, TILE_L, sz)
    # hip ridges, curling up over the corners, small beasts in a row on each
    for sx in (-1, 1):
        for sz in (-1, 1):
            pts = [v3(sx * (R + (X - R) * (v ** 0.85)), P(0, 1, v)[1] + 0.05, sz * Z * (v ** 0.85)) for v in np.linspace(0.02, 1, 9)]
            d = norm(v3(pts[-1][0] - pts[-2][0], 0, pts[-1][2] - pts[-2][2]))
            pts += [pts[-1] + d * 0.12 + UP * 0.07, pts[-1] + d * 0.19 + UP * 0.17]
            tube(tl, pts, [0.06] * 9 + [0.045, 0.012], 7, [TILE_L] * 11, [(0, 0)] * 11)
            for k in range(3):
                q = pts[5 + k] + UP * 0.06
                sphere(tl, q + UP * 0.03, 0.036, TILE_L, 7, squash=(1, 1.4, 1)); sphere(tl, q + UP * 0.095 + d * 0.014, 0.026, TILE_L, 6)


def rail_post(emit):
    """Railing post: square shaft with sunk panels, lotus bud on top. Rings for two chains at 0.44 and 0.8 m."""
    st, ir = MB(), MB()
    box(st, v3(0, 0.02, 0), (0.115, 0.05, 0.115), S2, ch=0.012)
    box(st, v3(0, 0.3, 0), (0.082, 0.58, 0.082), S, ch=0.014)
    for a in range(4):
        M = rot_y(a * math.pi / 2)
        t = MB()
        frame(t, 0, 0.47, 0.082, 0.058, 0.33, 0.012, 0.008, S, 1)
        st.merge(t, M)
    box(st, v3(0, 0.895, 0), (0.096, 0.018, 0.096), S2, ch=0.006)
    lathe(st, [(0.055, 0.905), (0.06, 0.93), (0.092, 0.955), (0.1, 0.99), (0.092, 1.03), (0.074, 1.075), (0.045, 1.115), (0.014, 1.14), (0, 1.145)], 12, S)
    for k in range(8):
        a = k / 8 * math.tau
        M = rot_y(a)
        t = MB()
        sphere(t, v3(0, 0.985, 0.078), 0.042, S2, 5, squash=(0.8, 1.2, 0.5))
        st.merge(t, M)
    for y in (0.44, 0.8):
        for sx in (-1, 1):
            M = rot_x(math.pi / 2)
            pts = [v3(sx * 0.092, y, 0) + M @ v3(math.cos(q) * 0.024, 0, math.sin(q) * 0.024) for q in np.linspace(0, math.tau, 9)]
            tube(ir, pts, [0.007] * 9, 4, [IRON] * 9, [(0, 0)] * 9, cap=False)
    emit('railPost', 'tri-stone', 0, st, **HARD); emit('railPost', 'solid-deco', 0, ir)


def rail_chain(emit):
    """Two hanging chains between posts 2 m apart, along +X from the origin; Trail.ts stretches and shears it to fit."""
    mb = MB()
    L, n = 2.0, 23
    for y0, sag in ((0.8, 0.13), (0.44, 0.1)):
        def at(t):
            return v3(0.09 + (L - 0.18) * t, y0 - 0.02 - sag * 4 * t * (1 - t), 0)
        for i in range(n):
            a, b = at(i / n), at((i + 1) / n)
            c, d = (a + b) / 2, norm(b - a)
            half = np.linalg.norm(b - a) / 2 + 0.014
            side = v3(0, 0, 1) if i % 2 else norm(np.cross(v3(0, 0, 1), d))
            ring = []
            for q in range(8):
                g = q / 8 * math.tau
                e = 1 if math.cos(g) > 0 else -1
                ring.append(c + d * (math.cos(g) * 0.024 + e * (half - 0.024)) + side * math.sin(g) * 0.024)
            up = np.cross(d, side)
            ids = []
            for q in range(8):
                o = norm(ring[q] - c - d * float(np.dot(ring[q] - c, d)) * 0.6)
                ids.append([mb.add(ring[q] + (o * math.cos(h) + up * math.sin(h)) * 0.0075, o * math.cos(h) + up * math.sin(h), shade(IRON, 1.0 + 0.25 * math.sin(h))) for h in (0.5, 2.6, 4.7)])
            for q in range(8):
                r = (q + 1) % 8
                for h in range(3):
                    k = (h + 1) % 3
                    mb.quad(ids[q][h], ids[r][h], ids[r][k], ids[q][k])
    emit('railChain', 'solid', 0, mb)


def mile_stone(emit):
    """Distance stone: an upright tablet with an arched head on a stepped foot, facing +Z. The writing is added in the game."""
    st = MB()
    box(st, v3(0, 0.02, 0), (0.33, 0.12, 0.2), S3)
    box(st, v3(0, 0.17, 0), (0.28, 0.035, 0.155), S2)
    n = 9
    poly = [(-0.225, 0.2), (0.225, 0.2), (0.225, 0.86)] + [(0.225 * math.cos(a), 0.86 + 0.15 * math.sin(a)) for a in np.linspace(0.18, math.pi - 0.18, n)] + [(-0.225, 0.86)]
    prism(st, poly, -0.065, 0.065, S, 0.016)
    for sz in (-1, 1):
        for sx in (-1, 1):
            scroll(st, sx * 0.075, 0.925, sz * 0.066, 0.045, 1.5, sx, math.pi / 2, 0.008, S, sz)
        frame(st, 0, 0.55, sz * 0.065, 0.19, 0.3, 0.014, 0.007, S, sz)
    emit('mileStone', 'tri-stone', 0, st, **HARD)


def bench(emit):
    """Stone bench, 1.7 m long, seat at 0.46 m."""
    st = MB()
    box(st, v3(0, 0.405, 0), (0.86, 0.055, 0.22), S, ch=0.018)
    box(st, v3(0, 0.33, 0), (0.7, 0.03, 0.12), S2)
    for sx in (-1, 1):
        x = sx * 0.56
        poly = [(-0.19, -0.2), (0.19, -0.2), (0.19, 0.06), (0.13, 0.12), (0.12, 0.22), (0.17, 0.3), (0.17, 0.35), (-0.17, 0.35), (-0.17, 0.3), (-0.12, 0.22), (-0.13, 0.12), (-0.19, 0.06)]
        prism(st, poly, -0.08, 0.08, S2, 0.012, M=rot_y(math.pi / 2), t=(x, 0, 0))
        for s in (-1, 1):
            t = MB()
            scroll(t, 0, 0.17, 0.081, 0.06, 1.5, s, 0, 0.011, S, 1)
            st.merge(t, rot_y(s * math.pi / 2), v3(x, 0, 0))
    emit('stoneBench', 'tri-stone', 0, st, **HARD)


def inscribed(emit, name, seed, w, h, d):
    """A boulder with one smooth face towards +Z, `d` in front of its middle, for a few large carved characters."""
    B = block

    def sdf(p):
        a = B(p, v3(0, h * 0.42, -d * 0.2), v3(w * 0.42, h * 0.5, d * 0.8), 0.32)
        q = p @ rot_z(0.2 * (1 if seed % 2 else -1))
        b = B(q, v3(w * 0.06, h * 0.34, -d * 0.35), v3(w * 0.5, h * 0.36, d * 0.75), 0.3)
        e = np.minimum(a, b)
        return smax(e, p[..., 2] - d * 0.62, 0.05)
    s = Stone(sdf, seed=seed, rough=0.045, chip=0.02, scale=1.2, strata=0.012)
    mb = s.skin((0, -0.2, -d * 0.1), (0, h * 0.62, -d * 0.1), 44, 26, front=0.25, col=(0.86, 0.85, 0.82))
    # the face itself is dressed flat: what the weather put there is taken off again
    for i, p in enumerate(mb.v):
        if abs(p[2] - d * 0.62) < 0.1:
            mb.v[i] = (p[0], p[1], d * 0.62 + (p[2] - d * 0.62) * 0.12)
    emit(name, 'tri-stone', 0, mb)


def cairns(emit):
    """Two marks that walkers leave: `cairnA` a cone of fitted field stones, 0.9 m; `cairnB` a mossy boulder with three pebbles balanced on it."""
    rng = np.random.default_rng(5)
    warm = [(0.8, 0.82, 0.83), (0.7, 0.73, 0.75), (0.86, 0.86, 0.84), (0.62, 0.66, 0.68), (0.76, 0.76, 0.75)]

    def stone(mb, c, half, yaw, lean, seed, res=(16, 11), rnd=0.35):
        h = v3(*half)
        rn = min(half) * rnd
        s = Stone(lambda p: smax(block(p, v3(0, 0, 0), h, rn), block(p @ rot_y(0.75), v3(0, 0, 0), v3(h[0] * 1.12, h[1] * 1.2, h[2] * 1.12), rn), 0.03), seed=seed, rough=0.16 * h[1], chip=0.05 * h[1], scale=0.9 / max(half))
        m = s.skin((0, -h[1] * 0.25, 0), (0, h[1] * 0.25, 0), res[0], res[1], cap=0.36, col=warm[seed % 5], base=False)
        mb.merge(m, M=rot_y(yaw) @ rot_z(lean), t=v3(*c))
    a = MB()
    seed, y = 0, 0.0
    for n, ring, w, hh in ((7, 0.33, 0.145, 0.1), (3, 0.13, 0.16, 0.1), (6, 0.26, 0.135, 0.085), (5, 0.19, 0.13, 0.08), (4, 0.135, 0.105, 0.07), (3, 0.085, 0.09, 0.06)):
        y += hh
        off = rng.uniform(0, 6)
        for k in range(n):
            g = off + k / n * math.tau + rng.uniform(-0.1, 0.1)
            f = rng.uniform(0.88, 1.12)
            stone(a, (math.sin(g) * ring, y + rng.uniform(-0.008, 0.008), math.cos(g) * ring), (w * f, hh * 1.12, w * 0.95), g, rng.uniform(-0.09, 0.09), seed)
            seed += 1
        y += hh * (0.8 if n != 7 else -1)
    stone(a, (0.01, y + 0.045, 0.0), (0.12, 0.05, 0.095), 0.6, 0.06, 41)
    stone(a, (-0.005, y + 0.15, 0.0), (0.05, 0.065, 0.045), 1.4, -0.05, 43, rnd=0.8)
    emit('cairnA', 'tri-stone', 0, a, custom_normals=False, sharp_angle=52)
    b = MB()
    stone(b, (0, 0.1, 0), (0.52, 0.27, 0.38), 0.3, 0.05, 60, (34, 20), 0.95)
    y = 0.375
    for k, (w, h, d) in enumerate(((0.21, 0.062, 0.16), (0.14, 0.05, 0.115), (0.075, 0.045, 0.062))):
        y += h * 0.93
        stone(b, (0.03 + 0.012 * k, y, -0.02 - 0.01 * k), (w, h, d), 0.7 * k + 0.4, 0.03 * (-1) ** k, 70 + k * 2, (18, 12), 0.98)
        y += h * 0.93
    emit('cairnB', 'tri-stone', 0, b, custom_normals=False, sharp_angle=60)


def build_trail(emit):
    cairns(emit)
    gate(emit)
    rail_post(emit)
    rail_chain(emit)
    mile_stone(emit)
    bench(emit)
    inscribed(emit, 'wordRockA', 3, 2.3, 1.5, 1.0)
    inscribed(emit, 'wordRockB', 6, 1.5, 2.1, 0.9)
