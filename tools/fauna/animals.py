"""Third-party animals turned into game animals: real size, feet on the ground, one picture, a common set of joints.

Every animal keeps its author's shape and painting; joints, weights, far models and shading between the parts are made
here, so that one set of movements (src/fauna/motion) works for all of them. Sources are listed in CREDITS.md.

    python tools/fauna/animals.py [name ...]     -> tools/fauna/.cache/<name>.glb   (add --sheet to draw the joints)
"""
import json
import os
import sys
import urllib.request

import bpy
import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import norm, occlusion, png, vertex_normals, write_glb
from source import CACHE, load, place, sheet

HUB = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'


def both(**k):
    """{'f1': (x, y, z)} -> f1_l and f1_r."""
    o = {}
    for n, (x, y, z) in k.items():
        o[n + '_l'] = (x, y, z); o[n + '_r'] = (-x, y, z)
    return o


FOUR = dict(chest='hips', neck='chest', head='neck', ear='head', jaw='head', tail1='hips', tail2='tail1', tail3='tail2', f1='chest', f2='f1', f3='f2', f4='f3', h1='hips', h2='h1', h3='h2', h4='h3', hips='root')
BIRD = dict(body='root', neck='body', neck2='neck', neck3='neck2', head='neck', jaw='head', tail='body', tail2='tail', leg='body', shin='leg', foot='shin', fold='body')

ANIMALS = {
    'goat': dict(uid='2624ac2c', place=dict(height=0.95), tris=(5300, 900), size=1024, joints=dict(
        hips=(0, .60, -.33), chest=(0, .58, .18), neck=(0, .64, .34), head=(0, .78, .52), tail1=(0, .63, -.48), tail2=(0, .56, -.58),
        **both(ear=(.055, .83, .50), f1=(.085, .50, .21), f2=(.085, .34, .150), f3=(.080, .20, .165), f4=(.080, .055, .175), h1=(.085, .54, -.37), h2=(.095, .37, -.285), h3=(.080, .225, -.455), h4=(.080, .055, -.425)))),
    'pig': dict(uid='83358848', load=dict(rest=True), place=dict(height=0.72), tris=(5200, 800), size=1024, scale=0.9, joints=dict(
        hips=(0, .50, -.35), chest=(0, .48, .10), neck=(0, .53, .26), head=(0, .57, .36), tail1=(0, .68, -.555),
        **both(ear=(.11, .70, .30), f1=(.145, .40, .07), f2=(.145, .27, .035), f3=(.135, .155, .075), f4=(.135, .055, .075), h1=(.155, .44, -.38), h2=(.155, .30, -.35), h3=(.140, .185, -.50), h4=(.140, .055, -.465)))),
    'piglet': dict(uid='8343f141', load=dict(rest=True), place=dict(height=.26, fwd=(0, -1, 0), up=(0, 0, 1)), tris=(4200, 700), size=512, joints=dict(
        hips=(0, .175, -.11), chest=(0, .165, .03), neck=(0, .185, .08), head=(0, .20, .11), tail1=(0, .178, -.153),
        **both(ear=(.030, .222, .110), f1=(.036, .125, .040), f2=(.036, .092, .030), f3=(.035, .052, .040), f4=(.035, .020, .042), h1=(.040, .135, -.110), h2=(.040, .095, -.098), h3=(.036, .070, -.150), h4=(.036, .020, -.142)))),
    'cat': dict(uid='0ab14bf9', load=dict(rest=True, skip=('whisk',)), place=dict(length=.62, fwd=(-.80709438, -.43309049, -.40128703), up=(-.44293984, -.00525063, .89653596)), tris=(8000, 900), size=1024, shares=(1, 3), fix='cat', crumbs=.03, joints=dict(
        hips=(0, .215, -.075), chest=(0, .205, .130), neck=(0, .225, .190), head=(0, .255, .240), tail1=(0, .222, -.115), tail2=(0, .180, -.180), tail3=(0, .120, -.245),
        **both(ear=(.030, .285, .250), f1=(.036, .180, .150), f2=(.036, .118, .150), f3=(.034, .050, .163), f4=(.034, .018, .178), h1=(.036, .195, -.075), h2=(.042, .145, -.035), h3=(.036, .088, -.105), h4=(.034, .020, -.095)))),
    'dog': dict(uid='9abfce88', load=dict(clip=4, only_pose='tail|lid'), place=dict(height=.50), tris=(8200, 1000), size=1024, joints=dict(
        hips=(0, .325, -.150), chest=(0, .325, .045), neck=(0, .365, .090), head=(0, .415, .150), jaw=(0, .372, .200), tail1=(0, .359, -.200), tail2=(0, .405, -.250),
        **both(ear=(.050, .465, .172), f1=(.060, .260, .080), f2=(.052, .155, .055), f3=(.049, .070, .058), f4=(.049, .024, .071), h1=(.055, .300, -.178), h2=(.058, .190, -.160), h3=(.045, .104, -.254), h4=(.045, .023, -.246)))),
    'rabbit': dict(uid='e7213589', load=dict(rest=True), place=dict(height=.27, tilt=.27), tris=(2600, 600), size=256, joints=dict(
        hips=(0, .180, -.110), chest=(0, .170, .030), neck=(0, .195, .070), head=(0, .215, .110), tail1=(0, .130, -.175),
        **both(ear=(.045, .245, .080), f1=(.028, .125, .010), f2=(.028, .092, .000), f3=(.028, .068, .010), f4=(.028, .045, .035), h1=(.055, .155, -.105), h2=(.066, .100, -.080), h3=(.062, .055, -.165), h4=(.066, .012, -.110)))),
    'lizard': dict(uid='2405fa5c', load=dict(rest=True), place=dict(length=.75, fwd=(0, 1, 0), up=(0, 0, -1)), tris=(5000, 700), size=1024, joints=dict(
        hips=(0, .080, .010), chest=(0, .090, .170), neck=(0, .120, .235), head=(0, .155, .280), jaw=(0, .138, .285), tail1=(0, .070, -.050), tail2=(0, .048, -.160), tail3=(0, .028, -.270),
        **both(f1=(.045, .088, .190), f2=(.088, .062, .185), f4=(.100, .015, .200), h1=(.040, .075, .005), h2=(.082, .055, .010), h4=(.100, .012, .022)))),
    'tortoise': dict(uid='eb9f74b4', load=dict(rest=True), place=dict(length=1.15), tris=(6400, 900), size=1024, tint=(0.95, 0.80, 0.58), joints=dict(
        hips=(0, .27, -.20), chest=(0, .27, .08), neck=(0, .34, .20), head=(0, .51, .44), tail1=(0, .24, -.44),
        **both(f1=(.105, .23, .19), f2=(.110, .235, .30), f4=(.120, .045, .36), h1=(.120, .20, -.38), h2=(.125, .20, -.50), h4=(.125, .045, -.50)))),
    'flamingo': dict(uid='b363f8f4', place=dict(height=1.30, shift=(-.030, 0, 0)), tris=(6200, 1000), size=1024, fix='flamingo', crumbs=.3, joints=dict(
        body=(0, .80, -.08), neck=(0, .765, .165), neck2=(0, .900, .245), neck3=(0, 1.07, .185), head=(0, 1.215, .235), tail=(0, .72, -.28),
        **both(leg=(.073, .665, -.050), shin=(.073, .345, -.055), foot=(.073, .040, -.050)))),
    'rooster': dict(uid='b811f794', place=dict(height=.55, shift=(0, 0, -.19)), tris=(2200, 700), size=1024, double=True, joints=dict(
        body=(0, .20, .02), neck=(0, .295, .110), head=(0, .410, .160), tail=(0, .260, -.080), tail2=(0, .350, -.240),
        **both(leg=(.034, .120, .010), shin=(.036, .070, .003), foot=(.036, .015, .003)))),
    'hen': dict(uid='fef7c196', place=dict(height=.42, fwd=(1, 0, 0)), tris=(4600, 700), size=512, double=True, gain=1.12, tint=(.92, .80, .78), joints=dict(
        body=(0, .180, -.010), neck=(0, .265, .090), head=(0, .365, .145), tail=(0, .270, -.110),
        **both(leg=(.021, .080, -.018), shin=(.021, .045, -.017), foot=(.021, .010, -.014)))),
    'chick': dict(uid='8fffaef7', load=dict(rest=True), place=dict(height=.13), tris=(1800, 500), size=256, joints=dict(
        body=(0, .064, -.012), neck=(0, .088, .018), head=(0, .096, .030),
        **both(leg=(.014, .032, -.011), shin=(.014, .019, -.012), foot=(.014, .005, -.009), fold=(.030, .083, .010)))),
}


def fetch(uid):
    os.makedirs(CACHE, exist_ok=True)
    index = os.path.join(CACHE, 'paths.json')
    if not os.path.exists(index):
        import gzip
        json.dump(json.loads(gzip.decompress(urllib.request.urlopen(HUB + 'object-paths.json.gz').read())), open(index, 'w'))
    full = next(v for k, v in json.load(open(index)).items() if k.startswith(uid[:8]))
    f = os.path.join(CACHE, 'src-' + uid[:8] + '.glb')
    if not os.path.exists(f):
        urllib.request.urlretrieve(HUB + full, f)
    return f


def skeleton(a):
    par = BIRD if 'body' in a['joints'] else FOUR
    J = [('root', None, (0, 0, 0))]; have = {'root'}
    todo = dict(a['joints'])
    k = a.get('scale', 1)
    while todo:
        for n in list(todo):
            base, _, side = n.partition('_')
            p = par[base]
            if base == 'head' and 'neck3' in a['joints']:
                p = 'neck3'
            while p not in ('root',) and p not in a['joints'] and p + '_' + side not in a['joints']:
                p = par[p]
            q = p + '_' + side if side and p + '_' + side in a['joints'] else p
            if q in have:
                J.append((n, q, tuple(np.array(todo.pop(n)) * k))); have.add(n)
    return J


def to_blender(P, F, UV):
    me = bpy.data.meshes.new('m')
    me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], F.tolist())
    me.uv_layers.new(name='uv').data.foreach_set('uv', UV.reshape(-1))
    me.update()
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    return o


def from_blender(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    n = len(me.loop_triangles)
    tri = np.empty(n * 3, int); me.loop_triangles.foreach_get('vertices', tri)
    lo = np.empty(n * 3, int); me.loop_triangles.foreach_get('loops', lo)
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv)
    return np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1), tri.reshape(-1, 3), uv.reshape(-1, 2)[lo].reshape(-1, 3, 2)


def reduce(P, F, UV, target):
    if len(F) <= target * 1.05:
        return P, F, UV
    o = to_blender(P, F, UV)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(F); m.use_collapse_triangulate = True
    bpy.context.view_layer.update()
    out = from_blender(o)
    bpy.data.objects.remove(o)
    return out


def even(P, F, W, rounds=3):
    """Softens the weights over the surface, so that joints bend without a crease."""
    from scipy.sparse import coo_matrix, diags
    _, inv = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True); inv = inv.reshape(-1); n = inv.max() + 1
    e = inv[np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])]; e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); A.data[:] = 1
    D = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)); w = np.zeros((n, W.shape[1])); w[inv] = W
    for _ in range(rounds):
        w = 0.5 * w + 0.5 * (D @ (A @ w))
    w = w[inv]
    return w / w.sum(1, keepdims=True)


def bind(P, F, J, copy=False):
    """Joint weights for a mesh; one that is too broken up for bone heat borrows them from a closed copy of itself."""
    W = None if copy else heat(P, F, J)
    if W is not None:
        return W
    for fine in (90, 160):
        W = by_copy(P, F, J, fine)
        if W is not None:
            return W
    raise SystemExit('bone heat found nothing')


def by_copy(P, F, J, fine):
    for x in list(bpy.data.objects):
        bpy.data.objects.remove(x)
    o = to_blender(P, F, np.zeros((len(F), 3, 2)))
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = np.ptp(P, 0).max() / fine
    bpy.context.view_layer.update()
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    q = np.array([v.co for v in me.vertices]); q = np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1); f = np.array([t.vertices for t in me.loop_triangles])
    V = heat(q, f, J)
    if V is None:
        return None
    d, i = cKDTree(q).query(P, k=4); k = 1 / np.maximum(d, 1e-6); k /= k.sum(1, keepdims=True)
    print('   (weights by way of a closed copy)')
    return (V[i] * k[..., None]).sum(1)


def heat(P, F, J):
    """Blender's bone heat on the welded mesh; parts it cannot reach (eyes, loose feathers) follow what is nearest."""
    for x in list(bpy.data.objects):
        bpy.data.objects.remove(x)
    o = to_blender(P, F, np.zeros((len(F), 3, 2)))
    arm = bpy.data.armatures.new('a'); ao = bpy.data.objects.new('a', arm); bpy.context.scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    at = {n: np.array(p, float) for n, _, p in J}; par = {n: p for n, p, _ in J}
    size = np.ptp(P, 0).max()
    B = lambda p: (p[0], -p[2], p[1])
    for n, p, pos in J:
        if n == 'root':
            continue
        kids = [k for k in at if par[k] == n and not k.startswith('ear') and k != 'jaw']
        main = [k for k in kids if k.partition('_')[0] in ('chest', 'neck', 'neck2', 'neck3', 'head', 'tail2', 'tail3', 'f2', 'f3', 'f4', 'h2', 'h3', 'h4', 'shin', 'foot')]
        b0 = at[n]
        if n in ('hips', 'body') and main:
            e = at[main[0]]
        elif main:
            e = at[main[0]]
        else:                                   # the last joint of a chain reaches on to the end of the animal
            base = n.partition('_')[0]
            d = dict(head=(0, -.1, 1), jaw=(0, 0, 1), tail=(0, -.2, -1), tail1=(0, -.2, -1), tail2=(0, -.3, -1), tail3=(0, -.3, -1), ear=(np.sign(b0[0]) * .5, .8, 0), foot=(0, 0, 1), f4=(0, -.3, 1), h4=(0, -.3, 1), fold=(0, -.5, -1)).get(base, b0 - at[par[n]])
            reach = dict(head=.14, jaw=.08, tail=.12, tail1=.10, tail2=.14, tail3=.12, ear=.07, foot=.07, f4=.045, h4=.045, fold=.40).get(base, .1)
            e = b0 + norm(np.array(d, float)) * reach * size
        eb = arm.edit_bones.new(n); eb.head = B(b0); eb.tail = B(e)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = [j[0] for j in J]; W = np.zeros((len(P), len(J)))
    gi = {g.index: names.index(g.name) for g in o.vertex_groups}
    for v in o.data.vertices:
        for g in v.groups:
            W[v.index, gi[g.group]] = g.weight
    s = W.sum(1); bad = s < 0.05
    if bad.mean() > 0.3:
        return None
    if bad.any():
        good = np.where(~bad)[0]
        if not len(good):
            return None
        W[bad] = W[good[cKDTree(P[good]).query(P[bad])[1]]]
    print('   bone heat: %d of %d vertices from their neighbours' % (bad.sum(), len(P)))
    return W / W.sum(1, keepdims=True)


def rigid_parts(P, F, W):
    """Small loose parts (eyes, teeth, claws) move as one piece."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]])
    n, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(P),) * 2), directed=False)
    size = np.ptp(P, 0).max()
    for i in range(n):
        k = lab == i
        if np.ptp(P[k], 0).max() < 0.075 * size:
            W[k] = W[k].mean(0)
    return W


def pictures(s, a):
    """All materials side by side in one picture; returns it and the moved uvs."""
    n = len(s['images']); share = np.array(a.get('shares', [1] * n), float); share = share[:n] / share[:n].sum()
    S = a['size']; H = S
    img = np.ones((H, S, 3), 'f4'); uv = s['UV'].copy()
    uv -= np.floor(uv.min(1, keepdims=True) + 1e-4)
    x0 = 0.0
    from PIL import Image
    for i, im in enumerate(s['images']):
        w = share[i]; a0, a1 = int(round(x0 * S)), int(round((x0 + w) * S))
        if im.ndim == 1:
            img[:, a0:a1] = np.where(im <= 0.0031308, im * 12.92, 1.055 * im ** (1 / 2.4) - 0.055)
        else:
            p = Image.fromarray((np.clip(im[..., :3], 0, 1) * 255).astype('u1')).resize((a1 - a0, H), Image.LANCZOS)
            img[:, a0:a1] = np.asarray(p, 'f4') / 255
        k = s['M'] == i
        pad = 1.5 / S if n > 1 else 0
        uv[k, :, 0] = x0 + np.clip(uv[k, :, 0], pad / w, 1 - pad / w) * w if n > 1 else uv[k, :, 0]
        x0 += w
    img = np.clip(img * a.get('gain', 1.0), 0, 1) ** a.get('gamma', 1.0) * np.array(a.get('tint', (1, 1, 1)))
    uv[..., 1] = 1 - uv[..., 1]
    return (np.clip(img, 0, 1) * 255 + .5).astype('u1'), uv


def fix_flamingo(P, F, UV, M):
    """The model stands on one leg with the other lifted: the lifted one is replaced by a mirror image of the straight one."""
    q = P[F].mean(1)
    lifted = (q[:, 0] > 0.0) & (q[:, 1] < 0.652) & (q[:, 2] > -0.42) & ~((q[:, 1] > .58) & (q[:, 2] < -.24))
    lifted |= (q[:, 0] > -0.035) & (q[:, 1] > .06) & (q[:, 1] < .60) & (q[:, 2] < .10)
    straight = (q[:, 0] < -0.02) & (q[:, 1] < 0.70) & (np.abs(q[:, 0] + .075) < 0.13) & (q[:, 2] > -.12) & ((q[:, 1] < .64) | (np.abs(q[:, 0] + .073) < .05))
    lifted |= (q[:, 0] > .0) & (q[:, 1] < .70) & (q[:, 2] < -.10) & (q[:, 2] > -.30) & (q[:, 0] > .025)      # what is left of its thigh
    lifted |= (q[:, 0] > .02) & (q[:, 1] < .675) & (q[:, 2] > -.02) & (q[:, 2] < .2)
    keep = ~lifted
    G = F[straight][:, ::-1] + len(P)
    return np.concatenate([P, P * [-1, 1, 1]]), np.concatenate([F[keep], G]), np.concatenate([UV[keep], UV[straight][:, ::-1]]), np.concatenate([M[keep], M[straight]])


def cat_face(P, F, UV, M, img, eye):
    """The eyeballs and whiskers of the cat are lost in the file (a hundred times too small, under its feet): new ones in their places."""
    from PIL import Image
    keep = M == 1; F, UV, M = F[keep], UV[keep], M[keep]
    # the author's iris, brighter, on a dark rim, with the sky in it; next to it a white corner for the whiskers
    n = 256; e = np.asarray(Image.fromarray((np.clip(eye[..., :3], 0, 1) * 255).astype('u1')).resize((n, n), Image.LANCZOS), 'f4') / 255
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1; r = np.hypot(x, y)
    e = np.clip(e * 1.35, 0, 1) ** .9 * np.array([1.06, 1.0, .72])
    e = e * (1 - .45 * np.clip(-y * 1.1 - .15, 0, 1))[..., None]          # in the shade of the lid
    edge = np.clip((r - .74) / .22, 0, 1)[..., None]; e = e * (1 - edge) + np.array([.09, .06, .04]) * edge
    for cx, cy, w, a in ((-.24, -.36, .17, .95), (.30, .34, .10, .35)):
        e += (np.clip(1.25 - np.hypot(x - cx, y - cy) / w, 0, 1) ** .6 * a)[..., None]
    img[:n, :n] = (np.clip(e, 0, 1) * 255).astype('u1'); img[n:2 * n, :n] = 236
    S = img.shape[1]; newP, newF, newUV = [P], [F], [UV]; at = len(P)
    def add(p, f, uv):
        nonlocal at
        newP.append(p); newF.append(f + at); newUV.append(uv[f]); at += len(p)
    ring, seg = 9, 28
    for side in (-1, 1):
        c, rad, iris = np.array([side * EYE['x'], EYE['y'], EYE['z']]), EYE['r'], EYE['iris']
        ax = norm(np.array([side * EYE['out'], EYE['up'], 1.0])); ux = norm(np.cross([0, 1, 0], ax)); uy = np.cross(ax, ux)
        p, uv = [c + ax * rad], [(.5, .5)]
        for i in range(1, ring + 1):
            t = i / ring * 1.25
            for k in range(seg):
                a = k / seg * 2 * np.pi; d = np.sin(t) * rad
                p.append(c + ax * np.cos(t) * rad + ux * np.cos(a) * d + uy * np.sin(a) * d)
                q = min(d / iris, .985); uv.append((.5 + .5 * q * np.cos(a), .5 - .5 * q * np.sin(a)))
        f = [(0, 1 + k, 1 + (k + 1) % seg) for k in range(seg)]
        for i in range(ring - 1):
            for k in range(seg):
                a, b = 1 + i * seg + k, 1 + i * seg + (k + 1) % seg; f += [(a, a + seg, b), (b, a + seg, b + seg)]
        add(np.array(p), np.array(f), np.array(uv) * n / S)
        for k in range(5):
            a = np.array([side * (.0105 + .0012 * (k % 2)), .2585 - .0022 * k, .3035 - .0016 * k]); u = norm(np.array([side * 1.0, .24 - .13 * k, .22 - .05 * k])); L = .043 - .003 * abs(k - 1)
            p, uv = [], []
            for j in range(4):
                t = j / 3; m = a + u * L * t + np.array([0, -.007 * t * t, -.012 * t * t]); w = .00042 * (1 - t * .8)
                for h in range(3):
                    p.append(m + w * np.array([0, np.cos(h * 2.0944), np.sin(h * 2.0944)])); uv.append((.12, .36))
            f = [q for j in range(3) for h in range(3) for q in ((j * 3 + h, j * 3 + (h + 1) % 3, j * 3 + 3 + h), (j * 3 + (h + 1) % 3, j * 3 + 3 + (h + 1) % 3, j * 3 + 3 + h))]
            f = np.array(f); f = f if side > 0 else f[:, ::-1]
            add(np.array(p), f, np.array(uv))
    F2 = np.concatenate(newF)
    return np.concatenate(newP), F2, np.concatenate(newUV), np.concatenate([M, np.zeros(len(F2) - len(F), int)])


EYE = dict(x=.0186, y=.2718, z=.2776, r=.0108, iris=.0090, out=.20, up=.02)


def outside_out(P, F, UV):
    """Turns a model that was saved inside out, and small loose parts (claws of a mirrored paw) that are."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    vol = np.einsum('ij,ij->i', P[F[:, 0]], np.cross(P[F[:, 1]], P[F[:, 2]]))
    if vol.sum() < 0:
        print('   was inside out'); F = F[:, ::-1]; UV = UV[:, ::-1]; vol = -vol
    _, inv = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True); G = inv.reshape(-1)[F]
    n, lab = connected_components(coo_matrix((np.ones(len(G) * 2), (np.r_[G[:, 0], G[:, 1]], np.r_[G[:, 1], G[:, 2]])), shape=(G.max() + 1,) * 2), directed=False)
    t = lab[G[:, 0]]; bad = (np.bincount(t, vol, n) < 0)[t] & (np.bincount(t, minlength=n)[t] < 130)
    F = F.copy(); UV = UV.copy(); F[bad] = F[bad][:, ::-1]; UV[bad] = UV[bad][:, ::-1]
    return F, UV


def drop_crumbs(P, F, UV, M, below):
    """Removes stray scraps of a few triangles near the ground, left over from cutting or from the source file."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, inv = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True); G = inv.reshape(-1)[F]
    n, lab = connected_components(coo_matrix((np.ones(len(G) * 2), (np.r_[G[:, 0], G[:, 1]], np.r_[G[:, 1], G[:, 2]])), shape=(G.max() + 1,) * 2), directed=False)
    t = lab[G[:, 0]]; many = np.bincount(t, minlength=n); top = np.full(n, -1e9); np.maximum.at(top, t, P[F].max(1)[:, 1])
    ok = (many[t] > .02 * len(F)) | (top[t] > below)
    print('   dropped %d loose triangles' % (~ok).sum(), sorted(zip(many, top.round(3)))[-12:])
    return F[ok], UV[ok], M[ok]


def weld(P, F, tol):
    key = np.round(P / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    F = inv.reshape(-1)[F]
    ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    return P[first], F[ok], ok


def split(P, F, UV, W, N, ao, J):
    """Corners with the same place and uv become one vertex; up to four joints each."""
    v = F.reshape(-1); uv = UV.reshape(-1, 2)
    key = np.concatenate([v[:, None], np.round(uv * 8192).astype(int)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = v[first]
    order = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, order, 1); w /= w.sum(1, keepdims=True)
    order = np.where(w > 1e-3, order, 0)
    return dict(P=P[v], N=N[v], UV=uv[first], C=np.repeat(ao[v][:, None], 3, 1), J=order[v], W=w[v], F=inv.reshape(-1, 3))


def build(name, draw=False):
    a = ANIMALS[name]
    s = place(load(fetch(a['uid']), **a.get('load', {})), **a['place'])
    J = skeleton(a)
    if draw:
        sheet(s, name, os.path.join(CACHE, 'sheet-' + name + '.png'), {n: p for n, _, p in J})
    img, UV = pictures(s, a)
    P, F, M = s['P'], s['F'], s['M']
    F, UV = outside_out(P, F, UV)
    if a.get('fix') == 'cat':
        img = img.copy(); P, F, UV, M = cat_face(P, F, UV, M, img, s['images'][0])
    if a.get('fix') == 'flamingo':
        P, F, UV, M = fix_flamingo(P, F, UV, M)
    if a.get('crumbs'):
        F, UV, M = drop_crumbs(P, F, UV, M, a['crumbs'])
    size = np.ptp(P, 0).max()
    P, F, ok = weld(P, F, size * 1e-5); UV = UV[ok]
    meshes = {}; W0 = P0 = None
    for lod, target in enumerate(a['tris']):
        p, f, uv = reduce(P, F, UV, target)
        p, f, ok = weld(p, f, size * 1e-5); uv = uv[ok]
        used = np.unique(f); ren = np.full(len(p), -1); ren[used] = np.arange(len(used)); p = p[used]; f = ren[f]
        n = vertex_normals(p, f)
        if lod == 0:
            W0 = rigid_parts(p, f, even(p, f, bind(p, f, J, a.get('copy')))); P0 = p; w = W0
            ao = np.clip(1 - (1 - occlusion(p, n, f, rays=32, reach=size * .16, lift=size * 1e-3)) * 0.75, .3, 1); A0 = ao
        else:
            d, i = cKDTree(P0).query(p, k=3); k = 1 / np.maximum(d, 1e-6); k /= k.sum(1, keepdims=True)
            w = (W0[i] * k[..., None]).sum(1); ao = (A0[i] * k).sum(1)
        meshes[f'{name}__lod{lod}'] = (split(p, f, uv, w, n, ao, J), 0)
    write_glb(os.path.join(CACHE, name + '.glb'), J, meshes, [dict(name=name, png=png(img), roughness=a.get('rough', 0.8), doubleSided=a.get('double', False))])
    print(name, 'joints', len(J), 'triangles', [len(m['F']) for m, _ in meshes.values()], 'size', np.ptp(P, 0).round(2))


if __name__ == '__main__':
    arg = [x for x in sys.argv[1:] if not x.startswith('-')]
    for n in arg or ANIMALS:
        build(n, '--sheet' in sys.argv)
