"""Games people play indoors: the billiard table every building shares, and the loose pieces the game itself moves.

`billiard_table` is an ordinary kit item. The cue, the darts and the rods of the table football are drawn by
src/game/parlour, not placed by a building: they go into games_kit.glb (python tools/villa/build_kit.py --own games).
The sizes in POOL and FOOS are those of src/game/parlour/pool.ts and foos.ts: change them together.
"""
import math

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
