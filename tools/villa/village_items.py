"""Things made for the residents' village (own kit: `build_kit.py --own village`). Names begin with `v_`."""
import math
import random

import bmesh

import kit
from kit import item, variant
from make_village_art import HOMES, uv


def bloom(k, x, y, z, r, petal, rnd, n=5, eye='lemon'):
    """A small open flower that looks up and a little to one side."""
    a0, tx, tz = rnd.random() * 6.28, rnd.uniform(-0.5, 0.5), rnd.uniform(-0.1, 0.8)
    for i in range(n):
        a, b, c = a0 + i * 2 * math.pi / n, a0 + (i + 0.42) * 2 * math.pi / n, a0 + (i - 0.42) * 2 * math.pi / n
        P = lambda q, w, up: (x + math.cos(q) * w, y + up - (math.cos(q) * tx + math.sin(q) * tz) * w, z + math.sin(q) * w)      # noqa: E731
        k.quad(P(a, 0.0, 0.0), P(c, r * 0.72, r * 0.2), P(a, r, r * 0.12), P(b, r * 0.72, r * 0.2), petal)
    k.ball(x, y + r * 0.1, z, r * 0.2, eye, seg=5)


def leaf(k, x, y, z, a, lean, L, w, mat='leaf'):
    """A pointed leaf that rises and bends over: two folded quads."""
    dx, dz, sx, sz = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
    P = lambda t, s, up: (x + dx * t * L + sx * s * w, y + up * L, z + dz * t * L + sz * s * w)                                 # noqa: E731
    h1, h2 = lean, lean * 1.15
    k.quad(P(0, 0, 0), P(0.5, -0.5, h1 + 0.08), P(1, 0, h2), P(0.5, 0, h1), mat)
    k.quad(P(0, 0, 0), P(0.5, 0, h1), P(1, 0, h2), P(0.5, 0.5, h1 + 0.08), mat)


@item('v_box_flowers')
def box_flowers(k, seed=1, petals=('petal_pink', 'petal_white', 'wool_red')):
    """What grows in half a metre of window box, some of it hanging over the edge."""
    rnd = random.Random(seed)
    for i in range(17):
        x, z = rnd.uniform(-0.24, 0.24), rnd.uniform(-0.07, 0.08)
        leaf(k, x, 0, z, rnd.random() * 6.28, rnd.uniform(0.5, 1.1), rnd.uniform(0.09, 0.15), 0.055, rnd.choice(('leaf', 'leaf_dark')))
    for i in range(5):                                             # trailing over the front
        x = rnd.uniform(-0.24, 0.24)
        for j in range(4):
            leaf(k, x + rnd.uniform(-0.02, 0.02), 0.02 - j * 0.055, 0.1 + 0.02 * min(j, 2), rnd.uniform(0.6, 2.5), -0.35, 0.075, 0.045, 'leaf')
    for i in range(9):
        front = i % 3 == 0
        bloom(k, rnd.uniform(-0.23, 0.23), rnd.uniform(0.0, 0.05) if front else rnd.uniform(0.1, 0.17), rnd.uniform(0.09, 0.13) if front else rnd.uniform(-0.06, 0.07), rnd.uniform(0.034, 0.048), rnd.choice(petals), rnd)


@item('v_box_bloom')
def box_bloom(k, seed=11, petals=('petal_pink', 'petal_white', 'wool_red', 'lemon')):
    """What opens when half a metre of window box has been watered: the game lets it grow out of the box."""
    rnd = random.Random(seed)
    for i in range(13):
        x, z, y = -0.23 + 0.46 * i / 12, rnd.uniform(-0.05, 0.11), rnd.uniform(0.08, 0.2)
        k.tube([(x * 0.85, 0.0, z * 0.6), (x, y - 0.004, z)], 0.0035, 'leaf', seg=4)
        bloom(k, x, y, z, rnd.uniform(0.045, 0.06), petals[i % len(petals)], rnd)
    for i in range(8):
        leaf(k, rnd.uniform(-0.23, 0.23), 0.02, rnd.uniform(-0.04, 0.09), rnd.random() * 6.28, rnd.uniform(0.5, 1.0), 0.13, 0.05, 'leaf')


variant('v_box_flowers_b', 'v_box_flowers', seed=5, petals=('petal_white', 'lemon', 'petal_white'))
variant('v_box_flowers_c', 'v_box_flowers', seed=9, petals=('wool_blue', 'petal_white', 'petal_pink'))


# ================================================================ helpers
kit.PICTURES.add('village_art')
ART, TOP, WOOD = 'village_art', 'larch_board', 'larch'
WARM = (1.0, 0.74, 0.46)


def paints(name, *colours, **kw):
    """The same thing in other paints: `v_chair` + `sea` = `v_chair_sea`."""
    for c in colours:
        variant(f'{name}_{c}', name, **{**kw, 'paint': 'white' if c == 'white' else f'paint_{c}'})


def tri(k, a, b, c, mat):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in (a, b, c)])
    k.emit(bm, mat)


def pic(k, x0, y0, x1, y1, z, name):
    """A picture from the sheet on an upright face that looks to +z."""
    u0, v0, u1, v1 = uv(name)
    k.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), ART, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def flat_pic(k, x0, z0, x1, z1, y, name):
    """The same lying on its back, its foot towards +z."""
    u0, v0, u1, v1 = uv(name)
    k.quad((x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), ART, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def disc_pic(k, x, y, r, z, name, seg=24, fit=0.97):
    """A round picture (a dial) that looks to +z."""
    u0, v0, u1, v1 = uv(name)
    pts, uvs = [], []
    for i in range(seg):
        a = i * 2 * math.pi / seg
        pts.append((x + math.cos(a) * r, y + math.sin(a) * r, z))
        uvs.append(((u0 + u1) / 2 + math.cos(a) * (u1 - u0) / 2 * fit, (v0 + v1) / 2 + math.sin(a) * (v1 - v0) / 2 * fit))
    for i in range(1, seg - 1, 2):                                     # (an even `seg`: quads that fan out from the first corner)
        c = [0, i, i + 1, i + 2]
        k.quad(*(pts[j % seg] for j in c), ART, uv=[uvs[j % seg] for j in c]) if i + 2 < seg else None


def frame(k, x0, y0, x1, y1, t=0.03, d=0.022, mat=WOOD):
    """Four bars round an opening, against a wall at z 0."""
    for (a, b, c, e) in ((x0 - t, y0 - t, x1 + t, y0), (x0 - t, y1, x1 + t, y1 + t), (x0 - t, y0, x0, y1), (x1, y0, x1 + t, y1)):
        k.box(a, b, 0.0, c, e, d, mat, r=0.003, seg=1)


def panel_door(k, x0, y0, x1, y1, z, paint, knob='brass', side=1):
    """A framed cupboard door on a front that looks to +z."""
    f = min(0.06, (x1 - x0) * 0.22, (y1 - y0) * 0.24)
    k.box(x0, y0, z, x1, y1, z + 0.012, paint)
    for (a, b, c, d) in ((x0, y0, x0 + f, y1), (x1 - f, y0, x1, y1), (x0 + f, y0, x1 - f, y0 + f), (x0 + f, y1 - f, x1 - f, y1)):
        k.box(a, b, z + 0.012, c, d, z + 0.022, paint, r=0.003, seg=1)
    if knob:
        k.ball((x1 - f / 2) if side > 0 else (x0 + f / 2), y0 + (y1 - y0) * (0.72 if y1 < 1.1 else 0.45), z + 0.034, 0.013, knob, seg=8)


def turned_leg(k, x, z, h, mat, r=0.028):
    k.lathe([(r * 0.62, 0), (r * 0.8, h * 0.05), (r * 0.62, h * 0.1), (r, h * 0.45), (r * 0.75, h * 0.66), (r * 1.15, h * 0.7), (r * 0.8, h * 0.74)], mat, x=x, z=z, seg=10)
    k.box(x - r, h * 0.74, z - r, x + r, h, z + r, mat, r=0.003, seg=1)


def plate(k, x, y, z, r, mat='ceramic', rim=None):
    k.lathe([(r * 0.55, 0), (r * 0.62, 0.004), (r, 0.018), (r * 0.97, 0.022), (r * 0.6, 0.009), (0, 0.008)], mat, x=x, y=y, z=z, seg=14, close=False)
    if rim:
        k.lathe([(r * 0.98, 0.0232), (r * 0.8, 0.0172)], rim, x=x, y=y, z=z, seg=14, close=False)


def mug(k, x, y, z, mat='stoneware', s=1.0):
    k.lathe([(0.03 * s, 0), (0.038 * s, 0.012 * s), (0.04 * s, 0.085 * s), (0.036 * s, 0.085 * s), (0.034 * s, 0.02 * s), (0, 0.02 * s)], mat, x=x, y=y, z=z, seg=12, close=False)
    k.tube([(x + 0.038 * s, y + 0.068 * s, z), (x + 0.064 * s, y + 0.06 * s, z), (x + 0.064 * s, y + 0.032 * s, z), (x + 0.038 * s, y + 0.024 * s, z)], 0.0052 * s, mat, seg=5)


def jar(k, x, y, z, r, h, inside, lid='brass'):
    """A full preserve jar in the colour of what is in it, with its lid."""
    k.lathe([(r * 0.92, 0), (r, 0.01), (r, h * 0.78), (r * 0.72, h * 0.9), (r * 0.72, h)], inside, x=x, y=y, z=z, seg=9)
    k.cyl(x, y + h, z, r * 0.8, h * 0.13, lid, seg=9)


def bottle(k, x, y, z, r, h, mat, cork='cork'):
    k.lathe([(r * 0.94, 0), (r, 0.01), (r, h * 0.56), (r * 0.34, h * 0.76), (r * 0.3, h * 0.94), (r * 0.38, h * 0.95), (r * 0.38, h)], mat, x=x, y=y, z=z, seg=10)
    k.cyl(x, y + h, z, r * 0.26, h * 0.06, cork, seg=7)


def pot(k, x, y, z, r, h, mat='terracotta'):
    k.lathe([(r * 0.7, 0), (r * 0.95, h * 0.8), (r * 1.06, h * 0.8), (r * 1.06, h), (r * 0.88, h), (r * 0.84, h * 0.86)], mat, x=x, y=y, z=z, seg=14, close=False)
    k.cyl(x, y + h * 0.82, z, r * 0.86, 0.006, 'soil', seg=12)


def coil(k, x, y, z, r, mat, turns=5, t=0.012, seed=1):
    """A coil of rope hanging on its peg at (x, y)."""
    rnd = random.Random(seed)
    for i in range(turns):
        q, o = r * rnd.uniform(0.86, 1.0), (i - turns / 2) * t * 1.5
        k.tube([(x + math.cos(a) * q, y - r * 1.2 + math.sin(a) * q * 1.25, z + o) for a in (j * 2 * math.pi / 16 + i for j in range(17))], t * 0.62, mat, seg=5, cap=False)


# ================================================================ the kitchen
@item('v_range', paint='white')
def cook_range(k, paint='white', pipe=2.66):
    """An enamelled range: ovens behind doors with brass bars, a black top with kettle and pot, its pipe up to the ceiling (back at -z)."""
    w, d, h = 1.0, 0.6, 0.88
    x0, z0, z1 = -w / 2, -d / 2, d / 2
    k.box(x0 + 0.03, 0.0, z0 + 0.03, -x0 - 0.03, 0.09, z1 - 0.06, 'black_metal')
    k.box(x0, 0.09, z0, -x0, h - 0.05, z1 - 0.01, paint, r=0.012)
    k.box(x0 - 0.015, h - 0.05, z0, -x0 + 0.015, h, z1 + 0.015, 'black_metal', r=0.008)
    for (a, b, ya, yb) in ((x0 + 0.05, -0.03, 0.42, 0.76), (x0 + 0.05, -0.03, 0.13, 0.38), (0.03, -x0 - 0.05, 0.3, 0.76), (0.03, -x0 - 0.05, 0.13, 0.26)):
        k.box(a, ya, z1 - 0.012, b, yb, z1 + 0.014, paint, r=0.01)
        k.box(a + 0.05, yb - 0.06, z1 + 0.03, b - 0.05, yb - 0.045, z1 + 0.045, 'brass', r=0.006)
        for x in (a + 0.06, b - 0.06):
            k.box(x - 0.008, yb - 0.06, z1 + 0.012, x + 0.008, yb - 0.045, z1 + 0.034, 'brass')
    k.tube([(x0 + 0.02, h - 0.03, z1 + 0.07), (-x0 - 0.02, h - 0.03, z1 + 0.07)], 0.011, 'brass', seg=8)
    for x in (x0 + 0.04, -x0 - 0.04):
        k.tube([(x, h - 0.03, z1 + 0.0), (x, h - 0.03, z1 + 0.07)], 0.008, 'brass', seg=6)
    k.pillow(-0.24, h - 0.2, z1 + 0.09, 0.2, 0.34, 0.02, 'towel_red', plump=0.6, n=3)
    for x in (-0.25, 0.22):
        k.cyl(x, h, -0.02, 0.15, 0.006, 'steel', seg=24)
    with k.push(0.22, h + 0.006, -0.02, yaw=-35):                      # kettle
        k.lathe([(0.1, 0), (0.115, 0.02), (0.105, 0.09), (0.06, 0.14), (0.045, 0.145), (0.045, 0.155), (0, 0.17)], 'paint_red', seg=18)
        k.ball(0, 0.18, 0, 0.013, 'black', seg=8)
        k.tube([(0.09, 0.05, 0), (0.15, 0.09, 0), (0.175, 0.135, 0)], 0.018, 'paint_red', seg=8, r_end=0.011)
        k.tube([(-0.075, 0.12, 0), (-0.07, 0.2, 0), (0, 0.235, 0), (0.07, 0.2, 0), (0.075, 0.12, 0)], 0.008, 'black', seg=6)
    with k.push(-0.25, h + 0.006, -0.02):                              # pot
        k.lathe([(0.1, 0), (0.12, 0.02), (0.12, 0.14), (0.127, 0.145)], 'paint_sea', seg=20)
        k.lathe([(0.127, 0.0), (0.1, 0.022), (0, 0.034)], 'paint_sea', y=0.146, seg=20)
        k.ball(0, 0.195, 0, 0.014, 'black', seg=8)
        for s in (-1, 1):
            k.tube([(s * 0.118, 0.11, -0.03), (s * 0.15, 0.115, 0), (s * 0.118, 0.11, 0.03)], 0.008, 'black', seg=5)
    k.cyl(0, h, z0 + 0.09, 0.065, pipe - h, 'black_metal', seg=14)
    for y in (h, h + 0.8, pipe - 0.03):
        k.cyl(0, y, z0 + 0.09, 0.075, 0.03, 'black_metal', seg=14, bev=0.005)
    k.col(x0, 0, z0, -x0, h, z1)


paints('v_range', 'sea', 'sage', 'mustard')


@item('v_sink', paint='white')
def sink(k, paint='white', w=1.1):
    """A deep white sink in a wooden top, a gingham curtain before the pipes, brass taps, plates drying (back at -z)."""
    d, h, x1 = 0.58, 0.88, w / 2
    for s in (-1, 1):
        k.box(s * x1, 0, -d / 2, s * (x1 - 0.045), h - 0.04, d / 2 - 0.03, paint, r=0.004, seg=1)
    k.box(-x1 + 0.04, 0.08, -d / 2, x1 - 0.04, 0.11, d / 2 - 0.05, TOP)
    k.box(-x1 + 0.04, h - 0.1, d / 2 - 0.05, x1 - 0.04, h - 0.04, d / 2 - 0.03, paint)
    k.box(-x1 - 0.02, h - 0.04, -d / 2, -0.28, h, d / 2, TOP, r=0.004, seg=1)
    k.box(0.28, h - 0.04, -d / 2, x1 + 0.02, h, d / 2, TOP, r=0.004, seg=1)
    k.box(-0.28, h - 0.04, -d / 2, 0.28, h, -d / 2 + 0.1, TOP)
    a, b, z0, z1 = -0.28, 0.28, -d / 2 + 0.1, d / 2 + 0.02             # the basin, open on top
    for (p, q, r, s) in ((a, z0, b, z0 + 0.03), (a, z1 - 0.03, b, z1), (a, z0 + 0.03, a + 0.03, z1 - 0.03), (b - 0.03, z0 + 0.03, b, z1 - 0.03)):
        k.box(p, h - 0.2, q, r, h + 0.012, s, 'ceramic', r=0.008)
    k.box(a + 0.02, h - 0.2, z0 + 0.02, b - 0.02, h - 0.17, z1 - 0.02, 'ceramic')
    k.cyl(0, h - 0.17, (z0 + z1) / 2, 0.022, 0.004, 'brass', seg=12)
    n, u = 15, uv('gingham')
    for side in (-1, 1):                                               # the curtain, in folds
        rows = [[(side * (0.02 + (x1 - 0.07) * i / n), y, d / 2 - 0.06 + 0.016 * math.sin(i * 2.1) * (1.25 - y * 0.7)) for i in range(n + 1)] for y in (0.13, 0.4, h - 0.1)]
        for (r0, r1, v0, v1) in ((rows[0], rows[1], 0.0, 0.42), (rows[1], rows[2], 0.42, 1.0)):
            for i in range(n):
                c = [r0[i], r0[i + 1], r1[i + 1], r1[i]]
                t = [(u[0] + (u[2] - u[0]) * (0.02 + 0.96 * f), u[1] + (u[3] - u[1]) * (0.02 + 0.96 * g)) for f, g in ((i / n, v0), ((i + 1) / n, v0), ((i + 1) / n, v1), (i / n, v1))]
                k.quad(*c[::side], ART, uv=t[::side], flat=False)
    for s in (-1, 1):
        k.cyl(s * 0.09, h, -d / 2 + 0.05, 0.014, 0.1, 'brass', seg=8)
        k.tube([(s * 0.09 - 0.03, h + 0.1, -d / 2 + 0.05), (s * 0.09 + 0.03, h + 0.1, -d / 2 + 0.05)], 0.007, 'brass', seg=6)
    k.tube([(0, h, -d / 2 + 0.05), (0, h + 0.2, -d / 2 + 0.05), (0, h + 0.26, -d / 2 + 0.09), (0, h + 0.25, -d / 2 + 0.17), (0, h + 0.2, -d / 2 + 0.19)], 0.012, 'brass', seg=8)
    with k.push(x1 - 0.13, h, 0.02):                                   # plates on edge
        k.box(-0.1, 0, -0.16, 0.1, 0.02, 0.16, WOOD, r=0.003, seg=1)
        for i in range(5):
            with k.push(0, 0.1, -0.12 + i * 0.055, pitch=82):
                plate(k, 0, 0, 0, 0.085, 'ceramic', 'paint_sea' if i % 2 else None)
    k.cyl(-x1 + 0.12, h, -0.12, 0.03, 0.13, 'glaze_celadon', seg=12, bev=0.005)
    k.cyl(-x1 + 0.12, h + 0.13, -0.12, 0.01, 0.03, 'brass', seg=8)
    k.box(-x1 + 0.08, h, 0.05, -x1 + 0.16, h + 0.028, 0.11, 'lemon', r=0.01)
    k.col(-x1 - 0.02, 0, -d / 2, x1 + 0.02, h, d / 2)


paints('v_sink', 'sea', 'sage', 'mustard', 'red')


@item('v_curtain')
def curtain(k, cloth='linen', long=1.15, s=1):
    """One curtain drawn to the left end of a window (`s` -1: to the right), hanging from a rod at its origin, tied back."""
    n, rows = 14, []
    for v, wide, off, amp in ((0.0, 0.34, 0.0, 0.016), (0.03, 0.34, 0.0, 0.02), (0.3, 0.32, -0.012, 0.024), (0.52, 0.22, -0.05, 0.02), (0.62, 0.15, -0.075, 0.013), (0.66, 0.15, -0.075, 0.013), (0.76, 0.21, -0.055, 0.02), (1.0, 0.27, -0.035, 0.026)):
        rows.append([(s * (off + wide * (i / n - 0.5)), 0.02 - v * long, amp * math.sin(i * 2.25 + v * 1.3)) for i in range(n + 1)])
    k.strip(rows, cloth), k.strip([r[::-1] for r in rows], cloth)
    y = 0.02 - 0.64 * long
    ring = [(s * (-0.075 + 0.082 * math.cos(a)), y + 0.012 * math.sin(a), 0.024 * math.sin(a)) for a in (i * math.pi / 5 for i in range(11))]
    k.tube(ring, 0.009, 'towel_sand' if cloth != 'sand_fabric' else 'linen', seg=5)
    for i in range(5):
        x = s * 0.34 * (i / 4 - 0.5)
        k.tube([(x, 0.0, 0.011), (x, 0.011, 0), (x, 0, -0.011), (x, -0.011, 0), (x, 0.0, 0.011)], 0.0025, 'black_metal', seg=4)


for _c, _m in (('linen', 'linen'), ('coral', 'coral_fabric'), ('teal', 'teal_fabric'), ('sand', 'sand_fabric'), ('sage', 'sage_fabric'), ('indigo', 'indigo')):
    for _l in (100, 115, 130):
        for _s, _e in ((1, ''), (-1, 'm')):
            variant(f'v_curtain_{_c}_{_l}{_e}', 'v_curtain', cloth=_m, long=_l / 100, s=_s)


def on_bread(k, w):
    k.box(-0.24, 0, -0.13, 0.16, 0.022, 0.15, 'oak', r=0.006, seg=1)
    k.box(-0.18, 0.022, -0.05, 0.08, 0.12, 0.06, 'food_bread', r=0.045, seg=4)
    for i in range(3):
        with k.push(0.105 + i * 0.024, 0.024, 0, roll=-14 - i * 16):
            k.box(0, 0, -0.045, 0.012, 0.085, 0.05, 'food_cream', r=0.005, seg=1)
    x = w / 2 - 0.16
    k.lathe([(0.06, 0), (0.1, 0.05), (0.115, 0.1), (0.106, 0.1), (0.09, 0.05), (0, 0.015)], 'glaze_white', x=x, z=-0.06, seg=18, close=False)
    for i, (a, z, m) in enumerate(((-0.04, 0, 'lemon'), (0.035, 0.03, 'lemon'), (0.02, -0.045, 'food_orange'), (0.0, 0.0, 'food_green'))):
        k.ball(x + a, 0.075 + (0.05 if i == 3 else 0), -0.06 + z, 0.038, m, seg=10)


def on_veg(k, w):
    k.box(-0.26, 0, -0.14, 0.14, 0.022, 0.16, 'oak', r=0.006, seg=1)
    for i in range(3):
        k.tube([(-0.2 + i * 0.06, 0.04, 0.1), (-0.19 + i * 0.05, 0.036, -0.06)], 0.018, 'food_orange', seg=8, r_end=0.004)
    for (x, z) in ((0.03, 0.05), (0.08, -0.04), (0.0, -0.05)):
        k.ball(x, 0.05, z, 0.032, 'tomato', seg=10, sy=0.85)
    k.box(-0.24, 0.024, -0.11, -0.02, 0.028, -0.075, 'steel')
    k.box(-0.02, 0.022, -0.105, 0.09, 0.04, -0.08, 'black', r=0.006, seg=1)
    pot(k, w / 2 - 0.13, 0, -0.1, 0.065, 0.11)
    rnd = random.Random(4)
    for i in range(16):
        leaf(k, w / 2 - 0.13 + rnd.uniform(-0.03, 0.03), 0.1, -0.1 + rnd.uniform(-0.03, 0.03), rnd.random() * 6.3, rnd.uniform(0.7, 1.6), rnd.uniform(0.07, 0.11), 0.05, 'leaf')


def on_juice(k, w):
    """A press for limes and what comes out of it."""
    x = -w / 2 + 0.2
    k.box(x - 0.09, 0, -0.1, x + 0.09, 0.025, 0.1, 'paint_red', r=0.008, seg=1)
    k.box(x - 0.018, 0.025, -0.08, x + 0.018, 0.36, -0.05, 'paint_red', r=0.006, seg=1)
    k.box(x - 0.022, 0.32, -0.08, x + 0.022, 0.36, 0.05, 'paint_red', r=0.006, seg=1)
    k.lathe([(0.012, 0.0), (0.02, 0.02), (0.055, 0.07), (0.05, 0.07), (0.0, 0.03)], 'steel', x=x, y=0.17, z=0.02, seg=14, close=False)
    k.lathe([(0.0, 0.0), (0.05, 0.045), (0.05, 0.06), (0.012, 0.065), (0.012, 0.11)], 'steel', x=x, y=0.235, z=0.02, seg=14, close=False)
    k.tube([(x + 0.02, 0.335, 0.0), (x + 0.16, 0.41, 0.06), (x + 0.24, 0.43, 0.09)], 0.009, 'steel', seg=6)
    k.ball(x + 0.24, 0.43, 0.09, 0.019, 'black', seg=8)
    k.cyl(x, 0.025, 0.02, 0.036, 0.1, 'food_orange', seg=14)
    for i, m in enumerate(('lemon', 'glaze_sky', 'food_berry', 'food_green')):
        bottle(k, x + 0.32 + i * 0.1, 0, -0.14 + 0.02 * (i % 2), 0.034, 0.24 + 0.03 * (i % 2), m)
    for i in range(3):
        k.ball(x + 0.36 + i * 0.066, 0.028, 0.12 - 0.02 * (i % 2), 0.03, 'food_green', seg=9)
    k.lathe([(0.03, 0), (0.036, 0.12), (0.033, 0.12), (0.028, 0.006), (0, 0.006)], 'glaze_sky', x=x + 0.6, z=0.1, seg=12, close=False)
    k.tube([(x + 0.6, 0.02, 0.1), (x + 0.63, 0.17, 0.11)], 0.003, 'paint_red', seg=5)


def on_spice(k, w):
    for i in range(6):
        jar(k, -w / 2 + 0.1 + i * 0.075, 0, -0.18, 0.03, 0.09, ('food_berry', 'lemon', 'soil', 'food_green', 'food_orange', 'food_choc')[i])
    x = w / 2 - 0.15
    k.lathe([(0.05, 0), (0.07, 0.02), (0.08, 0.1), (0.068, 0.1), (0.055, 0.03), (0, 0.025)], 'stoneware', x=x, z=-0.05, seg=16, close=False)
    k.tube([(x, 0.04, -0.05), (x + 0.06, 0.19, -0.02)], 0.016, 'stoneware', seg=8, r_end=0.012)
    k.box(-0.2, 0, -0.02, 0.14, 0.03, 0.2, 'oak', r=0.006, seg=1)
    with k.push(-0.03, 0.05, 0.09, yaw=14):                            # a fish that waits for the fire
        k.ball(0, 0, 0, 0.032, 'glaze_sky', seg=12, sx=3.6, sy=0.7)
        k.quad((0.1, 0.0, 0.0), (0.145, 0.003, 0.0), (0.16, 0.003, -0.045), (0.12, 0.002, -0.012), 'steel')
        k.quad((0.1, 0.0, 0.0), (0.12, 0.002, 0.012), (0.16, 0.003, 0.045), (0.145, 0.003, 0.0), 'steel')
        k.ball(-0.09, 0.012, 0.018, 0.005, 'black', seg=6)


ON = {'bread': on_bread, 'veg': on_veg, 'juice': on_juice, 'spice': on_spice}


@item('v_counter', paint='white', w=1.0)
def counter(k, paint='white', w=1.0, on='bread', doors=2):
    """Painted cupboards under a wooden top; `on` = what stands there (back at -z)."""
    d, h, x0 = 0.56, 0.88, -w / 2
    k.box(x0 + 0.02, 0, -d / 2, -x0 - 0.02, 0.09, d / 2 - 0.07, 'black')
    k.box(x0, 0.09, -d / 2, -x0, h - 0.04, d / 2 - 0.03, paint)
    k.box(x0 - 0.015, h - 0.04, -d / 2, -x0 + 0.015, h, d / 2 + 0.01, TOP, r=0.005, seg=1)
    for i in range(doors):
        a, b = x0 + 0.02 + (w - 0.04) * i / doors + 0.008, x0 + 0.02 + (w - 0.04) * (i + 1) / doors - 0.008
        k.box(a, 0.68, d / 2 - 0.03, b, 0.82, d / 2 - 0.012, paint, r=0.004, seg=1)
        k.ball((a + b) / 2, 0.75, d / 2 + 0.002, 0.013, 'brass', seg=8)
        panel_door(k, a, 0.12, b, 0.66, d / 2 - 0.03, paint, side=1 if i % 2 == 0 else -1)
    with k.push(0, h, 0):
        ON[on](k, w)
    k.col(x0, 0, -d / 2, -x0, h, d / 2)


paints('v_counter', 'sea', 'sage', 'mustard', 'red')
variant('v_counter_veg', 'v_counter', paint='paint_sea', on='veg')
variant('v_counter_veg_red', 'v_counter', paint='paint_red', on='veg')
variant('v_counter_juice', 'v_counter', paint='paint_mustard', w=1.2, on='juice', doors=3)
variant('v_counter_spice', 'v_counter', paint='paint_sage', w=1.3, on='spice', doors=3)


@item('v_dresser', paint='white')
def dresser(k, paint='white', w=1.15, h=1.95, seed=1, glaze='paint_sea'):
    """Cupboard below, open shelves above with plates on edge, mugs on hooks and jars (back at -z)."""
    rnd, d, x0 = random.Random(seed), 0.42, -w / 2
    k.box(x0, 0.06, -d / 2, -x0, 0.8, d / 2 - 0.022, paint)
    k.box(x0 + 0.03, 0, -d / 2 + 0.02, -x0 - 0.03, 0.06, d / 2 - 0.05, paint)
    k.box(x0 - 0.02, 0.8, -d / 2, -x0 + 0.02, 0.835, d / 2 + 0.01, TOP, r=0.004, seg=1)
    for i in range(2):
        a = x0 + 0.03 + i * (w / 2 - 0.02)
        b = a + w / 2 - 0.05
        panel_door(k, a, 0.09, b, 0.6, d / 2 - 0.022, paint, side=1 - 2 * i)
        k.box(a, 0.62, d / 2 - 0.022, b, 0.77, d / 2 - 0.004, paint, r=0.004, seg=1)
        k.ball((a + b) / 2, 0.695, d / 2 + 0.01, 0.013, 'brass', seg=8)
    zb, zs = -d / 2, -d / 2 + 0.24
    k.box(x0 + 0.02, 0.835, zb, -x0 - 0.02, h - 0.06, zb + 0.015, paint)
    for s in (-1, 1):
        k.box(s * (w / 2 - 0.015), 0.835, zb, s * (w / 2 - 0.04), h - 0.06, zs, paint)
    k.box(x0 - 0.015, h - 0.06, zb, -x0 + 0.015, h, zs + 0.035, paint, r=0.012, seg=1)
    for y in (1.16, 1.5):
        k.box(x0 + 0.04, y, zb + 0.015, -x0 - 0.04, y + 0.022, zs - 0.01, paint)
        n = int((w - 0.16) / 0.215)
        for i in range(n):
            with k.push(x0 + 0.16 + i * (w - 0.32) / (n - 1), y + 0.022 + 0.098, zb + 0.06, pitch=76):
                plate(k, 0, 0, 0, 0.1, 'ceramic', glaze if (i + (y > 1.3)) % 2 else 'paint_mustard')
        for i in range(6):
            x = x0 + 0.12 + i * (w - 0.24) / 5
            k.tube([(x, y, zs - 0.04), (x, y - 0.022, zs - 0.035), (x + 0.008, y - 0.03, zs - 0.03)], 0.003, 'brass', seg=5)
            with k.push(x - 0.016, y - 0.095, zs - 0.035, yaw=90 + rnd.uniform(-14, 14), roll=-8):
                mug(k, 0, 0, 0, rnd.choice(('ceramic', 'glaze_sky', 'glaze_celadon', 'stoneware')), 0.8)
    for i in range(3):
        jar(k, x0 + 0.13 + i * 0.13, 0.835, zb + 0.1, 0.052, rnd.uniform(0.13, 0.17), ('food_berry', 'food_orange', 'lemon')[(i + seed) % 3])
    k.lathe([(0.07, 0), (0.12, 0.06), (0.112, 0.06), (0, 0.012)], 'glaze_white', x=-x0 - 0.24, y=0.835, z=0.02, seg=18, close=False)
    for (px, pz, m) in ((-0.03, 0.0, 'food_orange'), (0.04, 0.02, 'lemon'), (0.0, -0.05, 'food_orange')):
        k.ball(-x0 - 0.24 + px, 0.885, 0.02 + pz, 0.037, m, seg=10)
    k.col(x0, 0, -d / 2, -x0, 0.835, d / 2)
    k.col(x0, 0.835, zb, -x0, h, zs)


paints('v_dresser', 'sea', 'sage', 'mustard', 'red', 'plum', seed=2)


# ================================================================ tables and seats
def laid_cloth(k, w, d):
    """A gingham cloth, a jug of flowers, two places laid."""
    flat_pic(k, -0.27, -0.27, 0.27, 0.27, 0.0022, 'gingham')
    k.lathe([(0.045, 0), (0.07, 0.05), (0.055, 0.13), (0.04, 0.16), (0.05, 0.19), (0.044, 0.19), (0.034, 0.16)], 'glaze_white', seg=16, close=False)
    k.tube([(0.05, 0.15, 0), (0.1, 0.14, 0), (0.095, 0.07, 0), (0.066, 0.05, 0)], 0.008, 'glaze_white', seg=6)
    rnd = random.Random(8)
    for i in range(9):
        a, r, y = rnd.random() * 6.28, rnd.uniform(0.02, 0.1), rnd.uniform(0.27, 0.36)
        k.tube([(math.cos(a) * 0.015, 0.15, math.sin(a) * 0.015), (math.cos(a) * r, y, math.sin(a) * r)], 0.0022, 'leaf', seg=4)
        bloom(k, math.cos(a) * r, y, math.sin(a) * r, 0.034, rnd.choice(('petal_white', 'lemon', 'petal_pink')), rnd)
        leaf(k, math.cos(a) * r * 0.5, 0.2, math.sin(a) * r * 0.5, a, 0.8, 0.09, 0.05)
    for s in (-1, 1):
        plate(k, s * (w / 2 - 0.23), 0.001, 0.0, 0.115, 'ceramic', 'paint_sea')
        mug(k, s * (w / 2 - 0.23), 0.0, -0.2, 'glaze_celadon')


def laid_play(k, w, d):
    """小鱼儿 draws here."""
    for (x, z, a, n) in ((-0.2, 0.06, 8, 'crayon_whale'), (0.28, -0.1, -14, 'crayon_home')):
        with k.push(x, 0.002, z, yaw=a):
            flat_pic(k, -0.19, -0.135, 0.19, 0.135, 0.001, n)
    rnd = random.Random(3)
    for i, m in enumerate(('paint_red', 'paint_sea', 'lemon', 'food_green', 'food_orange')):
        a, x, z = rnd.random() * 3, 0.06 + i * 0.05, 0.22 + rnd.uniform(-0.05, 0.05)
        k.tube([(x, 0.008, z), (x + math.cos(a) * 0.06, 0.008, z + math.sin(a) * 0.06)], 0.006, m, seg=6)
    x = -w / 2 + 0.18
    k.lathe([(0.035, 0), (0.038, 0.1), (0.034, 0.1), (0.03, 0.01)], 'glaze_amber', x=x, z=-0.24, seg=12, close=False)
    for i, m in enumerate(('paint_red', 'lemon', 'paint_sea', 'food_green', 'paint_plum', 'food_orange')):
        a = i * 1.05
        k.tube([(x + math.cos(a) * 0.012, 0.02, -0.24 + math.sin(a) * 0.012), (x + math.cos(a) * 0.035, 0.15, -0.24 + math.sin(a) * 0.035)], 0.005, m, seg=5)


def laid_plain(k, w, d):
    mug(k, -0.2, 0, 0.1, 'stoneware')
    k.box(0.1, 0, -0.12, 0.3, 0.003, 0.03, 'paint_sea')
    k.box(0.105, 0.003, -0.117, 0.297, 0.027, 0.027, 'paper')
    k.box(0.1, 0.027, -0.12, 0.3, 0.031, 0.03, 'paint_sea')


def laid_gear(k, w, d):
    """A map under a compass, a torch, a tin mug."""
    with k.push(-0.08, 0.001, 0.0, yaw=6):
        flat_pic(k, -0.33, -0.235, 0.33, 0.235, 0.001, 'map')
    k.cyl(0.1, 0.003, 0.05, 0.035, 0.014, 'brass', seg=18, bev=0.003)
    k.cyl(0.1, 0.017, 0.05, 0.029, 0.001, 'paper', seg=16)
    k.quad((0.075, 0.0195, 0.05), (0.1, 0.0195, 0.055), (0.125, 0.0195, 0.05), (0.1, 0.0195, 0.045), 'paint_red')
    mug(k, w / 2 - 0.16, 0, -0.18, 'steel')
    k.cyl(w / 2 - 0.36, 0.026, 0.24, 0.018, 0.15, 'black', seg=10, axis='x', bev=0.004)
    k.cyl(w / 2 - 0.4, 0.026, 0.24, 0.026, 0.04, 'paint_mustard', seg=12, axis='x', bev=0.004)


LAID = {'cloth': laid_cloth, 'play': laid_play, 'plain': laid_plain, 'gear': laid_gear}


@item('v_table', paint='white', w=1.4)
def table(k, paint='white', w=1.4, d=0.82, on='cloth'):
    """A country table: a board of planks on painted turned legs; `on` = what lies there."""
    h = 0.75
    k.box(-w / 2, h - 0.035, -d / 2, w / 2, h, d / 2, TOP, r=0.006, seg=1)
    for s in (-1, 1):
        k.box(-w / 2 + 0.08, h - 0.13, s * (d / 2 - 0.06) - 0.01, w / 2 - 0.08, h - 0.035, s * (d / 2 - 0.06) + 0.01, paint)
        k.box(s * (w / 2 - 0.07) - 0.01, h - 0.13, -d / 2 + 0.07, s * (w / 2 - 0.07) + 0.01, h - 0.035, d / 2 - 0.07, paint)
        for sz in (-1, 1):
            turned_leg(k, s * (w / 2 - 0.075), sz * (d / 2 - 0.075), h - 0.036, paint)
    if on:
        with k.push(0, h, 0):
            LAID[on](k, w, d)
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


paints('v_table', 'sea', 'sage', 'mustard', 'red')
variant('v_table_play', 'v_table', paint='paint_red', w=1.3, on='play')
variant('v_table_small', 'v_table', paint='paint_mustard', w=0.95, d=0.7, on='cloth')
variant('v_table_gear', 'v_table', paint='paint_plum', w=1.3, on='gear')
variant('v_desk', 'v_table', paint='white', w=1.0, d=0.58, on='plain')
variant('v_desk_sea', 'v_table', paint='paint_sea', w=1.0, d=0.58, on='plain')


@item('v_chair', paint='white')
def chair(k, paint='white'):
    """A ladder-back chair with a rush seat."""
    w, d, h = 0.44, 0.42, 0.45
    for sx in (-1, 1):
        x = sx * w / 2
        k.tube([(x, 0, d / 2), (x, h + 0.01, d / 2)], 0.017, paint, seg=8)
        k.tube([(x, 0, -d / 2 - 0.02), (x, h, -d / 2), (x * 0.98, 0.96, -d / 2 - 0.07)], 0.017, paint, seg=8)
        k.ball(x * 0.98, 0.97, -d / 2 - 0.07, 0.021, paint, seg=8)
        for y in (0.14, 0.28):
            k.tube([(x, y, d / 2), (x, y, -d / 2 - 0.01)], 0.009, paint, seg=6)
    for y in (0.18, 0.3):
        k.tube([(-w / 2, y, d / 2), (w / 2, y, d / 2)], 0.009, paint, seg=6)
    k.tube([(-w / 2, 0.22, -d / 2 - 0.01), (w / 2, 0.22, -d / 2 - 0.01)], 0.009, paint, seg=6)
    k.box(-w / 2 + 0.004, h - 0.03, -d / 2 + 0.004, w / 2 - 0.004, h + 0.008, d / 2 + 0.012, 'rattan', r=0.014)
    for y in (0.58, 0.72, 0.86):
        z = -d / 2 - 0.07 * (y - h) / (0.96 - h)
        bow = [math.sin(i / 6 * math.pi) for i in range(7)]
        lo, hi = ([(-w / 2 + 0.01 + (w - 0.02) * i / 6, y + dy + 0.012 * b * (1 if dy > 0 else 0.2), z - 0.022 * b) for i, b in enumerate(bow)] for dy in (-0.032, 0.032))
        off = lambda row: [(a, b, c - 0.012) for a, b, c in row]                                                                # noqa: E731
        k.strip([lo, hi], paint)
        k.strip([hi, off(hi)], paint)
        k.strip([off(hi), off(lo)], paint)
        k.strip([off(lo), lo], paint)
    k.seat('chair', 0, h + 0.008, d / 2, 0, '坐下')
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2)


paints('v_chair', 'sea', 'sage', 'mustard', 'red', 'plum')


@item('v_stool', paint='white')
def stool(k, paint='white', h=0.46, r=0.165):
    k.lathe([(0, h - 0.035), (r * 0.94, h - 0.035), (r, h - 0.026), (r, h - 0.006), (r * 0.94, h), (0, h - 0.003)], TOP, seg=20)
    for i in range(3):
        a = i * 2 * math.pi / 3 + 0.5
        b, q = a + 2 * math.pi / 3, 0.86
        k.tube([(math.cos(a) * r * 1.05, 0, math.sin(a) * r * 1.05), (math.cos(a) * r * 0.55, h - 0.03, math.sin(a) * r * 0.55)], 0.016, paint, seg=8)
        k.tube([(math.cos(a) * r * q, h * 0.38, math.sin(a) * r * q), (math.cos(b) * r * q, h * 0.38, math.sin(b) * r * q)], 0.009, paint, seg=6)
    k.seat('chair', 0, h, r - 0.02, 0, '坐下')
    k.col(-r, 0, -r, r, h, r)


paints('v_stool', 'sea', 'sage', 'mustard', 'red')


@item('v_rocker', paint='paint_sea')
def rocker(k, paint='paint_sea', cloth='wool_yellow'):
    """A rocking chair with a knitted blanket over its arm."""
    w, h = 0.54, 0.42
    for s in (-1, 1):
        x = s * w / 2
        k.tube([(x, 0.018 + 0.09 * (i / 2.5 - 1) ** 2, -0.45 + 0.17 * i) for i in range(6)], 0.017, paint, seg=7)
        for (z, y1) in ((0.24, 0.66), (-0.2, h)):
            k.tube([(x, 0.04, z), (x, y1, z)], 0.015, paint, seg=7)
        k.tube([(x, h - 0.06, -0.2), (x * 0.96, 1.08, -0.4)], 0.017, paint, seg=7)
        k.box(x - 0.032, 0.655, -0.27, x + 0.032, 0.678, 0.3, paint, r=0.009)
    for (y, z) in ((0.22, 0.24), (0.22, -0.2)):
        k.tube([(-w / 2, y, z), (w / 2, y, z)], 0.01, paint, seg=6)
    k.box(-w / 2, h - 0.03, -0.24, w / 2, h, 0.28, TOP, r=0.01)
    k.box(-w / 2 * 0.97, 1.02, -0.42, w / 2 * 0.97, 1.13, -0.385, paint, r=0.012)
    for i in range(6):
        x = -w / 2 + 0.07 + i * (w - 0.14) / 5
        k.tube([(x, h, -0.215), (x * 0.97, 0.75, -0.325), (x * 0.96, 1.03, -0.4)], 0.008, paint, seg=6)
    k.pillow(0, h + 0.03, 0.02, w - 0.08, 0.46, 0.08, cloth, pitch=90, plump=0.6, n=4)
    k.pillow(w / 2 + 0.006, 0.57, 0.02, 0.3, 0.28, 0.085, 'wool_red', yaw=90, plump=0.8, n=4)
    k.seat('chair', 0, h + 0.06, 0.24, 0, '坐下')
    k.col(-w / 2, 0, -0.24, w / 2, h, 0.28)


@item('v_settee', paint='white')
def settee(k, paint='white', cloth='linen', pads=('wool_yellow', 'wool_blue'), w=1.5):
    """A small wooden settee with a long cushion."""
    d, h = 0.62, 0.36
    for s in (-1, 1):
        x = s * (w / 2 - 0.03)
        k.box(x - 0.03, 0, d / 2 - 0.07, x + 0.03, 0.62, d / 2 - 0.01, paint, r=0.006, seg=1)
        k.box(x - 0.03, 0, -d / 2, x + 0.03, 0.88, -d / 2 + 0.06, paint, r=0.006, seg=1)
        k.box(x - 0.045, 0.62, -d / 2 + 0.06, x + 0.045, 0.65, d / 2 + 0.01, paint, r=0.01)
        k.box(x - 0.02, h - 0.1, -d / 2 + 0.06, x + 0.02, h, d / 2 - 0.07, paint)
        for i in range(3):
            z = -d / 2 + 0.16 + i * 0.13
            k.box(x - 0.012, h, z - 0.02, x + 0.012, 0.62, z + 0.02, paint)
    k.box(-w / 2 + 0.06, h - 0.1, -d / 2 + 0.02, w / 2 - 0.06, h, d / 2 - 0.02, paint)
    k.box(-w / 2 + 0.06, 0.8, -d / 2 + 0.005, w / 2 - 0.06, 0.88, -d / 2 + 0.05, paint, r=0.01)
    n = round(w / 0.13)
    for i in range(1, n):
        x = -w / 2 + 0.06 + (w - 0.12) * i / n
        k.box(x - 0.02, h, -d / 2 + 0.015, x + 0.02, 0.8, -d / 2 + 0.035, paint)
    k.box(-w / 2 + 0.065, h, -d / 2 + 0.06, w / 2 - 0.065, h + 0.1, d / 2, cloth, r=0.035, seg=3)
    for s, m in zip((-1, 1), pads):
        k.pillow(s * (w / 2 - 0.28), h + 0.27, -d / 2 + 0.16, 0.36, 0.34, 0.13, m, pitch=-14, roll=s * 5, plump=0.35, n=4)
    for s in (-1, 1):
        k.seat('chair', s * w / 4.4, h + 0.1, d / 2 - 0.02, 0, '坐下')
    k.col(-w / 2, 0, -d / 2, w / 2, h + 0.1, d / 2)
    k.col(-w / 2, 0, -d / 2, w / 2, 0.86, -d / 2 + 0.08)


paints('v_settee', 'sage', 'sea', pads=('wool_red', 'wool_yellow'))
paints('v_settee', 'mustard', pads=('wool_blue', 'wool_green'))

import village_things  # noqa: E402,F401  (bedrooms, lamps, walls, what is theirs alone)
import village_yard  # noqa: E402,F401  (what stands outside)

# moved by the game itself (src/game/village)
ALSO = ('v_box_bloom', 'v_well_drum', 'v_well_bucket', 'v_well_bucket_full', 'v_well_rope', 'v_axe', 'v_log', 'v_log_half', 'v_can', 'v_basket', 'v_basket_full', *('v_wash_' + c for c in ('sheet', 'towel', 'quilt', 'cloth', 'shirt')))
