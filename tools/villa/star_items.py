"""Pieces only the observatory 观星台 has, a download of their own (star_kit.glb: `build_kit.py --own star`); what the houses on the
mountain share is in mount_items.py. `great_scope` and `armillary` are played by src/game/play/Observatory.ts, which knows the
measures below.
"""
import math
import random

from kit import HANGING, ITEMS, item
from make_mount_art import uv
from mount_items import ART, B, W, _board, mesh, pic

SHARED = set(ITEMS)                             # everything up to here is in another kit


def _frustum(k, p, q, r0, r1, mat, seg=28):
    """Turned piece between two points with a radius at each end, closed by flat ends."""
    k.tube([p, q], r0, mat, seg=seg, r_end=r1)


def _along(p, d, t):
    return tuple(a + b * t for a, b in zip(p, d))


@item('great_scope')
def great_scope(k):
    """The great refractor on its pillar. The tube looks to +z and up 45 degrees; whoever looks through it stands at -z, the eyepiece
    1.42 high. The clockwork and the counterweight are at the sides."""
    a = math.radians(45)
    d = (0.0, math.sin(a), math.cos(a))
    piv = (0.0, 2.5, 0.12)
    # pillar of dressed stone with a bronze collar
    k.lathe([(0.42, 0), (0.42, 0.07), (0.36, 0.11), (0.3, 0.16), (0.27, 0.3), (0.25, 1.52), (0.27, 1.58), (0.3, 1.62), (0.3, 1.68), (0, 1.68)], 'granite', seg=32)
    k.lathe([(0.285, 0.2), (0.296, 0.215), (0.296, 0.235), (0.28, 0.25)], 'brass', seg=32, close=False)
    k.lathe([(0.23, 1.68), (0.23, 1.72), (0.17, 1.76), (0.15, 1.94), (0.17, 2.02), (0.2, 2.05), (0.2, 2.09), (0, 2.09)], 'bronze', seg=28)
    for i in range(8):
        t = math.tau * i / 8
        k.cyl(math.cos(t) * 0.2, 1.72, math.sin(t) * 0.2, 0.014, 0.016, 'brass', seg=8)
    # fork that holds the tube
    k.box(-0.27, 2.07, piv[2] - 0.12, 0.27, 2.16, piv[2] + 0.08, 'bronze', r=0.015)
    for s in (-1, 1):
        k.box(s * 0.235 - 0.03, 2.12, piv[2] - 0.075, s * 0.235 + 0.03, piv[1] + 0.09, piv[2] + 0.075, 'bronze', r=0.018)
        k.cyl(s * 0.235 - 0.045, piv[1], piv[2], 0.075, 0.09, 'brass', seg=26, axis='x', bev=0.008)
        k.cyl(s * 0.235 - 0.055 if s < 0 else s * 0.235 + 0.035, piv[1], piv[2], 0.022, 0.02, 'bronze', seg=14, axis='x')
    # the tube: white enamel between brass bands, wider at the glass
    P = lambda t: _along(piv, d, t)                                          # noqa: E731
    _frustum(k, P(-1.0), P(1.12), 0.112, 0.128, 'paint_cream')
    for t, w, r in ((-1.0, 0.07, 0.126), (-0.36, 0.04, 0.128), (-0.05, 0.22, 0.134), (0.55, 0.04, 0.134), (1.08, 0.07, 0.142)):
        _frustum(k, P(t - w / 2), P(t + w / 2), r, r + 0.001, 'brass')
    _frustum(k, P(1.1), P(1.52), 0.15, 0.156, 'paint_cream')                 # dew cap
    _frustum(k, P(1.47), P(1.54), 0.163, 0.164, 'brass')
    _frustum(k, P(1.541), P(1.543), 0.145, 0.145, 'glass_frost')
    _frustum(k, P(-1.03), P(-1.16), 0.112, 0.058, 'brass')                   # tail, focusing tube, eyepiece
    _frustum(k, P(-1.14), P(-1.42), 0.047, 0.047, 'brass', 22)
    _frustum(k, P(-1.4), P(-1.47), 0.056, 0.056, 'brass', 22)
    _frustum(k, P(-1.47), P(-1.55), 0.03, 0.03, 'black', 18)
    _frustum(k, P(-1.55), P(-1.575), 0.038, 0.042, 'black', 18)
    u = (0.0, math.cos(a), -math.sin(a))                                     # up from the tube
    for (t, L, r, off) in ((-0.62, 0.95, 0.03, 0.185),):                     # the finder on top
        q0, q1 = _along(P(t - 0.3), u, off), _along(P(t - 0.3 + L), u, off)
        _frustum(k, q0, q1, r, r, 'brass', 18)
        _frustum(k, _along(q1, d, -0.02), _along(q1, d, 0.1), r * 1.25, r * 1.3, 'brass', 18)
        _frustum(k, _along(q0, d, -0.07), q0, r * 0.7, r * 0.7, 'black', 14)
        for m in (0.18, 0.7):
            k.tube([_along(P(t - 0.3 + m), u, 0.1), _along(P(t - 0.3 + m), u, off - 0.02)], 0.01, 'brass', seg=8)
    for s in (-1, 1):                                                        # focusing knobs
        c = P(-1.22)
        k.cyl(min(s * 0.045, s * 0.095), c[1], c[2], 0.008, 0.05, 'brass', seg=8, axis='x')
        k.cyl(min(s * 0.09, s * 0.105), c[1], c[2], 0.028, 0.015, 'brass', seg=18, axis='x', bev=0.003)
    # hand wheel with spokes on the right, graduated circle on the left
    c = (0.0, piv[1], piv[2])
    ring = [(0.33, c[1] + math.sin(t) * 0.16, c[2] + math.cos(t) * 0.16) for t in (math.tau * i / 28 for i in range(29))]
    k.tube(ring, 0.011, 'brass', seg=8, cap=False)
    for i in range(6):
        t = math.tau * i / 6
        k.tube([(0.33, c[1], c[2]), (0.33, c[1] + math.sin(t) * 0.16, c[2] + math.cos(t) * 0.16)], 0.0065, 'brass', seg=6)
        k.ball(0.33, c[1] + math.sin(t) * 0.19, c[2] + math.cos(t) * 0.19, 0.014, W, seg=8)
        k.tube([(0.33, c[1] + math.sin(t) * 0.16, c[2] + math.cos(t) * 0.16), (0.33, c[1] + math.sin(t) * 0.18, c[2] + math.cos(t) * 0.18)], 0.006, 'brass', seg=6)
    k.cyl(0.26, c[1], c[2], 0.02, 0.085, 'brass', seg=14, axis='x')
    k.cyl(-0.315, c[1], c[2], 0.17, 0.012, 'brass', seg=40, axis='x', bev=0.002)
    for i in range(36):
        t = math.tau * i / 36
        r = 0.135 if i % 3 else 0.12
        k.tube([(-0.3162, c[1] + math.sin(t) * r, c[2] + math.cos(t) * r), (-0.3162, c[1] + math.sin(t) * 0.16, c[2] + math.cos(t) * 0.16)], 0.0014, 'black', seg=3, cap=False)
    # clockwork in a glazed box against the pillar, a weight on its cord
    k.box(-0.13, 0.78, -0.42, 0.13, 1.08, -0.255, W, r=0.008)
    k.box(-0.1, 0.81, -0.424, 0.1, 1.05, -0.42, 'black', flat=True)
    for (x, y, r) in ((-0.035, 0.97, 0.05), (0.04, 0.91, 0.036), (-0.02, 0.86, 0.026)):
        k.cyl(x, y, -0.431, r, 0.007, 'brass', seg=22, axis='z')
        k.cyl(x, y, -0.435, 0.008, 0.012, 'bronze', seg=8, axis='z')
    k.tube([(0.09, 0.78, -0.34), (0.09, 0.42, -0.34)], 0.002, 'rope', seg=4)
    k.cyl(0.09, 0.3, -0.34, 0.03, 0.12, 'brass', seg=16, bev=0.006)
    k.col(-0.4, 0, -0.4, 0.4, 2.2, 0.4)


@item('armillary')
def armillary(k):
    """Armillary sphere, the part that stands still: stone foot, four dragons of bronze, horizon and meridian rings of 1.02 m radius
    whose middle is 1.72 high. The rings inside are turned by the game."""
    CY, R = 1.72, 1.02
    k.lathe([(1.3, 0), (1.3, 0.1), (1.24, 0.14), (1.2, 0.14), (1.2, 0.2), (0, 0.2)], 'granite', seg=8)
    k.lathe([(1.12, 0.2), (1.1, 0.28), (1.02, 0.32), (0, 0.32)], 'stone_grey', seg=8)
    # cross of water channels that levels it, and the middle post on a tortoise-like cushion of clouds
    for t in (0, 1):
        k.box(*((-0.95, 0.32, -0.07) if t else (-0.07, 0.32, -0.95)), *((0.95, 0.42, 0.07) if t else (0.07, 0.42, 0.95)), 'bronze', r=0.015)
    k.lathe([(0.24, 0.42), (0.26, 0.47), (0.17, 0.54), (0.11, 0.6), (0.15, 0.66), (0.08, 0.7), (0.05, 0.74), (0, 0.74)], 'bronze', seg=22)
    # four dragons: each winds up round its post and holds the horizon ring on its head
    for q in range(4):
        a0 = math.pi / 4 + q * math.pi / 2
        c, s = math.cos(a0), math.sin(a0)
        with k.push(c * (R - 0.1), 0.32, s * (R - 0.1), yaw=-math.degrees(a0)):
            H = CY - 0.32 - 0.05
            k.lathe([(0.12, 0), (0.13, 0.04), (0.08, 0.09), (0.05, 0.12)], 'bronze', seg=16)
            k.tube([(0, 0.08, 0), (0, H * 0.7, 0), (0.03, H, 0)], 0.036, 'bronze', seg=10)
            body, n = [], 34
            for i in range(n + 1):
                t = i / n
                ang = t * math.tau * 2.2
                r = 0.085 + 0.015 * math.sin(t * 7)
                body.append((math.cos(ang) * r, 0.1 + t * (H - 0.22), math.sin(ang) * r))
            tip = body[-1]
            body += [(tip[0] * 0.8 + 0.06, tip[1] + 0.05, tip[2] * 0.6), (0.15, H - 0.05, 0.0)]
            k.tube(body, 0.026, 'verdigris', seg=8, r_end=0.034)
            for i in range(2, n, 1):                                         # its comb
                p = body[i]
                m = math.hypot(p[0], p[2])
                k.cyl(p[0] * (1 + 0.026 / m), p[1] + 0.006, p[2] * (1 + 0.026 / m), 0.0085, 0.022, 'verdigris', seg=4, r2=0.001)
            k.ball(0.17, H - 0.035, 0, 0.045, 'verdigris', sx=1.5, sy=0.85, sz=0.85, seg=12)               # head, muzzle, horns, whiskers
            k.ball(0.235, H - 0.052, 0, 0.026, 'verdigris', sx=1.3, sy=0.7, sz=1.1, seg=10)
            for z in (-1, 1):
                k.ball(0.195, H - 0.008, z * 0.022, 0.0085, 'brass', seg=7)
                k.tube([(0.14, H - 0.01, z * 0.02), (0.09, H + 0.02, z * 0.04), (0.04, H + 0.03, z * 0.075)], 0.008, 'verdigris', seg=6, r_end=0.002)
                k.tube([(0.25, H - 0.05, z * 0.02), (0.29, H - 0.02, z * 0.05), (0.27, H + 0.015, z * 0.08)], 0.004, 'brass', seg=5, r_end=0.001)
                k.tube([(0.0, H * 0.45, z * 0.09), (0.07, H * 0.5, z * 0.13), (0.11, H * 0.46, z * 0.12)], 0.013, 'verdigris', seg=6, r_end=0.006)
    # horizon ring with its marks, meridian ring that stands in the north-south plane (x = 0)
    n = 72
    for (r0, r1, y0, y1) in ((R - 0.055, R + 0.055, CY - 0.025, CY + 0.025),):
        P = lambda r, t, y: (r * math.cos(t), y, r * math.sin(t))            # noqa: E731
        for i in range(n):
            a, b = math.tau * i / n, math.tau * (i + 1) / n
            mesh(k, [P(r0, a, y0), P(r0, b, y0), P(r0, b, y1), P(r0, a, y1), P(r1, a, y0), P(r1, b, y0), P(r1, b, y1), P(r1, a, y1)],
                 [(0, 1, 2, 3), (5, 4, 7, 6), (3, 2, 6, 7), (1, 0, 4, 5)], 'bronze')
            q = P(R - 0.035, a, 0), P(R + (0.045 if i % 6 == 0 else 0.01), a, 0)
            k.tube([(q[0][0], y1 + 0.001, q[0][2]), (q[1][0], y1 + 0.001, q[1][2])], 0.0022, 'brass', seg=3, cap=False)
    for x in (-0.03, 0.03):
        k.tube([(x, CY + math.sin(t) * R * 0.985, math.cos(t) * R * 0.985) for t in (math.tau * i / 64 for i in range(65))], 0.017, 'bronze', seg=7, cap=False)
    # the two poles the inner rings turn on: the axis points to the pole star, 38 degrees up to +z
    a = math.radians(38)
    for s in (-1, 1):
        p = (0, CY + s * math.sin(a) * (R - 0.02), s * math.cos(a) * (R - 0.02))
        k.ball(*p, 0.045, 'brass', seg=12)
    k.col(-1.05, 0, -1.05, 1.05, 2.0, 1.05)
    k.col(-1.2, 0, -1.2, 1.2, 0.3, 1.2)


@item('star_chart')
def star_chart(k, s=2.2):
    """The chart of the northern sky in a dark frame on the wall, back on z = 0, origin at its middle."""
    q = s / 2
    pic(k, -q, -q, q, q, 0.02, 'chart')
    k.box(-q - 0.02, -q - 0.02, 0.0, q + 0.02, q + 0.02, 0.016, 'black', flat=True)
    for (a, b, c, d) in ((-q - 0.07, q, q + 0.07, q + 0.07), (-q - 0.07, -q - 0.07, q + 0.07, -q), (-q - 0.07, -q, -q, q), (q, -q, q + 0.07, q)):
        k.box(a, b, 0, c, d, 0.045, W, r=0.008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(sx * (q + 0.035) - 0.05, sy * (q + 0.035) - 0.05, 0.044, sx * (q + 0.035) + 0.05, sy * (q + 0.035) + 0.05, 0.05, 'brass', r=0.002, seg=1)


HANGING.add('star_chart')


@item('sky_globe')
def sky_globe(k):
    """Celestial globe of dark blue lacquer with gilt stars, in a stand with a horizon ring."""
    CY, R, rnd = 0.86, 0.3, random.Random(4)
    k.ball(0, CY, 0, R, 'night_glaze', seg=36)
    for i in range(130):
        u, t = rnd.uniform(-0.96, 0.96), rnd.uniform(0, math.tau)
        c = math.sqrt(1 - u * u)
        p = (R * 1.001 * c * math.cos(t), CY + R * 1.001 * u, R * 1.001 * c * math.sin(t))
        k.ball(*p, rnd.choice((0.004, 0.0055, 0.008)), 'brass', seg=5)
    for t0 in (0.3, 1.5, 2.7, 4.0, 5.2):                                     # a few figures joined by lines
        u, pts = rnd.uniform(-0.3, 0.6), []
        for j in range(5):
            u, t0 = u + rnd.uniform(-0.18, 0.18), t0 + rnd.uniform(0.08, 0.2)
            c = math.sqrt(max(0, 1 - u * u))
            pts.append((R * 1.002 * c * math.cos(t0), CY + R * 1.002 * u, R * 1.002 * c * math.sin(t0)))
        k.tube(pts, 0.002, 'brass', seg=3)
        for p in pts:
            k.ball(*p, 0.0075, 'brass', seg=6)
    k.lathe([(R + 0.012, CY - 0.012), (R + 0.075, CY - 0.012), (R + 0.075, CY + 0.012), (R + 0.012, CY + 0.012), (R + 0.012, CY - 0.012)], W, seg=40, close=False)
    k.tube([(0, CY + math.sin(t) * (R + 0.02), math.cos(t) * (R + 0.02)) for t in (math.tau * i / 48 for i in range(49))], 0.009, 'brass', seg=6, cap=False)
    for i in range(4):
        t = math.pi / 4 + i * math.pi / 2
        c, s = math.cos(t), math.sin(t)
        k.tube([(c * (R + 0.045), CY - 0.012, s * (R + 0.045)), (c * (R + 0.06), CY - 0.3, s * (R + 0.06)), (c * (R + 0.02), 0.3, s * (R + 0.02)), (c * (R + 0.07), 0.0, s * (R + 0.07))], 0.019, W, seg=9)
        k.tube([(0, 0.3, 0), (c * (R + 0.02), 0.3, s * (R + 0.02))], 0.013, W, seg=7)
    k.ball(0, 0.3, 0, 0.035, W, seg=12)
    k.tube([(0, 0.3, 0), (0, CY - R - 0.012, 0)], 0.011, 'brass', seg=8)
    k.col(-0.36, 0, -0.36, 0.36, CY + 0.2, 0.36)


@item('chart_table', w=1.7)
def chart_table(k, w=1.7, d=0.84, h=0.78):
    """The observer's table: a chart being drawn, dividers, a compass, a sand glass and a lamp. Work at it from +z."""
    k.box(-w / 2, h - 0.042, -d / 2, w / 2, h, d / 2, W, r=0.009)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * (w / 2 - 0.12) - 0.028, 0, sz * (d / 2 - 0.08) - 0.028, sx * (w / 2 - 0.12) + 0.028, h - 0.04, sz * (d / 2 - 0.08) + 0.028, W, r=0.01)
        k.box(sx * (w / 2 - 0.12) - 0.011, 0.15, -d / 2 + 0.08, sx * (w / 2 - 0.12) + 0.011, 0.18, d / 2 - 0.08, W, r=0.004, seg=1)
    k.box(-w / 2 + 0.14, h - 0.14, -d / 2 + 0.06, w / 2 - 0.14, h - 0.04, d / 2 - 0.06, B)
    for x in (-0.36, 0.36):
        k.box(x - 0.3, h - 0.13, d / 2 - 0.062, x + 0.3, h - 0.052, d / 2 - 0.05, W, r=0.004, seg=1)
        k.ball(x, h - 0.09, d / 2 - 0.045, 0.012, 'brass', seg=8)
    y = h
    u0, v0, u1, v1 = uv('chart')
    k.box(-0.36, y, -0.32, 0.34, y + 0.003, 0.36, 'paper', flat=True)
    k.quad((-0.31, y + 0.0036, 0.31), (0.29, y + 0.0036, 0.31), (0.29, y + 0.0036, -0.29), (-0.31, y + 0.0036, -0.29), ART, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    k.box(-0.36, y + 0.003, -0.33, 0.34, y + 0.018, -0.305, 'ebony', r=0.004, seg=1)
    with k.push(0.12, y + 0.004, 0.12, yaw=35):                              # dividers lying open
        for s in (-1, 1):
            k.tube([(0, 0.008, -0.09), (s * 0.028, 0.006, 0.0), (s * 0.05, 0.003, 0.09)], 0.004, 'brass', seg=6, r_end=0.0012)
        k.cyl(0, 0.0, -0.093, 0.009, 0.014, 'brass', seg=12)
    k.lathe([(0.075, 0), (0.08, 0.008), (0.08, 0.028), (0.07, 0.032), (0.066, 0.024), (0, 0.024)], 'brass', x=0.52, y=y, z=0.2, seg=28)          # compass
    k.lathe([(0.064, 0.0245), (0, 0.0245)], 'paper', x=0.52, y=y, z=0.2, seg=24, close=False)
    with k.push(0.52, y + 0.027, 0.2, yaw=28):
        k.box(-0.004, 0, -0.05, 0.004, 0.002, 0, 'silk_red', flat=True)
        k.box(-0.004, 0, 0, 0.004, 0.002, 0.05, 'black', flat=True)
    with k.push(0.68, y, -0.12):                                             # sand glass
        for yy in (0, 0.2):
            k.cyl(0, yy, 0, 0.055, 0.014, W, seg=20, bev=0.004)
        for i in range(3):
            t = math.tau * i / 3
            k.cyl(math.cos(t) * 0.044, 0.012, math.sin(t) * 0.044, 0.005, 0.19, W, seg=7)
        k.lathe([(0.033, 0.016), (0.036, 0.05), (0.022, 0.085), (0.005, 0.107), (0.022, 0.13), (0.036, 0.165), (0.033, 0.198)], 'glass_frost', seg=18, close=False)
        k.lathe([(0.03, 0.017), (0.026, 0.035), (0, 0.05)], 'sand_fabric', seg=14, close=False)
    for i, (x, z, a) in enumerate(((-0.62, -0.24, 4), (-0.6, -0.16, -3), (-0.63, -0.08, 2))):                                                     # rolled charts
        with k.push(x, y + 0.024 + 0.0 * i, z, yaw=a):
            k.cyl(-0.19, 0, 0, 0.023, 0.4, 'paper' if i % 2 else 'sand_fabric', seg=12, axis='x')
            k.cyl(-0.02, 0, 0, 0.0245, 0.03, 'silk_red', seg=12, axis='x')
    k.box(-0.72, y, 0.12, -0.5, y + 0.05, 0.36, 'navy', r=0.004, seg=1)
    k.box(-0.716, y + 0.006, 0.124, -0.496, y + 0.044, 0.363, 'paper', flat=True)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


@item('star_couch')
def star_couch(k, w=0.7, L=1.9):
    """Long reclining chair of bamboo for looking at the stars (feet towards +z)."""
    prof = [(-0.95, 0.72), (-0.72, 0.56), (-0.45, 0.4), (-0.2, 0.33), (0.1, 0.35), (0.35, 0.37), (0.62, 0.33), (0.95, 0.26)]
    for s in (-1, 1):
        x = s * w / 2
        k.tube([(x, y, z) for z, y in prof], 0.021, 'bamboo', seg=9)
        k.tube([(x, 0, -0.5), (x, 0.4, -0.48), (x, 0.62, -0.62)], 0.018, 'bamboo', seg=8)
        k.tube([(x, 0, 0.62), (x, 0.33, 0.6)], 0.018, 'bamboo', seg=8)
        k.tube([(x, 0.08, -0.5), (x, 0.08, 0.62)], 0.013, 'bamboo', seg=7)
        k.tube([(x, 0.4, -0.5), (x + s * 0.02, 0.58, -0.4), (x + s * 0.03, 0.6, -0.1), (x + s * 0.02, 0.56, 0.12), (x, 0.36, 0.16)], 0.017, 'bamboo', seg=8)
        for z in (-0.3, -0.05):
            k.tube([(x, 0.34, z), (x + s * 0.025, 0.59, z)], 0.009, 'bamboo', seg=6)
    for z in (-0.5, 0.62):
        k.cyl(-w / 2, 0.08, z, 0.013, w, 'bamboo', seg=7, axis='x')
    n = 40                                                                   # slats across
    for i in range(n + 1):
        t = i / n * (len(prof) - 1)
        j = min(int(t), len(prof) - 2)
        f = t - j
        z, y = prof[j][0] + (prof[j + 1][0] - prof[j][0]) * f, prof[j][1] + (prof[j + 1][1] - prof[j][1]) * f
        k.cyl(-w / 2, y + 0.008, z, 0.0125, w, 'bamboo', seg=6, axis='x')
    k.pillow(0, 0.69, -0.8, w * 0.72, 0.2, 0.1, 'navy', pitch=-56)
    k.seat('lounge', 0, 0.39, 0.05, 0, '躺下看星星')
    k.col(-w / 2, 0, -0.8, w / 2, 0.36, 0.95)


@item('sundial')
def sundial(k):
    """Sundial: a disc of pale stone that leans against the sky's axis, a bronze pin through it, on a stepped foot."""
    k.lathe([(0.42, 0), (0.42, 0.1), (0.36, 0.12), (0.36, 0.2), (0, 0.2)], 'granite', seg=8)
    k.lathe([(0.2, 0.2), (0.15, 0.3), (0.13, 0.62), (0.17, 0.74), (0.19, 0.78), (0, 0.78)], 'stone_grey', seg=16)
    with k.push(0, 1.0, 0, pitch=-52):
        k.cyl(0, -0.035, 0, 0.36, 0.07, 'granite', seg=48, bev=0.008)
        for s in (-1, 1):
            y = s * 0.0355
            for r in (0.33, 0.235):
                k.tube([(math.cos(t) * r, y, math.sin(t) * r) for t in (math.tau * i / 48 for i in range(49))], 0.002, 'black', seg=4, cap=False)
            for i in range(24):
                t = math.tau * i / 24
                r = 0.235 if i % 2 == 0 else 0.29
                k.tube([(math.cos(t) * r, y, math.sin(t) * r), (math.cos(t) * 0.33, y, math.sin(t) * 0.33)], 0.0024 if i % 2 == 0 else 0.0015, 'black', seg=4, cap=False)
        k.cyl(0, -0.3, 0, 0.008, 0.62, 'brass', seg=10)
        k.ball(0, 0.32, 0, 0.012, 'brass', seg=8)
        k.lathe([(0.04, 0.036), (0.03, 0.05), (0, 0.05)], 'brass', seg=18, close=False)
    k.col(-0.38, 0, -0.38, 0.38, 1.25, 0.38)


@item('sign_star')
def sign_star(k):
    _board(k, 'sign_star', 1.15, 0.431, 0.035)


HANGING.add('sign_star')
