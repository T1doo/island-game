"""Shared helpers of the animal builders: a small mesh accumulator, ambient occlusion and a GLB writer.

Everything is authored in the game's own axes: +Y up, the animal faces +Z, its left side is +X, metres.
Joints have a position and no rotation in the rest pose, so an animation can turn any joint about the animal's own axes.
"""
import io
import json
import struct

import numpy as np


def norm(v, axis=-1):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=axis, keepdims=True), 1e-12)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def srgb(h):
    """0xRRGGBB to linear."""
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def spline(keys, t):
    """Catmull-Rom through rows of `keys` (first column = parameter, ascending)."""
    keys = np.asarray(keys, float)
    t = np.atleast_1d(np.asarray(t, float))
    k, v = keys[:, 0], keys[:, 1:]
    m = np.gradient(v, k, axis=0)
    i = np.clip(np.searchsorted(k, t, side='right') - 1, 0, len(k) - 2)
    h = (k[i + 1] - k[i])[:, None]
    u = np.clip((t - k[i])[:, None] / h, 0, 1)
    return (2 * u**3 - 3 * u**2 + 1) * v[i] + (u**3 - 2 * u**2 + u) * h * m[i] + (-2 * u**3 + 3 * u**2) * v[i + 1] + (u**3 - u**2) * h * m[i + 1]


class Mesh:
    """Triangles with uv, colour and up to four joint weights per vertex."""

    def __init__(self, joints):
        self.joints = joints                                   # list of (name, parent name or None, position)
        self.index = {j[0]: i for i, j in enumerate(joints)}
        self.P, self.N, self.UV, self.C, self.J, self.W, self.F, self.AO = [], [], [], [], [], [], [], []
        self.count = 0

    def weights(self, spec, n):
        """spec: joint name, or {name: weight array}; returns index and weight arrays of four."""
        if isinstance(spec, str):
            spec = {spec: np.ones(n)}
        M = np.zeros((n, len(self.joints)))
        for name, w in spec.items():
            M[:, self.index[name]] += np.broadcast_to(np.asarray(w, float), (n,))
        order = np.argsort(-M, axis=1)[:, :4]
        w = np.take_along_axis(M, order, 1)
        return order, w / np.maximum(w.sum(1, keepdims=True), 1e-9)

    def add(self, P, F, N=None, uv=None, color=(1, 1, 1), bones='body', ao=True):
        P = np.asarray(P, float).reshape(-1, 3)
        F = np.asarray(F, int).reshape(-1, 3)
        n = len(P)
        if N is None:
            N = vertex_normals(P, F)
        J, W = self.weights(bones, n)
        self.P.append(P); self.N.append(norm(np.asarray(N, float).reshape(-1, 3))); self.F.append(F + self.count)
        self.UV.append(np.broadcast_to(np.asarray(uv if uv is not None else (0.0, 0.0), float), (n, 2)).copy())
        self.C.append(np.broadcast_to(np.asarray(color, float), (n, 3)).copy())
        self.J.append(J); self.W.append(W); self.AO.append(np.full(n, 1.0 if ao is True else 0.0 if ao is False else ao))
        self.count += n

    def grid(self, P, uv=None, color=(1, 1, 1), bones='body', flip=False, closed=False, N=None, ao=True):
        """P: (rows, cols, 3). Quads between neighbours; `closed` means the last column repeats the first."""
        r, c = P.shape[:2]
        i = np.arange(r * c).reshape(r, c)
        a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
        F = np.concatenate([np.stack([a, b, e], 1), np.stack([a, e, d], 1)])
        if flip:
            F = F[:, ::-1]
        flat = P.reshape(-1, 3)
        if N is None:
            N = vertex_normals(flat, F).reshape(r, c, 3)
            if closed:
                s = N[:, 0] + N[:, -1]
                N[:, 0] = N[:, -1] = s
        # drop the degenerate triangles of the poles
        q = flat[F]
        keep = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) > 1e-12
        self.add(flat, F[keep], np.asarray(N).reshape(-1, 3), None if uv is None else np.asarray(uv).reshape(-1, 2),
                 color if np.ndim(color) == 1 else np.broadcast_to(color, P.shape).reshape(-1, 3), bones, ao)

    def arrays(self):
        return dict(P=np.concatenate(self.P), N=np.concatenate(self.N), UV=np.concatenate(self.UV), C=np.concatenate(self.C),
                    J=np.concatenate(self.J), W=np.concatenate(self.W), F=np.concatenate(self.F), AO=np.concatenate(self.AO))


def vertex_normals(P, F):
    n = np.zeros_like(P)
    q = P[F]
    fn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    for k in range(3):
        np.add.at(n, F[:, k], fn)
    return norm(n)


def occlusion(P, N, F, rays=48, reach=0.12, lift=0.0012, only=None):
    """Share of the sky each vertex sees over a short distance (Blender's ray tree)."""
    import bpy  # noqa: F401  (brings mathutils with it)
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(P.tolist(), F.tolist())
    g = np.random.default_rng(4)
    z = 1 - (np.arange(rays) + 0.5) / rays
    a = np.arange(rays) * 2.399963
    local = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)
    out = np.ones(len(P))
    for i in range(len(P)):
        if only is not None and not only[i]:
            continue
        n = N[i]
        t = norm(np.cross(n, [0.31, 0.2, 0.93] if abs(n[0]) < 0.9 else [0, 1, 0]))
        b = np.cross(n, t)
        spin = g.random() * 6.283
        cs, sn = np.cos(spin), np.sin(spin)
        d = (local[:, :1] * cs - local[:, 1:2] * sn) * t + (local[:, :1] * sn + local[:, 1:2] * cs) * b + local[:, 2:] * n
        o = Vector(P[i] + n * lift)
        hit = 0.0
        for k in range(rays):
            h = tree.ray_cast(o, Vector(d[k]), reach)
            if h[0] is not None:
                hit += (1 - h[3] / reach) * 0.9 + 0.1
        out[i] = 1 - hit / rays
    return out


def png(img):
    from PIL import Image
    b = io.BytesIO()
    Image.fromarray(img).save(b, 'PNG', compress_level=3)
    return b.getvalue()


def write_glb(path, joints, meshes, images, extras=None):
    """meshes: {name: (arrays, material index)}; images: list of dict(name, png bytes, roughness, doubleSided)."""
    buf, views, acc = bytearray(), [], []

    def view(data, target=None):
        while len(buf) % 4:
            buf.append(0)
        v = dict(buffer=0, byteOffset=len(buf), byteLength=len(data))
        if target:
            v['target'] = target
        buf.extend(data)
        views.append(v)
        return len(views) - 1

    def accessor(a, ctype, kind, target=None, norm_=False, bounds=False):
        d = dict(bufferView=view(a.tobytes(), target), componentType=ctype, count=len(a), type=kind)
        if norm_:
            d['normalized'] = True
        if bounds:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d)
        return len(acc) - 1

    at = {n: i for i, (n, _, _) in enumerate(joints)}
    nodes = []
    for n, p, pos in joints:
        o = np.asarray(pos, float) - (np.asarray(joints[at[p]][2], float) if p else 0)
        nodes.append(dict(name=n, translation=[float(x) for x in o]))
    for i, (n, p, _) in enumerate(joints):
        if p:
            nodes[at[p]].setdefault('children', []).append(i)
    inv = np.tile(np.eye(4, dtype='f4'), (len(joints), 1, 1))
    for i, (_, _, pos) in enumerate(joints):
        inv[i, 3, :3] = -np.asarray(pos)
    ibm = accessor(inv.reshape(-1, 16), 5126, 'MAT4')
    roots = [i for i, j in enumerate(joints) if j[1] is None]
    gl = dict(asset=dict(version='2.0', generator='island-game tools/fauna'), scene=0, skins=[dict(joints=list(range(len(joints))), inverseBindMatrices=ibm)], meshes=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)])
    for im in images:
        gl['images'].append(dict(name=im['name'], mimeType='image/png', bufferView=view(im['png'])))
        gl['textures'].append(dict(sampler=0, source=len(gl['images']) - 1))
        m = dict(name=im['name'], doubleSided=bool(im.get('doubleSided')), pbrMetallicRoughness=dict(baseColorTexture=dict(index=len(gl['textures']) - 1), metallicFactor=0, roughnessFactor=im.get('roughness', 0.7)))
        if im.get('alpha'):
            m['alphaMode'] = 'MASK'; m['alphaCutoff'] = 0.5
        gl['materials'].append(m)
    for name, (a, mat) in meshes.items():
        n = len(a['P'])
        c = np.ones((n, 4)); c[:, :3] = np.clip(a['C'], 0, 1)
        w = np.round(a['W'] * 255).astype(int); w[:, 0] += 255 - w.sum(1)
        attr = dict(POSITION=accessor(a['P'].astype('f4'), 5126, 'VEC3', 34962, bounds=True), NORMAL=accessor(a['N'].astype('f4'), 5126, 'VEC3', 34962),
                    TEXCOORD_0=accessor(a['UV'].astype('f4'), 5126, 'VEC2', 34962), COLOR_0=accessor(np.round(c * 65535).astype('u2'), 5123, 'VEC4', 34962, True),
                    JOINTS_0=accessor(a['J'].astype('u1'), 5121, 'VEC4', 34962), WEIGHTS_0=accessor(w.astype('u1'), 5121, 'VEC4', 34962, True))
        gl['meshes'].append(dict(name=name, primitives=[dict(attributes=attr, indices=accessor(a['F'].astype('u4').ravel(), 5125, 'SCALAR', 34963), material=mat)]))
        nodes.append(dict(name=name, mesh=len(gl['meshes']) - 1, skin=0))
        roots.append(len(nodes) - 1)
    if extras:
        gl['scenes'] = [dict(nodes=roots, extras=extras)]
    else:
        gl['scenes'] = [dict(nodes=roots)]
    while len(buf) % 4:
        buf.append(0)
    gl.update(nodes=nodes, bufferViews=views, accessors=acc, buffers=[dict(byteLength=len(buf))])
    js = json.dumps(gl, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
