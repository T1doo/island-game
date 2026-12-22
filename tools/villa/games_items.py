"""Games people play indoors: the billiard table every building shares, and the loose pieces the game itself moves.

`billiard_table` is an ordinary kit item. The cue, the darts and the rods of the table football are drawn by
src/game/parlour, not placed by a building: they go into games_kit.glb (python tools/villa/build_kit.py --own games).
The sizes in POOL and FOOS are those of src/game/parlour/pool.ts and foos.ts: change them together.
"""
import math
import os

import bpy  # noqa: F401  (before bmesh, which it brings along)
import bmesh

from kit import item

# playing area between the cushion noses, height of the cloth, pockets: centre beyond the nose line, radius of the hole
POOL = dict(x=1.12, z=0.56, bed=0.79, top=0.83, corner=0.028, side=0.05, hole=0.062, mouth=0.088, middle=0.068)
# height of the rods, how far one man stands from the next on a rod of that many, how far that rod slides
FOOS = dict(rod=0.84, foot=0.132, step={1: 0.0, 2: 0.28, 3: 0.19, 5: 0.115}, slide={1: 0.12, 2: 0.14, 3: 0.12, 5: 0.08})
LOOSE = ['pool_cue', 'pool_chalk', 'dart_a', 'dart_b', 'foos_ball'] + [f'foos_{n}{t}' for t in 'ab' for n in (1, 2, 3, 5)]


@item('billiard_table')
def billiard_table(k):
    """Pool table 2.6 x 1.44 m: walnut rails with inlaid sights, cut cushions, leather-lined pockets, turned legs."""
    P = POOL
    W, D, bed, top = 1.3, 0.72, P['bed'], P['top']
    bx, bz = P['x'] + 0.045, P['z'] + 0.045                    # the back of the cushions
    r = P['hole'] + 0.004
    cx, cz, sz = P['x'] + P['corner'], P['z'] + P['corner'], P['z'] + P['side']

    def outer(px, pz, dx, dz, rc=0.05):
        """From a point the way (dx, dz) to the rounded outer edge."""
        t = min((W - abs(px)) / abs(dx) if abs(dx) > 1e-6 and px * dx >= 0 else 9, (D - abs(pz)) / abs(dz) if abs(dz) > 1e-6 and pz * dz >= 0 else 9)
        x, z = px + dx * t, pz + dz * t
        ex, ez = abs(x) - (W - rc), abs(z) - (D - rc)
        if ex > 0 and ez > 0:
            h = math.hypot(ex, ez)
            x, z = math.copysign(W - rc + ex / h * rc, x), math.copysign(D - rc + ez / h * rc, z)
        return x, z
    # once round the inside of the rails: along the cushions and round the back of every pocket, each point with its partner outside
    inside, outside, arcs = [], [], []

    def arc(px, pz, a0, a1, b0, b1, n=14):
        """Round the back of a pocket from angle a0 to a1; the partners outside fan out from b0 to b1."""
        pts = []
        for i in range(n + 1):
            a, b = a0 + (a1 - a0) * i / n, b0 + (b1 - b0) * i / n
            pts.append((px + math.cos(a) * r, pz + math.sin(a) * r))
            inside.append(pts[-1])
            outside.append(outer(px, pz, math.cos(b), math.sin(b)))
        arcs.append((px, pz, pts))
    aside, along, across, q = math.asin((bz - sz) / r), math.acos((bx - cx) / r), math.asin((bz - cz) / r), math.pi / 2
    arc(cx, cz, -along, math.pi - across, -0.22 * q, 1.22 * q)
    arc(0, sz, aside, math.pi - aside, q * 0.55, q * 1.45)
    arc(-cx, cz, across, math.pi + along, 0.78 * q, 2.22 * q)
    arc(-cx, -cz, math.pi - along, 2 * math.pi + across, 1.78 * q, 3.22 * q)
    arc(0, -sz, math.pi + aside, 2 * math.pi - aside, q * 2.55, q * 3.45)
    arc(cx, -cz, math.pi - across, 2 * math.pi + along, 2.78 * q, 4.22 * q)
    inside.append(inside[0])
    outside.append(outside[0])
    up = lambda pts, y, m=0.0: [(x + (math.copysign(m, x) if abs(x) > W - 0.06 else 0), y, z + (math.copysign(m, z) if abs(z) > D - 0.06 else 0)) for x, z in pts]
    k.strip([up(outside, 0.7), up(outside, top - 0.012), up(outside, top - 0.004, -0.003), up(outside, top, -0.011), up(inside, top), up(inside, bed - 0.03)], 'walnut')
    # the slate under its cloth, cut round the pockets
    hole = P['hole']
    edge = []
    for (px, pz, pts) in arcs:
        q = []
        for (x, z) in pts:
            q.append((px + (x - px) * hole / r, pz + (z - pz) * hole / r))
        # the front half of the hole: from where the rail begins round through the bed
        a1 = math.atan2(q[-1][1] - pz, q[-1][0] - px)
        a0 = math.atan2(q[0][1] - pz, q[0][0] - px)
        while a0 > a1:
            a0 -= 2 * math.pi
        a1b = a1 - 2 * math.pi if a1 - a0 > 0 else a1
        span = (a0 - a1b)
        edge.append([(px + math.cos(a0 - span * i / 12) * hole, pz + math.sin(a0 - span * i / 12) * hole) for i in range(13)])
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, bed, z)) for e in edge for (x, z) in e][::-1])
    grid(bm, 0.12)
    k.emit(bm, 'baize', flat=True)
    for e, (px, pz, pts) in zip(edge, arcs):
        # the leather inside: all round the hole and down, open to the front where the cloth rolls over the slate
        ring = [(px + math.cos(i * math.pi / 14) * r, pz + math.sin(i * math.pi / 14) * r) for i in range(29)]
        lip = [(px + math.cos(i * math.pi / 14) * hole, pz + math.sin(i * math.pi / 14) * hole) for i in range(29)]
        k.strip([[(x, bed - 0.001, z) for x, z in lip][::-1], [(x, bed - 0.02, z) for x, z in lip][::-1], [(px + (x - px) * 0.8, bed - 0.17, pz + (z - pz) * 0.8) for x, z in ring][::-1]], 'black')
        k.cyl(px, bed - 0.172, pz, hole * 0.84, 0.004, 'black', seg=20)
        out = [(px + (x - px) * 0.985, z2) for (x, _), z2 in zip(pts, [pz + (z - pz) * 0.985 for _, z in pts])]
        k.tube([(x, top + 0.001, z) for x, z in out], 0.0065, 'leather_black', seg=8)
        k.strip([[(x, top, z) for x, z in out], [(x, bed - 0.03, z) for x, z in out]], 'leather_black')
        for (x, z) in (out[2], out[len(out) // 2], out[-3]):
            k.ball(x + (x - px) * 0.14, top + 0.001, z + (z - pz) * 0.14, 0.0045, 'brass', seg=8, sy=0.5)
    # cushions: a nose at the height that sends a ball back level, cloth down to the bed, ends cut to open the pockets
    n, h0, h1 = 0.045, bed + 0.026, bed + 0.037

    def cushion(a, b, cut_a, cut_b, inward):
        """Along the nose line a -> b (x, z); cut: how much longer the back is than the nose at either end."""
        d = ((b[0] - a[0]), (b[1] - a[1]))
        ln = math.hypot(*d)
        d = (d[0] / ln, d[1] / ln)
        at = lambda end, back: (((a if end == 0 else b)[0] + d[0] * ((-cut_a if end == 0 else cut_b) * back / n) - inward[0] * back), ((a if end == 0 else b)[1] + d[1] * ((-cut_a if end == 0 else cut_b) * back / n) - inward[1] * back))
        prof = [(n, top - 0.001), (0.018, bed + 0.041), (0.003, h1 + 0.001), (0.0, (h0 + h1) / 2), (0.003, h0 - 0.001), (0.02, bed)]
        rows = [[(at(e, bk)[0], y, at(e, bk)[1]) for e in (0, 1)] for bk, y in prof]
        k.strip(rows, 'baize')
        for e in (0, 1):
            q = [row[e] for row in rows] + [(at(e, n)[0], bed, at(e, n)[1])]
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(p) for p in (q if e == 0 else q[::-1])])
            k.emit(bm, 'baize', flat=True)
    X, Z, c, m = P['x'], P['z'], P['mouth'], P['middle']
    for sx in (-1, 1):
        for s in (-1, 1):
            a, b = (sx * m, s * Z), (sx * (X - c), s * Z)
            # keep the winding: seen from the table the nose runs from left to right
            if sx * s > 0:
                cushion(b, a, 0.04, 0.0, (0, -s))
            else:
                cushion(a, b, 0.0, 0.04, (0, -s))
        a, b = (sx * X, -Z + c), (sx * X, Z - c)
        cushion(a, b, 0.04, 0.04, (-sx, 0)) if sx > 0 else cushion(b, a, 0.04, 0.04, (-sx, 0))
    # sights let into the rails, the head string and the spots
    def sight(x, z):
        k.quad((x - 0.011, top + 0.0007, z), (x, top + 0.0007, z + 0.0065), (x + 0.011, top + 0.0007, z), (x, top + 0.0007, z - 0.0065), 'ceramic')
    for s in (-1, 1):
        for i in (1, 2, 3):
            for sx in (-1, 1):
                sight(sx * X * i / 4, s * 0.664)
        for z in (-Z / 2, 0, Z / 2):
            sight(s * 1.235, z)
    k.quad((-X / 2 - 0.001, bed + 0.0005, -Z + 0.002), (-X / 2 - 0.001, bed + 0.0005, Z - 0.002), (-X / 2 + 0.001, bed + 0.0005, Z - 0.002), (-X / 2 + 0.001, bed + 0.0005, -Z + 0.002), 'linen')
    for x in (-X / 2, X / 2):
        k.cyl(x, bed - 0.001, 0, 0.006, 0.0018, 'black', seg=14)
    # body: a moulded apron with a raised panel on every side, a brass plate, six turned legs
    k.box(-W + 0.055, 0.5, -D + 0.055, W - 0.055, 0.7, D - 0.055, 'walnut', r=0.012, seg=2)
    k.box(-W + 0.03, 0.672, -D + 0.03, W - 0.03, 0.702, D - 0.03, 'walnut', r=0.012, seg=3)
    k.box(-W + 0.04, 0.488, -D + 0.04, W - 0.04, 0.512, D - 0.04, 'walnut', r=0.01, seg=3)
    for s in (-1, 1):
        for sx in (-1, 1):
            k.box(sx * 0.62 - 0.44, 0.535, s * (D - 0.055) - 0.006, sx * 0.62 + 0.44, 0.65, s * (D - 0.055) + 0.006, 'walnut', r=0.005, seg=2)
        k.box(s * (W - 0.055) - 0.006, 0.535, -0.44, s * (W - 0.055) + 0.006, 0.65, 0.44, 'walnut', r=0.005, seg=2)
        k.box(-0.07, 0.565, s * (D - 0.05) - 0.004, 0.07, 0.62, s * (D - 0.05) + 0.004, 'brass', r=0.003, seg=1)
        for x in (-W + 0.2, 0, W - 0.2):
            z = s * (D - 0.17)
            k.box(x - 0.062, 0.43, z - 0.062, x + 0.062, 0.5, z + 0.062, 'walnut', r=0.008, seg=2)
            k.lathe([(0.052, 0.43), (0.062, 0.415), (0.05, 0.4), (0.042, 0.385), (0.06, 0.345), (0.066, 0.3), (0.056, 0.22), (0.04, 0.13), (0.036, 0.1), (0.05, 0.085), (0.05, 0.075), (0.038, 0.066), (0.055, 0.045), (0.06, 0.03), (0.055, 0.012)][::-1], 'walnut', x=x, z=z, seg=24)
            k.cyl(x, 0, z, 0.045, 0.013, 'brass', seg=20, bev=0.004)
    k.col(-W, 0, -D, W, top, D)


@item('pool_cue')
def pool_cue(k):
    """Cue 1.46 m long: the tip at the origin, the butt towards -z."""
    with k.push(pitch=90):
        k.lathe([(0.0, -0.001), (0.0042, -0.0016), (0.0059, -0.005), (0.006, -0.009)][::-1], 'navy', seg=16)
        k.lathe([(0.0061, -0.009), (0.0062, -0.03)][::-1], 'ceramic', seg=16)
        k.lathe([(0.0062, -0.03), (0.0066, -0.32), (0.0088, -0.6), (0.0102, -0.74)][::-1], 'oak', seg=16)
        k.lathe([(0.0106, -0.74), (0.0109, -0.744), (0.0109, -0.762), (0.0106, -0.766)][::-1], 'brass', seg=16)
        k.lathe([(0.0104, -0.766), (0.0118, -1.02)][::-1], 'walnut', seg=16)
        for i in range(4):          # points of light wood let into the butt
            a = i * math.pi / 2 + 0.4
            c, s = math.cos(a), math.sin(a)
            w = lambda y, rr, half: ((c * rr - s * half), y, (s * rr + c * half))
            k.quad(w(-1.02, 0.0113, -0.006), w(-1.02, 0.0113, 0.006), w(-0.8, 0.0108, 0.0004), w(-0.8, 0.0108, -0.0004), 'oak')
            k.quad(w(-1.02, 0.0113, 0.006), w(-1.02, 0.0113, -0.006), w(-0.8, 0.0108, -0.0004), w(-0.8, 0.0108, 0.0004), 'oak')
        k.lathe([(0.0121, -1.02), (0.0121, -1.026)][::-1], 'brass', seg=16)
        k.lathe([(0.0122, -1.026), (0.0131, -1.3)][::-1], 'leather_black', seg=16)
        k.lathe([(0.0134, -1.3), (0.0134, -1.306)][::-1], 'brass', seg=16)
        k.lathe([(0.0132, -1.306), (0.0142, -1.435)][::-1], 'walnut', seg=16)
        k.lathe([(0.0142, -1.435), (0.0138, -1.455), (0.0095, -1.46), (0, -1.46)][::-1], 'rubber', seg=16)


@item('pool_chalk')
def pool_chalk(k):
    k.box(-0.011, 0, -0.011, 0.011, 0.019, 0.011, 'paint_teal', r=0.0012, seg=1)
    k.lathe([(0.0, 0.0168), (0.004, 0.0172), (0.0088, 0.0198), (0.0098, 0.0202)], 'navy', seg=16, close=False)


def _dart(k, flight):
    """The point at the origin, looking along +z."""
    with k.push(pitch=90):
        k.lathe([(0.0011, -0.034), (0.001, -0.008), (0.0, 0.0)], 'steel', seg=8)
        prof = [(0.0018, -0.034), (0.0031, -0.038)]
        for i in range(9):          # the knurled barrel
            y = -0.041 - i * 0.0046
            prof += [(0.0036, y), (0.0036, y - 0.0026), (0.0031, y - 0.003), (0.0031, y - 0.0042)]
        prof += [(0.0032, -0.086), (0.0022, -0.09)]
        k.lathe(prof[::-1], 'brass', seg=12)
        k.lathe([(0.0022, -0.09), (0.0026, -0.1), (0.0021, -0.128), (0.0024, -0.136), (0.0012, -0.139)][::-1], 'black', seg=10)
        for i in range(4):
            a = i * math.pi / 2 + math.pi / 4
            c, s = math.cos(a), math.sin(a)
            q = [(0.001, -0.118), (0.0095, -0.128), (0.0185, -0.142), (0.019, -0.156), (0.013, -0.163), (0.001, -0.163)]
            for f in (1, -1):
                bm = bmesh.new()
                pts = [(c * rr - s * 0.0002 * f, y, s * rr + c * 0.0002 * f) for rr, y in q]
                bm.faces.new([bm.verts.new(p) for p in (pts if f < 0 else pts[::-1])])
                k.emit(bm, flight, flat=True)


@item('dart_a')
def dart_a(k):
    _dart(k, 'paint_teal')


@item('dart_b')
def dart_b(k):
    _dart(k, 'paint_coral')


@item('foos_ball')
def foos_ball(k):
    k.ball(0, 0, 0, 0.017, 'ceramic', seg=24)


def foos_man(k, z, shirt):
    """One little footballer hanging from the rod, facing +x, his boot at the end of a straight leg."""
    y0 = -FOOS['foot']
    with k.push(0, 0, z):
        # shirt with shoulders, collar and arms held to the sides; the rod goes through the chest
        ring = [(0.0105, 0.0125, -0.038), (0.0115, 0.0145, -0.02), (0.0125, 0.0165, 0.0), (0.0125, 0.0182, 0.014), (0.0105, 0.0175, 0.022), (0.006, 0.009, 0.0268), (0.0045, 0.005, 0.0285)]
        rows = [[(math.cos(a) * rx, y, -math.sin(a) * rz) for a in (i * math.pi / 8 for i in range(17))] for rx, rz, y in ring]
        k.strip(rows, shirt)
        for s in (-1, 1):
            k.tube([(0.0, 0.016, s * 0.0165), (0.001, 0.002, s * 0.0205), (0.003, -0.014, s * 0.0195)], 0.0046, shirt, seg=8)
            k.tube([(0.003, -0.014, s * 0.0195), (0.006, -0.03, s * 0.0168)], 0.0036, 'paint_cream', seg=8)
        k.cyl(0, 0.026, 0, 0.0045, 0.008, 'paint_cream', seg=10)
        k.ball(0, 0.0415, 0, 0.0108, 'paint_cream', seg=14, sy=1.12)
        k.ball(-0.0016, 0.0448, 0, 0.0112, 'walnut', seg=14, sy=0.92)
        # shorts, legs together, socks and one broad boot to strike with
        rows = [[(math.cos(a) * rx, y, -math.sin(a) * rz) for a in (i * math.pi / 8 for i in range(17))] for rx, rz, y in ((0.0102, 0.014, -0.062), (0.0108, 0.0142, -0.05), (0.0108, 0.013, -0.036))]
        k.strip(rows, 'white')
        k.box(-0.0072, y0 + 0.032, -0.0108, 0.0072, -0.058, 0.0108, 'paint_cream', r=0.005, seg=2)
        k.box(-0.0078, y0 + 0.016, -0.0115, 0.0078, y0 + 0.04, 0.0115, shirt, r=0.005, seg=2)
        k.box(-0.0105, y0, -0.0135, 0.0125, y0 + 0.021, 0.0135, 'black', r=0.0045, seg=2)


def _rod(k, men, shirt):
    """A rod along z at the origin, its grip towards +z; the men hang down and face +x."""
    step, slide = FOOS['step'][men], FOOS['slide'][men]
    far, grip = 0.37 + slide + 0.035, 0.37 + slide + 0.012
    k.tube([(0, 0, -far), (0, 0, grip + 0.01)], 0.0065, 'chrome', seg=12)
    with k.push(pitch=90):
        k.lathe([(0.009, -far - 0.012), (0.0105, -far - 0.008), (0.0105, -far + 0.006), (0.0068, -far + 0.01)], 'rubber', seg=14)
        k.lathe([(0.0066, grip), (0.0125, grip + 0.004), (0.0145, grip + 0.02), (0.0135, grip + 0.045), (0.0145, grip + 0.085), (0.0165, grip + 0.108), (0.0145, grip + 0.12), (0.0, grip + 0.122)], 'walnut', seg=18)
        k.lathe([(0.0067, grip - 0.004), (0.0105, grip - 0.003), (0.0105, grip + 0.004), (0.0067, grip + 0.005)], 'brass', seg=14)
        h = (men - 1) / 2 * step
        for z in ((-h - 0.034, h + 0.022) if men > 1 else (-0.034, 0.022)):
            k.lathe([(0.0066, z), (0.0112, z + 0.001), (0.0112, z + 0.011), (0.0066, z + 0.012)], 'rubber', seg=14)
    for i in range(men):
        foos_man(k, (i - (men - 1) / 2) * step, shirt)


for _t, _shirt in (('a', 'paint_teal'), ('b', 'paint_coral')):
    for _n in (1, 2, 3, 5):
        item(f'foos_{_n}{_t}')(lambda k, men=_n, shirt=_shirt: _rod(k, men, shirt))


# ---------------------------------------------------------------- numerals bent from wire, for the dartboard
STROKES = {
    '0': [[(0, 1), (0, 3), (1, 4), (2, 3), (2, 1), (1, 0), (0, 1)]], '1': [[(0.4, 3.2), (1, 4), (1, 0)]], '2': [[(0, 3), (1, 4), (2, 3), (0, 0), (2, 0)]],
    '3': [[(0, 4), (2, 4), (0.9, 2.5), (2, 1.3), (1, 0), (0, 0.7)]], '4': [[(1.5, 0), (1.5, 4), (0, 1.2), (2, 1.2)]], '5': [[(2, 4), (0.2, 4), (0.1, 2.3), (1.2, 2.5), (2, 1.3), (1.1, 0), (0, 0.5)]],
    '6': [[(1.7, 4), (0.3, 2.2), (0, 1), (1, 0), (2, 1), (1.2, 2.1), (0.2, 1.7)]], '7': [[(0, 4), (2, 4), (0.7, 0)]],
    '8': [[(1, 2.1), (0.1, 3.1), (1, 4), (1.9, 3.1), (1, 2.1), (0, 1), (1, 0), (2, 1), (1, 2.1)]], '9': [[(1.8, 2.3), (0.8, 1.9), (0, 3), (1, 4), (2, 3), (1.7, 1.8), (0.3, 0)]],
}


def grid(bm, step, axes=(0, 2)):
    """Cut a flat sheet into squares, so that light and occlusion have places to be kept in."""
    for axis in axes:
        half = max(abs(v.co[axis]) for v in bm.verts)
        for i in range(-int(half / step), int(half / step) + 1):
            co, no = [0, 0, 0], [0, 0, 0]
            co[axis], no[axis] = i * step, 1
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-5)


def wire_number(k, text, cx, cy, z, h, mat='chrome', r=0.0011):
    s = h / 4
    width = len(text) * 2 + (len(text) - 1) * 0.9
    for i, ch in enumerate(text):
        for line in STROKES[ch]:
            k.tube([(cx + (i * 2.9 - width / 2 + x) * s, cy + (y - 2) * s, z) for x, y in line], r, mat, seg=5)


# ---------------------------------------------------------------- chess, Chinese chess, five in a row
# The boards as src/game/parlour/BoardGame.ts plays on them: distance of the lines (or of the middles of the squares),
# the height of the board, and how far the stools stand from the middle. Change them together.
BOARDS = dict(top=0.762, xiangqi=0.056, chess=0.058, gomoku=0.034, stool=0.76, seat=0.45, bowl=0.325)
PIECE = dict(xiangqi=1.19, chess=1.16, gomoku=1.17)                        # how much larger the pieces are than drawn below
XIANGQI = ('帥仕相傌俥炮兵', '將士象馬車砲卒')
LOOSE += [f'xq_{n}{t}' for t in 'ab' for n in range(1, 8)] + [f'chess_{n}{t}' for t in 'ab' for n in range(1, 7)] + ['go_a', 'go_b']
_FONTS = {}


def glyph(k, text, x, y, z, size, mat, turn=0.0, font='LXGWWenKaiTC-Bold.ttf', deep=0.0):
    """Written characters lying flat (read from +z), middle at (x, z); `deep` gives them sides that reach down."""
    path = os.path.join(os.environ.get('ATLAS_FONT_CACHE', '/tmp/fonts'), font)
    if path not in _FONTS:
        _FONTS[path] = bpy.data.fonts.load(path)
    cu = bpy.data.curves.new('glyph', 'FONT')
    cu.body, cu.font, cu.size, cu.resolution_u, cu.align_x = text, _FONTS[path], size, 2, 'CENTER'
    ob = bpy.data.objects.new('glyph', cu)
    bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    ys = [v.co.y for v in bm.verts]
    mid, xs = (min(ys) + max(ys)) / 2, [v.co.x for v in bm.verts]
    cx = (min(xs) + max(xs)) / 2
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    for v in bm.verts:
        a, b = v.co.x - cx, -(v.co.y - mid)
        v.co = (x + a * c + b * s, y, z - a * s + b * c)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    for f in bm.faces:
        if f.normal.y < 0:
            f.normal_flip()
    k.emit(bm, mat, flat=True)


def _line(k, x0, z0, x1, z1, y, w=0.0011, mat='ink_black'):
    """A line cut into a board: a flat strip between two points."""
    d = math.hypot(x1 - x0, z1 - z0)
    ux, uz = (x1 - x0) / d, (z1 - z0) / d
    px, pz = -uz * w / 2, ux * w / 2
    a, b, c, e = (x0 + px, y, z0 + pz), (x1 + px, y, z1 + pz), (x1 - px, y, z1 - pz), (x0 - px, y, z0 - pz)
    k.quad(a, b, c, e, mat)


def _board(k, hx, hz, y, mat, rim=None, step=0.045):
    """A flat board let into the table top, cut up so that its shading has somewhere to live."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in ((-hx, y, hz), (hx, y, hz), (hx, y, -hz), (-hx, y, -hz))])
    grid(bm, step)
    k.emit(bm, mat, flat=True)
    if rim:
        for (x0, z0, x1, z1) in ((-hx, hz, hx, hz), (hx, hz, hx, -hz), (hx, -hz, -hx, -hz), (-hx, -hz, -hx, hz)):
            _line(k, x0, z0, x1, z1, y + 0.0003, 0.005, rim)


def _xiangqi_lines(k, y, ink='ink_black', w=0.0012):
    s = BOARDS['xiangqi']
    X, Z = 4 * s, 4.5 * s
    for i in range(10):
        z = (i - 4.5) * s
        _line(k, -X, z, X, z, y, w, ink)
    for i in range(9):
        x = (i - 4) * s
        if i in (0, 8):
            _line(k, x, -Z, x, Z, y, w, ink)
        else:
            _line(k, x, -Z, x, -s / 2, y, w, ink)
            _line(k, x, s / 2, x, Z, y, w, ink)
    for d in (-1, 1):                                                       # the two palaces
        _line(k, -s, d * Z, s, d * (Z - 2 * s), y, w, ink)
        _line(k, s, d * Z, -s, d * (Z - 2 * s), y, w, ink)
    b = 0.0085
    for (x0, x1, z0, z1) in ((-X - b, X + b, Z + b, Z + b), (-X - b, X + b, -Z - b, -Z - b), (-X - b, -X - b, -Z - b, Z + b), (X + b, X + b, -Z - b, Z + b)):
        _line(k, x0, z0, x1, z1, y, 0.0028, ink)
    marks = [(f, r) for r in (3, 6) for f in (0, 2, 4, 6, 8)] + [(f, r) for r in (2, 7) for f in (1, 7)]
    for (f, r) in marks:                                                     # corners round the places of soldiers and cannons
        x, z = (f - 4) * s, (r - 4.5) * s
        for sx in (-1, 1):
            for sz in (-1, 1):
                if abs(x + sx * 0.004) > X:
                    continue
                q, l = 0.0038, 0.0095
                _line(k, x + sx * q, z + sz * q, x + sx * (q + l), z + sz * q, y, w, ink)
                _line(k, x + sx * q, z + sz * q, x + sx * q, z + sz * (q + l), y, w, ink)
    for (t, x, a) in (('楚', -2.6, 0), ('河', -1.5, 0), ('漢', 2.6, 180), ('界', 1.5, 180)):
        glyph(k, t, x * s, y + 0.0001, 0, 0.043, ink, turn=a)


def _ming_table(k, wood, half=0.4, top=0.76):
    """Square table with a waist, a scalloped apron and legs that end in a scroll."""
    h = half
    k.box(-h, top - 0.03, -h, h, top, h, wood, r=0.007, seg=2)
    k.box(-h + 0.03, top - 0.052, -h + 0.03, h - 0.03, top - 0.028, h - 0.03, wood)
    for (dx, dz) in ((0, 1), (1, 0), (0, -1), (-1, 0)):                      # apron: its lower edge swings up in the middle
        q = h - 0.02
        rows = [[], []]
        for i in range(25):
            t = -1 + i / 12
            drop = 0.062 + 0.03 * max(0.0, (abs(t) - 0.55) / 0.45) ** 1.5 + 0.007 * math.cos(t * math.pi * 3) * (abs(t) < 0.52)
            a = t * (q - 0.012)
            for row, y in ((rows[0], top - 0.029), (rows[1], top - 0.052 - drop)):
                row.append((dx * q + dz * a, y, dz * q - dx * a))
        k.strip([rows[1], rows[0]], wood)
        inner = [[(p[0] - dx * 0.018, p[1], p[2] - dz * 0.018) for p in row] for row in rows]
        k.strip(inner, wood)
        k.strip([inner[1], rows[1]], wood)
        for s in (-1, 1):                                                    # a stretcher that rises in two steps
            a0, a1, a2 = s * (h - 0.07), s * 0.17, s * 0.1
            P = lambda a, y: (dx * (h - 0.05) + dz * a, y, dz * (h - 0.05) - dx * a)      # noqa: E731
            k.tube([P(a0, 0.52), P(a1, 0.52), P(a2, 0.57), P(0, 0.57)], 0.0105, wood, seg=8, cap=False)
    for sx in (-1, 1):
        for sz in (-1, 1):
            for (y0, y1, w0, w1, o0, o1) in ((0.012, 0.05, 0.03, 0.021, 0.006, 0.0), (0.05, 0.62, 0.021, 0.026, 0.0, 0.0), (0.62, top - 0.05, 0.026, 0.034, 0.0, 0.004)):
                rows = []
                for (y, w, o) in ((y0, w0, o0), (y1, w1, o1)):
                    cx, cz = sx * (h - 0.05 + o), sz * (h - 0.05 + o)
                    c = 0.35
                    rows.append([(cx + a * w, y, cz + b * w) for a, b in ((-1 + c, -1), (1 - c, -1), (1, -1 + c), (1, 1 - c), (1 - c, 1), (-1 + c, 1), (-1, 1 - c), (-1, -1 + c), (-1 + c, -1))])
                k.strip([r[::-1] for r in rows], wood)
            k.ball(sx * (h - 0.04), 0.024, sz * (h - 0.04), 0.03, wood, sy=0.8, seg=14)
    k.col(-h, 0, -h, h, top, h)


def _drum_stool(k, z, wood, seat, x=0.0):
    """Round stool: a drum of bowed staves with rings of studs, and a cushion."""
    k.lathe([(0.15, 0.0), (0.158, 0.012), (0.158, 0.03), (0.15, 0.04)], wood, x=x, z=z, seg=28)
    k.lathe([(0.152, 0.385), (0.162, 0.397), (0.162, 0.415), (0.15, 0.422)], wood, x=x, z=z, seg=28)
    for i in range(8):
        a = i * math.tau / 8 + 0.2
        c, s = math.cos(a), math.sin(a)
        k.tube([(x + c * r, y, z + s * r) for r, y in ((0.143, 0.03), (0.178, 0.12), (0.19, 0.21), (0.178, 0.3), (0.145, 0.395))], 0.0125, wood, seg=8)
    k.lathe([(0.169, 0.198), (0.178, 0.2), (0.178, 0.22), (0.169, 0.222)], wood, x=x, z=z, seg=28)
    for y in (0.021, 0.406):
        for i in range(20):
            a = i * math.tau / 20
            k.ball(x + math.cos(a) * 0.16, y, z + math.sin(a) * 0.16, 0.0042, 'brass', seg=6)
    k.lathe([(0.145, 0.42), (0.162, 0.427), (0.164, 0.44), (0.15, 0.4495), (0.09, 0.4535), (0.0, 0.4545)], seat, x=x, z=z, seg=28)
    k.lathe([(0.1625, 0.429), (0.1655, 0.4335), (0.1625, 0.438)], 'ink_black' if seat == 'felt_red' else wood, x=x, z=z, seg=28, close=False)
    k.col(x - 0.16, 0, z - 0.16, x + 0.16, 0.45, z + 0.16)


@item('xiangqi_table')
def xiangqi_table(k):
    """Chinese chess: a waisted table with the board let into its top, two drum stools."""
    _ming_table(k, 'walnut')
    y = 0.7612
    _board(k, 0.25, 0.278, y, 'boxwood', rim='brass')
    _xiangqi_lines(k, BOARDS['top'] - 0.0004)
    for z in (-1, 1):
        _drum_stool(k, z * BOARDS['stool'], 'walnut', 'felt_red')


@item('xiangqi_stone')
def xiangqi_stone(k):
    """The same game out of doors: a round granite table on a ribbed foot, four stone drums."""
    S = 'concrete'
    k.lathe([(0.3, 0.0), (0.3, 0.05), (0.27, 0.065), (0.2, 0.12), (0.15, 0.24), (0.145, 0.42), (0.19, 0.56), (0.3, 0.65), (0.44, 0.682), (0.5, 0.69), (0.512, 0.705), (0.512, 0.742), (0.5, 0.758), (0.482, 0.7605)], S, seg=44, close=False)
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((math.cos(a) * 0.482, 0.7605, -math.sin(a) * 0.482)) for a in (i * math.tau / 44 for i in range(44))])
    grid(bm, 0.05)
    k.emit(bm, S, flat=True)
    for i in range(10):
        a = i * math.tau / 10
        k.tube([(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((0.262, 0.075), (0.165, 0.2), (0.146, 0.33), (0.168, 0.5), (0.285, 0.645))], 0.021, S, seg=8)
    k.lathe([(0.511, 0.717), (0.518, 0.7235), (0.511, 0.73)], S, seg=44, close=False)
    _board(k, 0.25, 0.278, 0.7612, 'travertine')
    _xiangqi_lines(k, BOARDS['top'] - 0.0004, w=0.0016)
    for i in range(4):
        x, z = (0, BOARDS['stool'], 0, -BOARDS['stool'])[i], (BOARDS['stool'], 0, -BOARDS['stool'], 0)[i]
        k.lathe([(0.145, 0.0), (0.155, 0.02), (0.158, 0.05), (0.176, 0.12), (0.186, 0.2), (0.186, 0.25), (0.176, 0.33), (0.158, 0.4), (0.155, 0.43), (0.145, 0.444), (0.12, 0.45), (0.0, 0.4515)], S, x=x, z=z, seg=30)
        for (y, r) in ((0.06, 0.16), (0.39, 0.161)):
            k.lathe([(r - 0.002, y - 0.006), (r + 0.005, y), (r - 0.002, y + 0.006)], S, x=x, z=z, seg=30, close=False)
            for j in range(16):
                a = j * math.tau / 16
                k.ball(x + math.cos(a) * (r + 0.004), y + (0.018 if y < 0.2 else -0.018), z + math.sin(a) * (r + 0.004), 0.0068, S, seg=6)
        k.col(x - 0.16, 0, z - 0.16, x + 0.16, 0.45, z + 0.16)
    k.col(-0.42, 0, -0.42, 0.42, 0.76, 0.42)


@item('chess_table')
def chess_table(k):
    """Chess: a square walnut top with a moulded edge on a turned pillar with three scrolled feet; two leather stools."""
    W = 'walnut'
    h = 0.4
    k.box(-h, 0.734, -h, h, 0.76, h, W, r=0.009, seg=3)
    k.box(-h + 0.022, 0.716, -h + 0.022, h - 0.022, 0.736, h - 0.022, W, r=0.006, seg=2)
    k.box(-h + 0.09, 0.672, -h + 0.09, h - 0.09, 0.718, h - 0.09, W, r=0.008, seg=2)
    k.lathe([(0.05, 0.2), (0.07, 0.21), (0.074, 0.24), (0.052, 0.262), (0.036, 0.28), (0.046, 0.3), (0.062, 0.36), (0.064, 0.41), (0.05, 0.48), (0.034, 0.54), (0.032, 0.58), (0.05, 0.6), (0.052, 0.615), (0.036, 0.63), (0.05, 0.65), (0.12, 0.674)], W, seg=28)
    k.lathe([(0.0655, 0.383), (0.0668, 0.387), (0.0655, 0.391)], 'brass', seg=28, close=False)
    k.lathe([(0.0, 0.16), (0.03, 0.163), (0.046, 0.18), (0.05, 0.2)], W, seg=28)
    for i in range(4):                                                       # feet: an S from the pillar to the floor
        a = i * math.pi / 2 + math.pi / 4
        c, s = math.cos(a), math.sin(a)
        k.tube([(c * r, y, s * r) for r, y in ((0.045, 0.25), (0.1, 0.262), (0.16, 0.235), (0.215, 0.165), (0.262, 0.085), (0.315, 0.045), (0.365, 0.038))], 0.026, W, seg=10, r_end=0.017)
        k.ball(c * 0.368, 0.036, s * 0.368, 0.026, W, seg=12)
        k.cyl(c * 0.368, 0.0, s * 0.368, 0.013, 0.012, 'brass', seg=12)
    s = BOARDS['chess']
    y = 0.7614
    for i in range(8):
        for j in range(8):
            x, z = (i - 4) * s, (j - 4) * s
            k.quad((x, y, z + s), (x + s, y, z + s), (x + s, y, z), (x, y, z), 'oak' if (i + j) % 2 else 'maple')      # a1 (near, left) is dark
    e = 4 * s
    for (x0, z0, x1, z1) in ((-e, e, e, e), (e, e, e, -e), (e, -e, -e, -e), (-e, -e, -e, e)):
        _line(k, x0 * 1.016, z0 * 1.016, x1 * 1.016, z1 * 1.016, y + 0.0003, 0.0036, 'brass')
        _line(k, x0 * 1.13, z0 * 1.13, x1 * 1.13, z1 * 1.13, 0.7604, 0.0016, 'brass')
    for z in (-1, 1):
        zc = z * BOARDS['stool']
        k.lathe([(0.165, 0.395), (0.172, 0.4), (0.172, 0.412), (0.165, 0.418)], W, z=zc, seg=32)
        k.lathe([(0.163, 0.417), (0.174, 0.427), (0.172, 0.442), (0.15, 0.452), (0.07, 0.4555), (0.0, 0.4545)], 'leather_tan', z=zc, seg=32)
        k.ball(0, 0.4545, zc, 0.009, 'leather_tan', sy=0.4, seg=10)
        for i in range(24):
            a = i * math.tau / 24
            k.ball(math.cos(a) * 0.1722, 0.4185, zc + math.sin(a) * 0.1722, 0.0036, 'brass', seg=6)
        for i in range(4):
            a = i * math.pi / 2 + math.pi / 4
            c, s2 = math.cos(a), math.sin(a)
            k.tube([(c * 0.135, 0.4, zc + s2 * 0.135), (c * 0.145, 0.3, zc + s2 * 0.145), (c * 0.165, 0.0, zc + s2 * 0.165)], 0.0165, W, seg=10, r_end=0.011)
            b = a + math.pi / 2
            k.tube([(c * 0.152, 0.17, zc + s2 * 0.152), (math.cos(b) * 0.152, 0.17, zc + math.sin(b) * 0.152)], 0.0075, 'brass', seg=8)
        k.col(-0.16, 0, zc - 0.16, 0.16, 0.45, zc + 0.16)
    k.col(-h, 0, -h, h, 0.76, h)


@item('gomoku_table')
def gomoku_table(k):
    """Five in a row (or go on a small board): the waisted table in pale oak, two turned bowls of stones."""
    _ming_table(k, 'oak')
    s = BOARDS['gomoku']
    _board(k, 0.258, 0.258, 0.7612, 'boxwood', rim='brass')
    y, h = BOARDS['top'] - 0.0004, 7 * s
    for i in range(15):
        t, w = -h + i * s, 0.0018 if i in (0, 14) else 0.0009
        _line(k, t, -h, t, h, y, w)
        _line(k, -h, t, h, t, y, w)
    for (a, b) in ((0, 0), (4, 4), (4, -4), (-4, 4), (-4, -4)):
        k.lathe([(0.0032, 0.0), (0.0, 0.0003)], 'ink_black', x=a * s, z=b * s, y=y, seg=12, close=False)
    for (sx, mat) in ((-1, 'ink_black'), (1, 'ceramic')):
        x = sx * BOARDS['bowl']
        k.lathe([(0.03, 0.0), (0.042, 0.004), (0.054, 0.02), (0.055, 0.035), (0.047, 0.05), (0.044, 0.05), (0.05, 0.034), (0.047, 0.02), (0.0, 0.012)], 'walnut', x=x, y=0.7605, seg=28, close=False)
        for q in range(24):
            a, r = q * 2.4, 0.037 * math.sqrt((q + 0.5) / 24)
            k.lathe([(0.0, 0.0), (0.009, 0.0008), (0.0122, 0.0034), (0.009, 0.006), (0.0, 0.0072)], mat, x=x + math.cos(a) * r, z=math.sin(a) * r, y=0.7605 + 0.036 + 0.007 * (1 - r / 0.037) + 0.002 * (q % 3), seg=12, close=False)
    for z in (-1, 1):
        _drum_stool(k, z * BOARDS['stool'], 'oak', 'teal_fabric')


# ---- the pieces, each standing on y = 0 with its front towards +z
def _xiangqi_piece(k, n, side):
    r, h = 0.0205, 0.0125
    k.lathe([(0.0, 0.0), (r - 0.0022, 0.0), (r - 0.0004, 0.0018), (r, h * 0.5), (r - 0.0004, h - 0.0018), (r - 0.0022, h), (r - 0.0042, h), (r - 0.0047, h - 0.0005), (0.0, h - 0.0005)], 'maple', seg=32, close=False)
    ink = 'ink_black' if side else 'ink_red'
    k.lathe([(r - 0.0051, h - 0.0004), (r - 0.0047, h - 0.0001), (r - 0.0043, h - 0.0001), (r - 0.0041, h + 0.0001)], ink, seg=32, close=False)
    glyph(k, XIANGQI[side][n - 1], 0, h - 0.0002, 0, 0.0245, ink)


def _knight(k, mat):
    """A horse's head: rings of points laid along its neck and down its nose, a comb of hair, ears, eyes."""
    #        middle (y, z)      half height across the way, half width, lean of the ring (degrees from level)
    ring = [((0.0225, -0.0008), 0.0128, 0.0118, 0), ((0.029, -0.0024), 0.0122, 0.0102, -6), ((0.037, -0.0042), 0.0122, 0.0086, -6), ((0.0455, -0.0044), 0.0124, 0.0076, 10), ((0.053, -0.0018), 0.0118, 0.0072, 38),
            ((0.0563, 0.0034), 0.0106, 0.0068, 66), ((0.0548, 0.0092), 0.0088, 0.0061, 92), ((0.0508, 0.0146), 0.007, 0.0052, 108), ((0.0468, 0.0186), 0.0062, 0.0049, 116), ((0.044, 0.0208), 0.0046, 0.004, 120)]
    rows = []
    for ((y, z), hh, w, lean) in ring:
        a = math.radians(lean)
        uy, uz = -math.sin(a), math.cos(a)                                   # across the way, in the plane of the head: from the mane to the throat
        rows.append([(math.cos(t) * w * (1 - 0.18 * max(0, math.sin(t))), y + uy * math.sin(t) * hh, z + uz * math.sin(t) * hh) for t in (i * math.tau / 20 for i in range(21))])
    k.strip([r[::-1] for r in rows], mat)
    y, z = ring[-1][0]
    k.ball(0, y + 0.0006, z - 0.0006, 0.0043, mat, seg=12, sx=0.95, sy=1.0)
    for s in (-1, 1):
        k.tube([(s * 0.0036, 0.0622, -0.0016), (s * 0.0045, 0.0672, -0.0024), (s * 0.0042, 0.0712, -0.0016)], 0.0026, mat, seg=8, r_end=0.0006)
        k.ball(s * 0.0059, 0.0545, 0.0072, 0.0017, 'brass', seg=8)
        k.ball(s * 0.0036, 0.0462, 0.0212, 0.001, 'ink_black', seg=6)
        k.tube([(s * 0.0044, 0.0432, 0.0165), (s * 0.0036, 0.0415, 0.0205)], 0.0007, 'ink_black', seg=5)
    for i in range(9):                                                       # the mane, lock by lock from the poll to the withers
        t = i / 8
        yy, zz = 0.0645 - 0.036 * t - 0.002 * t * t, -0.0088 - 0.0086 * math.sin(min(1, t * 1.35) * math.pi * 0.62)
        k.ball(0, yy, zz, 0.0046, mat, seg=10, sx=0.5, sy=0.95, sz=0.8)


def _chess_piece(k, n, side):
    m = 'ebony' if side else 'maple'
    f = (0, 0.82, 0.96, 0.96, 0.96, 1.08, 1.12)[n]                           # pawns stand on the smallest foot, the king on the largest
    foot = [(0.0, 0.0008), (0.0158, 0.0008), (0.0168, 0.002), (0.0168, 0.0052), (0.0156, 0.0068), (0.0148, 0.0074), (0.0152, 0.0088), (0.0142, 0.0108), (0.0118, 0.0124)]
    k.lathe([(0.0, 0.0), (0.0152 * f, 0.0), (0.0154 * f, 0.0009), (0.0, 0.0009)], 'baize', seg=24, close=False)
    foot = [(r * f, y * f) for r, y in foot]
    go = lambda pts, seg=30: k.lathe(foot + pts, m, seg=seg, close=False)      # noqa: E731
    if n == 1:
        go([(0.0072, 0.0165), (0.0054, 0.0225), (0.005, 0.0272), (0.0056, 0.0288), (0.0094, 0.0298), (0.0096, 0.0308), (0.0058, 0.0318)] + [(0.0082 * math.sin(a), 0.0385 - 0.0082 * math.cos(a)) for a in (0.75, 1.1, 1.57, 2.0, 2.45, 2.85, math.pi)])
    elif n == 2:
        go([(0.0118, 0.0135), (0.0112, 0.0165), (0.0124, 0.0185), (0.0134, 0.0202), (0.0134, 0.0218), (0.0118, 0.0228), (0.0, 0.0229)])
        _knight(k, m)
    elif n == 3:
        go([(0.0086, 0.0175), (0.0064, 0.0255), (0.0056, 0.034), (0.0058, 0.0385), (0.0098, 0.04), (0.01, 0.0412), (0.0064, 0.0425), (0.0066, 0.0438), (0.0084, 0.0465), (0.0092, 0.0505), (0.0084, 0.0555), (0.0056, 0.061), (0.0026, 0.0645), (0.0018, 0.0652), (0.0029, 0.067), (0.0026, 0.0688), (0.0, 0.0698)])
        k.box(-0.0004, 0.0525, 0.0032, 0.0016, 0.0625, 0.0088, 'ink_black')      # the cut in the mitre
    elif n == 4:
        go([(0.0106, 0.016), (0.0092, 0.0245), (0.0088, 0.0335), (0.0092, 0.0355), (0.0122, 0.0375), (0.0126, 0.039), (0.0126, 0.0425), (0.0092, 0.0425), (0.009, 0.0432), (0.0, 0.0432)])
        for i in range(6):
            a0, a1 = (i + 0.12) * math.tau / 6, (i + 0.88) * math.tau / 6
            ps = [a0 + (a1 - a0) * q / 5 for q in range(6)]
            P = lambda a, r, y: (math.cos(a) * r, y, math.sin(a) * r)      # noqa: E731
            k.strip([[P(a, 0.0126, 0.0424) for a in ps[::-1]], [P(a, 0.0126, 0.0484) for a in ps[::-1]], [P(a, 0.0092, 0.0484) for a in ps[::-1]], [P(a, 0.0092, 0.0424) for a in ps[::-1]]], m, flat=True)
            for a, q in ((a0, 1), (a1, -1)):
                pts = [P(a, 0.0092, 0.0424), P(a, 0.0126, 0.0424), P(a, 0.0126, 0.0484), P(a, 0.0092, 0.0484)]
                k.quad(*(pts if q < 0 else pts[::-1]), m)
    elif n == 5:
        go([(0.0098, 0.019), (0.0072, 0.03), (0.006, 0.043), (0.0062, 0.0492), (0.0108, 0.0508), (0.0112, 0.0522), (0.0072, 0.0538), (0.0068, 0.0556), (0.0078, 0.0585), (0.0096, 0.065), (0.0112, 0.0706), (0.0094, 0.0706), (0.0068, 0.0716), (0.0, 0.0736)])
        for i in range(9):
            a = i * math.tau / 9
            k.ball(math.cos(a) * 0.0102, 0.0712, math.sin(a) * 0.0102, 0.0021, m, seg=8)
        k.ball(0, 0.0758, 0, 0.0033, m, seg=12)
    else:
        go([(0.0104, 0.02), (0.0078, 0.032), (0.0064, 0.047), (0.0066, 0.0538), (0.0114, 0.0555), (0.0118, 0.057), (0.0076, 0.0586), (0.0072, 0.0605), (0.0084, 0.0645), (0.0106, 0.0725), (0.0112, 0.0748), (0.0104, 0.0762), (0.006, 0.0785), (0.0026, 0.0796), (0.0, 0.0797)])
        k.box(-0.0016, 0.0788, -0.0013, 0.0016, 0.0925, 0.0013, m, r=0.0005, seg=1)
        k.box(-0.0048, 0.0848, -0.0013, 0.0048, 0.088, 0.0013, m, r=0.0005, seg=1)


def _stone(k, _n, side):
    k.lathe([(0.0, 0.0), (0.0085, 0.0007), (0.0122, 0.0024), (0.0132, 0.0038), (0.0122, 0.0052), (0.0085, 0.0069), (0.004, 0.0075), (0.0, 0.0076)], 'ceramic' if side else 'ink_black', seg=24, close=False)


def _scaled(k, game, draw, n, side):
    with k.push(s=PIECE[game]):
        draw(k, n, side)


for _side, _t in enumerate('ab'):
    for _n in range(1, 8):
        item(f'xq_{_n}{_t}')(lambda k, n=_n, side=_side: _scaled(k, 'xiangqi', _xiangqi_piece, n, side))
    for _n in range(1, 7):
        item(f'chess_{_n}{_t}')(lambda k, n=_n, side=_side: _scaled(k, 'chess', _chess_piece, n, side))
    item(f'go_{_t}')(lambda k, side=_side: _scaled(k, 'gomoku', _stone, 0, side))
