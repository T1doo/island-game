"""The sea animals of the carousel in the amusement park, and the plush sailors that drive the bumper cars.

ride<Name>   an animal of the carousel. The origin is the seat, +Z where it swims; the brass pole goes through (0, y, 0.3). Its stirrups
             hang at (+-0.34, -0.52, 0.2). Everything is `solid-gloss`: lacquer, painted corner by corner.
rideShell    the shell chariot: two sit in it at (+-0.28, 0.46, -0.05); its floor is y = 0 and it does not rise and fall.
crew<Name>   a plush sailor, sitting: the origin is where it sits.
"""
import math

import numpy as np
from kit import MB, UP, hexc, mix, shade, tube, v3, rot_x, rot_y, rot_z
from scenery_beach import out
from sculpt import Melt, blend, bow, carve, ell, fin, limb, step
from skit import lathe, sphere, torus

GOLD, GOLD_D, PEARL, INK = hexc('#e0b04a'), hexc('#a87628'), hexc('#fbf3e4'), hexc('#1b2230')
CORAL, NAVY, TEAL, CREAM, ROSE, SUN = hexc('#e2583f'), hexc('#1f3f73'), hexc('#1f9296'), hexc('#fdf2da'), hexc('#ef8f9c'), hexc('#ffc93c')
POLE = .3


def pole(mb, low, high=2.7, foot=True):
    """A brass pole with a twist in it."""
    n = int((high - low) / .08)
    pts = [v3(0, low + (high - low) * i / n, POLE) for i in range(n + 1)]
    cols = lambda i, j: mix(GOLD_D, hexc('#f6d98a'), .5 + .5 * math.cos((j / 7 - i * .17) * math.tau))
    tube(mb, pts, [.026] * len(pts), 7, cols, [(0, 0)] * len(pts), cap=False)
    if foot:
        lathe(mb, [(.001, low - .06), (.03, low - .045), (.042, low - .02), (.03, low + .01), (.027, low + .03)], 10, GOLD, at=(0, 0, POLE))


def eye(mb, p, r, look=(1, 0, .2), iris=hexc('#2a5a86'), shape=None):
    """A bright eye: white, iris, pupil and a spark, looking along `look`; it sits in the skin of `shape`."""
    p, d = np.array(p, float), np.array(look, float)
    d /= np.linalg.norm(d)
    if shape:
        for _ in range(4):
            g = np.array([shape(np.array([p + np.eye(3)[k] * .004]))[0][0] - shape(np.array([p - np.eye(3)[k] * .004]))[0][0] for k in range(3)])
            p = p - g / np.linalg.norm(g) * shape(np.array([p]))[0][0]
        p = p - d * r * .45
    for k, (s, c) in enumerate(((1, PEARL), (.8, iris), (.56, INK))):
        sphere(mb, p + d * r * (.28 * k), r * s, c, 9)
    side = np.cross(UP, d)
    sphere(mb, p + d * r * 1.02 + UP * r * .26 + side * r * .2, r * .2, (1, 1, 1), 6)


def beads(mb, pts, r, col=PEARL, seg=5):
    for p in pts:
        sphere(mb, p, r, col, seg)


def around(shape, plane, lo, hi, n=40, tip=0.0):
    """Points on the skin of `shape` in the plane (point, normal): for strings of pearls. From angle lo to hi, 0 = up."""
    o, nn = np.array(plane[0], float), np.array(plane[1], float)
    nn /= np.linalg.norm(nn)
    side = np.cross(UP, nn)
    side /= np.linalg.norm(side)
    up = np.cross(nn, side)
    a = np.linspace(lo, hi, n)
    d = np.sin(a)[:, None] * side + np.cos(a)[:, None] * up
    t0, t1 = np.zeros(n), np.full(n, 1.2)
    for _ in range(22):
        t = (t0 + t1) / 2
        inside = shape(o + d * t[:, None])[0] < 0
        t0, t1 = np.where(inside, t, t0), np.where(inside, t1, t)
    return o + d * (t0 + tip)[:, None]


def tack(mb, shape, cloth, trim=GOLD, z=0.0, long=.27, deep=.34, wide=.6):
    """Saddle cloth, saddle and stirrups, moulded on the back of the animal."""
    def blanket(P):
        d = shape(P)[0]
        # scalloped below, a gold hem
        low = -deep - .035 * np.abs(np.cos(P[:, 2] / long * math.pi * 1.5))
        edge = np.maximum.reduce([np.abs(P[:, 2] - z) - long, low - P[:, 1], np.abs(P[:, 0]) - wide])
        c = np.where((edge > -.034)[:, None], trim, cloth)
        c = np.where(((edge < -.05) & (edge > -.062))[:, None], PEARL, c)
        return np.maximum(np.maximum(d - .022, -d - .02), edge), c
    carve(blanket, (-.5, -deep - .1, z - long - .06), (.5, .12, z + long + .06), 1000, .014, mb, .1)

    def seat(P):
        d = shape(P)[0]
        s = .5 * ((P[:, 2] - z) / .22)**2
        body = ell(P, (0, -.045, z - .02), (.15, .075, .22))
        rise = np.minimum(ell(P, (0, .02, z - .2), (.15, .085, .05), rot_x(-.35)), ell(P, (0, .02, z + .185), (.06, .08, .035), rot_x(.3)))
        q = Melt(P).add(body, cloth * .0 + np.array(hexc('#8a3b22')), .02).add(rise, np.array(hexc('#6d2a18')), .06)
        return np.maximum(q.d, -d - .03) + 0 * s, q.c
    carve(seat, (-.2, -.2, z - .32), (.2, .16, z + .28), 460, .013, mb, .1)
    for s in (-1, 1):
        a, b = v3(s * .17, -.06, z + .06), v3(s * .335, -.5, z + .18)
        m = (a + b) / 2 + v3(s * .06, .05, 0)
        tube(mb, [a, m, b], [.011] * 3, 5, [hexc('#5a2414')] * 3, [(0, 0)] * 3, cap=False)
        torus(mb, b - UP * .05, .052, .009, GOLD, 12, 5, M=rot_z(math.pi / 2) @ rot_y(0))
        kitbox(mb, b - UP * .1, (.05, .009, .03), GOLD)


def kitbox(mb, c, h, col):
    from kit import box
    box(mb, c, h, col, ch=0)


def collar(mb, shape, o, n, col, w=.03, far=.36, lo=-math.pi, hi=math.pi, count=18):
    """A ribbon round the body with pearls on it."""
    nn = np.array(n, float) / np.linalg.norm(n)

    def band(P):
        d = shape(P)[0]
        e = np.abs((P - np.array(o)) @ nn) - w
        off = np.linalg.norm(P - np.array(o), axis=1) - far
        return np.maximum(np.maximum(np.maximum(d - .014, -d - .015), e), off), np.where((e > -.01)[:, None], GOLD, col)
    c = np.array(o, float)
    carve(band, c - .5, c + .5, 560, .014, mb, .08)
    beads(mb, around(shape, (o, n), lo, hi, count, .016), .017)


def dolphin(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    body = bow([(0, -.5, -1.0, .035), (0, -.33, -.8, .075), (0, -.23, -.45, .165), (0, -.225, 0, .225), (0, -.2, .38, .215), (0, -.17, .66, .16), (0, -.2, .82, .1)])
    d = limb(P, body, (.94, 1, 1))
    mid = np.interp(z, body[:, 2], body[:, 1]) - .07 + .05 * np.sin(z * 5 + 1)
    c = blend(CREAM, hexc('#2f86b8'), step(-.035, .035, y - mid))
    c = blend(c, hexc('#174f85'), step(.06, .22, y - mid))
    m.add(d, c, .001)
    m.add(limb(P, [(0, -.225, .8, .072), (0, -.27, .95, .05), (0, -.29, 1.08, .034)], (1.15, .8, 1)), blend(CREAM, hexc('#2f86b8'), step(-.008, .008, y + .245 + (z - .8) * .14)), .06)
    m.add(fin(P, (0, -.07, -.5), (0, .22, -.74), .15, .035, (0, 0, -1), .06), hexc('#174f85'), .05)
    m.add(fin(P, (.15, -.33, .34), (.42, -.62, .1), .1, .026, (0, -.3, -1), .05), hexc('#2a76a8'), .05)
    m.add(fin(P, (.01, -.5, -.98), (.36, -.52, -1.24), .12, .024, (.3, 0, -1), .05), hexc('#174f85'), .05)
    m.cut(limb(P, [(.0, -.262, 1.1, .007), (.07, -.25, .9, .007), (.115, -.215, .74, .006)]), .012, hexc('#173a5a'))
    return m.done()


def whale(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    body = bow([(0, .06, -1.02, .04), (0, -.12, -.84, .08), (0, -.26, -.5, .19), (0, -.3, -.05, .29), (0, -.29, .4, .32), (0, -.31, .74, .22)])
    mid = np.interp(z, [-1, -.5, 0, .5, 1], [.1, -.28, -.42, -.33, -.27])
    groove = .5 + .5 * np.sin(x * 95)
    c = blend(blend(hexc('#fdf6e6'), hexc('#c9dbe0'), groove * step(.05, -.05, y - mid)), hexc('#3b6fb5'), step(-.02, .02, y - mid))
    c = blend(c, hexc('#244a8c'), step(.1, .3, y - mid))
    m.add(limb(P, body, (.95, 1, 1)), c, .001)
    m.add(fin(P, (.24, -.42, .34), (.56, -.72, .06), .13, .035, (0, -.2, -1), .06), hexc('#2f5fa3'), .06)
    m.add(fin(P, (.02, .07, -1.0), (.42, .22, -1.2), .15, .032, (.25, .1, -1), .06), hexc('#244a8c'), .06)
    m.cut(limb(P, bow([(0, -.3, .99, .009), (.17, -.29, .86, .009), (.29, -.25, .6, .008), (.32, -.2, .46, .006)])), .012, hexc('#1b3468'))
    return m.done()


def narwhal(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    body = bow([(0, -.02, -1.02, .035), (0, -.17, -.8, .075), (0, -.23, -.42, .17), (0, -.24, 0, .235), (0, -.21, .4, .235), (0, -.16, .68, .185)])
    spots = np.sin(x * 31 + 2 * np.sin(z * 9)) * np.sin(z * 27 + 1.5 * np.sin(y * 21)) * np.sin(y * 29 + z * 7)
    c = blend(hexc('#fbf7f0'), hexc('#a99ad0'), step(-.32, .02, y))
    c = blend(c, hexc('#6a5aa8'), step(.22, .4, spots) * step(-.3, -.12, y) + .55 * step(-.02, .06, y))
    m.add(limb(P, body, (.95, 1, 1)), c, .001)
    m.add(ell(P, (0, -.15, .74), (.15, .14, .14)), hexc('#d9d0ec'), .07)
    m.add(fin(P, (.17, -.36, .36), (.42, -.58, .14), .1, .028, (0, -.3, -1), .04), hexc('#8a7bc0'), .05)
    m.add(fin(P, (.01, 0, -1.0), (.35, .08, -1.2), .13, .026, (.35, .1, -1), .07), hexc('#6a5aa8'), .05)
    m.cut(limb(P, bow([(0, -.265, .87, .007), (.09, -.25, .82, .007), (.15, -.21, .72, .006)])), .012, hexc('#54458c'))
    return m.done()


def turtle(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    skin, skin2 = hexc('#7fb65a'), hexc('#3f7f4a')
    scales = .5 + .5 * np.sin(x * 40) * np.sin(z * 40)
    sk = blend(skin, skin2, .75 * step(.55, .8, scales))
    m.add(ell(P, (0, -.36, -.05), (.36, .13, .54)), hexc('#f2dc9a'), .001)
    m.add(limb(P, bow([(0, -.3, .42, .12), (0, -.2, .62, .1), (0, -.12, .78, .13), (0, -.12, .87, .11)])), sk, .06)
    m.add(ell(P, (0, -.1, .84), (.135, .125, .16)), sk, .05)
    m.add(fin(P, (.27, -.36, .36), (.78, -.5, .02), .16, .04, (-.2, 0, -1), .16), sk, .05)
    m.add(fin(P, (.22, -.36, -.44), (.45, -.46, -.74), .11, .035, (-.3, 0, -1), .06), sk, .05)
    m.add(fin(P, (0, -.36, -.52), (0, -.38, -.74), .05, .03, (1, 0, 0)), sk, .04)
    # plates of the shell: a middle row and two at the sides
    zz = (z + .05) / .27
    r1 = np.stack([x / .15, zz * 1.02], 1)
    cell = np.minimum.reduce([np.maximum(np.abs(r1[:, 0]) / 1, np.abs(r1[:, 1] - k)) for k in (-1.05, 0, 1.05)])
    side = np.minimum.reduce([np.hypot((np.abs(x) - .27) / .12, (zz - k) / .5) for k in (-1.4, -.5, .5, 1.4)])
    line = np.minimum(np.abs(cell - .5), np.abs(np.abs(x) - .15) / .12 * .8)
    plate = blend(hexc('#1c6f66'), hexc('#38a391'), step(.55, .05, np.minimum(cell, side * .7)))
    c = blend(hexc('#f0cf74'), plate, step(.05, .13, line))
    dome = ell(P, (0, -.31, -.06), (.375, .29, .57))
    m.add(np.maximum(dome, -(y + .34)), c, .012, .05)
    rim = np.abs(ell(P, (0, -.33, -.06), (.4, .06, .595)))
    m.add(ell(P, (0, -.335, -.06), (.4, .055, .6)), hexc('#f0cf74') if True else rim, .01, .05)
    m.cut(limb(P, bow([(0, -.16, .995, .007), (.07, -.15, .96, .007), (.125, -.11, .87, .006)])), .012, hexc('#2f5f38'))
    return m.done()


def clownfish(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    orange, deep, white, ink = hexc('#ff8a26'), hexc('#e55a17'), hexc('#fff8ec'), hexc('#231c22')

    def bands(base):
        c = blend(base, deep, step(-.02, .1, y) * .8)
        for at, w, bow_ in ((.5, .085, .9), (-.02, .11, -.7), (-.62, .055, 0)):
            q = np.abs(z - at - bow_ * (y + .27)**2 + .05 * np.sin(y * 9)) - w
            c = blend(ink, c, step(.022, .034, q))
            c = blend(white, c, step(-.008, .004, q))
        return c
    b = bands(orange)
    m.add(ell(P, (0, -.27, .1), (.215, .29, .62)), b, .001)
    m.add(ell(P, (0, -.27, .5), (.19, .22, .3)), b, .08)
    m.add(limb(P, [(0, -.26, -.4, .13), (0, -.24, -.72, .07)], (.7, 1, 1)), b, .1)
    edge = lambda k: blend(orange, ink, k)
    t = step(.27, .31, np.hypot((y + .24) / 1.05, z + .72))
    m.add(fin(P, (0, -.24, -.68), (0, -.02, -1.05), .15, .03, (0, 1, -.6)), edge(t), .04)
    m.add(fin(P, (0, -.24, -.68), (0, -.5, -1.02), .14, .03, (0, 1, .6)), edge(t), .04)
    m.add(fin(P, (0, -.05, -.3), (0, .2, -.52), .2, .03, (0, 0, -1)), edge(step(.1, .15, y + .25 * (z + .35))), .04)
    m.add(fin(P, (0, -.48, -.2), (0, -.72, -.42), .14, .028, (0, 0, -1)), edge(step(-.6, -.65, y)), .04)
    m.add(fin(P, (.17, -.32, .3), (.46, -.36, .02), .13, .026, (0, 1, .1)), edge(step(.36, .41, np.abs(x))), .03)
    m.cut(limb(P, bow([(0, -.33, .83, .009), (.07, -.34, .78, .009), (.12, -.31, .7, .006)])), .012, hexc('#7a2a10'))
    return m.done()


def seal(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    fur, pale = hexc('#8fa3b3'), hexc('#e6ebea')
    dots = np.sin(x * 37 + 1) * np.sin(z * 29) * np.sin(y * 31 + 2)
    c = blend(fur, hexc('#5f7588'), step(.25, .4, dots) * step(-.35, -.1, y))
    c = blend(pale, c, step(-.4, -.24, y - np.clip(z - .3, 0, 1) * .9 + .05))
    m.add(limb(P, bow([(0, -.36, -.98, .05), (0, -.36, -.75, .1), (0, -.27, -.35, .2), (0, -.235, 0, .235), (0, -.16, .36, .225), (0, .1, .6, .165), (0, .32, .66, .145)]), (.96, 1, 1)), c, .001)
    m.add(ell(P, (0, .4, .68), (.15, .15, .17)), fur, .06)
    m.add(ell(P, (.05, .36, .82), (.06, .05, .055)), pale, .05)
    m.add(ell(P, (0, .41, .865), (.032, .026, .024)), INK, .008, .05)
    m.add(fin(P, (.17, -.27, .38), (.46, -.6, .3), .12, .03, (0, -.1, -1), .06), hexc('#5f7588'), .05)
    m.add(fin(P, (.03, -.37, -.95), (.2, -.33, -1.28), .09, .028, (1, 0, .4)), hexc('#5f7588'), .04)
    return m.done()


def seahorse(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    a, b = hexc('#f2a13c'), hexc('#f7d06a')
    curve = bow([(0, -.86, .02, .035), (0, -.95, .16, .04), (0, -.86, .29, .05), (0, -.7, .22, .065), (0, -.55, .06, .09), (0, -.36, .02, .15), (0, -.16, .1, .185), (0, .1, .3, .165), (0, .34, .42, .12), (0, .56, .42, .1), (0, .7, .46, .1)], 6)
    k = np.linalg.norm(P[:, None, 1:] - curve[None, :, 1:3], axis=2).argmin(1)
    rings = .5 + .5 * np.cos(k * 1.9)
    c = blend(a, hexc('#d8662a'), rings * .55)
    front = step(-.02, .1, (z - curve[k, 2]) * .8 + (y - curve[k, 1]) * -.4)
    c = blend(c, blend(b, hexc('#e9a24a'), rings * .6), front)
    m.add(limb(P, curve, (.92, 1, 1)) - .006 * rings, c, .001)
    m.add(ell(P, (0, .73, .5), (.115, .12, .14)), a, .05)
    m.add(limb(P, [(0, .69, .6, .055), (0, .645, .76, .036), (0, .635, .84, .046)]), b, .05)
    m.add(fin(P, (0, .8, .42), (0, 1.0, .33), .11, .028, (0, .2, -1)), hexc('#e2583f'), .03)
    m.add(fin(P, (0, .62, .34), (0, .66, .14), .1, .024, (0, 1, .2)), hexc('#e2583f'), .03)
    m.add(fin(P, (0, .44, .32), (0, .42, .14), .08, .022, (0, 1, .1)), hexc('#e2583f'), .03)
    m.add(fin(P, (0, -.3, -.1), (0, -.3, -.44), .17, .022, (0, 1, 0)), blend(hexc('#ffe08a'), hexc('#e2583f'), step(-.14, -.42, z)), .03)
    m.add(fin(P, (.1, .62, .4), (.27, .7, .3), .07, .018, (0, 1, 0)), hexc('#e2583f'), .02)
    return m.done()


def manta(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    ax = P[:, 0]
    m = Melt(P)
    lift = .32 * ax**1.6
    Q = np.stack([ax, y - lift, z], 1)
    dots = np.linalg.norm((np.stack([ax * 7.5 + .3 * np.sin(z * 9), z * 7.5], 1) % 1) - .5, axis=1)
    top = blend(hexc('#1d4c78'), hexc('#123150'), step(.2, .7, ax))
    top = blend(hexc('#f3f7f4'), top, step(.12, .17, dots) + step(.6, .75, ax) + step(-.08, -.16, y - lift))
    c = blend(hexc('#f6f3ea'), top, step(-.2, -.15, y - lift))
    m.add(ell(Q, (0, -.17, .02), (.27, .175, .62)), c, .001)
    chord = .52 * np.clip(1 - (ax / .86), 0, 1)**.72
    d = np.maximum(np.sqrt(((z + .02 + .32 * ax**1.5) / np.maximum(chord, .02))**2 + ((y - lift + .18) / np.maximum(.11 * (1 - ax / .95), .012))**2) - 1, -1) * np.clip(.11 * (1 - ax / .95), .012, 1)
    d = np.where(ax > .86, np.hypot(ax - .86, np.hypot(z + .28, y - lift + .18)), d) * .8
    m.add(d, c, .09)
    m.add(fin(Q, (.17, -.2, .5), (.2, -.27, .84), .075, .03, (.2, 1, 0)), hexc('#1d4c78'), .05)
    m.add(limb(P, bow([(0, -.17, -.5, .06), (0, -.13, -.8, .028), (0, -.02, -1.15, .016), (0, .12, -1.38, .01)])), hexc('#123150'), .05)
    m.add(fin(P, (0, -.07, -.48), (0, .08, -.64), .08, .022), hexc('#123150'), .03)
    m.cut(ell(Q, (0, -.21, .67), (.13, .045, .1)), .03, hexc('#0c1f33'))
    return m.done()


FIGURES = {
    # shape, corners, triangles, cloth, eyes (x, y, z, r, look), how low the pole reaches, collar (point, normal, colour)
    'Dolphin': (dolphin, (-.5, -.75, -1.35), (.5, .35, 1.16), 5200, CORAL, (.112, -.13, .735, .03, (1, .15, .35)), -.95, ((0, -.19, .47), (0, -.1, 1), CORAL)),
    'Whale': (whale, (-.66, -.8, -1.32), (.66, .45, 1.02), 5600, SUN, (.265, -.14, .68, .036, (1, .1, .5)), -1.0, ((0, -.3, .44), (0, 0, 1), SUN)),
    'Narwhal': (narwhal, (-.52, -.7, -1.3), (.52, .25, .95), 5200, TEAL, (.165, -.09, .72, .032, (1, .1, .5)), -.95, ((0, -.2, .47), (0, -.15, 1), TEAL)),
    'Turtle': (turtle, (-.86, -.62, -.8), (.86, .1, 1.06), 6200, ROSE, (.112, -.075, .895, .03, (1, .2, .45)), -.95, ((0, -.21, .58), (0, .5, 1), CORAL)),
    'Clownfish': (clownfish, (-.52, -.8, -1.14), (.52, .3, .92), 5200, NAVY, (.155, -.2, .62, .046, (1, .1, .4)), -.98, None),
    'Seal': (seal, (-.52, -.7, -1.35), (.52, .6, .94), 5400, NAVY, (.105, .45, .79, .03, (.75, .15, .8)), -.95, ((0, .14, .6), (0, 1, .2), CORAL)),
    'Seahorse': (seahorse, (-.34, -1.05, -.5), (.34, 1.05, .94), 5600, TEAL, (.1, .755, .565, .032, (1, .1, .25)), -1.12, ((0, .36, .42), (0, 1, .05), TEAL)),
    'Manta': (manta, (-.95, -.4, -1.42), (.95, .34, .92), 5600, CORAL, (.215, -.2, .55, .026, (1, .1, .3)), -.92, None),
}


def extras(name, mb):
    if name == 'Narwhal':                       # the twisted horn
        o, d = v3(0, -.08, .85), v3(0, .3, 1) / math.hypot(.3, 1)
        n = 30
        pts = [o + d * .62 * i / n for i in range(n + 1)]
        tube(mb, pts, [.034 * (1 - i / n * .9) for i in range(n + 1)], 9, lambda i, j: mix(GOLD_D, hexc('#ffe9a6'), .5 + .5 * math.cos((j / 9 - i * .13) * math.tau)), [(0, 0)] * (n + 1))
        torus(mb, o + d * .015, .04, .012, GOLD, 14, 6, M=rot_x(math.pi / 2 - .29))
    if name == 'Whale':                         # a crown and a golden spout
        at = v3(0, .02, .5)
        lathe(mb, [(.085, -.02), (.1, .0), (.092, .025), (.088, .05)], 14, GOLD, at=at)
        for k in range(7):
            a = math.tau * k / 7
            p = at + v3(math.cos(a) * .088, .05, math.sin(a) * .088)
            tube(mb, [p, p + v3(math.cos(a) * .012, .06, math.sin(a) * .012)], [.018, .003], 5, [GOLD] * 2, [(0, 0)] * 2)
            sphere(mb, p + v3(math.cos(a) * .013, .068, math.sin(a) * .013), .012, PEARL, 6)
        for k in range(5):
            a = math.tau * k / 5 + .3
            pts = [at + v3(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((.01, .02), (.02, .16), (.07, .27), (.13, .27), (.16, .2))]
            tube(mb, pts, [.014, .013, .013, .014, .02], 6, [hexc('#8fd0ea')] * 4 + [PEARL], [(0, 0)] * 5)
    if name == 'Seal':                          # the ball it carries on its nose
        o, r, seg, rows = v3(0, .605, .9), .165, 24, 12
        cols = [CORAL, PEARL, SUN, PEARL, TEAL, PEARL]
        M = rot_x(.4) @ rot_z(.3)
        ids = {}
        for i in range(seg):
            c = cols[i * 6 // seg]
            for j in range(rows):
                q = []
                for u, w in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                    key = (u, w, i * 6 // seg)
                    if key not in ids:
                        th, ph = math.pi * w / rows, math.tau * u / seg
                        d = M @ v3(math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph))
                        ids[key] = mb.add(o + d * r, d, shade(c, .84 + .16 * (d[1] + 1) / 2), (0, 0), (0, 0), (0, 0), True)
                    q.append(ids[key])
                mb.quad(*q)
        for s in (-1, 1):
            for k in range(3):
                a = v3(s * .08, .365 - .015 * k, .85)
                tube(mb, [a, a + v3(s * .09, .02 - .03 * k, .02), a + v3(s * .15, .01 - .05 * k, 0)], [.004, .003, .002], 3, [PEARL] * 3, [(0, 0)] * 3, cap=False)
    if name == 'Seahorse':                      # a small golden crown of coral
        for k in range(5):
            a = (k - 2) * .42
            p = v3(0, .84, .47)
            d = v3(math.sin(a) * .7, 1, -.15)
            tube(mb, [p, p + d * .07, p + d * .13], [.012, .009, .005], 5, [GOLD] * 3, [(0, 0)] * 3)
            sphere(mb, p + d * .14, .014, PEARL, 6)


def shell_chariot(emit):
    """A great scallop, open like a carriage: its fan is the back, a wave carries it."""
    mb = MB()

    def fan(P):
        x, y, z = P.T
        # a dish standing up behind the seat, ribbed from the hinge at the bottom
        o = np.stack([x, y - .12, z + .42], 1)
        a = np.arctan2(o[:, 0], o[:, 1])
        r = np.hypot(o[:, 0], o[:, 1])
        ribs = np.cos(a * 15)
        dish = z + .62 - .34 * (r / .95)**2 + .035 * ribs * step(.05, .5, r)
        reach = r - (1.02 + .04 * ribs) * (1 - .1 * np.abs(a) / 1.6)
        d = np.maximum(np.maximum(np.abs(dish) - .035, reach), -(y - .08))
        c = blend(hexc('#ffd9c9'), hexc('#f08a7c'), step(.25, 1.0, r))
        c = blend(c, hexc('#fff3e6'), .55 * step(.2, .9, ribs))
        c = blend(c, GOLD, step(-.05, -.035, reach))
        return d * .7, c
    carve(fan, (-1.1, 0, -.85), (1.1, 1.3, .15), 3200, .018, mb, .12)

    def hull(P):
        x, y, z = P.T
        P = np.stack([np.abs(x), y, z], 1)
        m = Melt(P)
        lip = .5 + .2 * step(.1, .78, z) - .02 * step(-.2, -.6, z)
        # like a bowl drawn out lengthwise: wider the higher it gets
        wide = .62 + .38 * step(0, .42, y)**.8
        plan = np.hypot(x / (.76 * wide), (z - .02) / (.84 * wide))
        ribs = np.cos(np.arctan2(np.abs(x), z + .75) * 20)
        shellc = blend(blend(hexc('#fff3e6'), hexc('#f29a8a'), .5 + .5 * ribs), hexc('#fff3e6'), step(.3, .05, y))
        side = (plan - 1) * .66 * wide - .016 * ribs
        d = np.maximum(np.maximum(side, y - lip), .05 - y)
        d = np.maximum(d, -np.maximum((plan - .87) * .66 * wide, .13 - y))
        m.add(d, blend(shellc, GOLD, step(-.03, -.018, y - lip)), .001)
        m.add(np.maximum(np.maximum(np.abs(x) - .56, np.abs(y - .28) - .15), np.abs(z + .24) - .2) - .03, hexc('#1f9296'), .02, .05)
        return m.done()
    carve(hull, (-.86, -.02, -.9), (.86, .8, .94), 3400, .018, mb, .16)
    lathe(mb, [(.5, 0), (.62, .02), (.6, .06), (.45, .09), (.3, .12)], 24, GOLD, at=(0, 0, 0))
    for s in (-1, 1):                           # waves that curl under the bow, a pearl in each
        for k, (z, r) in enumerate(((.62, .2), (.2, .16), (-.22, .13))):
            pts = [v3(s * (.5 + .03 * k), .1 + r * .9 + math.sin(t) * r * (1 - t / 9), z + math.cos(t) * r * (1 - t / 9)) for t in np.linspace(-1.9, 4.6, 22)]
            tube(mb, pts, [.05 * (1 - .75 * i / 21) for i in range(22)], 7, [mix(TEAL, hexc('#bfeee6'), i / 21) for i in range(22)], [(0, 0)] * 22)
            sphere(mb, pts[-1], .035, PEARL, 8)
    beads(mb, [v3(math.sin(a) * 1.03, .12 + math.cos(a) * 1.03 * (1 - .1 * abs(a) / 1.6), -.42 - .62 + .42 + .34 + .02) for a in np.linspace(-1.35, 1.35, 16)], .03)
    out(emit, 'rideShell', solid_gloss=mb)


def build_animals(emit, only=None):
    for name, (shape, lo, hi, tris, cloth, e, low, neck) in FIGURES.items():
        if only and name not in only:
            continue
        mb = MB()
        carve(shape, lo, hi, round(tris * .8), .0145, mb)
        tack(mb, shape, np.array(cloth), **{'Manta': dict(wide=.24, deep=.17), 'Clownfish': dict(wide=.235)}.get(name, {}))
        x, y, z, r, look = e
        for s in (-1, 1):
            eye(mb, (s * x, y, z), r, (s * look[0], look[1], look[2]), shape=shape)
        if neck:
            collar(mb, shape, neck[0], neck[1], neck[2])
        extras(name, mb)
        pole(mb, low)
        out(emit, f'ride{name}', solid_gloss=mb)
    if not only or 'Shell' in only:
        shell_chariot(emit)


# ------------------------------------------------------------------ plush sailors: sitting, the origin under them, looking to +Z
def penguin(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    back, belly = hexc('#33486b'), hexc('#fbf6ea')
    c = blend(back, belly, step(.02, .06, z - .5 * x**2 / .16 + .03 * np.sin(y * 6)))
    m.add(ell(P, (0, .27, 0), (.2, .28, .19)), c, .001)
    face = blend(back, belly, step(.03, .05, z) * step(.0, .03, .11 - np.hypot((np.abs(x) - .055) * 1.1, (y - .6) * .9)))
    m.add(ell(P, (0, .6, .01), (.165, .155, .155)), face, .05)
    m.add(ell(P, (0, .565, .16), (.05, .024, .06)), hexc('#ffa52b'), .01, .05)
    m.add(ell(P, (.1, .05, .2), (.075, .04, .13)), hexc('#ffa52b'), .015, .05)
    m.add(ell(P, (.2, .33, .1), (.045, .07, .17), rot_x(.5)), back, .03)
    return m.done()


def octopus(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    a, b = hexc('#e8667a'), hexc('#ffd3cb')
    m.add(ell(P, (0, .5, -.02), (.225, .25, .215)), blend(a, hexc('#c4465e'), step(.55, .75, y)), .001)
    m.add(ell(P, (0, .26, 0), (.16, .13, .15)), a, .08)
    for k in range(4):
        t = .35 + k * .72
        s, c = math.sin(t), math.cos(t)
        arm = bow([(s * .08, .2, c * .08, .07), (s * .2, .1, c * .2, .058), (s * .33, .05, c * .33, .046), (s * .4, .13, c * .4, .034), (s * .36, .2, c * .36, .024)], 4)
        m.add(limb(P, arm), blend(b, a, step(.02, .07, y - .02)), .04)
    m.add(ell(P, (.125, .425, .15), (.036, .022, .024)), hexc('#ff9fae'), .01)
    return m.done()


def puffer(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    spots = np.sin(x * 33 + 1.4) * np.sin(z * 31) * np.sin(y * 27)
    top = blend(hexc('#ffc93c'), hexc('#d98a1e'), step(.3, .5, spots))
    m.add(ell(P, (0, .35, 0), (.3, .29, .29)), blend(hexc('#fff6df'), top, step(.24, .32, y + .1 * z)), .001)
    for u in np.linspace(.66, 2.4, 5):
        for w in np.linspace(0, math.pi, 6):
            d = np.array([math.sin(u) * math.sin(w), math.cos(u), -math.sin(u) * math.cos(w)])
            if d[2] > .72:
                continue
            p = np.array([0, .35, 0]) + d * .27
            q = p + d * .1
            m.add(limb(P, [(*p, .034), (*q, .012)]), hexc('#fff1c9'), .02, .1)
    m.add(fin(P, (.27, .33, .02), (.42, .4, -.06), .075, .025, (0, 1, 0)), hexc('#f0932b'), .02)
    m.add(fin(P, (0, .36, -.26), (0, .4, -.46), .09, .03, (0, 1, 0)), hexc('#f0932b'), .02)
    m.add(ell(P, (0, .3, .285), (.06, .04, .035)), hexc('#f59a7a'), .015, .05)
    m.add(ell(P, (.1, .06, .14), (.07, .05, .1)), hexc('#f0932b'), .03)
    return m.done()


def walrus(P):
    x, y, z = P.T
    P = np.stack([np.abs(x), y, z], 1)
    m = Melt(P)
    a = hexc('#a9745c')
    m.add(ell(P, (0, .27, -.01), (.24, .28, .21)), blend(a, hexc('#c99a80'), step(.06, .16, z)), .001)
    m.add(ell(P, (0, .6, .02), (.18, .165, .165)), a, .06)
    m.add(ell(P, (.055, .545, .16), (.075, .055, .06)), hexc('#e9cdb4'), .015, .1)
    m.add(ell(P, (0, .6, .19), (.036, .024, .022)), INK, .006, .05)
    m.add(limb(P, [(.05, .52, .18, .02), (.056, .43, .21, .017), (.058, .36, .2, .007)]), PEARL, .004, .05)
    m.add(ell(P, (.11, .05, .19), (.085, .045, .14)), hexc('#8d5e4a'), .03)
    m.add(limb(P, [(.19, .4, .05, .055), (.25, .28, .17, .05), (.2, .25, .28, .045)]), hexc('#8d5e4a'), .04)
    return m.done()


CREW = {
    'Penguin': (penguin, (-.3, -.02, -.24), (.3, .8, .36), (.06, .625, .15, .027), (0, .74, 0)),
    'Octopus': (octopus, (-.46, -.03, -.46), (.46, .78, .46), (.085, .5, .19, .042), (0, .72, -.03)),
    'Puffer': (puffer, (-.46, -.02, -.5), (.46, .75, .4), (.125, .44, .235, .05), (0, .62, -.02)),
    'Walrus': (walrus, (-.33, -.02, -.25), (.33, .8, .38), (.08, .64, .155, .024), (0, .745, .01)),
}


def cap(mb, at, r=.12):
    """A sailor's round cap with a ribbon."""
    M = rot_z(.16) @ rot_x(-.1)
    at = np.array(at, float)
    lathe(mb, [(r * .9, -.015), (r * .95, .035), (r * 1.25, .06), (r * 1.22, .078), (r * .6, .095), (.002, .1)], 16, PEARL, at=at, cols=[NAVY, NAVY, PEARL, (1, 1, 1), (1, 1, 1), (1, 1, 1)], M=M)
    sphere(mb, at + M @ v3(0, .105, 0), .022, CORAL, 7)
    for s in (0, 1):
        a = at + M @ v3(.01 + .02 * s, 0, -r * .92)
        tube(mb, [a, a + v3(.02 * s, -.05, -.02), a + v3(.03 * s - .01, -.11, -.02)], [.01, .013, .009], 4, [NAVY] * 3, [(0, 0)] * 3, squash=[(1, .3)] * 3)


def scarf(mb, shape, y):
    collar(mb, shape, (0, y, 0), (0, 1, -.1), CORAL, .026, .34, count=0)


def build_crew(emit):
    for name, (shape, lo, hi, e, top) in CREW.items():
        mb = MB()
        carve(shape, lo, hi, 2600, .0135, mb)
        x, y, z, r = e
        for s in (-1, 1):
            eye(mb, (s * x, y, z), r, (s * .28, .05, 1), INK, shape)
        if name in ('Penguin', 'Walrus'):
            scarf(mb, shape, .455)
        cap(mb, top)
        out(emit, f'crew{name}', solid=mb)


if __name__ == '__main__':
    import os
    import sys
    from kit import export_glb, reset_scene
    reset_scene()
    OBJ = []
    build_animals(lambda name, kind, lod, mb, **kw: OBJ.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw)), sys.argv[2].split(',') if len(sys.argv) > 2 else None)
    if 'crew' in sys.argv:
        build_crew(lambda name, kind, lod, mb, **kw: OBJ.append(mb.to_object(f'{name}__{kind}__lod{lod}', **kw)))
    export_glb(sys.argv[1], OBJ)
