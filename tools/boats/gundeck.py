"""What the crew of the 远航号 lives and works with on the gun deck (asset `ship_mess`): the gear of the guns, the galley
stove, shelves, the flag locker, clothes on their pegs, the laid mess table; and the dice the player throws there.

The guns stand at the ports, so everything on the sides goes into the bays between them, clear of their recoil.
"""
import math

import bkit
import numpy as np
from bkit import UP, ball, beam, box, grid, hexc, lathe, line, mix, norm, ring, rot_x, rot_y, rot_z, shade, sweep, tube, v3

PEWTER, COPPER, LEATHER, GLASS = hexc('#a9adae'), hexc('#b9683c'), hexc('#6b4128'), hexc('#2f5a43')
CRUST, CHEESE, EMBER = hexc('#b9793d'), hexc('#e2b04a'), hexc('#ff9a45')
FLAGS = [hexc(c) for c in ('#b8352c', '#1f4e8c', '#e6b32f', '#efe8d8', '#2b2d31', '#2f7a55')]
CLOTHS = [hexc(c) for c in ('#c99a2e', '#27446b', '#8e2f2a', '#5d6b52')]
STOVE = (-2.95, 5.8)            # x, z of the middle of the galley stove
DICE_Z = 3.4                    # where along the mess table the dice are thrown (src/game/sail/Dice.ts)


def turned(P, kind, a, b, prof, col, sides=8):
    """A bar from a to b; prof: (metres from a, radius)."""
    a, b = np.array(a, float), np.array(b, float)
    d = norm(b - a)
    tube(P, kind, [a + d * t for t, _ in prof], [r for _, r in prof], sides, col)


def bend(pts, n=5):
    """A smooth line through the points."""
    p = [np.array(q, float) for q in pts]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


# ------------------------------------------------------------------ small things
def plate(P, at, r=0.115, R=None, col=PEWTER):
    lathe(P, 'gun' if col is PEWTER else 'china', [(0.0, 0.0), (r * 0.62, 0.0), (r * 0.7, 0.006), (r, 0.017), (r, 0.021), (r * 0.68, 0.011), (r * 0.6, 0.006), (0.0, 0.006)], 20, col, at=at, R=R, crease=50)


def tankard(P, at, yaw=0.0, col=PEWTER, kind='gun'):
    at = np.array(at, float)
    lathe(P, kind, [(0.0, 0.0), (0.045, 0.0), (0.047, 0.01), (0.041, 0.02), (0.037, 0.105), (0.04, 0.112), (0.035, 0.112), (0.033, 0.03), (0.0, 0.03)], 14, col, at=at)
    d = v3(math.cos(yaw), 0, math.sin(yaw))
    tube(P, kind, bend([at + d * 0.036 + UP * 0.095, at + d * 0.075 + UP * 0.09, at + d * 0.078 + UP * 0.045, at + d * 0.038 + UP * 0.025], 4), 0.006, 6, col)


def bottle(P, at, col=GLASS, s=1.0):
    lathe(P, 'china', [(0.0, 0.0), (0.042 * s, 0.0), (0.044 * s, 0.01), (0.044 * s, 0.13 * s), (0.034 * s, 0.165 * s), (0.014 * s, 0.195 * s), (0.013 * s, 0.25 * s), (0.017 * s, 0.252 * s), (0.016 * s, 0.264 * s), (0.0, 0.264 * s)], 12, col, at=at)
    lathe(P, 'wood', [(0.011 * s, 0.26 * s), (0.012 * s, 0.283 * s), (0.0, 0.284 * s)], 8, CRUST, at=at)


def crock(P, at, r, h, col, lid=None):
    lathe(P, 'china', [(0.0, 0.0), (r * 0.8, 0.0), (r * 0.98, h * 0.2), (r, h * 0.62), (r * 0.8, h * 0.88), (r * 0.84, h), (r * 0.7, h), (r * 0.66, h * 0.92), (0.0, h * 0.9)], 14, col, at=at)
    if lid:
        lathe(P, 'cloth', [(r * 0.92, h * 0.93), (r * 0.9, h * 1.02), (0.0, h * 1.07)], 14, lid, at=at)
        ring(P, 'rope', np.array(at) + UP * h * 0.95, r * 0.91, 0.005, hexc('#b99a68'), 14, 4)


def bucket(P, at, ship):
    """A leather fire bucket on its peg, `at` the peg."""
    at = np.array(at, float)
    lathe(P, 'paint', [(0.0, -0.4), (0.082, -0.4), (0.09, -0.38), (0.118, -0.15), (0.121, -0.14), (0.112, -0.14), (0.085, -0.37), (0.0, -0.37)], 16, ship.NAVY, at=at)
    for y, r in ((-0.335, 0.0965), (-0.175, 0.1165)):
        ring(P, 'gilt', at + UP * y, r, 0.006, ship.GOLD, 18, 5)
    tube(P, 'wood', bend([at + v3(0, -0.15, 0.114), at + v3(0, -0.06, 0.085), at + v3(0, 0.0, 0), at + v3(0, -0.06, -0.085), at + v3(0, -0.15, -0.114)], 4), 0.008, 6, LEATHER)


def loaf(P, at, yaw=0.0, r=0.075):
    R = rot_y(yaw)
    pts = []
    for i in range(13):
        t = -1 + i / 6
        w = r * max(0.0, 1 - t ** 4) ** 0.5
        pts.append([np.array(at) + R @ v3(t * r * 2, 0.85 * w * max(0.0, math.sin(a)) + 0.002, w * math.cos(a)) for a in (math.pi * j / 10 for j in range(11))])
    grid(P, 'felt', pts, lambda i, j: mix(CRUST, hexc('#e8c58d'), 0.75 if i in (3, 6, 9) and 2 < j < 8 else 0.12 * (j % 3)))


# ------------------------------------------------------------------ the guns' gear
def gun_gear(P, ship):
    F = ship.LOWER
    for side in (1, -1):
        for z in ship.PORTS:
            wall = float(ship.skin(ship.s_of(z), 1.4, side, 0.2)[0])
            gx = side * (max(ship.half_z(z, 3.3), ship.half_z(z, 1.0)) - 1.15)
            q = lambda dx, y, dz: v3(gx + side * dx, y, z + dz)
            # the breeching: from ring bolts in the side round behind the carriage, slack on the deck
            for dz in (-0.56, 0.56):
                b = v3(wall, F + 0.52, z + dz)
                turned(P, 'iron', b, b - v3(side, 0, 0), [(0, 0.03), (0.012, 0.03), (0.014, 0.014), (0.05, 0.014)], ship.IRON, 8)
                ring(P, 'iron', b - v3(side * 0.05, 0.035, 0), 0.036, 0.008, ship.IRON, 12, 5, M=rot_x(math.pi / 2) @ rot_z(0.2))
            half = [v3(wall - side * 0.06, F + 0.45, z + 0.56), v3(wall - side * 0.12, F + 0.2, z + 0.55), v3(wall - side * 0.24, F + 0.028, z + 0.53), q(0.1, F + 0.026, 0.49), q(-0.55, F + 0.026, 0.46), q(-0.98, F + 0.026, 0.33), q(-1.1, F + 0.026, 0)]
            path = half + [p * v3(1, 1, -1) + v3(0, 0, 2 * z) for p in reversed(half[:-1])]
            tube(P, 'rope', bend(path, 4), 0.024, 6, ship.ROPE)
            # the tackle that runs the gun out, hung up beside the port with its fall coiled below
            b = v3(wall - side * 0.05, F + 0.86, z + 0.63)
            for k in (0, 1):
                c = b - UP * 0.34 * k
                box(P, 'wood', c, (0.022, 0.055, 0.036), ship.TEAK, ch=0.014)
                turned(P, 'iron', c - v3(0.03, 0, 0), c + v3(0.03, 0, 0), [(0, 0.011), (0.06, 0.011)], ship.IRON, 6)
            for dz in (-0.018, 0.0, 0.018):
                line(P, b + v3(0, -0.04, dz), b + v3(0, -0.3, dz), 0.006, ship.ROPE, sides=4)
            ship.coil(P, v3(wall - side * 0.27, F, z + 0.72), 0.13, 2)
    # rammers and sponges under the beams
    for side in (1, -1):
        for z0 in (-3.8, 2.6):
            y = ship.MAIN - 0.36
            for k in range(3):
                x = side * (2.72 + 0.17 * k)
                a, b = v3(x, y, z0 - 0.2), v3(x, y, z0 + 3.4)
                turned(P, 'wood', a, b, [(0, 0.017), (3.6, 0.017)], ship.PALE)
                if k == 0:
                    turned(P, 'cloth', a, b, [(0.0, 0.03), (0.02, 0.058), (0.3, 0.062), (0.33, 0.02)], hexc('#d8cdb2'), 10)
                elif k == 1:
                    turned(P, 'wood', a, b, [(-0.02, 0.055), (0.14, 0.058), (0.16, 0.03), (0.2, 0.018)], ship.OAK, 12)
                else:
                    tube(P, 'iron', [a + v3(0.035 * math.cos(t), 0.035 * math.sin(t), 0.12 - 0.018 * t) for t in np.arange(0, 12.6, 0.5)], 0.006, 5, ship.IRON)
                    turned(P, 'brass', a, b, [(0.12, 0.021), (0.22, 0.021)], ship.BRASS, 8)
            for z in (z0, z0 + 3.2):
                box(P, 'wood', v3(side * 2.89, y - 0.035, z), (0.26, 0.018, 0.03), ship.TEAK)
                for x in (2.635, 2.805, 2.975, 3.14):
                    box(P, 'wood', v3(side * x, y + 0.02, z), (0.012, 0.06, 0.028), ship.TEAK)
    # boarding pikes round the mainmast
    z = ship.MASTS['main'][0]
    for y, r in ((F + 0.02, 0.43), (F + 1.5, 0.42)):
        lathe(P, 'wood', [(0.33, 0.0), (r + 0.05, 0.0), (r + 0.055, 0.01), (r + 0.055, 0.04), (r + 0.045, 0.05), (0.33, 0.05)], 24, ship.TEAK, at=v3(0, y, z))
    ring(P, 'brass', v3(0, F + 1.545, z), 0.474, 0.009, ship.BRASS, 28, 5)
    for k in range(10):
        a = math.tau * (k + 0.5) / 10
        p = v3(0.42 * math.cos(a), F + 0.05, z + 0.42 * math.sin(a))
        turned(P, 'wood', p, p + UP, [(0, 0.015), (1.7, 0.015)], ship.OAK, 7)
        turned(P, 'gun', p, p + UP, [(1.66, 0.018), (1.76, 0.018), (1.78, 0.01), (1.82, 0.022), (1.98, 0.001)], PEWTER, 6)


# ------------------------------------------------------------------ the sides
def shelf(P, ship, side, z, y, half=0.8, deep=0.2, lip=True):
    """A shelf in a bay, on the frame's knee side; returns the place on it by (inwards, along)."""
    wall = min(abs(float(ship.skin(ship.s_of(z + d), y, side, 0.2)[0])) for d in (-half, 0, half))
    x = side * (wall - deep / 2 - 0.02)
    box(P, 'wood', v3(x, y - 0.014, z), (deep / 2 + 0.02, 0.014, half), ship.OAK)
    for dz in (-half + 0.12, half - 0.12):
        beam(P, 'wood', v3(side * wall, y - 0.2, z + dz), v3(x - side * deep * 0.3, y - 0.03, z + dz), 0.014, 0.018, ship.TEAK, up=v3(0, 0, 1))
    if lip:                                                     # the rail that keeps things in place at sea
        rail = x - side * deep / 2
        beam(P, 'wood', v3(rail, y + 0.065, z - half), v3(rail, y + 0.065, z + half), 0.008, 0.01, ship.TEAK)
        for dz in np.linspace(-half + 0.02, half - 0.02, 5):
            box(P, 'wood', v3(rail, y + 0.03, z + dz), (0.008, 0.035, 0.01), ship.TEAK)
    return lambda inn, dz, up=0.0: v3(x - side * inn, y + up, z + dz)


def sides(P, ship):
    F, rng = ship.LOWER, bkit.RNG
    s0, s1 = ship.s_of(-7.35), ship.s_of(10.15)
    for side in (1, -1):
        for y, h, col in ((1.52, 0.05, ship.OAK), (2.56, 0.045, ship.OAK)):
            pts = [ship.skin(s0 + (s1 - s0) * i / 34, y, side, 0.2) for i in range(35)]
            sweep(P, 'wood', pts, [(-0.03, -h), (-0.03, h), (0.03, h), (0.03, -h)], col)
    # fire buckets abreast of the stairs
    for side in (1, -1):
        x = float(ship.skin(ship.s_of(-3.8), 2.42, side, 0.4)[0])
        box(P, 'wood', v3(x + side * 0.05, 2.4, -3.8), (0.022, 0.05, 0.78), ship.TEAK)
        for dz in (-0.6, -0.2, 0.2, 0.6):
            turned(P, 'brass', v3(x + side * 0.03, 2.4, -3.8 + dz), v3(x - side, 2.44, -3.8 + dz), [(0, 0.016), (0.012, 0.01), (0.12, 0.009), (0.128, 0.014), (0.14, 0.0)], ship.BRASS, 8)
            bucket(P, v3(x - side * 0.1, 2.395, -3.8 + dz), ship)
    # port: the cutlasses
    x = float(ship.skin(ship.s_of(-0.6), 2.0, 1, 0.38)[0])
    for y in (2.36, 1.86):
        box(P, 'wood', v3(x, y, -0.6), (0.03, 0.035, 0.74), ship.TEAK)
    for k in range(7):
        z, y = -1.2 + 0.2 * k, 2.4
        b = [v3(x - 0.05, y - t * 0.66, z + 0.055 * math.sin(t * 1.9)) for t in np.linspace(0, 1, 9)]
        sweep(P, 'gun', b, [(-0.004, -0.019), (0.0, 0.019), (0.004, -0.019)], hexc('#c3c8ca'), up=v3(1, 0, 0.001))
        lathe(P, 'brass', [(0.0, 0.0), (0.055, 0.006), (0.05, 0.02), (0.016, 0.034), (0.0, 0.034)], 12, ship.BRASS, at=v3(x - 0.05, y, z))
        turned(P, 'wood', v3(x - 0.05, y + 0.03, z), v3(x - 0.05, y + 1, z), [(0, 0.013), (0.05, 0.016), (0.1, 0.013)], ship.DARKW, 8)
        ball(P, 'brass', v3(x - 0.05, y + 0.14, z), 0.019, ship.BRASS, 8, 6)
        tube(P, 'brass', bend([v3(x - 0.05, y + 0.012, z + 0.05), v3(x - 0.05, y + 0.07, z + 0.056), v3(x - 0.05, y + 0.135, z + 0.012)], 4), 0.005, 5, ship.BRASS)
    # starboard: the gunner's shelf, powder horns under it
    at = shelf(P, ship, -1, -0.6, 2.12)
    for k in range(4):
        q = at(0, -0.66 + 0.17 * k)
        lathe(P, 'brass', [(0.0, 0.0), (0.06, 0.0), (0.062, 0.01), (0.062, 0.16), (0.05, 0.185), (0.02, 0.2), (0.022, 0.235), (0.0, 0.237)], 14, COPPER if k % 2 else ship.BRASS, at=q)
        lathe(P, 'paper', [(0.0625, 0.05), (0.0628, 0.12)], 14, ship.CANVAS, at=q)
    box(P, 'wood', at(0, 0.2, 0.07), (0.075, 0.07, 0.14), ship.RED)
    box(P, 'brass', at(0.076, 0.2, 0.09), (0.004, 0.02, 0.016), ship.BRASS)
    for k in range(3):
        for j in range(3 - k):
            ball(P, 'iron', at(0, 0.45 + 0.085 * (j + k / 2), 0.042 + 0.07 * k), 0.042, ship.IRON, 9, 6)
    for k in range(3):
        c = at(0.02, -0.5 + 0.48 * k, -0.06)
        tube(P, 'china', bend([c + v3(0, -0.02, -0.11), c + v3(0, -0.12, -0.05), c + v3(0, -0.12, 0.05), c + v3(0, -0.04, 0.12)], 4), [0.034 - 0.0021 * i for i in range(13)], 8, [mix(hexc('#d9c6a0'), ship.TAR, (i / 12) ** 2) for i in range(13)])
        line(P, c + v3(0, -0.02, -0.11), c + v3(0, 0.03, 0), 0.004, LEATHER); line(P, c + v3(0, -0.04, 0.12), c + v3(0, 0.03, 0), 0.004, LEATHER)
    # port, abreast of the table: plates on edge, mugs on their hooks
    at = shelf(P, ship, 1, 2.6, 2.14)
    for k in range(9):
        plate(P, at(-0.01, -0.7 + 0.115 * k, 0.118), 0.115, R=rot_z(-math.pi / 2 + 0.2) if k % 3 else rot_z(-math.pi / 2 + 0.28), col=PEWTER if k % 4 else ship.IVORY)
    for k in range(3):
        for j in range(4 - k):
            lathe(P, 'wood', [(0.0, 0.0), (0.04, 0.0), (0.078, 0.045), (0.072, 0.047), (0.03, 0.012), (0.0, 0.012)], 14, shade(ship.OAK, 0.85 + 0.1 * (j % 3)), at=at(0, 0.5 + 0.0 * j, 0.022 * (k * 2 + j)))
    for k in range(7):
        c = at(0.03, -0.6 + 0.2 * k, -0.03)
        turned(P, 'brass', c, c - UP, [(0, 0.006), (0.03, 0.004)], ship.BRASS, 5)
        tankard(P, c + v3(0, -0.145, 0.055), -math.pi / 2, *((PEWTER, 'gun') if k % 3 else (ship.OAK, 'wood')))
    # starboard, abreast of the table: the steward's shelf
    at = shelf(P, ship, -1, 2.6, 2.12)
    x = -0.68
    for k, w in enumerate((0.075, 0.09, 0.07, 0.1, 0.075)):
        crock(P, at(0, x + w), w, 0.17 + 0.05 * (k % 2), (hexc('#8a6a4a'), ship.IVORY, hexc('#4f6f86'), hexc('#a4774a'), ship.IVORY)[k], CLOTHS[k % 4] if k % 2 == 0 else None)
        x += w * 2 + 0.03
    for k in range(4):
        bottle(P, at(0.03 * (k % 2), 0.28 + 0.12 * k), (GLASS, hexc('#5b3a1f'), GLASS, hexc('#31506b'))[k], 1.0 - 0.1 * (k % 2))
    # port, by the chest: the sailors' bags on their pegs
    x = float(ship.skin(ship.s_of(5.8), 2.42, 1, 0.4)[0])
    box(P, 'wood', v3(x + 0.05, 2.38, 5.8), (0.022, 0.05, 0.62), ship.TEAK)
    for k in range(4):
        z = 5.35 + 0.3 * k
        turned(P, 'brass', v3(x + 0.03, 2.38, z), v3(x - 1, 2.42, z), [(0, 0.016), (0.012, 0.01), (0.1, 0.009), (0.12, 0.0)], ship.BRASS, 8)
        h = 0.36 + 0.08 * rng.random()
        c = v3(x - 0.07, 2.36, z)
        lathe(P, 'cloth', [(0.0, -h - 0.06), (0.07, -h - 0.055), (0.105, -h + 0.02), (0.1, -0.2), (0.05, -0.11), (0.022, -0.085), (0.05, -0.03), (0.0, -0.04)], 12, CLOTHS[k], at=c, crease=70)
        ring(P, 'rope', c - UP * 0.085, 0.027, 0.007, ship.ROPE, 10, 4)
        line(P, c - UP * 0.085, c + v3(0.02, 0.025, 0), 0.006, ship.ROPE, sides=4)


# ------------------------------------------------------------------ the galley stove
def stove(P, ship):
    F, (x, z) = ship.LOWER, STOVE
    c = v3(x, F, z)
    # it stands on tiles in a wooden tray, its doors towards the middle of the ship
    box(P, 'wood', c + UP * 0.03, (0.5, 0.03, 0.5), ship.TEAK)
    for i in range(6):
        for j in range(6):
            box(P, 'china', c + v3(-0.39 + 0.156 * i, 0.062, -0.39 + 0.156 * j), (0.074, 0.008, 0.074), mix(hexc('#9c5a3e'), hexc('#7d4532'), ((i * 7 + j * 5) % 6) / 5), ch=0.004)
    for sx in (-1, 1):
        for sz in (-1, 1):
            turned(P, 'iron', c + v3(sx * 0.24, 0.07, sz * 0.29), c + v3(sx * 0.24, 1, sz * 0.29), [(0, 0.035), (0.02, 0.03), (0.06, 0.018), (0.13, 0.03)], ship.IRON, 8)
    box(P, 'iron', c + UP * 0.42, (0.3, 0.23, 0.36), hexc('#35373b'), ch=0.02)
    box(P, 'iron', c + UP * 0.665, (0.34, 0.018, 0.4), hexc('#25272a'), ch=0.008)
    for dz in (-0.17, 0.17):                                    # two doors with the fire behind their bars
        d = c + v3(0.302, 0.44, dz)
        box(P, 'iron', d, (0.01, 0.13, 0.145), ship.IRON, ch=0.006)
        box(P, 'glow', d + v3(0.0085, 0.015, 0), (0.003, 0.07, 0.1), EMBER, ch=0.001, vary=0)
        for k in range(5):
            box(P, 'iron', d + v3(0.014, 0.015, -0.08 + 0.04 * k), (0.005, 0.078, 0.007), ship.IRON, ch=0.002)
        ball(P, 'brass', d + v3(0.03, 0.02, -math.copysign(0.125, dz)), 0.014, ship.BRASS, 8, 6)
    for y in (0.24, 0.625):
        beam(P, 'brass', c + v3(0.305, y, -0.35), c + v3(0.305, y, 0.35), 0.006, 0.009, ship.BRASS)
    rail = [c + v3(a, 0.78, b) for a, b in ((-0.31, 0.37), (0.31, 0.37), (0.31, -0.37), (-0.31, -0.37), (-0.31, 0.37))]
    for a, b in zip(rail, rail[1:]):
        turned(P, 'brass', a, b, [(0, 0.009), (float(np.linalg.norm(b - a)), 0.009)], ship.BRASS, 7)
        turned(P, 'brass', a - UP * 0.1, a, [(0, 0.013), (0.09, 0.008), (0.1, 0.014), (0.112, 0.006)], ship.BRASS, 7)
    # the pipe, up through a collar in the deck
    p = c + v3(-0.16, 0.68, -0.2)
    turned(P, 'iron', p, p + UP, [(0, 0.085), (0.03, 0.08), (0.05, 0.066), (0.8, 0.066), (0.81, 0.072), (0.85, 0.072), (0.86, 0.066), (ship.MAIN - F - 0.66, 0.066)], hexc('#2e3034'), 14)
    lathe(P, 'brass', [(0.07, -0.125), (0.145, -0.115), (0.14, -0.1), (0.07, -0.1)], 16, COPPER, at=v3(p[0], ship.MAIN - 0.02, p[2]))
    # the pot with its stew, a copper kettle
    q = c + v3(0.08, 0.684, 0.17)
    lathe(P, 'gun', [(0.0, 0.0), (0.12, 0.0), (0.15, 0.03), (0.155, 0.15), (0.165, 0.165), (0.15, 0.17), (0.14, 0.12)], 20, hexc('#4a4c50'), at=q)
    lathe(P, 'china', [(0.143, 0.128), (0.0, 0.134)], 20, hexc('#a5562a'), at=q)
    for k in range(9):
        a, r = k * 2.4, 0.03 + 0.011 * k
        ball(P, 'china', q + v3(r * math.cos(a), 0.131, r * math.sin(a)), 0.019, (hexc('#dd8a34'), hexc('#e8d49a'), hexc('#7d8f3a'))[k % 3], 7, 5, squash=(1, 0.6, 1))
    for sz in (-1, 1):
        ring(P, 'iron', q + v3(0, 0.12, sz * 0.165), 0.03, 0.007, ship.IRON, 10, 5, M=rot_z(math.pi / 2))
    tube(P, 'wood', [q + v3(0.05, 0.12, -0.03), q + v3(0.14, 0.24, -0.1), q + v3(0.2, 0.33, -0.15)], [0.02, 0.01, 0.012], 7, ship.OAK)
    q = c + v3(0.1, 0.684, -0.18)
    lathe(P, 'brass', [(0.0, 0.0), (0.1, 0.0), (0.115, 0.02), (0.108, 0.09), (0.07, 0.135), (0.05, 0.14), (0.045, 0.15), (0.015, 0.158), (0.014, 0.17), (0.0, 0.178)], 18, COPPER, at=q)
    tube(P, 'brass', bend([q + v3(0.09, 0.05, 0), q + v3(0.14, 0.08, 0), q + v3(0.165, 0.14, 0)], 3), [0.022, 0.02, 0.017, 0.015, 0.013, 0.012, 0.011], 8, COPPER)
    tube(P, 'brass', bend([q + v3(-0.08, 0.11, 0), q + v3(-0.07, 0.2, 0), q + v3(0.0, 0.235, 0), q + v3(0.07, 0.2, 0), q + v3(0.08, 0.11, 0)], 3), 0.007, 6, COPPER)
    # a rail over it with ladle, pan and sieve; onions and hams at its end
    y, bx = 2.62, x - 0.36
    turned(P, 'iron', v3(bx, y, z - 0.52), v3(bx, y, z + 1), [(0, 0.01), (1.04, 0.01)], ship.IRON, 6)
    for dz in (-0.45, 0.5):
        line(P, v3(bx, y, z + dz), v3(bx, ship.MAIN - 0.1, z + dz), 0.008, ship.IRON, kind='iron', sides=5)
    for k, (dz, l) in enumerate(((0.08, 0.3), (0.26, 0.27), (0.42, 0.33))):
        a = v3(bx + 0.015, y, z + dz)
        turned(P, 'iron', a, a - UP, [(0, 0.007), (l, 0.009)], ship.IRON, 6)
        if k == 0:
            lathe(P, 'brass', [(0.0, -0.035), (0.035, -0.022), (0.05, 0.005), (0.046, 0.005), (0.03, -0.015), (0.0, -0.025)], 12, COPPER, at=a - UP * l)
        elif k == 1:
            lathe(P, 'gun', [(0.0, 0.0), (0.09, 0.0), (0.108, 0.03), (0.104, 0.03), (0.086, 0.006), (0.0, 0.006)], 18, hexc('#4a4c50'), at=a - UP * (l + 0.1), R=rot_z(-math.pi / 2))
        else:
            box(P, 'wood', a - UP * (l + 0.06), (0.006, 0.075, 0.035), ship.OAK)
    for dz, n in ((-0.44, 9), (-0.27, 7)):                      # strings of onions
        a = v3(bx + 0.02, y, z + dz)
        line(P, a, a - UP * (0.05 * n + 0.04), 0.006, ship.ROPE, sides=4)
        for k in range(n):
            t = k * 2.1
            ball(P, 'china', a + v3(0.035 * math.cos(t), -0.07 - 0.048 * k, 0.035 * math.sin(t)), 0.031, mix(hexc('#c98242'), hexc('#8c3f4e'), 0.8 * (dz > -0.3)), 9, 6, squash=(1, 0.88, 1))
    P.solid(x - 0.5, x + 0.36, F, F + 0.72, z - 0.42, z + 0.42)
    # above deck: a short copper chimney
    p = v3(p[0], ship.MAIN, p[2])
    lathe(P, 'wood', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.05), (0.13, 0.07), (0.0, 0.07)], 14, ship.TEAK, at=p)
    lathe(P, 'brass', [(0.08, 0.06), (0.075, 0.5), (0.092, 0.51), (0.092, 0.54), (0.06, 0.55)], 16, COPPER, at=p)
    lathe(P, 'brass', [(0.05, 0.6), (0.14, 0.595), (0.145, 0.61), (0.1, 0.65), (0.02, 0.68), (0.0, 0.7)], 16, COPPER, at=p)
    for k in range(3):
        a = math.tau * k / 3
        line(P, p + v3(0.07 * math.cos(a), 0.53, 0.07 * math.sin(a)), p + v3(0.09 * math.cos(a), 0.61, 0.09 * math.sin(a)), 0.006, COPPER, kind='brass', sides=5)
    P.solid(p[0] - 0.1, p[0] + 0.1, ship.MAIN, ship.MAIN + 0.68, p[2] - 0.1, p[2] + 0.1)
    ship.LAMPS.append((x + 0.5, F + 0.5, z, 0.45))


# ------------------------------------------------------------------ fore and aft
def flag_locker(P, ship):
    F, z = ship.LOWER, -7.4
    w, h, d, nx, ny = 0.92, 1.12, 0.17, 6, 4
    c = v3(0, F + 0.5, z + d + 0.02)
    box(P, 'wood', c + v3(0, h / 2, -d + 0.012), (w, h / 2, 0.012), ship.DARKW)
    for i in range(nx + 1):
        box(P, 'wood', c + v3(-w + 2 * w * i / nx, h / 2, 0), (0.014, h / 2, d), ship.OAK)
    for j in range(ny + 1):
        box(P, 'wood', c + v3(0, h * j / ny, 0), (w + 0.014, 0.014, d + 0.004), ship.OAK)
    box(P, 'wood', c + v3(0, h + 0.035, 0.01), (w + 0.05, 0.022, d + 0.03), ship.TEAK)
    for sx in (-1, 1):
        box(P, 'wood', c + v3(sx * (w - 0.06), -0.25, 0), (0.05, 0.25, d - 0.02), ship.TEAK)
    for i in range(nx):
        for j in range(ny):                                     # one rolled flag to a hole, its toggle hanging out
            a, b = FLAGS[(i * 2 + j * 3) % 6], FLAGS[(i + j * 2 + 3) % 6]
            e = c + v3(-w + 2 * w * (i + 0.5) / nx, h * (j + 0.5) / ny - 0.035, 0)
            r = 0.082
            tube(P, 'cloth', [e + v3(0, 0, -0.14), e + v3(0, 0, -0.02), e + v3(0, 0, -0.019), e + v3(0, 0, 0.075), e + v3(0, 0, 0.076), e + v3(0, 0, 0.145)], [r, r * 1.02, r * 1.02, r, r, r * 0.95], 12, [a, a, b, b, a, a])
            for q in (0.05, 0.028):
                ring(P, 'cloth', e + v3(0, 0, 0.168), q, 0.008, a if q > 0.04 else b, 12, 4, M=rot_x(math.pi / 2))
            line(P, e + v3(0.03, 0.02, 0.17), e + v3(0.04, -0.09, 0.19), 0.005, ship.ROPE, sides=4)
            turned(P, 'wood', e + v3(0.04, -0.085, 0.19), e + v3(0.04, -1, 0.19), [(0, 0.008), (0.045, 0.008)], ship.PALE, 6)
    P.solid(-w, w, F, F + 0.5 + h, z - 0.05, z + 2 * d + 0.03)
    # on top of it the signal lantern, a spyglass and the log books
    t = c + v3(0, h + 0.057, 0)
    ship.lantern(P, t + v3(-0.55, 0.15, 0), 0.13)
    turned(P, 'brass', t + v3(0.05, 0.035, 0.05), t + v3(1, 0.035, 0.2), [(0, 0.03), (0.012, 0.034), (0.03, 0.034), (0.04, 0.03), (0.2, 0.03), (0.205, 0.024), (0.34, 0.024), (0.345, 0.019), (0.44, 0.019), (0.45, 0.024), (0.47, 0.022)], ship.BRASS, 14)
    for k, (cc, th) in enumerate(((ship.RED, 0.024), (ship.NAVY, 0.02), (ship.GREEN, 0.027))):
        y = sum(2 * q for q in (0.024, 0.02, 0.027)[:k]) + th
        R = rot_y(0.12 * (k - 1))
        box(P, 'felt', t + v3(-0.15, y, 0), (0.13, th, 0.1), cc, R=R, ch=0.004)
        box(P, 'paper', t + v3(-0.15, y, 0) + R @ v3(0.004, 0, 0.004), (0.13, th - 0.005, 0.099), ship.CANVAS, R=R, ch=0.001)
    ship.LAMPS.append((-0.4, F + 1.85, z + 0.9, 0.7))


def coat(P, at, ship, col, hat=None):
    """An oilskin on a peg, seen from the front: it hangs in folds; a sou'wester on top."""
    at = np.array(at, float)
    turned(P, 'brass', at + v3(0, 0, 0.03), at + v3(0, 0.02, -1), [(0, 0.018), (0.012, 0.011), (0.13, 0.01), (0.14, 0.0)], ship.BRASS, 8)
    n, m, pts = 12, 20, []
    for i in range(n + 1):
        t = i / n
        w, dp = 0.07 + 0.14 * min(1, t * 3.2) ** 0.6 + 0.045 * t, 0.04 + 0.055 * min(1, t * 2)
        row = []
        for j in range(m + 1):
            a = math.tau * j / m
            f = 1 + 0.17 * t * math.sin(a * 6 + 1.3)
            row.append(at + v3(w * math.cos(a), -0.02 - 0.82 * t - 0.012 * math.sin(a * 4) * t, -0.085 + dp * math.sin(a) * f))
        pts.append(row)
    grid(P, 'cloth', pts, col, flip=True)
    for sx in (-1, 1):
        s = at + v3(sx * 0.17, -0.12, -0.085)
        tube(P, 'cloth', bend([s, s + v3(sx * 0.075, -0.13, 0), s + v3(sx * 0.085, -0.34, -0.012), s + v3(sx * 0.07, -0.52, -0.02)], 3), [0.05, 0.056, 0.058, 0.056, 0.054, 0.053, 0.053, 0.056, 0.06, 0.062], 10, shade(col, 0.94))
    for k in range(4):
        ball(P, 'brass', at + v3(0.012, -0.22 - 0.14 * k, -0.182), 0.011, ship.BRASS, 6, 4)
    if hat is not None:
        lathe(P, 'cloth', [(0.09, -0.006), (0.16, -0.046), (0.165, -0.04), (0.1, 0.0), (0.095, 0.04), (0.06, 0.09), (0.0, 0.1)], 16, hat, at=at + v3(0, 0.03, -0.1), R=rot_x(-0.2), crease=60)


def fore_end(P, ship):
    F, z = ship.LOWER, 10.2
    yellow, tar = hexc('#d9a326'), hexc('#3b4a54')
    box(P, 'wood', v3(-1.55, 2.62, z - 0.05), (0.95, 0.055, 0.025), ship.TEAK)
    for k in range(4):
        coat(P, v3(-2.27 + 0.48 * k, 2.62, z - 0.08), ship, tar if k == 1 else yellow if k != 3 else hexc('#8e3b2f'), yellow if k == 0 else tar if k == 1 else None)
    box(P, 'wood', v3(1.55, 2.62, z - 0.05), (0.95, 0.055, 0.025), ship.TEAK)
    for k in range(2):
        coat(P, v3(0.83 + 0.48 * k, 2.62, z - 0.08), ship, hexc('#2c4a6e') if k else yellow, None)
    # a lifebuoy, and the sailors' chests under it all
    c = v3(2.0, 2.32, z - 0.13)
    ring(P, 'cloth', c, 0.21, 0.055, ship.IVORY, 28, 10, M=rot_x(math.pi / 2))
    for k in range(4):
        a = math.tau * (k + 0.5) / 4
        p = c + v3(math.cos(a), math.sin(a), 0) * 0.21
        t = v3(-math.sin(a), math.cos(a), 0)
        turned(P, 'cloth', p - t * 0.045, p + t, [(0, 0.058), (0.005, 0.0595), (0.085, 0.0595), (0.09, 0.058)], ship.RED, 12)
    for x in (-2.1, -0.95, 1.05, 2.2):
        ship.chest(P, v3(x, F, z - 0.33), math.pi)
    line(P, v3(-0.1, 2.72, z - 0.06), v3(0.35, 2.72, z - 0.06), 0.008, ship.ROPE, sag=0.1, segs=8, sides=4)


# ------------------------------------------------------------------ the mess table
def table(P, ship):
    y, zc = ship.LOWER + 0.75, 4.1
    for sx in (-1, 1):                                          # fiddles: the rim that stops plates from sliding off
        beam(P, 'wood', v3(sx * 0.412, y + 0.012, zc - 1.15), v3(sx * 0.412, y + 0.012, zc + 1.15), 0.01, 0.016, ship.TEAK)
        beam(P, 'wood', v3(-0.42, y + 0.012, zc + sx * 1.142), v3(0.42, y + 0.012, zc + sx * 1.142), 0.01, 0.016, ship.TEAK)
    for sx, z in ((-1, 4.72), (1, 4.72), (1, 4.18)):            # places laid
        plate(P, v3(sx * 0.25, y, z))
        tankard(P, v3(sx * 0.13, y, z + 0.19), 0.5 + z)
        for k, dz in enumerate((-0.145, 0.15)):
            a = v3(sx * 0.32, y + 0.006, z + dz)
            turned(P, 'gun', a, a - v3(sx, 0, 0), [(0, 0.006), (0.08, 0.004), (0.12, 0.005), (0.13, 0.013), (0.17, 0.01), (0.18, 0.0)] if k else [(0, 0.007), (0.08, 0.006), (0.085, 0.004), (0.19, 0.002)], PEWTER, 6)
    for k in range(4):                                          # hard biscuit on one of them
        lathe(P, 'felt', [(0.0, 0.0), (0.042, 0.0), (0.045, 0.006), (0.042, 0.013), (0.0, 0.014)], 14, hexc('#d9b47a'), at=v3(0.24 + 0.02 * (k % 2), y + 0.007 + 0.0135 * k, 4.73 - 0.015 * (k % 3)))
    b = v3(0, y, 4.47)                                          # bread and cheese on a board, with the knife
    box(P, 'wood', b + UP * 0.009, (0.11, 0.009, 0.2), ship.PALE)
    loaf(P, b + v3(-0.015, 0.018, 0.06), 1.35, 0.062)
    m, r = [], 0.085
    for i in range(12):
        a = -0.2 + (math.tau - 1.0) * i / 11
        m.append(a)
    q = b + v3(0.01, 0.018, -0.105)
    grid(P, 'china', [[q + v3(r * math.cos(a), h, r * math.sin(a)) for h in (0, 0.05)] for a in m], hexc('#b8542c'), nrm=lambda i, j: v3(math.cos(m[i]), 0, math.sin(m[i])))
    grid(P, 'china', [[q + v3(s * math.cos(a), 0.05, s * math.sin(a)) for s in (0, r)] for a in m], CHEESE, nrm=lambda i, j: UP)
    for a in (m[0], m[-1]):
        n = v3(-math.sin(a), 0, math.cos(a)) * (-1 if a == m[0] else 1)
        grid(P, 'china', [[q + v3(s * math.cos(a), h, s * math.sin(a)) for h in (0, 0.05)] for s in (0, r)], CHEESE, nrm=lambda i, j, n=n: n)
    crock(P, v3(-0.24, y, 4.2), 0.07, 0.19, hexc('#4f6f86'))    # a jug and a bowl of fruit
    tube(P, 'china', bend([v3(-0.3, y + 0.15, 4.2), v3(-0.355, y + 0.13, 4.2), v3(-0.35, y + 0.07, 4.2), v3(-0.31, y + 0.04, 4.2)], 3), 0.009, 6, hexc('#4f6f86'))
    f = v3(0, y, 5.02)
    lathe(P, 'wood', [(0.0, 0.0), (0.06, 0.0), (0.13, 0.055), (0.135, 0.07), (0.125, 0.07), (0.055, 0.012), (0.0, 0.012)], 18, ship.TEAK, at=f)
    for k, col in enumerate(('#e08a24', '#e3b92c', '#e08a24', '#c9c23a', '#b8352c', '#e08a24')):
        a = k * math.tau / 5
        rr = 0.062 if k < 5 else 0.0
        ball(P, 'china', f + v3(rr * math.cos(a), 0.058 if k < 5 else 0.11, rr * math.sin(a)), 0.036, hexc(col), 11, 8)
    # the candle that burns for the dice
    c = v3(0, y, 3.78)
    lathe(P, 'brass', [(0.0, 0.0), (0.06, 0.0), (0.066, 0.012), (0.06, 0.014), (0.018, 0.012), (0.014, 0.05), (0.02, 0.056), (0.0, 0.056)], 16, ship.BRASS, at=c)
    lathe(P, 'paper', [(0.013, 0.05), (0.0125, 0.12), (0.0, 0.122)], 10, ship.IVORY, at=c)
    lathe(P, 'glow', [(0.0, 0.126), (0.007, 0.138), (0.0, 0.168)], 7, hexc('#ffd37a'), at=c)
    ship.LAMPS.append((0, y + 0.3, 3.78, 0.25))


def dice(P, ship):
    """Leather cup (origin at its mouth, it stands mouth down), the mat it stands on, and one die of 2.4 cm."""
    P.asset = 'dice_mat'
    lathe(P, 'felt', [(0.128, 0.003), (0.0, 0.003)], 28, hexc('#2f5d50'))
    lathe(P, 'rubber', [(0.145, 0.0), (0.142, 0.016), (0.134, 0.018), (0.128, 0.014), (0.126, 0.0)], 28, LEATHER, crease=60)
    P.asset = 'dice_cup'
    lathe(P, 'rubber', [(0.052, 0.012), (0.056, 0.0), (0.062, 0.0), (0.063, 0.01), (0.058, 0.014), (0.05, 0.118), (0.052, 0.122), (0.052, 0.132), (0.046, 0.136), (0.0, 0.134)], 24, LEATHER, crease=30)
    lathe(P, 'dark', [(0.0, 0.12), (0.045, 0.12), (0.053, 0.002)], 16, shade(LEATHER, 0.35), crease=30)
    for y, r in ((0.024, 0.0585), (0.106, 0.0525)):
        ring(P, 'brass', v3(0, y, 0), r, 0.0022, ship.BRASS, 24, 5)
    P.asset = 'die'
    h = 0.012
    box(P, 'china', v3(0, 0, 0), (h, h, h), ship.IVORY, ch=0.0024, vary=0)
    # +Y 1, -Y 6, +Z 2, -Z 5, +X 3, -X 4: opposite sides make seven
    d = 0.0056
    pips = {1: [(0, 0)], 2: [(-d, -d), (d, d)], 3: [(-d, -d), (0, 0), (d, d)], 4: [(-d, -d), (d, d), (-d, d), (d, -d)]}
    pips[5] = pips[4] + [(0, 0)]
    pips[6] = pips[4] + [(-d, 0), (d, 0)]
    for n, R in ((1, np.eye(3)), (6, rot_x(math.pi)), (2, rot_x(math.pi / 2)), (5, rot_x(-math.pi / 2)), (3, rot_z(-math.pi / 2)), (4, rot_z(math.pi / 2))):
        for a, b in pips[n]:
            r = 0.0034 if n == 1 else 0.0021
            lathe(P, 'paint', [(r, h + 0.00015), (0.0, h + 0.00025)], 9, hexc('#b8352c') if n in (1, 4) else ship.TAR, at=R @ v3(a, 0, b), R=R)


def build(P, ship):
    state, was = bkit.RNG.getstate(), P.asset                   # (the shades of what is built afterwards stay as they are)
    P.asset = 'ship_mess'
    gun_gear(P, ship)
    sides(P, ship)
    stove(P, ship)
    flag_locker(P, ship)
    fore_end(P, ship)
    table(P, ship)
    # more light on the sides: lanterns over the shelves
    for sx in (-1, 1):
        for z in (-2.2, 4.2):
            c = v3(sx * 2.3, 2.62, z)
            ship.lantern(P, c, 0.11, hang=0.5)
            ship.LAMPS.append((*c, 0.8))
    dice(P, ship)
    P.asset = was
    bkit.RNG.setstate(state)
