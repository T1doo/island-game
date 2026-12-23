"""The island bicycle: a step-through cruiser with a wicker basket in front and a wooden crate behind.

+X is its left, +Y up, +Z the way it rides; the bottom bracket stands over z = 0, the tyres touch y = 0.
bike_body    everything that stays with the frame: tubes, mudguards, saddle, racks, basket, crate, lamps
bike_steer   fork, bars, grips, brakes and bell; pivot on the steering axis (SPEC steer, axis SPEC tilt)
bike_wheel   one wheel round the origin        bike_crank   cranks and chain ring round the bottom bracket
bike_pedal   one pedal round its axle          bike_stand   the kick stand, hinge at SPEC stand, drawn as it stands down
bike_far     light model for the distance
"""
import math

import bmesh
import numpy as np
from mathutils import Vector
from vkit import (PIVOT, SHARP, box, cyl, define, emit, fillet, helix, lathe, loft, loft_mats, pchip, plate, sphere, torus, tube, xf)

R = 0.331                       # outside of the tyre
REAR, FRONT = -0.47, 0.62       # axles
BB = 0.28                       # height of the bottom bracket
CRANK = 0.165
SLOPE = 0.384                   # the steering axis leans back by this much for every metre up
TILT = math.atan(SLOPE)
AXIS_Z = lambda y: 0.56 - (y - R) * SLOPE       # where the steering axis is at height y
AX = Vector((0, 1, -SLOPE)).normalized()        # up along it
STEER = (0.0, 0.70, AXIS_Z(0.70))
STAND = (0.045, 0.235, -0.085)
GRIP = (0.292, 1.028, 0.175)                    # middle of the left grip
SPEC = dict(
    wheel=R, rear=REAR, front=FRONT, bracket=BB, crank=CRANK, pedal=0.128, steer=[round(v, 4) for v in STEER], tilt=round(TILT, 5),
    grip=[GRIP[0], GRIP[1], GRIP[2]], bell=[0.215, 1.075, 0.315], saddle=[0.0, 0.832, -0.2], stand=list(STAND),
    basket=[0.0, 0.745, 0.605], crate=[0.0, 0.752, -0.68], lamp=[0.0, 0.735, 0.80],
)


def palette():
    define('bike_paint', '#8fcfc0', metal=0.05, rough=0.26)
    define('bike_lining', '#f7eeda', metal=0.0, rough=0.35)
    define('bike_chrome', '#dfe2e4', metal=1.0, rough=0.16)
    define('bike_steel', '#8d8f90', metal=0.6, rough=0.4)
    define('bike_black', '#1b1c1e', metal=0.1, rough=0.5)
    define('bike_tyre', '#efe2c4', metal=0.0, rough=0.75)
    define('bike_tread', '#cdbd9a', metal=0.0, rough=0.9)
    define('bike_leather', '#8a4f28', metal=0.0, rough=0.48)
    define('bike_dark', '#5d3218', metal=0.0, rough=0.55)
    define('bike_wicker', '#c8955a', metal=0.0, rough=0.7)
    define('bike_osier', '#a87743', metal=0.0, rough=0.7)
    define('bike_oak', '#bb8850', metal=0.0, rough=0.55)
    define('bike_linen', '#f1e6cd', metal=0.0, rough=0.9)
    define('bike_check', '#d8604f', metal=0.0, rough=0.9)
    define('bike_brass', '#d9a441', metal=1.0, rough=0.18)
    define('bike_lamp', '#fff0c4', emit=2.4)
    define('bike_tail', '#ff3522', emit=1.6)


def smooth(points, n=24):
    """A soft curve through the points."""
    p = np.array(points, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return [Vector(q) for q in pchip(d, p, np.linspace(0, d[-1], n))]


def bow(a, b, c, n=16):
    """Quadratic curve from a to c, pulled towards b."""
    a, b, c = Vector(a), Vector(b), Vector(c)
    return [(1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for t in np.linspace(0, 1, n)]


def pipe(r, a, b, seg=16, n=9):
    """A straight tube in short lengths, so that the baked shade does not come from its buried ends alone."""
    a, b = Vector(a), Vector(b)
    return tube([a.lerp(b, i / n) for i in range(n + 1)], r, seg)


def ring_at(centre, axis, R0, r, seg=16, n=6):
    q = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized()).to_matrix()
    return xf(torus(R0, r, seg, n, 'Z'), M=q, t=centre)


# ------------------------------------------------------------------ wheel, drive, stand
def wheel():
    n = 'bike_wheel'
    SHARP[n] = 50
    rr = R - 0.0265
    prof = []
    for j in range(13):                                                         # the tyre: round, a little flattened where it rolls
        a = -math.pi * 0.86 + math.tau * 0.86 * j / 12
        prof.append((rr + math.cos(a) * 0.0265, math.sin(a) * 0.0245))
    emit(n, 'bike_tyre', lathe(prof, 56, 'X'), center=None)
    tread = [(rr + math.cos(a) * 0.0272, math.sin(a) * 0.0252) for a in np.linspace(-0.62, 0.62, 7)]
    emit(n, 'bike_tread', lathe([(tread[0][0] - 0.003, tread[0][1])] + tread + [(tread[-1][0] - 0.003, tread[-1][1])], 56, 'X'))
    for k in range(3):                                                          # grooves
        x = (k - 1) * 0.0085
        emit(n, 'bike_osier', torus(rr + 0.0262 - abs(k - 1) * 0.0012, 0.0014, 56, 3, 'X', at=(x, 0, 0)))
    ri = rr - 0.0235
    emit(n, 'bike_chrome', lathe([(ri + 0.006, -0.0165), (ri + 0.002, -0.018), (ri - 0.004, -0.0150), (ri - 0.0125, -0.0075), (ri - 0.0145, 0), (ri - 0.0125, 0.0075), (ri - 0.004, 0.0150), (ri + 0.002, 0.018), (ri + 0.006, 0.0165)], 56, 'X'))
    emit(n, 'bike_paint', lathe([(ri - 0.0138, -0.0052), (ri - 0.0158, 0), (ri - 0.0138, 0.0052)], 56, 'X'))
    emit(n, 'bike_chrome', lathe([(0.0, -0.052), (0.008, -0.052), (0.0085, -0.044), (0.013, -0.042), (0.013, -0.036), (0.027, -0.034), (0.0275, -0.0305), (0.016, -0.027), (0.0125, -0.012), (0.0125, 0.012), (0.016, 0.027), (0.0275, 0.0305), (0.027, 0.034), (0.013, 0.036), (0.013, 0.042), (0.0085, 0.044), (0.008, 0.052), (0.0, 0.052)], 18, 'X'))
    for k in range(32):                                                         # laced crosswise, a flange each in turn
        side = 1 if k % 2 else -1
        a = math.tau * k / 32
        lead = 0.72 * (1 if (k // 2) % 2 else -1)
        p = (side * 0.032, math.cos(a + lead) * 0.0245, math.sin(a + lead) * 0.0245)
        q = (side * 0.004, math.cos(a) * (ri - 0.012), math.sin(a) * (ri - 0.012))
        emit(n, 'bike_chrome', cyl(0.0013, 0.0013, p, q, 4, cap=False))
        d = (Vector(p) - Vector(q)).normalized()
        emit(n, 'bike_brass', cyl(0.0026, 0.002, q, Vector(q) + d * 0.014, 5, cap=False))
    # valve and a reflector between the spokes
    emit(n, 'bike_brass', cyl(0.003, 0.0022, (0, ri - 0.012, 0), (0, ri - 0.045, 0), 6))
    emit(n, 'bike_lining', box((0.007, 0.022, 0.062), (0, -0.205, 0), 0.003))


def gear(teeth, r, h, w):
    pts = []
    for k in range(teeth):
        for da, q in ((0.0, r - h), (0.3, r), (0.55, r), (0.85, r - h)):
            a = math.tau * (k + da) / teeth
            pts.append((math.cos(a) * q, math.sin(a) * q))
    return plate(pts, -w / 2, w / 2)


def crank():
    n = 'bike_crank'
    PIVOT[n] = (0, BB, 0)
    SHARP[n] = 40
    at = Vector((0, BB, 0))
    X = -0.056
    emit(n, 'bike_chrome', cyl(0.0125, 0.0125, at + Vector((-0.082, 0, 0)), at + Vector((0.082, 0, 0)), 14))
    emit(n, 'bike_steel', xf(gear(36, 0.082, 0.0055, 0.003), t=at + Vector((X, 0, 0))))
    emit(n, 'bike_chrome', torus(0.066, 0.0035, 36, 6, 'X', at=at + Vector((X - 0.002, 0, 0))))
    for k in range(5):
        a = math.tau * k / 5
        emit(n, 'bike_chrome', cyl(0.0055, 0.0035, at + Vector((X - 0.003, math.cos(a) * 0.012, math.sin(a) * 0.012)), at + Vector((X - 0.003, math.cos(a) * 0.064, math.sin(a) * 0.064)), 8))
    for s in (1, -1):                       # left arm down, right arm up
        x = s * 0.080
        end = at + Vector((x + s * 0.004, -s * CRANK, 0))
        ring = lambda t, w, d: [Vector((x + s * 0.004 * t + d * math.cos(b), BB - s * CRANK * t, w * math.sin(b))) for b in np.linspace(0, math.tau, 12, endpoint=False)]
        emit(n, 'bike_chrome', loft([ring(-0.1, 0.006, 0.004), ring(-0.07, 0.0165, 0.009), ring(0.06, 0.0165, 0.0095), ring(0.3, 0.0115, 0.0075), ring(0.8, 0.0100, 0.0068), ring(0.95, 0.0135, 0.0075), ring(1.05, 0.0125, 0.007), ring(1.085, 0.005, 0.004)]))
        emit(n, 'bike_steel', cyl(0.0065, 0.0065, end, end + Vector((s * 0.022, 0, 0)), 8))
        emit(n, 'bike_black', cyl(0.0085, 0.007, at + Vector((x, 0, 0)), at + Vector((x + s * 0.0125, 0, 0)), 10))


def pedal():
    n = 'bike_pedal'
    SHARP[n] = 40
    emit(n, 'bike_steel', cyl(0.0075, 0.0075, (-0.044, 0, 0), (0.044, 0, 0), 8))
    for s in (1, -1):
        emit(n, 'bike_black', box((0.080, 0.021, 0.026), (0, 0, s * 0.030), 0.006))
        for k in range(5):
            for y in (1, -1):
                emit(n, 'bike_tread', box((0.0055, 0.0025, 0.021), (-0.030 + k * 0.015, y * 0.0112, s * 0.030), 0.001, 1))
        emit(n, 'bike_check', box((0.032, 0.011, 0.002), (0, 0, s * 0.0436), 0.0008, 1))
        emit(n, 'bike_chrome', box((0.0035, 0.018, 0.088), (s * 0.0405, 0, 0), 0.0015, 1))


def stand():
    n = 'bike_stand'
    PIVOT[n] = STAND
    p = Vector(STAND)
    foot = Vector((0.175, 0.017, -0.115))
    emit(n, 'bike_chrome', tube(smooth([p, p.lerp(foot, 0.35) + Vector((0.004, 0, 0)), p.lerp(foot, 0.9), foot], 10), 0.0072, 9))
    emit(n, 'bike_black', cyl(0.0105, 0.012, foot + (p - foot).normalized() * 0.026, foot + Vector((0, -0.004, 0)), 10))
    emit(n, 'bike_black', cyl(0.013, 0.013, p + Vector((-0.012, 0, 0)), p + Vector((0.012, 0, 0)), 12))


# ------------------------------------------------------------------ frame
def lug(node, p, d, r, length, mat='bike_paint'):
    """A sleeve where two tubes meet, with a fine cream line at each end."""
    p, d = Vector(p), Vector(d).normalized()
    a, b = p - d * length / 2, p + d * length / 2
    emit(node, mat, pipe(r, a, b, 18, 4))
    for q in (a + d * 0.0035, b - d * 0.0035):
        emit(node, 'bike_lining', ring_at(q, d, r - 0.0004, 0.0014, 18, 5))


def guard(node, centre, a0, a1, rad, stay, seg):
    """A mudguard: a hollow blade round the wheel from angle a0 to a1 (0 = straight ahead, 90 degrees = up), with a rolled edge and a line."""
    rings, inner = [], []
    n = 11
    for i in range(seg + 1):
        a = math.radians(a0 + (a1 - a0) * i / seg)
        end = min(i, seg - i) / seg * 14
        w = 0.0345 * min(1, 0.72 + 0.28 * end)
        out, ins = [], []
        for j in range(n):
            b = -1.18 + 2.36 * j / (n - 1)
            x, h = w * math.sin(b) / math.sin(1.18), 0.021 * (math.cos(b) - math.cos(1.18)) / (1 - math.cos(1.18))
            for lst, k in ((out, 0.0), (ins, -0.0028)):
                q = rad + h + k
                lst.append(Vector((x * (1 + k * 4), centre[1] + math.sin(a) * q, centre[2] + math.cos(a) * q)))
        rings.append(out + ins[::-1])
    emit(node, 'bike_paint', loft(rings, True, True))
    for s in (1, -1):                                                           # rolled edges
        emit(node, 'bike_paint', tube([(r[0] if s < 0 else r[n - 1]) for r in rings], 0.0024, 6))
    crest = lambda r, x: r[n // 2 + (1 if x > 0 else -1) * 2]
    for s in (1, -1):
        emit(node, 'bike_lining', tube([crest(r, s) for r in rings[1:-1]], 0.0013, 4))
    for ang in stay:                                                            # wire stays to the axle
        a = math.radians(ang)
        for s in (1, -1):
            top = Vector((s * 0.0345, centre[1] + math.sin(a) * (rad + 0.001), centre[2] + math.cos(a) * (rad + 0.001)))
            foot = Vector((s * 0.054, centre[1] + 0.012 * math.sin(a), centre[2] + 0.012 * math.cos(a)))
            emit(node, 'bike_chrome', tube([top, top.lerp(foot, 0.12) + Vector((s * 0.012, 0, 0)), foot], 0.0021, 5))
            emit(node, 'bike_chrome', cyl(0.0042, 0.0036, top - Vector((s * 0.004, 0, 0)), top + Vector((s * 0.0045, 0, 0)), 6))


def frame():
    n = 'bike_body'
    SHARP[n] = 42
    on = lambda y, x=0.0, off=0.0: Vector((x, y, AXIS_Z(y) + off))
    seat = lambda y, x=0.0: Vector((x, y, -(y - BB) * SLOPE))
    emit(n, 'bike_paint', pipe(0.0205, on(0.715), on(0.875), 20, 8))        # head tube with its chrome cups
    for y, d in ((0.713, -1), (0.877, 1)):
        emit(n, 'bike_chrome', pipe(0.0235, on(y - 0.006), on(y + 0.006), 20, 3))
        emit(n, 'bike_lining', ring_at(on(y - d * 0.012), AX, 0.0208, 0.0016, 18, 5))
    # the two swooping tubes that leave room to step through
    low = smooth([on(0.742), (0, 0.625, 0.352), (0, 0.480, 0.235), (0, 0.345, 0.095), (0, BB, 0)], 30)
    top = smooth([on(0.838), (0, 0.735, 0.300), (0, 0.610, 0.195), (0, 0.515, 0.060), seat(0.492)], 30)
    emit(n, 'bike_paint', tube(low, 0.0178, 14))
    emit(n, 'bike_paint', tube(top, 0.0152, 14))
    for path, r in ((low, 0.0178), (top, 0.0152)):                              # cream darts at the head
        emit(n, 'bike_lining', tube(path[3:7], r + 0.0006, 14, cap=True, radii=[r - 0.0005, r + 0.0007, r + 0.0007, r - 0.0005]))
    emit(n, 'bike_paint', tube(bow(low[13], (low[13] + top[14]) / 2 + Vector((0, 0, 0.004)), top[14], 5), 0.0085, 8))
    emit(n, 'bike_paint', pipe(0.0165, seat(BB), seat(0.665), 16, 14))       # seat tube, clamp, post
    lug(n, seat(0.492), seat(1) - seat(0), 0.0195, 0.05)
    lug(n, seat(0.640), seat(1) - seat(0), 0.0192, 0.044)
    emit(n, 'bike_chrome', pipe(0.0195, seat(0.662), seat(0.680), 16, 3))
    emit(n, 'bike_chrome', cyl(0.004, 0.004, seat(0.671, -0.03) + Vector((0, 0, -0.02)), seat(0.671, 0.03) + Vector((0, 0, -0.02)), 8))
    emit(n, 'bike_chrome', pipe(0.0128, seat(0.67), seat(0.782), 14, 5))
    emit(n, 'bike_paint', cyl(0.0235, 0.0235, (-0.037, BB, 0), (0.037, BB, 0), 20))     # bottom bracket
    for s in (1, -1):
        emit(n, 'bike_chrome', cyl(0.0215, 0.0195, (s * 0.036, BB, 0), (s * 0.043, BB, 0), 18))
        drop = Vector((s * 0.0585, R, REAR))
        emit(n, 'bike_paint', tube(smooth([(s * 0.022, BB, -0.012), (s * 0.042, BB + 0.004, -0.10), (s * 0.0585, R - 0.004, REAR + 0.03)], 12), 0.0098, 10, radii=list(np.linspace(0.0115, 0.0078, 12))))
        emit(n, 'bike_paint', tube(smooth([seat(0.632) + Vector((s * 0.014, 0, -0.008)), seat(0.60) + Vector((s * 0.040, -0.02, -0.05)), (s * 0.0585, R + 0.02, REAR + 0.012)], 14), 0.0075, 10))
        emit(n, 'bike_chrome', box((0.0055, 0.050, 0.040), drop + Vector((0, 0.004, 0.004)), 0.0025))
        emit(n, 'bike_chrome', cyl(0.0095, 0.0085, drop + Vector((-s * 0.004, 0, 0)), drop + Vector((s * 0.011, 0, 0)), 6))
        emit(n, 'bike_chrome', sphere(0.0062, drop + Vector((s * 0.012, 0, 0)), 8))
    emit(n, 'bike_paint', cyl(0.007, 0.007, (-0.036, BB + 0.02, -0.105), (0.036, BB + 0.02, -0.105), 8))
    emit(n, 'bike_paint', box((0.034, 0.012, 0.045), (0.032, 0.248, -0.085), 0.003))
    guard(n, (0, R, REAR), -8, 196, R + 0.022, (112, 158), 40)
    # badge on the head tube: a little brass sun
    b = on(0.795, 0, 0.0) + Vector((0, 0.384, 1)).normalized() * 0.0200
    face = Vector((0, 0.384, 1)).normalized()
    emit(n, 'bike_brass', cyl(0.0125, 0.0105, b, b + face * 0.004, 18))
    for k in range(10):
        a = math.tau * k / 10
        d = Vector((1, 0, 0)) * math.cos(a) + AX * math.sin(a)
        emit(n, 'bike_brass', cyl(0.0024, 0.0008, b + d * 0.012 + face * 0.001, b + d * 0.0195 - face * 0.002, 5))
    # tail lamp on the mudguard
    a = math.radians(166)
    p = Vector((0, R + math.sin(a) * (R + 0.044), REAR + math.cos(a) * (R + 0.044)))
    d = Vector((0, math.sin(a), math.cos(a)))
    emit(n, 'bike_chrome', cyl(0.0205, 0.0225, p - d * 0.004, p + d * 0.018, 20))
    emit(n, 'bike_tail', xf(sphere(0.0195, (0, 0, 0), 14, s=(1, 1, 0.55)), M=Vector((0, 0, 1)).rotation_difference(d).to_matrix(), t=p + d * 0.018))


def drive():
    """Chain, sprocket and the case that keeps the trouser leg clean (right side)."""
    n, x = 'bike_body', -0.056
    c0, c1, r0, r1 = Vector((x, BB, 0)), Vector((x, R, REAR)), 0.079, 0.036
    d = c1 - c0
    th = math.atan2(d.y, d.z)
    off = math.asin((r0 - r1) / d.length)
    # round the chain ring from tangent to tangent, then round the sprocket
    front = [c0 + Vector((0, math.sin(a), math.cos(a))) * r0 for a in np.linspace(th + math.pi / 2 + off, th + 1.5 * math.pi - off, 17)]
    back = [c1 + Vector((0, math.sin(a), math.cos(a))) * r1 for a in np.linspace(th - math.pi / 2 - off, th + math.pi / 2 + off, 11)]
    loop = front + back
    dense = []
    for i, p in enumerate(loop):
        q = loop[(i + 1) % len(loop)]
        k = max(1, int((q - p).length / 0.0125))
        dense += [p.lerp(q, j / k) for j in range(k)]
    emit(n, 'bike_steel', tube(dense, 0.0034, 5, closed=True))
    for i in range(0, len(dense)):
        emit(n, 'bike_steel', cyl(0.0021, 0.0021, dense[i] + Vector((-0.0045, 0, 0)), dense[i] + Vector((0.0045, 0, 0)), 4))
    emit(n, 'bike_steel', xf(gear(16, r1 + 0.002, 0.005, 0.003), t=c1))
    # the case covers the upper run and curls round the ring
    out = []
    ra, rb = 0.104, 0.054
    o2 = math.asin((ra - rb) / d.length)
    hood = [c0 + Vector((0, math.sin(a), math.cos(a))) * ra for a in np.linspace(th + 1.42 * math.pi, th + math.pi / 2 + o2, 26)]
    hood += [c1 + Vector((0, math.sin(a), math.cos(a))) * rb for a in np.linspace(th + math.pi / 2 + o2, th + math.pi * 0.06, 12)]
    inner = [c1 + (d.normalized() * 0.020) + Vector((0, -0.010, 0)), c1 + d.normalized() * -0.03 + Vector((0, 0.004, 0)), c0.lerp(c1, 0.72) + Vector((0, 0.022, 0)), c0.lerp(c1, 0.35) + Vector((0, 0.020, 0)), c0 + d.normalized() * 0.055 + Vector((0, 0.004, 0))]
    inner += [c0 + Vector((0, math.sin(a), math.cos(a))) * 0.050 for a in np.linspace(th + 0.32 * math.pi, th + 1.42 * math.pi, 14)]
    outline = [(p.z, p.y) for p in hood + inner]
    emit(n, 'bike_paint', plate(outline, x - 0.0115, x - 0.0080, 0.0012, 1))
    emit(n, 'bike_paint', tube([Vector((x - 0.004, p.y, p.z)) for p in hood], 0.0062, 7))
    emit(n, 'bike_lining', tube([Vector((x - 0.0122, p.y, p.z)) for p in [c0 + (q - c0) * 0.90 for q in hood[2:26]] + [c1 + (q - c1) * 0.80 for q in hood[26:36]]], 0.0014, 4))
    # a sunburst cut into it: five cream petals beside the ring
    for k in range(7):
        a = th + math.pi * (0.52 + 0.128 * k)
        dr = Vector((0, math.sin(a), math.cos(a)))
        emit(n, 'bike_lining', xf(sphere(1, (0, 0, 0), 8, s=(0.0012, 0.0036, 0.0125)), M=Vector((0, 0, 1)).rotation_difference(dr).to_matrix(), t=c0 + dr * 0.073 + Vector((-0.0118, 0, 0))))


def saddle():
    n = 'bike_body'
    y0, z0 = SPEC['saddle'][1], SPEC['saddle'][2]
    rows = [  # z, half width, top, drop of the side
        (-0.140, 0.055, -0.010, 0.020), (-0.132, 0.080, 0.002, 0.040), (-0.105, 0.104, 0.010, 0.052), (-0.065, 0.110, 0.007, 0.056), (-0.020, 0.094, 0.000, 0.056),
        (0.030, 0.062, -0.003, 0.052), (0.080, 0.040, 0.000, 0.047), (0.120, 0.031, 0.004, 0.042), (0.142, 0.025, 0.002, 0.032), (0.153, 0.013, -0.006, 0.016)]
    zs = [r[0] for r in rows]
    fine = np.linspace(zs[0], zs[-1], 27)
    prof = pchip(zs, [r[1:] for r in rows], fine)
    m = 17
    outer, under = [], []
    for z, (w, t, h) in zip(fine, prof):
        a, b = [], []
        for j in range(m):
            u = -1 + 2 * j / (m - 1)
            s = math.copysign(abs(u) ** 0.85, u)
            fall = max(0, abs(u) - 0.62) / 0.38
            wx = w * (min(1, abs(u) / 0.80) ** 0.95) * (1 - 0.06 * max(0, abs(u) - 0.8) / 0.2)
            y = y0 + t - 0.010 * (1 - min(1, abs(u) * 2.6)) * math.exp(-((z + 0.02) / 0.09) ** 2) - 0.012 * abs(u) ** 2 - h * fall ** 1.5
            a.append(Vector((math.copysign(wx, u), y, z0 + z)))
            b.append(Vector((math.copysign(max(0, wx - 0.004), u), y - 0.0045 * (1 - 0.5 * fall), z0 + z)))
        outer.append(a)
        under.append(b)
    emit(n, 'bike_leather', loft([a + b[::-1] for a, b in zip(outer, under)]))
    hem = [r[1] for r in outer[1:]] + [r[-2] for r in outer[1:]][::-1]           # a stitched line above the hem
    emit(n, 'bike_lining', tube([p + Vector((math.copysign(0.0006, p.x), 0.0002, 0)) for p in hem], 0.0011, 4))
    for z, xs in ((-0.128, (-0.05, -0.025, 0, 0.025, 0.05)), (0.138, (-0.011, 0, 0.011))):       # copper rivets
        i = int(np.argmin(abs(fine - z)))
        for x in xs:
            p = min(outer[i], key=lambda q: abs(q.x - x))
            emit(n, 'bike_brass', sphere(0.0062, p + Vector((0, 0.0005, 0)), 9, s=(1, 0.45, 1)))
    for s in (1, -1):                                                           # rails and coil springs
        a, b = Vector((s * 0.070, y0 - 0.026, z0 - 0.105)), Vector((s * 0.058, y0 - 0.092, z0 - 0.098))
        emit(n, 'bike_chrome', tube(helix(a, b, 0.0165, 4.5, 12), 0.0034, 6))
        emit(n, 'bike_black', cyl(0.019, 0.019, a + Vector((0, 0.004, 0)), a, 12))
        emit(n, 'bike_black', cyl(0.019, 0.019, b, b - Vector((0, 0.004, 0)), 12))
        emit(n, 'bike_chrome', tube(smooth([b - Vector((0, 0.002, 0)), (s * 0.040, y0 - 0.084, z0 - 0.03), (s * 0.018, y0 - 0.058, z0 + 0.05), (s * 0.010, y0 - 0.026, z0 + 0.135)], 14), 0.0042, 7))
    emit(n, 'bike_chrome', cyl(0.004, 0.004, (-0.075, y0 - 0.094, z0 - 0.098), (0.075, y0 - 0.094, z0 - 0.098), 8))
    emit(n, 'bike_black', box((0.085, 0.026, 0.036), (0, y0 - 0.068, z0 + 0.010), 0.006))
    # a roll of tools strapped behind
    c = Vector((0, y0 - 0.052, z0 - 0.153))
    emit(n, 'bike_dark', cyl(0.0245, 0.0245, c + Vector((-0.062, 0, 0)), c + Vector((0.062, 0, 0)), 16))
    for s in (1, -1):
        emit(n, 'bike_leather', torus(0.0252, 0.0026, 18, 5, 'X', at=c + Vector((s * 0.034, 0, 0))))
        emit(n, 'bike_brass', box((0.011, 0.012, 0.003), c + Vector((s * 0.034, 0.003, -0.0275)), 0.001, 1))
        emit(n, 'bike_dark', cyl(0.0245, 0.018, c + Vector((s * 0.062, 0, 0)), c + Vector((s * 0.067, 0, 0)), 16))


def weave(node, base, rim, y0, y1, rows, ribs, r):
    """Wicker wall: `base` and `rim` give the outline (angle 0..1 -> x, z); uprights, and rods in front of and behind them in turn."""
    n = ribs * 2
    at = lambda t, h, o: (lambda b, q: Vector((b[0] + (q[0] - b[0]) * h, y0 + (y1 - y0) * h, b[1] + (q[1] - b[1]) * h)) + Vector((b[2], 0, b[3])) * o)(base(t), rim(t))
    for k in range(ribs):
        t = k / ribs
        emit(node, 'bike_osier', tube([at(t, h, 0) for h in np.linspace(-0.02, 1.02, 5)], r * 0.95, 5))
    step = 1.0 / rows
    for j in range(rows):
        h = (j + 0.5) * step
        band = 'bike_osier' if j in (rows - 3, rows - 4) else 'bike_wicker'
        pts = []
        for i in range(n):
            wave = (1 if (i // 2 + j) % 2 else -1) if i % 2 == 0 else 0
            pts.append(at(i / n, h, wave * r * 1.25))
        emit(node, band, tube(pts, (y1 - y0) * step * 0.56, 4, closed=True))


def outline(cx, cz, hx, hz, e=3.4):
    """Rounded rectangle: t in 0..1 -> x, z and the outward direction."""
    def f(t):
        a = math.tau * t
        c, s = math.cos(a), math.sin(a)
        k = (abs(c) ** e + abs(s) ** e) ** (-1 / e)
        d = Vector((abs(c * k) ** (e - 1) * math.copysign(1, c) / hx, abs(s * k) ** (e - 1) * math.copysign(1, s) / hz)).normalized()
        return cx + c * k * hx, cz + s * k * hz, d[0], d[1]
    return f


def braid(node, mat, f, y, r, turns):
    """A plaited rim: three rods round one another."""
    N = turns * 5
    for k in range(3):
        pts = []
        for i in range(N):
            t, a = i / N, math.tau * (i * turns / N + k / 3)
            x, z, dx, dz = f(t)
            pts.append(Vector((x + dx * math.cos(a) * r * 0.8, y + math.sin(a) * r * 0.75, z + dz * math.cos(a) * r * 0.8)))
        emit(node, mat, tube(pts, r * 0.72, 5, closed=True))


def cloth(node, f, y, hem):
    """The checked cloth in the basket, folded over the rim, with a scalloped hem."""
    n, rows = 72, [(-0.034, -0.0105), (-0.018, -0.0112), (0.002, -0.0112), (0.0105, -0.0055), (0.0105, 0.0060), (0.002, 0.0145)] + [(-hem * k / 4, 0.0155 + 0.0012 * k) for k in range(1, 5)]
    at = lambda i, j: (lambda q, r: Vector((q[0] + q[2] * r[1], y + r[0] - (0.0085 * (1 + math.cos(math.tau * i / 6)) * max(0, j - 7) / 2), q[1] + q[3] * r[1])))(f((i % n) / n), rows[j])
    for tint, mat in enumerate(('bike_linen', 'bike_check')):
        bm = bmesh.new()
        for i in range(n):
            for j in range(len(rows) - 1):
                if (i + j) % 2 == tint:
                    q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
                    bm.faces.new([bm.verts.new(p) for p in q])
                    bm.faces.new([bm.verts.new(p) for p in q[::-1]])
        emit(node, mat, bm, recalc=False)


def basket():
    """In front, on a carrier that is fixed to the head tube, so that a passenger does not turn with the bars."""
    n = 'bike_body'
    cx, y0, cz = SPEC['basket']
    b, m = outline(cx, cz, 0.150, 0.115), outline(cx, cz + 0.004, 0.186, 0.146)
    weave(n, b, m, y0 - 0.008, y0 + 0.205, 15, 26, 0.0036)
    emit(n, 'bike_wicker', tube([Vector((m(i / 48)[0], y0 + 0.210, m(i / 48)[1])) for i in range(48)], 0.0085, 6, closed=True))
    braid(n, 'bike_osier', lambda t: (*[p + q * 0.003 for p, q in zip(b(t)[:2], b(t)[2:])], *b(t)[2:]), y0 - 0.008, 0.008, 28)
    floor = [(b(i / 40)[0], b(i / 40)[1]) for i in range(40)]
    emit(n, 'bike_osier', plate(floor, y0 - 0.010, y0 - 0.002, plane='xz'))
    pad = [(cx + (p[0] - cx) * 0.93, cz + (p[1] - cz) * 0.93) for p in floor]
    emit(n, 'bike_linen', plate(pad, y0 - 0.002, y0 + 0.012, 0.005, 2, plane='xz'))
    cloth(n, m, y0 + 0.214, 0.050)
    for s in (1, -1):                                                           # leather straps to the bars' side of the carrier
        x, z, dx, dz = m(0.75 + s * 0.075)
        z -= 0.004
        emit(n, 'bike_leather', box((0.017, 0.090, 0.0035), (x, y0 + 0.182, z - 0.021), 0.0012, 1))
        emit(n, 'bike_brass', box((0.022, 0.015, 0.003), (x, y0 + 0.168, z - 0.0238), 0.001, 1))
    # the carrier: a hoop of tube under the floor, three rods, arms to the head tube
    hoop = outline(cx, cz - 0.003, 0.118, 0.118, 4.5)
    emit(n, 'bike_chrome', tube([Vector((hoop(i / 48)[0], y0 - 0.0225, hoop(i / 48)[1])) for i in range(48)], 0.0052, 8, closed=True))
    for x in (-0.06, 0.0, 0.06):
        emit(n, 'bike_chrome', cyl(0.0036, 0.0036, (x, y0 - 0.0225, cz - 0.119), (x, y0 - 0.0225, cz + 0.113), 7))
    hd = lambda y: Vector((0, y, AXIS_Z(y)))
    for s in (1, -1):
        emit(n, 'bike_chrome', tube(smooth([hd(0.742) + Vector((s * 0.022, 0, 0.002)), (s * 0.034, 0.728, cz - 0.15), (s * 0.06, y0 - 0.0225, cz - 0.110), (s * 0.06, y0 - 0.0225, cz - 0.05)], 14), 0.0055, 8))
        emit(n, 'bike_chrome', tube(smooth([hd(0.852) + Vector((s * 0.022, 0, 0.002)), (s * 0.05, 0.846, cz - 0.195), (s * 0.08, 0.80, cz - 0.150), (s * 0.095, y0 - 0.0225, cz - 0.113)], 16), 0.0042, 7))
    for y in (0.742, 0.852):
        emit(n, 'bike_chrome', pipe(0.0255, hd(y) - AX * 0.008, hd(y) + AX * 0.008, 18, 3))
    # the head lamp under the front lip
    L = Vector(SPEC['lamp']) + Vector((0, -0.014, -0.045))
    emit(n, 'bike_chrome', lathe([(0.0, -0.040), (0.012, -0.038), (0.026, -0.024), (0.035, 0.000), (0.0385, 0.026), (0.0415, 0.030), (0.0415, 0.036), (0.037, 0.038)], 28, 'Z', at=L))
    emit(n, 'bike_paint', lathe([(0.0255, -0.0255), (0.0365, 0.000), (0.0392, 0.020)], 28, 'Z', at=L + Vector((0, 0, 0.0))))
    emit(n, 'bike_lamp', lathe([(0.0372, 0.0365), (0.026, 0.0425), (0.013, 0.0455), (0.0, 0.0465)], 24, 'Z', at=L))
    emit(n, 'bike_chrome', cyl(0.0045, 0.0045, L + Vector((0, 0.03, 0)), L + Vector((0, -0.004 + 0.045, -0.012)), 8))
    emit(n, 'bike_chrome', box((0.02, 0.010, 0.030), (0, y0 - 0.026, cz + 0.108), 0.003))


def crate():
    """Behind: a low crate of oak on the carrier, brass corners, with a cushion for the dog."""
    n = 'bike_body'
    cx, y0, cz = SPEC['crate']
    W, L, H = 0.172, 0.225, 0.150
    y = y0 - 0.022
    # carrier: rails, cross rods, legs
    for s in (1, -1):
        emit(n, 'bike_chrome', tube(fillet([(s * 0.018, 0.655, -0.158), (s * 0.075, y - 0.010, -0.33), (s * 0.075, y - 0.010, cz - L - 0.012), (0, y - 0.010, cz - L - 0.012)], 0.045, 5), 0.0056, 8))
        emit(n, 'bike_chrome', tube(smooth([(s * 0.066, R + 0.006, REAR - 0.012), (s * 0.084, 0.52, REAR - 0.09), (s * 0.075, y - 0.012, REAR - 0.16)], 10), 0.0046, 7))
        emit(n, 'bike_chrome', tube(smooth([(s * 0.066, R + 0.012, REAR - 0.004), (s * 0.084, 0.52, REAR - 0.01), (s * 0.075, y - 0.012, REAR + 0.03)], 10), 0.0040, 7))
    for z in (-0.40, -0.56, -0.72, -0.86):
        emit(n, 'bike_chrome', cyl(0.0038, 0.0038, (-0.075, y - 0.010, z), (0.075, y - 0.010, z), 7))
    # floor boards along the bike, three slats each side, posts inside
    for k in range(5):
        w = (2 * W - 0.012) / 5
        emit(n, 'bike_oak', box((w - 0.004, 0.011, 2 * L - 0.022), (-W + 0.006 + w * (k + 0.5), y + 0.004, cz), 0.0018, 1))
    for j in range(3):
        yy = y + 0.026 + j * 0.052
        h = 0.044
        for s in (1, -1):
            emit(n, 'bike_oak', box((0.0105, h, 2 * L), (s * W, yy, cz), 0.0022, 1))
            if j == 2 and s == 1:                                               # the front board dips for the rider's back
                emit(n, 'bike_oak', box((2 * W - 0.012, h, 0.0105), (0, yy - 0.0, cz + L - 0.0055), 0.0022, 1))
                continue
            emit(n, 'bike_oak', box((2 * W - 0.012, h, 0.0105), (0, yy, cz + s * (L - 0.0055)), 0.0022, 1))
    top = y + 0.026 + 2 * 0.052 + 0.022
    for sx in (1, -1):
        for sz in (1, -1):
            emit(n, 'bike_oak', box((0.018, H - 0.004, 0.018), (sx * (W - 0.0145), y + 0.078, cz + sz * (L - 0.0205)), 0.002, 1))
            for yy in (y + 0.028, top - 0.022):                                 # brass angles with their nails
                emit(n, 'bike_brass', box((0.0022, 0.030, 0.036), (sx * (W + 0.0062), yy, cz + sz * (L - 0.0165)), 0.0008, 1))
                emit(n, 'bike_brass', box((0.036, 0.030, 0.0022), (sx * (W - 0.0120), yy, cz + sz * (L + 0.0008)), 0.0008, 1))
                for q in (-0.009, 0.009):
                    emit(n, 'bike_dark', sphere(0.0026, (sx * (W + 0.0073), yy, cz + sz * (L - 0.0165) + q), 6))
                    emit(n, 'bike_dark', sphere(0.0026, (sx * (W - 0.0120) + q, yy, cz + sz * (L + 0.0019)), 6))
    # cushion: a checked quilt with piping, buttoned down
    c = Vector((0, y + 0.036, cz))
    hx, hz = W - 0.013, L - 0.018
    m, n2 = 18, 24
    buttons = [(u, v) for u in (-1 / 3, 1 / 3) for v in (-0.5, 0, 0.5)]
    high = lambda u, v: c.y + 0.032 * (1 - abs(u) ** 5) * (1 - abs(v) ** 6) - 0.013 * sum(math.exp(-(((u - p) * hx) ** 2 + ((v - q) * hz) ** 2) / 0.0009) for p, q in buttons)
    rows = [[Vector((hx * u, high(u, v), c.z + hz * v)) for u in np.linspace(-1, 1, m + 1)] for v in np.linspace(-1, 1, n2 + 1)]
    quilt, names = loft_mats(rows, lambda i, j: ('bike_linen', 'bike_check')[(i // 2 + j // 2) % 2], closed=False)
    emit(n, names, quilt, center=(0, c.y - 1, c.z))
    f = outline(0, cz, hx, hz, 9)
    emit(n, 'bike_linen', tube([Vector((f(i / 44)[0], c.y + 0.001, f(i / 44)[1])) for i in range(44)], 0.0065, 6, closed=True))
    for u, v in buttons:
        emit(n, 'bike_leather', sphere(0.0070, (hx * u, high(u, v) + 0.001, c.z + hz * v), 9, s=(1, 0.5, 1)))


# ------------------------------------------------------------------ steering
def steer():
    n = 'bike_steer'
    PIVOT[n] = STEER
    SHARP[n] = 42
    on = lambda y, x=0.0: Vector((x, y, AXIS_Z(y)))
    axle = Vector((0, R, FRONT))
    emit(n, 'bike_paint', cyl(0.0225, 0.0190, on(0.690), on(0.708), 18))
    crown = [on(0.688, s * 0.047) if s else on(0.700) for s in (1, 0, -1)]
    emit(n, 'bike_chrome', tube(smooth([crown[0], on(0.6985, 0.034), crown[1], on(0.6985, -0.034), crown[2]], 13), 0.0132, 10))
    for s in (1, -1):
        blade = smooth([on(0.690, s * 0.047), on(0.58, s * 0.0495), on(0.47, s * 0.0515) + Vector((0, 0, 0.004)), (s * 0.053, 0.385, 0.580), (s * 0.054, R + 0.006, FRONT - 0.004)], 22)
        emit(n, 'bike_paint', tube(blade, 0.012, 11, radii=list(np.linspace(0.0128, 0.0072, 22))))
        emit(n, 'bike_lining', tube(blade[5:7], 0.0128, 11, radii=[0.0126, 0.0124]))
        emit(n, 'bike_lining', tube(blade[8:9] + blade[9:10], 0.0122, 11, radii=[0.0119, 0.0117]))
        emit(n, 'bike_chrome', box((0.0055, 0.036, 0.024), axle + Vector((s * 0.0545, 0.004, -0.002)), 0.0025))
        emit(n, 'bike_chrome', cyl(0.0095, 0.0085, axle + Vector((s * 0.050, 0, 0)), axle + Vector((s * 0.066, 0, 0)), 6))
        emit(n, 'bike_chrome', sphere(0.0062, axle + Vector((s * 0.067, 0, 0)), 8))
    guard(n, tuple(axle), -14, 148, R + 0.022, (24, 0), 30)
    # stem and bars
    emit(n, 'bike_chrome', cyl(0.0205, 0.0180, on(0.886), on(0.898), 18))
    emit(n, 'bike_chrome', pipe(0.0118, on(0.89), on(0.985), 14, 5))
    clamp = Vector((0, 0.985, AXIS_Z(0.985) + 0.050))
    emit(n, 'bike_chrome', tube(smooth([on(0.930), on(0.972) + Vector((0, 0, 0.006)), clamp + Vector((0, 0, -0.004))], 10), 0.0125, 12, radii=list(np.linspace(0.0128, 0.0110, 10))))
    emit(n, 'bike_chrome', cyl(0.0185, 0.0185, clamp + Vector((-0.021, 0, 0)), clamp + Vector((0.021, 0, 0)), 18))
    emit(n, 'bike_chrome', sphere(0.0125, on(0.987), 12, s=(1, 0.6, 1)))
    half = [clamp, clamp + Vector((0.055, 0.004, 0.004)), clamp + Vector((0.120, 0.032, 0.013)), Vector((0.205, 1.040, 0.335)), Vector((0.262, 1.043, 0.285)), Vector((0.288, 1.034, 0.225)), Vector((GRIP[0], GRIP[1], GRIP[2])), Vector((0.293, 1.021, 0.108))]
    right = smooth(half, 34)
    bar = [Vector((-p.x, p.y, p.z)) for p in right[:0:-1]] + right
    emit(n, 'bike_chrome', tube(bar, 0.0108, 12))
    for s in (1, -1):
        g = [Vector((s * p.x, p.y, p.z)) for p in right[-12:]]                  # leather grips, wound, with brass rings
        emit(n, 'bike_leather', tube(g, 0.0158, 14))
        for k in range(1, 9):
            q = g[0].lerp(g[-1], k / 9)
            i = min(range(len(g)), key=lambda j: (g[j] - q).length)
            t = (g[min(i + 1, 11)] - g[max(i - 1, 0)]).normalized()
            emit(n, 'bike_dark', ring_at(g[i], t, 0.0156, 0.0014, 14, 4))
        emit(n, 'bike_brass', cyl(0.0172, 0.0172, g[0], g[0] + (g[0] - g[1]).normalized() * 0.006, 16))
        emit(n, 'bike_brass', sphere(0.0165, g[-1], 14, s=(1, 1, 0.5)))
        a = Vector((s * 0.262, 1.026, 0.288))                                   # brake lever and its cable
        emit(n, 'bike_chrome', box((0.022, 0.022, 0.024), a, 0.005))
        emit(n, 'bike_chrome', tube(smooth([a + Vector((0, -0.006, 0)), (s * 0.283, 1.000, 0.255), (s * 0.306, 0.986, 0.190), (s * 0.310, 0.988, 0.120)], 14), 0.0042, 8, radii=list(np.linspace(0.0052, 0.0036, 14))))
        emit(n, 'bike_chrome', sphere(0.0062, (s * 0.310, 0.988, 0.118), 8))
        emit(n, 'bike_lining' if s > 0 else 'bike_lining', tube(smooth([a + Vector((-s * 0.008, -0.004, 0.010)), (s * 0.205, 0.990, 0.395), (s * 0.075, 0.930, 0.395), (s * 0.018, 0.860, AXIS_Z(0.86) + 0.036), (s * 0.020, 0.72, AXIS_Z(0.72) + 0.030)], 22), 0.0026, 5))
    # the bell: a brass dome with its thumb lever, beside the left grip
    b = Vector(SPEC['bell'])
    emit(n, 'bike_chrome', cyl(0.0145, 0.0145, b + Vector((-0.009, -0.034, 0.012)), b + Vector((0.009, -0.034, 0.006)), 14))
    emit(n, 'bike_chrome', cyl(0.005, 0.005, b + Vector((0, -0.030, 0.006)), b, 8))
    emit(n, 'bike_brass', lathe([(0.0, 0.0165), (0.0075, 0.0160), (0.0165, 0.0125), (0.0222, 0.0065), (0.0245, -0.0010), (0.0262, -0.0040), (0.0245, -0.0040), (0.0215, 0.0045), (0.0, 0.0125)], 26, 'Y', at=b))
    emit(n, 'bike_chrome', sphere(0.0042, b + Vector((0, 0.0175, 0)), 8, s=(1, 0.7, 1)))
    emit(n, 'bike_chrome', cyl(0.0225, 0.0225, b + Vector((0, -0.010, 0)), b + Vector((0, -0.006, 0)), 20))
    emit(n, 'bike_chrome', tube(smooth([b + Vector((0.012, -0.009, -0.010)), b + Vector((0.026, -0.010, -0.022)), b + Vector((0.032, -0.006, -0.036))], 6), 0.0030, 6))
    emit(n, 'bike_chrome', sphere(0.0058, b + Vector((0.033, -0.005, -0.038)), 8, s=(1, 0.6, 1)))


def build_bike():
    palette()
    wheel()
    crank()
    pedal()
    stand()
    frame()
    drive()
    saddle()
    basket()
    crate()
    steer()
    return SPEC
