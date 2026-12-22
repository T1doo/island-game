"""The material library: what things are made of. All of it is baked into the item atlases."""
from lib import *
from lib import material as _m


@_m
def steel(s, col='#aeb6bc', rough=0.3, brushed=1.0, grime=0.6, rust=0.0, axis=1):
    sc = [220, 220, 220]; sc[axis] = 9
    f = s.noise(1, s.map(tuple(sc)), 3); big = s.noise(28, detail=5); e = s.edge(); c = s.cavity()
    k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.12)), lin(hexc(col)), s.rng(f, 0.35, 0.65))
    k = s.mixc(k, lin(mix(hexc(col), (1, 1, 1), 0.55)), e)
    k = s.mixc(k, lin(hexc('#2b2622')), s.m('MULTIPLY', c, grime))
    metal = 1.0; r = s.m('ADD', rough, s.m('MULTIPLY', s.m('SUBTRACT', big, 0.5), 0.35))
    if rust > 0:
        m = s.m('MULTIPLY', s.rng(s.m('ADD', s.noise(46, detail=8, rough=0.7), s.m('MULTIPLY', c, 0.18)), 0.66 - rust * 0.25, 0.74 - rust * 0.2), 1.0)
        k = s.mixc(k, s.ramp(s.noise(140), [(0.3, hexc('#5a2c17')), (0.7, hexc('#a5582a'))]), m); metal = s.m('SUBTRACT', 1.0, s.m('MULTIPLY', m, 0.8)); r = s.m('ADD', r, s.m('MULTIPLY', m, 0.45))
    return s.done(k, r, metal, s.m('MULTIPLY', f, 0.00004 * brushed))


@_m
def forged(s, col='#6f767c', rough=0.48):
    """Hammered, heat-darkened steel."""
    d = s.cells(95, feature='SMOOTH_F1'); e = s.edge(0.002); c = s.cavity(0.01)
    k = s.ramp(s.noise(34, detail=6), [(0.3, mix(hexc(col), hexc('#2c2f36'), 0.45)), (0.7, hexc(col))])
    k = s.mixc(k, lin(hexc('#d9dee2')), s.m('MULTIPLY', e, 0.9)); k = s.mixc(k, lin(hexc('#1d1a18')), s.m('MULTIPLY', c, 0.7))
    return s.done(k, s.m('SUBTRACT', rough, s.m('MULTIPLY', e, 0.2)), 0.95, s.m('ADD', s.m('MULTIPLY', d, 0.0016), s.m('MULTIPLY', s.noise(300), 0.00015)), round_=0.0015)


@_m
def anodised(s, col='#e8742c', rough=0.28, wear=1.0):
    """Coloured aluminium, bright where the edges have rubbed."""
    e = s.m('MULTIPLY', s.edge(0.0014), s.rng(s.noise(70, detail=6), 0.35, 0.6)); c = s.cavity()
    sc = s.rng(s.noise(1, s.map((500, 25, 500), rot=(0.3, 0.2, 0.5)), 2), 0.7, 0.76)
    k = s.mixc(lin(hexc(col)), lin(mix(hexc(col), (0, 0, 0), 0.25)), s.rng(s.noise(18), 0.35, 0.7))
    k = s.mixc(k, lin(hexc('#dfe3e6')), s.m('MULTIPLY', s.m('MAXIMUM', e, s.m('MULTIPLY', sc, 0.35)), wear)); k = s.mixc(k, lin(hexc('#1c1512')), s.m('MULTIPLY', c, 0.5))
    return s.done(k, s.m('ADD', rough, s.m('MULTIPLY', s.noise(40), 0.12)), 0.8, s.m('MULTIPLY', s.noise(900), 0.00003))


@_m
def paint(s, col='#d43a2e', rough=0.26, chip=0.6, under='#9aa2a8'):
    """Gloss paint on metal: chipped edges, a little orange peel, dirt in the corners."""
    n = s.noise(85, detail=8, rough=0.68)
    ch = s.rng(s.m('ADD', s.m('MULTIPLY', s.edge(0.003), 0.35 * chip), n), 0.70, 0.735); c = s.cavity(0.01)
    k = s.mixc(lin(hexc(col)), lin(mix(hexc(col), hexc('#241408'), 0.22)), s.rng(s.noise(14, detail=6), 0.45, 0.75))
    k = s.mixc(k, lin(hexc('#2a1d15')), s.m('MULTIPLY', c, 0.55)); k = s.mixc(k, lin(hexc(under)), ch)
    return s.done(k, s.m('ADD', s.m('ADD', rough, s.m('MULTIPLY', c, 0.35)), s.m('MULTIPLY', ch, 0.15)), s.m('MULTIPLY', ch, 0.9), s.m('SUBTRACT', s.m('MULTIPLY', s.noise(420), 0.00005), s.m('MULTIPLY', ch, 0.0003)))


@_m
def plastic(s, col='#22262b', rough=0.45, grain=1.0):
    e = s.edge(0.002); c = s.cavity()
    k = s.mixc(lin(hexc(col)), lin(mix(hexc(col), (1, 1, 1), 0.28)), s.m('MULTIPLY', e, 0.7)); k = s.mixc(k, lin(mix(hexc(col), (0, 0, 0), 0.6)), s.m('MULTIPLY', c, 0.6))
    return s.done(k, s.m('ADD', rough, s.m('MULTIPLY', s.noise(60), 0.12)), 0.0, s.m('MULTIPLY', s.cells(900), 0.00012 * grain))


@_m
def rubber(s, col='#26282b', ribs=0.0):
    h = s.m('MULTIPLY', s.noise(700), 0.00012); y = s.sep(s.co('src'))[1]
    if ribs: h = s.m('ADD', h, s.m('MULTIPLY', s.m('PINGPONG', s.m('MULTIPLY', y, ribs), 0.5), 0.0022))
    k = s.mixc(lin(hexc(col)), lin(mix(hexc(col), hexc('#8a8072'), 0.4)), s.rng(s.noise(30, detail=7), 0.5, 0.8)); return s.done(k, 0.78, 0.0, h)


@_m
def wood(s, a='#7a4a2a', b='#b57a45', rough=0.42, axis=1, grain=1.0):
    sc = [70, 70, 70]; sc[axis] = 4; p = s.map(tuple(sc)); g = s.noise(1, p, 6, 0.6, 1.2); sc2 = [420, 420, 420]; sc2[axis] = 22; f = s.noise(1, s.map(tuple(sc2)), 3)
    k = s.ramp(g, [(0.28, hexc(a)), (0.5, mix(hexc(a), hexc(b), 0.6)), (0.72, hexc(b))]); k = s.mixc(k, lin(mix(hexc(a), (0, 0, 0), 0.5)), s.rng(f, 0.62, 0.78, 0, 0.7))
    k = s.mixc(k, lin(mix(hexc(b), (1, 1, 1), 0.25)), s.m('MULTIPLY', s.edge(0.002), 0.5)); k = s.mixc(k, lin(hexc('#1f120b')), s.m('MULTIPLY', s.cavity(), 0.6))
    return s.done(k, s.m('ADD', rough, s.m('MULTIPLY', f, 0.18)), 0.0, s.m('MULTIPLY', s.m('ADD', s.m('MULTIPLY', g, 0.5), f), -0.00025 * grain))


@_m
def cork(s):
    a = s.cells(260, out='Color'); g = s.sep(a)[0]; pit = s.rng(s.noise(330, detail=5), 0.62, 0.7)
    k = s.ramp(g, [(0.0, hexc('#a87a4c')), (0.4, hexc('#c99c68')), (0.8, hexc('#dcb684')), (1.0, hexc('#8a5c36'))]); k = s.mixc(k, lin(hexc('#4d3220')), s.m('MULTIPLY', pit, 0.85))
    y = s.sep(s.co('src'))[1]; ring = s.rng(s.m('PINGPONG', s.m('MULTIPLY', y, 60), 0.5), 0.0, 0.03, 1, 0); k = s.mixc(k, lin(hexc('#7a5434')), s.m('MULTIPLY', ring, 0.6))
    return s.done(k, 0.75, 0.0, s.m('SUBTRACT', 0.0, s.m('ADD', s.m('MULTIPLY', pit, 0.0004), s.m('MULTIPLY', ring, 0.0003))))


@_m
def carbon(s, a='#0f1a20', b='#22343c', gloss=0.18):
    """Lacquered carbon weave along the shape."""
    x, y, _ = s.sep(s.co('src')); u = s.m('MULTIPLY', x, 16); v = s.m('MULTIPLY', y, 260)
    c = s.m('PINGPONG', s.m('ADD', u, v), 1.0); k = s.mixc(lin(hexc(a)), lin(hexc(b)), s.rng(c, 0.3, 0.7)); return s.done(k, gloss, 0.25, None, round_=0)


@_m
def thread(s, col='#b5232b', turns=1400, gloss=0.25):
    """Tight winding under varnish: turns per metre along the shape."""
    y = s.sep(s.co('src'))[1]; w = s.m('PINGPONG', s.m('MULTIPLY', y, turns), 0.5); k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.45)), lin(hexc(col)), s.rng(w, 0.05, 0.35))
    return s.done(k, gloss, 0.0, s.m('MULTIPLY', w, 0.0004), round_=0)


@_m
def rope(s, col='#d8c08c', dark='#8c6c3c', turns=55, strands=3, deep=0.003):
    """Laid rope: strands wind round the shape, with fibres across them."""
    x, y, _ = s.sep(s.co('src')); a = s.m('ADD', s.m('MULTIPLY', x, strands), s.m('MULTIPLY', y, turns)); w = s.m('PINGPONG', a, 0.5); h = s.m('POWER', s.m('MULTIPLY', w, 2), 0.5)
    fib = s.noise(1, s.map((40, 900, 1), 'src', rot=(0, 0, 0.9)), 3); k = s.mixc(lin(hexc(dark)), lin(hexc(col)), s.m('MULTIPLY', h, s.rng(fib, 0.2, 0.7, 0.6, 1.0)))
    return s.done(k, 0.9, 0.0, s.m('ADD', s.m('MULTIPLY', h, deep), s.m('MULTIPLY', fib, 0.0004)), round_=0)


@_m
def webbing(s, col='#2f3338', stripe=None, stitch=True, pitch=700):
    """Woven strap: ribs across, a stripe and rows of stitching along the edges (src u runs round the band)."""
    x, y, _ = s.sep(s.co('src')); rib = s.m('PINGPONG', s.m('MULTIPLY', y, pitch), 0.5); wv = s.m('PINGPONG', s.m('MULTIPLY', x, 60), 0.5)
    k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.35)), lin(hexc(col)), s.rng(s.m('ADD', rib, s.m('MULTIPLY', wv, 0.5)), 0.1, 0.6))
    side = s.m('ABSOLUTE', s.m('SUBTRACT', s.m('PINGPONG', x, 0.5), 0.25)); h = s.m('MULTIPLY', rib, 0.0009)
    if stripe: k = s.mixc(k, lin(hexc(stripe)), s.rng(side, 0.03, 0.04, 1, 0))
    if stitch:
        line = s.m('MULTIPLY', s.rng(s.m('ABSOLUTE', s.m('SUBTRACT', side, 0.12)), 0.012, 0.018, 1, 0), s.rng(s.m('PINGPONG', s.m('MULTIPLY', y, 130), 0.5), 0.16, 0.2)); k = s.mixc(k, lin(hexc('#e8dcc0')), line); h = s.m('ADD', h, s.m('MULTIPLY', line, 0.0006))
    return s.done(k, 0.82, 0.0, h, round_=0)


@_m
def cloth(s, col='#38424a', rough=0.85, scale=900, fold=1.0):
    x, y, z = s.sep(s.co()); w = s.m('MULTIPLY', s.m('PINGPONG', s.m('MULTIPLY', s.m('ADD', x, z), scale), 0.5), s.m('PINGPONG', s.m('MULTIPLY', y, scale), 0.5)); f = s.noise(17, detail=3, dist=0.8)
    k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.3)), lin(hexc(col)), s.rng(f, 0.3, 0.65)); k = s.mixc(k, lin(mix(hexc(col), (1, 1, 1), 0.3)), s.m('MULTIPLY', s.edge(0.003), 0.35)); k = s.mixc(k, lin(mix(hexc(col), (0, 0, 0), 0.7)), s.m('MULTIPLY', s.cavity(0.01), 0.6))
    return s.done(k, rough, 0.0, s.m('ADD', s.m('MULTIPLY', w, 0.0006), s.m('MULTIPLY', f, 0.006 * fold)))


@_m
def leather(s, col='#6b4226', rough=0.5, crease=1.0):
    d = s.cells(330, feature='DISTANCE_TO_EDGE'); f = s.noise(24, detail=6)
    k = s.ramp(f, [(0.3, mix(hexc(col), (0, 0, 0), 0.35)), (0.7, hexc(col))]); k = s.mixc(k, lin(mix(hexc(col), hexc('#e0b080'), 0.5)), s.m('MULTIPLY', s.edge(0.003), 0.8)); k = s.mixc(k, lin(hexc('#160d08')), s.m('MULTIPLY', s.cavity(0.012), 0.75))
    return s.done(k, s.m('ADD', rough, s.m('MULTIPLY', f, 0.2)), 0.0, s.m('ADD', s.m('MULTIPLY', s.rng(d, 0, 0.12), 0.00025), s.m('MULTIPLY', f, 0.003 * crease)))


@_m
def felt(s, col='#23252c'):
    f = s.noise(260, detail=8, rough=0.75); b = s.noise(18, detail=5)
    k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.3)), lin(mix(hexc(col), (1, 1, 1), 0.16)), s.rng(s.m('ADD', s.m('MULTIPLY', f, 0.5), s.m('MULTIPLY', b, 0.5)), 0.35, 0.65)); k = s.mixc(k, lin(mix(hexc(col), hexc('#a89a86'), 0.45)), s.m('MULTIPLY', s.edge(0.003), 0.45))
    return s.done(k, 0.95, 0.0, s.m('MULTIPLY', f, 0.0009))


@_m
def gold(s, col='#e9b13c', rough=0.2, detail=1.0):
    h = s.noise(60, detail=5); c = s.cavity(0.005); k = s.mixc(lin(hexc(col)), lin(hexc('#ffe39a')), s.m('MULTIPLY', s.edge(), 0.8)); k = s.mixc(k, lin(hexc('#6b3c10')), s.m('MULTIPLY', c, 0.75))
    return s.done(k, s.m('ADD', rough, s.m('ADD', s.m('MULTIPLY', h, 0.14), s.m('MULTIPLY', c, 0.25))), 1.0, s.m('MULTIPLY', s.cells(70, feature='SMOOTH_F1'), 0.0009 * detail))


@_m
def gem(s, col='#c4152c'):
    x, y, z = s.sep(s.co()); k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.35)), lin(mix(hexc(col), (1, 1, 1), 0.3)), s.rng(s.cells(150, out='Color'), 0.1, 0.9)); return s.done(k, 0.06, 0.15, None, round_=0.0006)


@_m
def plain(s, col='#ffffff', rough=0.5, bump=0.0, scale=300, metal=0.0):
    f = s.noise(scale, detail=4); k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.12)), lin(hexc(col)), s.rng(f, 0.3, 0.65)); return s.done(k, rough, metal, s.m('MULTIPLY', f, bump) if bump else None, round_=0)


@_m
def vinyl(s, col='#ffd21f', rough=0.2):
    """Clean, blown-up plastic: a little deeper in the folds, lighter along the welds."""
    k = s.mixc(lin(hexc(col)), lin(mix(hexc(col), hexc('#c0560a'), 0.45)), s.m('MULTIPLY', s.cavity(0.02), 0.7)); k = s.mixc(k, lin(mix(hexc(col), (1, 1, 1), 0.35)), s.m('MULTIPLY', s.edge(0.002), 0.5)); return s.done(k, s.m('ADD', rough, s.m('MULTIPLY', s.noise(30), 0.06)), 0.0, s.m('MULTIPLY', s.noise(45, detail=2), 0.0006), round_=0)


@_m
def painted(s, color, height=None, rough=0.5, depth=0.001, rough_img=None, metal=0.0, wrap='EXTEND', scale=(1, 1, 1)):
    """A picture laid on by the `src` coordinates."""
    n = s.node('ShaderNodeTexImage', extension=wrap); n.image = bpy.data.images[color]; uv = s.map(scale, 'src'); s.plug(n.inputs[0], uv); h = None
    if height: q = s.node('ShaderNodeTexImage', extension=wrap); q.image = bpy.data.images[height]; s.plug(q.inputs[0], uv); h = s.m('MULTIPLY', s.sep(q.outputs[0])[0], depth)
    if rough_img: q = s.node('ShaderNodeTexImage', extension=wrap); q.image = bpy.data.images[rough_img]; s.plug(q.inputs[0], uv); rough = s.sep(q.outputs[0])[0]
    return s.done(n.outputs[0], rough, metal, h, round_=0)


# ---------------------------------------------------------------- food
@_m
def banana_skin(s, inside=False):
    if inside:
        f = s.noise(1, s.map((500, 40, 500)), 4); k = s.ramp(f, [(0.3, hexc('#e3d29a')), (0.7, hexc('#f6ebc4'))]); return s.done(k, 0.75, 0.0, s.m('MULTIPLY', f, 0.0006), round_=0)
    b = s.noise(26, detail=3); st = s.noise(1, s.map((330, 26, 330)), 5, 0.65); sp = s.cells(150); big = s.noise(48, detail=6)
    k = s.ramp(b, [(0.3, hexc('#e8b41c')), (0.55, hexc('#f7cf2e')), (0.75, hexc('#f9d94a'))])
    k = s.mixc(k, lin(hexc('#6b4416')), s.m('MULTIPLY', s.rng(st, 0.66, 0.74), 0.75)); k = s.mixc(k, lin(hexc('#5a3812')), s.m('MULTIPLY', s.rng(sp, 0.12, 0.24, 1, 0), s.rng(big, 0.5, 0.62)))
    return s.done(k, s.m('ADD', 0.42, s.m('MULTIPLY', st, 0.18)), 0.0, s.m('SUBTRACT', s.m('MULTIPLY', b, 0.001), s.m('MULTIPLY', s.rng(st, 0.6, 0.75), 0.0002)), round_=0)


@_m
def banana_flesh(s, cut=False):
    f = s.noise(1, s.map((420, 420, 420) if cut else (420, 30, 420)), 5, 0.6); k = s.ramp(f, [(0.25, hexc('#ecd99a')), (0.5, hexc('#f7ebc0')), (0.75, hexc('#fdf6dc'))])
    return s.done(k, 0.5 if cut else 0.62, 0.0, s.m('MULTIPLY', f, 0.0014 if cut else 0.0006), round_=0)


@_m
def husk(s, a='#4a2f1b', b='#a37a4c', deep=1.0):
    """The hairy brown shell of a ripe coconut: fibres run from pole to pole (the X axis)."""
    p = s.map((16, 260, 260)); f = s.noise(1, p, 7, 0.68, 0.7); g = s.noise(1, s.map((34, 620, 620)), 4, 0.6); w = s.noise(16, detail=4)
    k = s.ramp(f, [(0.28, hexc(a)), (0.5, mix(hexc(a), hexc(b), 0.45)), (0.74, hexc(b))]); k = s.mixc(k, lin(hexc('#c9a574')), s.m('MULTIPLY', s.rng(g, 0.6, 0.72), 0.6)); k = s.mixc(k, lin(hexc('#33200f')), s.m('MULTIPLY', s.rng(w, 0.5, 0.75), 0.45))
    return s.done(k, 0.92, 0.0, s.m('ADD', s.m('MULTIPLY', f, 0.005 * deep), s.m('MULTIPLY', g, 0.0014 * deep)), round_=0)


@_m
def coco_flesh(s):
    f = s.noise(1, s.map((90, 260, 260)), 5); k = s.ramp(f, [(0.25, hexc('#efe8d6')), (0.6, hexc('#fdfaf0'))]); k = s.mixc(k, lin(hexc('#cfc0a0')), s.m('MULTIPLY', s.cavity(0.012), 0.35)); return s.done(k, 0.3, 0.0, s.m('MULTIPLY', f, 0.0007), round_=0)


@_m
def coco_shell(s):
    f = s.noise(180, detail=6); k = s.ramp(f, [(0.3, hexc('#3a2212')), (0.7, hexc('#6e4627'))]); return s.done(k, 0.6, 0.0, s.m('MULTIPLY', f, 0.0012), round_=0)


@_m
def green_husk(s):
    """Skin of a young coconut: waxy green, paler towards the stalk, scuffed."""
    y = s.sep(s.co())[1]; b = s.noise(22, detail=5); st = s.noise(1, s.map((240, 16, 240)), 5, 0.65)
    k = s.ramp(s.m('ADD', s.m('MULTIPLY', b, 0.5), s.rng(y, -0.07, 0.07, 0.0, 0.5, False)), [(0.2, hexc('#a8b04a')), (0.5, hexc('#6fa032')), (0.8, hexc('#4c8a2a'))]); k = s.mixc(k, lin(hexc('#8a6a35')), s.m('MULTIPLY', s.rng(st, 0.66, 0.76), 0.7))
    return s.done(k, s.m('ADD', 0.3, s.m('MULTIPLY', st, 0.25)), 0.0, s.m('ADD', s.m('MULTIPLY', b, 0.003), s.m('MULTIPLY', st, 0.0004)), round_=0)


@_m
def pith(s):
    """Freshly cut husk: white, fibrous, browning a little."""
    f = s.noise(1, s.map((330, 60, 330)), 6, 0.65); b = s.noise(30, detail=4); k = s.ramp(f, [(0.25, hexc('#d8c69a')), (0.55, hexc('#f3ead0')), (0.8, hexc('#fffaea'))]); k = s.mixc(k, lin(hexc('#b98d55')), s.m('MULTIPLY', s.rng(b, 0.58, 0.78), 0.45))
    return s.done(k, 0.8, 0.0, s.m('MULTIPLY', f, 0.0016), round_=0.0015)


@_m
def leaf(s, a='#2f7a3a', b='#7fbf4f'):
    x, y, _ = s.sep(s.co('src')); mid = s.m('ABSOLUTE', s.m('SUBTRACT', x, 0.5)); v = s.m('PINGPONG', s.m('SUBTRACT', s.m('MULTIPLY', y, 9), s.m('MULTIPLY', mid, 7)), 0.5); k = s.mixc(lin(hexc(a)), lin(hexc(b)), s.rng(v, 0.12, 0.02, 0, 0.7)); k = s.mixc(k, lin(hexc(b)), s.rng(mid, 0.05, 0.02))
    return s.done(k, 0.42, 0.0, s.m('MULTIPLY', s.rng(v, 0.0, 0.2), 0.0006), round_=0)


@_m
def petal(s, a='#e23350', b='#ffd9de', heart='#7d0c26', vein=1.0):
    """src: x across the petal 0..1, y from the heart (0) to the edge (1)."""
    x, y, _ = s.sep(s.co('src')); f = s.noise(1, s.map((34, 1.6, 1), 'src'), 4); k = s.mixc(lin(hexc(a)), lin(hexc(b)), s.rng(s.m('ADD', y, s.m('MULTIPLY', f, 0.3)), 0.55, 1.3, 0, 0.8)); k = s.mixc(k, lin(mix(hexc(a), (0, 0, 0), 0.3)), s.m('MULTIPLY', s.rng(f, 0.55, 0.7), 0.4)); k = s.mixc(k, lin(hexc(heart)), s.rng(s.m('ADD', y, s.m('MULTIPLY', f, 0.12)), 0.1, 0.3, 1, 0))
    return s.done(k, 0.55, 0.0, s.m('MULTIPLY', f, 0.0012 * vein), round_=0)


@_m
def shell_(s, a='#f4c9ae', b='#c97f5c', bands=9.0, gloss=0.22):
    x, y, _ = s.sep(s.co('src')); f = s.noise(60, detail=5); w = s.m('PINGPONG', s.m('ADD', s.m('MULTIPLY', x, bands), s.m('MULTIPLY', f, 1.6)), 0.5); k = s.mixc(lin(hexc(a)), lin(hexc(b)), s.rng(w, 0.25, 0.42)); k = s.mixc(k, lin(hexc('#6e3f2a')), s.m('MULTIPLY', s.cavity(0.004), 0.5)); return s.done(k, gloss, 0.0, s.m('MULTIPLY', w, 0.0003), round_=0)


@_m
def feathers(s, col='#d3202c', tip=None, scale=95, stretch=0.45):
    """Overlapping feathers down the body."""
    p = s.map((scale, scale * stretch, scale)); d = s.cells(1, p); c = s.sep(s.cells(1, p, out='Color')); k = s.mixc(lin(mix(hexc(col), (0, 0, 0), 0.32)), lin(mix(hexc(col), (1, 1, 1), 0.12)), s.rng(s.m('SUBTRACT', 1.0, d), 0.25, 0.9)); k = s.mixc(k, lin(hexc(tip or col)), s.m('MULTIPLY', c[0], 0.35))
    f = s.noise(1, s.map((900, 60, 900)), 3); return s.done(k, 0.62, 0.0, s.m('ADD', s.m('MULTIPLY', d, -0.0022), s.m('MULTIPLY', f, 0.0003)), round_=0)


@_m
def quill(s, a='#1f4fb0', b='#19b3a6', edge='#0c1f4a'):
    """One long feather: shaft down the middle, barbs slanting off it. src x 0..1 across, y metres along."""
    x, y, _ = s.sep(s.co('src')); mid = s.m('ABSOLUTE', s.m('SUBTRACT', x, 0.5)); bar = s.m('PINGPONG', s.m('SUBTRACT', s.m('MULTIPLY', y, 700), s.m('MULTIPLY', mid, 26)), 0.5); k = s.mixc(lin(hexc(a)), lin(hexc(b)), s.rng(mid, 0.05, 0.42)); k = s.mixc(k, lin(hexc(edge)), s.rng(bar, 0.2, 0.02, 0, 0.55)); k = s.mixc(k, lin(mix(hexc(edge), (1, 1, 1), 0.2)), s.rng(mid, 0.05, 0.025))
    return s.done(k, 0.45, 0.0, s.m('ADD', s.m('MULTIPLY', bar, 0.0004), s.m('MULTIPLY', s.rng(mid, 0.08, 0.0), 0.0009)), round_=0)


@_m
def wicker(s, a='#8a5f33', b='#d3a766', nx=26, ny=60):
    """Basket weave by the src coordinates (x once round, y metres)."""
    x, y, _ = s.sep(s.co('src')); u = s.m('MULTIPLY', x, nx); v = s.m('MULTIPLY', y, ny); row = s.m('MODULO', s.m('FLOOR', v), 2.0); w = s.m('PINGPONG', s.m('ADD', u, row), 1.0); r = s.m('PINGPONG', s.m('ADD', v, 0.0), 0.5); h = s.m('MULTIPLY', s.rng(w, 0.0, 0.6), s.rng(r, 0.0, 0.3)); f = s.noise(1, s.map((60, 500, 1), 'src'), 3)
    k = s.mixc(lin(mix(hexc(a), (0, 0, 0), 0.6)), s.ramp(f, [(0.3, hexc(a)), (0.7, hexc(b))]), h); return s.done(k, 0.7, 0.0, s.m('MULTIPLY', h, 0.006), round_=0)


@_m
def scaly(s, col='#7a8a3a', belly='#d8d29a', spot='#3c3a1c'):
    """Smooth-skinned eel or weed."""
    f = s.noise(38, detail=6); k = s.ramp(f, [(0.3, hexc(spot)), (0.5, hexc(col)), (0.75, mix(hexc(col), hexc(belly), 0.4))]); return s.done(k, 0.25, 0.0, s.m('MULTIPLY', f, 0.001), round_=0)


@_m
def grilled(s, raw='#e2b27a', done='#a8602c', char='#2c170d'):
    """Fish off the charcoal: golden, darker towards the edges, crossed by the marks of the grill, oily."""
    n = s.noise(60, detail=6); fine = s.noise(320, detail=4); col = s.ramp(n, [(0.25, hexc(raw)), (0.5, mix(hexc(raw), hexc(done), 0.55)), (0.75, hexc(done))])
    z = s.sep(s.map((1, 1, 1), rot=(0, 0.6, 0)))[2]; line = s.m('ABSOLUTE', s.m('SUBTRACT', s.m('FRACT', s.m('MULTIPLY', s.m('ADD', z, s.m('MULTIPLY', n, 0.002)), 88.0)), 0.5))
    marks = s.m('MULTIPLY', s.rng(line, 0.17, 0.06), s.rng(fine, 0.3, 0.55)); edge = s.edge(0.004); dark = s.m('MAXIMUM', marks, s.m('MULTIPLY', edge, s.rng(n, 0.4, 0.62)))
    col = s.mixc(col, lin(hexc(char)), s.m('MULTIPLY', dark, 0.88)); h = s.m('ADD', s.m('MULTIPLY', fine, 0.0010), s.m('MULTIPLY', marks, -0.0008))
    return s.done(col, s.rng(n, 0.3, 0.7, 0.22, 0.48), 0.0, h)
