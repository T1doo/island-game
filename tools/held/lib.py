"""Shapes, materials, baking and export for the things the player holds, eats, catches and wears.

Everything is authored in game space (metres, Y up) and turned into Blender objects at the end. A shape is a `Geo`: vertices,
faces, a metric UV chart per face corner (faces without one are unwrapped by Blender), and a second UV set `src` that
materials use to follow a shape (around / along, or a painted picture).
"""
import math

import bpy  # isort: skip
import bmesh
import numpy as np

TAU = math.tau


def v3(x, y, z):
    return np.array([x, y, z], dtype=float)


def norm(v):
    v = np.asarray(v, dtype=float)
    l = float(np.linalg.norm(v))
    return v / l if l > 1e-12 else v


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lin(c):
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


# ---------------------------------------------------------------- transforms (4x4)
def T(x=0.0, y=0.0, z=0.0):
    m = np.eye(4); m[:3, 3] = (x, y, z); return m


def _r(a, i, j):
    m = np.eye(4); c, s = math.cos(a), math.sin(a)
    m[i, i] = c; m[j, j] = c; m[i, j] = -s; m[j, i] = s; return m


def RX(a): return _r(a, 1, 2)
def RY(a): return _r(a, 2, 0)
def RZ(a): return _r(a, 0, 1)


def S(x, y=None, z=None):
    y = x if y is None else y; z = x if z is None else z
    return np.diag([x, y, z, 1.0])


def basis(x, y, z, at=(0, 0, 0)):
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = y; m[:3, 2] = z; m[:3, 3] = at; return m


def aim(d, at=(0, 0, 0), up=(0, 1, 0)):
    """+Y along `d`."""
    y = norm(d); r = np.asarray(up, float)
    if abs(float(np.dot(y, r))) > 0.98:
        r = v3(0, 0, 1) if abs(y[2]) < 0.9 else v3(1, 0, 0)
    x = norm(np.cross(y, r)); return basis(x, y, np.cross(x, y), at)


class Geo:
    """v (N,3), f faces, uv/src per face corner (uv None: unwrap later), tint per vertex (multiplies the material's colour)."""

    def __init__(self, v, f, uv=None, src=None, tint=None):
        self.v = np.asarray(v, dtype=float).reshape(-1, 3)
        self.f = [tuple(int(i) for i in q) for q in f]
        self.uv = uv; self.src = src
        self.tint = np.ones((len(self.v), 3)) if tint is None else np.asarray(tint, float) * np.ones((len(self.v), 3))

    def at(self, M):
        v = self.v @ M[:3, :3].T + M[:3, 3]
        g = Geo(v, self.f, self.uv, self.src, self.tint)
        if np.linalg.det(M[:3, :3]) < 0:
            g.f = [tuple(reversed(q)) for q in self.f]
            g.uv = [list(reversed(q)) for q in self.uv] if self.uv else None
            g.src = [list(reversed(q)) for q in self.src] if self.src else None
        return g

    def flip(self):
        turn = lambda q: [list(reversed(c)) if c else c for c in q] if q else None
        return Geo(self.v, [tuple(reversed(q)) for q in self.f], turn(self.uv), turn(self.src), self.tint)

    def bend(self, fn):
        """Move every vertex: fn(points (N,3)) -> points."""
        return Geo(fn(self.v.copy()), self.f, self.uv, self.src, self.tint)

    def dye(self, fn):
        """Tint every vertex: fn(points) -> (N,3) or a colour."""
        c = fn(self.v) if callable(fn) else fn
        return Geo(self.v, self.f, self.uv, self.src, self.tint * np.asarray(c, float))

    def __add__(self, o):
        n = len(self.v)
        def cat(a, b, fa, fb):
            if a is None and b is None: return None
            a = a or [None] * len(fa); b = b or [None] * len(fb)
            return list(a) + list(b)
        return Geo(np.vstack([self.v, o.v]), self.f + [tuple(i + n for i in q) for q in o.f], cat(self.uv, o.uv, self.f, o.f), cat(self.src, o.src, self.f, o.f), np.vstack([self.tint, o.tint]))


def join(gs):
    r = None
    for g in gs: r = g if r is None else r + g
    return r


# ---------------------------------------------------------------- shapes
def grid(rings, closed_u=True, closed_v=False, cap0=False, cap1=False, chart=None):
    """Skin over rings (each (n,3)). u runs round a ring, v from ring to ring. Outward when rings are counter-clockwise seen from the end."""
    R = [np.asarray(r, float) for r in rings]; m, n = len(R), len(R[0])
    v = np.vstack(R); f, uv, src = [], [], []
    along = [0.0]
    for i in range(1, m + (1 if closed_v else 0)):
        along.append(along[-1] + float(np.mean(np.linalg.norm(R[i % m] - R[i - 1], axis=1))))
    per = [float(np.sum(np.linalg.norm(np.roll(r, -1, 0) - r, axis=1))) if closed_u else float(np.sum(np.linalg.norm(r[1:] - r[:-1], axis=1))) for r in R]
    width = max(1e-6, max(per) * 0.6 + float(np.mean(per)) * 0.4) if chart is None else chart
    nu = n if closed_u else n - 1
    for i in range(m if closed_v else m - 1):
        i2 = (i + 1) % m
        for j in range(nu):
            j2 = (j + 1) % n
            f.append((i * n + j, i * n + j2, i2 * n + j2, i2 * n + j))
            a, b = j / nu, (j + 1) / nu
            uv.append([(a * width, along[i]), (b * width, along[i]), (b * width, along[i + 1]), (a * width, along[i + 1])])
            src.append([(a, along[i]), (b, along[i]), (b, along[i + 1]), (a, along[i + 1])])
    v = list(v)
    for ring, on, flip in ((0, cap0, True), (m - 1, cap1, False)):
        if not on: continue
        c = R[ring].mean(0); k = len(v); v.append(c)
        d = R[ring] - c; ref = norm(d[0]); nn = norm(np.cross(d[0], d[max(1, n // 4)])); side = np.cross(nn, ref)
        pu = d @ ref; pv = d @ side
        for j in range(n):
            j2 = (j + 1) % n; tri = (ring * n + j, ring * n + j2, k); q = [(pu[j], pv[j]), (pu[j2], pv[j2]), (0, 0)]
            f.append(tuple(reversed(tri)) if flip else tri); uv.append(list(reversed(q)) if flip else q); src.append([(a * 1.0, b * 1.0) for a, b in uv[-1]])
    return Geo(v, f, uv, src)


def lathe(profile, n=24, cap0=False, cap1=False, wobble=None):
    """Surface of revolution about Y; profile [(r, y), ...] from bottom to top. wobble(angle, k) scales the radius."""
    rings = []
    a = -np.arange(n) * TAU / n
    for k, (r, y) in enumerate(profile):
        rr = np.full(n, max(r, 1e-5)) * (np.array([wobble(-x, k) for x in a]) if wobble else 1.0)
        rings.append(np.stack([np.cos(a) * rr, np.full(n, y), np.sin(a) * rr], 1))
    return grid(rings, cap0=cap0, cap1=cap1)


def frames(P, closed=False, up=None):
    P = np.asarray(P, float); n = len(P)
    t = [norm(P[(i + 1) % n] - P[i - 1]) if closed else norm(P[min(i + 1, n - 1)] - P[max(i - 1, 0)]) for i in range(n)]
    r = np.asarray(up if up is not None else (v3(0, 1, 0) if abs(t[0][1]) < 0.9 else v3(1, 0, 0)), float)
    N = []; nn = norm(r - t[0] * np.dot(r, t[0]))
    for i in range(n):
        nn = norm(nn - t[i] * np.dot(nn, t[i])); N.append(nn)
    if closed:       # spread the leftover twist
        e = norm(N[-1] - t[0] * np.dot(N[-1], t[0])); ang = math.atan2(np.dot(np.cross(e, N[0]), t[0]), np.dot(e, N[0]))
        for i in range(n):
            a = ang * i / n; N[i] = N[i] * math.cos(a) + np.cross(t[i], N[i]) * math.sin(a)
    return t, N, [np.cross(t[i], N[i]) for i in range(n)]


def sweep(P, r, n=10, closed=False, cap=True, shape=None, up=None, squash=(1.0, 1.0), twist=0.0):
    """Tube along points P. r: radius or one per point; shape: (k,2) cross-section used instead of a circle, scaled by r (counter-clockwise)."""
    P = np.asarray(P, float); m = len(P); rr = np.full(m, r) if np.isscalar(r) else np.asarray(r, float)
    t, N, B = frames(P, closed, up)
    if shape is None:
        a = np.arange(n) * TAU / n; shape = np.stack([np.cos(a) * squash[0], np.sin(a) * squash[1]], 1)
    shape = np.asarray(shape, float); rings = []
    for i in range(m):
        ca, sa = math.cos(twist * i), math.sin(twist * i)
        sx = shape[:, 0] * ca - shape[:, 1] * sa; sy = shape[:, 0] * sa + shape[:, 1] * ca
        rings.append(P[i] + (np.outer(sx, N[i]) + np.outer(sy, B[i])) * max(rr[i], 1e-5))
    return grid(rings, closed_v=closed, cap0=cap and not closed, cap1=cap and not closed)


def strip(P, width, thick, up, closed=False, cap=True):
    """Webbing: a flat band along P, `width` across and `thick` through; `up` is the way its face looks at the first point."""
    w, h = width / 2, thick / 2; b = min(w, h) * 0.6
    sh = [(h, -w + b), (h, 0), (h, w - b), (h - b, w), (-h + b, w), (-h, w - b), (-h, 0), (-h, -w + b), (-h + b, -w), (h - b, -w)]
    return sweep(P, 1.0, shape=sh, up=up, closed=closed, cap=cap)


def sphere(r=1.0, nu=20, nv=12, arc=1.0):
    """Ball about Y; arc < 1 keeps only the top part."""
    th = np.linspace(math.pi * arc, 0, nv + 1)
    return lathe([(math.sin(a) * r, math.cos(a) * r) for a in th], nu)


def torus(R, r, n=28, k=10, arc=TAU, squash=(1.0, 1.0)):
    """Ring in the XY plane."""
    full = abs(arc - TAU) < 1e-6; m = n if full else n + 1
    a = np.arange(m) * arc / n
    return sweep(np.stack([np.cos(a) * R, np.sin(a) * R, np.zeros(m)], 1), r, k, closed=full, up=(0, 0, 1), squash=squash)


def smooth(P, n=40, closed=False):
    """Catmull-Rom through control points, resampled evenly to n points."""
    P = np.asarray(P, float); m = len(P); seg = m if closed else m - 1; out = []
    g = (lambda i: P[i % m]) if closed else (lambda i: P[min(max(i, 0), m - 1)] if 0 <= i < m else (2 * P[0] - P[1] if i < 0 else 2 * P[-1] - P[-2]))
    for s in range(seg):
        a, b, c, d = g(s - 1), g(s), g(s + 1), g(s + 2)
        for t in np.linspace(0, 1, 16, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    out = np.array(out); q = np.vstack([out, out[:1]]) if closed else out
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(q[1:] - q[:-1], axis=1))])
    want = np.linspace(0, L[-1], n, endpoint=not closed)
    return np.stack([np.interp(want, L, q[:, k]) for k in range(P.shape[1])], 1)


def curve(xs, ys, x):
    """Smooth 1-D curve through (xs, ys), no overshoot."""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float); h = np.diff(xs); d = np.diff(ys) / h; m = np.zeros(len(xs))
    for i in range(1, len(xs) - 1):
        m[i] = 0 if d[i - 1] * d[i] <= 0 else 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])
    m[0], m[-1] = d[0], d[-1]
    x = np.asarray(x, float); i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2); t = np.clip((x - xs[i]) / h[i], 0, 1)
    return (2 * t ** 3 - 3 * t * t + 1) * ys[i] + (t ** 3 - 2 * t * t + t) * h[i] * m[i] + (-2 * t ** 3 + 3 * t * t) * ys[i + 1] + (t ** 3 - t * t) * h[i] * m[i + 1]


def _from_bm(bm):
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    g = Geo([tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]); bm.free(); return g


def rbox(x, y, z, r=0.002, seg=2, taper=None):
    """Box of full size x, y, z with rounded edges. taper(point) -> point is applied before rounding."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        p = np.array(v.co) * (x, y, z); v.co = taper(p) if taper else p
    if r > 0: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, min(x, y, z) * 0.49), segments=seg, profile=0.5, affect='EDGES')
    return _from_bm(bm)


def plate(poly, depth, r=0.002, seg=2):
    """A 2-D outline (counter-clockwise in XY) given a thickness along Z, centred, with rounded edges."""
    bm = bmesh.new(); vs = [bm.verts.new((p[0], p[1], -depth / 2)) for p in poly]; f = bm.faces.new(list(reversed(vs)))
    ex = bmesh.ops.extrude_face_region(bm, geom=[f]); top = [g for g in ex['geom'] if isinstance(g, bmesh.types.BMVert)]
    for v in top: v.co.z += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if r > 0:
        es = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-7]
        bmesh.ops.bevel(bm, geom=es, offset=min(r, depth * 0.45), segments=seg, profile=0.5, affect='EDGES')
    return _from_bm(bm)


def drum(r, h, b=0.002, n=28, seg=3):
    """Cylinder about Y, centred, with rounded rims."""
    p = [(r - b + b * math.sin(a), -h / 2 + b - b * math.cos(a)) for a in np.linspace(0, math.pi / 2, seg + 1)]
    p += [(r - b + b * math.cos(a), h / 2 - b + b * math.sin(a)) for a in np.linspace(0, math.pi / 2, seg + 1)]
    return lathe(p, n, cap0=True, cap1=True)


def bolt(r=0.004, h=0.003, hexagon=True):
    """A bolt head sitting on y = 0."""
    g = lathe([(r, 0), (r, h * 0.7), (r * 0.8, h)], 6 if hexagon else 14, cap1=True); return g


# ---------------------------------------------------------------- items
class Node:
    """One mesh of an item, in its own space, placed under its parent."""

    def __init__(self, name, parent=None, M=None, mat=None):
        self.name, self.parent, self.M = name, parent, np.eye(4) if M is None else M
        self.parts, self.kids, self.dots, self.only, self.extras = [], [], [], mat, {}
        self.apart = 0.0          # metres this part is moved away while the shading is baked, for parts that come off in the game
        if parent: parent.kids.append(self)

    def add(self, g, mat, M=None, density=1.0):
        self.parts.append((outward(g if M is None else g.at(M)), mat, density)); return self

    def child(self, name, M=None, mat=None):
        return Node(name, self, M, mat)

    def dot(self, name, x, y, z, rot=None):
        """A named empty: a grip, a tip, a place where a rope is tied."""
        self.dots.append((name, T(x, y, z) @ (np.eye(4) if rot is None else rot))); return self


ITEMS = []


def outward(g):
    """Closed shapes that came out inside out are turned round. Open ones are left alone: some are meant to be seen from within."""
    E = {(a, b) for f in g.f for a, b in zip(f, f[1:] + f[:1])}
    if any((b, a) not in E for a, b in E): return g
    p = g.v - g.v.mean(0); vol = sum(float(np.dot(p[f[0]], np.cross(p[f[i]], p[f[i + 1]]))) for f in g.f for i in range(1, len(f) - 1))
    return g if vol >= 0 else g.flip()


def item(name, atlas='gear', density=1.0, smooth_angle=38):
    n = Node(name); n.atlas, n.density, n.angle = atlas, density, smooth_angle; ITEMS.append(n); return n


# ---------------------------------------------------------------- materials
class Sh:
    """Builds a node tree with four results: colour, roughness, metalness and height (metres)."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name); self.mat.use_nodes = True
        self.t = self.mat.node_tree; self.t.nodes.clear(); self.n = self.t.nodes; self.l = self.t.links
        self._co = {}

    def node(self, kind, **kw):
        n = self.n.new(kind)
        for k, v in kw.items(): setattr(n, k, v)
        return n

    def plug(self, sock, val):
        if isinstance(val, bpy.types.NodeSocket): self.l.new(val, sock)
        elif isinstance(val, (tuple, list)) and len(val) == 3 and len(sock.default_value) == 4: sock.default_value = (*val, 1)
        else: sock.default_value = val

    def co(self, which='Object'):
        if which not in self._co:
            if which == 'src': n = self.node('ShaderNodeUVMap', uv_map='src'); self._co[which] = n.outputs[0]
            else: n = self.node('ShaderNodeTexCoord'); self._co[which] = n.outputs[which]
        return self._co[which]

    def map(self, scale=(1, 1, 1), co='Object', rot=(0, 0, 0), loc=(0, 0, 0)):
        n = self.node('ShaderNodeMapping'); self.plug(n.inputs['Vector'], self.co(co) if isinstance(co, str) else co)
        n.inputs['Scale'].default_value = scale; n.inputs['Rotation'].default_value = rot; n.inputs['Location'].default_value = loc; return n.outputs[0]

    def noise(self, scale, co=None, detail=4, rough=0.55, dist=0.0):
        n = self.node('ShaderNodeTexNoise'); self.plug(n.inputs['Vector'], co if co is not None else self.co()); n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist; return n.outputs[0]

    def cells(self, scale, co=None, feature='F1', out='Distance', rand=1.0):
        n = self.node('ShaderNodeTexVoronoi', feature=feature); self.plug(n.inputs['Vector'], co if co is not None else self.co()); n.inputs['Scale'].default_value = scale
        n.inputs['Randomness'].default_value = rand; return n.outputs[out]

    def sep(self, v):
        n = self.node('ShaderNodeSeparateXYZ'); self.plug(n.inputs[0], v); return n.outputs

    def m(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, x in enumerate((a, b, c)): self.plug(n.inputs[i], x)
        return n.outputs[0]

    def rng(self, x, a, b, c=0.0, d=1.0, smooth_=True):
        n = self.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP' if smooth_ else 'LINEAR')
        for i, q in enumerate((x, a, b, c, d)): self.plug(n.inputs[i], q)
        return n.outputs[0]

    def ramp(self, x, stops):
        n = self.node('ShaderNodeValToRGB'); self.plug(n.inputs[0], x); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for k, (p, c) in enumerate(stops): e[k].position = p; e[k].color = (*lin(c), 1)
        return n.outputs[0]

    def mixc(self, a, b, f, mode='MIX'):
        n = self.node('ShaderNodeMix', data_type='RGBA', blend_type=mode); self.plug(n.inputs[0], f); self.plug(n.inputs[6], a); self.plug(n.inputs[7], b); return n.outputs[2]

    def tint(self):
        n = self.node('ShaderNodeVertexColor', layer_name='tint'); return n.outputs[0]

    def edge(self, r=0.0015):
        """1 on outer edges, 0 on flat faces."""
        b = self.node('ShaderNodeBevel', samples=6); b.inputs['Radius'].default_value = r; g = self.node('ShaderNodeNewGeometry')
        d = self.node('ShaderNodeVectorMath', operation='DOT_PRODUCT'); self.l.new(b.outputs[0], d.inputs[0]); self.l.new(g.outputs['Normal'], d.inputs[1])
        ao = self.node('ShaderNodeAmbientOcclusion', samples=6, inside=True, only_local=True); ao.inputs['Distance'].default_value = r * 1.6
        return self.m('MULTIPLY', self.rng(d.outputs['Value'], 0.995, 0.9), self.rng(ao.outputs['AO'], 0.75, 0.45), clamp=True)

    def cavity(self, r=0.006):
        ao = self.node('ShaderNodeAmbientOcclusion', samples=8, only_local=True); ao.inputs['Distance'].default_value = r; return self.rng(ao.outputs['AO'], 0.85, 0.3)

    def done(self, color, rough=0.5, metal=0.0, height=None, round_=0.0008, tint=True):
        col = self.mixc(color if isinstance(color, bpy.types.NodeSocket) else lin(color), self.tint(), 1.0, 'MULTIPLY') if tint else color
        e = self.node('ShaderNodeEmission', name='E_COL'); self.plug(e.inputs[0], col)
        c = self.node('ShaderNodeCombineXYZ'); self.plug(c.inputs[0], 1.0); self.plug(c.inputs[1], rough); self.plug(c.inputs[2], metal)
        o = self.node('ShaderNodeEmission', name='E_ORM'); self.l.new(c.outputs[0], o.inputs[0])
        p = self.node('ShaderNodeBsdfPrincipled', name='P'); self.plug(p.inputs['Base Color'], col); self.plug(p.inputs['Roughness'], rough); self.plug(p.inputs['Metallic'], metal)
        nrm = None
        if round_:
            b = self.node('ShaderNodeBevel', samples=6); b.inputs['Radius'].default_value = round_; nrm = b.outputs[0]
        if height is not None:
            h = self.node('ShaderNodeBump'); h.inputs['Strength'].default_value = 1.0; h.inputs['Distance'].default_value = 1.0; self.plug(h.inputs['Height'], height)
            if nrm: self.l.new(nrm, h.inputs['Normal'])
            nrm = h.outputs[0]
        if nrm: self.l.new(nrm, p.inputs['Normal'])
        self.node('ShaderNodeOutputMaterial', name='OUT'); self.l.new(p.outputs[0], self.n['OUT'].inputs[0]); self.node('ShaderNodeTexImage', name='BAKE'); return self.mat


_MATS = {}


def material(fn):
    """Decorator: one Blender material per set of arguments."""
    def wrap(*a, **k):
        key = fn.__name__ + repr(a) + repr(sorted(k.items(), key=lambda x: x[0]))
        if key not in _MATS: _MATS[key] = fn(Sh(fn.__name__), *a, **k)
        return _MATS[key]
    return wrap


def picture(name, arr, srgb=True):
    """numpy (H, W, 3|1) in 0..1, first row at the top."""
    a = np.asarray(arr, np.float32); a = a[..., None] if a.ndim == 2 else a
    if a.shape[2] == 1: a = np.repeat(a, 3, 2)
    h, w, _ = a.shape; im = bpy.data.images.new(name, w, h, alpha=False, float_buffer=not srgb)
    im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((h, w, 1), np.float32)], 2).ravel()); im.pack(); return im


# ---------------------------------------------------------------- to Blender
def chart_scale(g):
    """Charts are drawn before a shape is squashed or shrunk: what brings them back to the size of the surface."""
    a3 = a2 = 0.0
    for q, u in zip(g.f, g.uv):
        if u is None: continue
        p = g.v[list(q)]; a3 += 0.5 * float(np.linalg.norm(sum(np.cross(p[i] - p[0], p[i + 1] - p[0]) for i in range(1, len(q) - 1)))); u = np.asarray(u, float); a2 += 0.5 * abs(float(np.dot(u[:, 0], np.roll(u[:, 1], -1)) - np.dot(u[:, 1], np.roll(u[:, 0], -1))))
    return math.sqrt(a3 / a2) if a2 > 1e-14 and a3 > 1e-14 else 1.0


def to_object(node, density):
    """Mesh object of one node, with material slots, `atlas` and `src` UVs and the tint attribute."""
    V, F, uv, src, mi, tint, mats, auto, dens = [], [], [], [], [], [], [], [], []
    for g, mat, d in node.parts:
        if mat not in mats: mats.append(mat)
        k = mats.index(mat); base = len(V)
        V.extend((p[0], -p[2], p[1]) for p in g.v); tint.extend(tuple(c) for c in g.tint)
        if g.uv and not node.only: d = d * chart_scale(g)
        for i, q in enumerate(g.f):
            F.append(tuple(base + j for j in q)); mi.append(k); dens.append(d)
            u = g.uv[i] if g.uv else None; auto.append(u is None); uv.extend(u or [(0, 0)] * len(q))
            s = g.src[i] if g.src else None; src.extend(s or [(0, 0)] * len(q))
    me = bpy.data.meshes.new(node.name); me.from_pydata(V, [], F); me.update()
    A = me.uv_layers.new(name='atlas'); B = me.uv_layers.new(name='src')
    A.data.foreach_set('uv', np.array(uv, np.float32).ravel()); B.data.foreach_set('uv', np.array(src, np.float32).ravel())
    at = me.attributes.new('tint', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.array([(*lin(c), 1) for c in tint], np.float32).ravel())
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', np.array(mi, np.int32))
    ob = bpy.data.objects.new(node.name, me); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    if any(auto):
        me.polygons.foreach_set('select', np.array(auto)); A.active = True
        bpy.context.tool_settings.mesh_select_mode = (False, False, True)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0, area_weight=0.3, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    # bring every chart to metres times its density
    A = me.uv_layers['atlas']; q = np.empty(len(me.loops) * 2, np.float32); A.data.foreach_get('uv', q); q = q.reshape(-1, 2)
    a3 = a2 = 0.0
    for p in me.polygons:
        if auto[p.index]:
            a3 += p.area; pts = q[list(p.loop_indices)]; x, y = pts[:, 0], pts[:, 1]; a2 += 0.5 * abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))
    k = math.sqrt(a3 / a2) if a2 > 1e-12 else 1.0
    for p in me.polygons:
        q[list(p.loop_indices)] *= density * dens[p.index] * (k if auto[p.index] else 1.0)
    A.data.foreach_set('uv', q.ravel()); A.active = True; A.active_render = True
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update(); return ob


def blender_matrix(M):
    from mathutils import Matrix
    C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.0]]); return Matrix((C @ M @ C.T).tolist())
