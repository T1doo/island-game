"""Small procedural-geometry kit on top of Blender (bpy). Geometry is authored in game space (Y up)."""
import math
import random

import bpy  # isort: skip  (must come before bmesh)
import bmesh
import numpy as np
from mathutils import Vector, noise

UP = np.array([0.0, 1.0, 0.0])


def v3(x, y, z):
    return np.array([x, y, z], dtype=float)


def norm(v):
    l = float(np.linalg.norm(v))
    return v / l if l > 1e-9 else v


def lin(c):
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def shade(c, f):
    return tuple(min(1.0, max(0.0, x * f)) for x in c)


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def rot_axis(axis, a):
    axis = norm(axis)
    x, y, z = axis
    c, s = math.cos(a), math.sin(a)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
                     [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
                     [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def fnoise(p, scale=1.0, octaves=4):
    return noise.fractal(Vector((p[0] * scale, p[1] * scale, p[2] * scale)), 1.0, 2.0, octaves)


class MB:
    """Mesh builder: per-vertex position/normal/colour(sRGB)/uv/wind(weight, phase), and `g`, where the vertex lies on
    its piece of timber: metres across and along the grain, moved by `grain_offset` so that every piece is cut from
    another part of the photograph. The `tri-wood` parts are written with `g` in place of uv."""

    def __init__(self):
        self.v, self.n, self.c, self.uv, self.w, self.f, self.g, self.fix = [], [], [], [], [], [], [], []

    def add(self, p, n, c, uv=(0.0, 0.0), w=(0.0, 0.0), g=(0.0, 0.0), fix=False):
        self.fix.append(fix)                    # keeps the normal given here when the rest is shaded by `sharp_angle`
        self.g.append((float(g[0]), float(g[1])))
        self.v.append((float(p[0]), float(p[1]), float(p[2])))
        self.n.append((float(n[0]), float(n[1]), float(n[2])))
        self.c.append((float(c[0]), float(c[1]), float(c[2])))
        self.uv.append((float(uv[0]), float(uv[1])))
        self.w.append((float(w[0]), float(w[1])))
        return len(self.v) - 1

    def tri(self, a, b, c):
        self.f.append((a, b, c))

    def quad(self, a, b, c, d):
        self.f.append((a, b, c, d))

    def merge(self, other, M=None, t=None):
        base = len(self.v)
        for i in range(len(other.v)):
            p = np.array(other.v[i]); n = np.array(other.n[i])
            if M is not None:
                p = M @ p; n = norm(M @ n)
            if t is not None:
                p = p + t
            self.add(p, n, other.c[i], other.uv[i], other.w[i], other.g[i], other.fix[i])
        for f in other.f:
            self.f.append(tuple(base + k for k in f))

    def tris(self):
        return sum(len(f) - 2 for f in self.f)

    def corner_normals(self, angle):
        """One normal per face corner: that of a vertex added with `fix`, otherwise the mean of the faces that meet
        there and lie within `angle` degrees of this one, so rounded parts are smooth and edges stay crisp."""
        lim = math.cos(math.radians(angle))
        V = np.array(self.v)
        fn, at = [], [[] for _ in self.v]
        for k, f in enumerate(self.f):
            a, b, c = V[f[0]], V[f[1]], V[f[2]]
            n = np.cross(b - a, c - a)
            if len(f) == 4:
                n = n + np.cross(c - a, V[f[3]] - a)
            l = math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2])
            fn.append((n[0], n[1], n[2], l))
            for v in f:
                if not self.fix[v]:
                    at[v].append(k)
        out = []
        for k, f in enumerate(self.f):
            x, y, z, l = fn[k]
            if l < 1e-12:
                x, y, z, l = 0.0, 1.0, 0.0, 1.0
            u = (x / l, y / l, z / l)
            for v in f:
                if self.fix[v]:
                    out.append(self.n[v])
                    continue
                sx = sy = sz = 0.0
                for m in at[v]:
                    a, b, c, w = fn[m]
                    if m == k or (w > 1e-12 and a * u[0] + b * u[1] + c * u[2] >= lim * w):
                        sx += a; sy += b; sz += c
                q = math.sqrt(sx * sx + sy * sy + sz * sz)
                out.append((sx / q, sy / q, sz / q) if q > 1e-12 else u)
        return out

    def to_object(self, name, custom_normals=True, sharp_angle=None):
        mesh = bpy.data.meshes.new(name)
        # game (x, y, z) → blender (x, -z, y)
        verts = [(p[0], -p[2], p[1]) for p in self.v]
        mesh.from_pydata(verts, [], self.f)
        mesh.update()
        col = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        flat = []
        for c in self.c:
            l = lin(c); flat.extend((l[0], l[1], l[2], 1.0))
        col.data.foreach_set('color', flat)
        mesh.color_attributes.active_color = col
        uv = mesh.uv_layers.new(name='UVMap')
        wind = mesh.uv_layers.new(name='Wind')
        coords = self.g if '__tri-wood' in name else self.uv
        for li, loop in enumerate(mesh.loops):
            vi = loop.vertex_index
            uv.data[li].uv = coords[vi]
            wind.data[li].uv = self.w[vi]
        for poly in mesh.polygons:
            poly.use_smooth = True
        if custom_normals:
            mesh.normals_split_custom_set_from_vertices([(n[0], -n[2], n[1]) for n in self.n])
        elif sharp_angle is not None:
            mesh.normals_split_custom_set([(n[0], -n[2], n[1]) for n in self.corner_normals(sharp_angle)])
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        mat = bpy.data.materials.get('M') or bpy.data.materials.new('M')
        mesh.materials.append(mat)
        return obj


def grain_offset(p):
    """(across, along): a repeatable place on the wood photograph for the piece at p. `across` starts at a multiple of
    ten, 10..90, which tells the shader that the vertex has grain at all and gives the piece a tone of its own."""
    h = abs(math.sin(p[0] * 12.9898 + p[1] * 78.233 + p[2] * 37.719) * 43758.5453)
    h -= math.floor(h)
    return 10.0 * (1 + int(h * 9)) + 3 + (h * 97) % 3, (h * 1319) % 7


def tube(mb, pts, radii, sides, cols, winds, cap=True, start_normal=None, squash=None):
    """Sweep a ring along pts. cols/winds: per-ring lists. squash: per-ring (a, b) radius multipliers."""
    n = len(pts)
    tang = [norm(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]) for i in range(n)]
    t0 = tang[0]
    ref = start_normal if start_normal is not None else (v3(1, 0, 0) if abs(t0[0]) < 0.9 else v3(0, 0, 1))
    nrm = norm(np.cross(np.cross(t0, ref), t0))
    rings = []
    ga, gl = grain_offset(pts[0] + (pts[-1] - pts[0]) * 0.37)
    for i in range(n):
        if i:
            gl += float(np.linalg.norm(pts[i] - pts[i - 1]))
        nrm = norm(nrm - tang[i] * float(np.dot(nrm, tang[i])))
        b = np.cross(tang[i], nrm)
        ring = []
        for j in range(sides):
            a = 2 * math.pi * j / sides
            sa, sb = squash[i] if squash else (1.0, 1.0)
            d = math.cos(a) * nrm * sa + math.sin(a) * b * sb
            ring.append(mb.add(pts[i] + d * radii[i], norm(d), cols[i] if not callable(cols) else cols(i, j), (j / sides, i / max(1, n - 1)), winds[i],
                               (ga + math.pi * radii[i] * (1 - abs(2 * j / sides - 1)), gl)))
        rings.append(ring)
    for i in range(n - 1):
        for j in range(sides):
            mb.quad(rings[i][j], rings[i][(j + 1) % sides], rings[i + 1][(j + 1) % sides], rings[i + 1][j])
    if cap:
        c = cols[-1] if not callable(cols) else cols(n - 1, 0)
        tip = mb.add(pts[-1] + tang[-1] * radii[-1] * 0.4, tang[-1], c, (0.5, 1.0), winds[-1], (ga, gl + radii[-1]))
        for j in range(sides):
            mb.tri(rings[-1][j], rings[-1][(j + 1) % sides], tip)
    return rings


BOX_FACES = [((1, 0, 0), [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)]),
             ((-1, 0, 0), [(-1, -1, 1), (-1, 1, 1), (-1, 1, -1), (-1, -1, -1)]),
             ((0, 1, 0), [(-1, 1, 1), (1, 1, 1), (1, 1, -1), (-1, 1, -1)]),
             ((0, -1, 0), [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)]),
             ((0, 0, 1), [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]),
             ((0, 0, -1), [(1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1)])]


def box(mb, center, half, col, M=None, top_col=None, wind=(0.0, 0.0), ch=None):
    """Box with worn edges: the faces are drawn in by `ch` (picked from the size when left out, 0 for a sharp box) and
    the gaps are closed between the vertices the faces already have, so the light rolls over the edge and the mesh
    gains no vertices. M: optional 3x3 rotation. Wood grain runs along the longest side."""
    c0 = np.array(center, dtype=float)
    lo, hi = min(half), max(half)
    if ch is None:
        ch = min(0.2 * lo, 0.03) if lo >= 0.018 and hi >= 0.1 else 0.0
    long = max(range(3), key=lambda a: half[a])
    across, along = grain_offset(c0)
    at = {}                                     # (face axis, corner signs) → vertex
    for nrm, corners in BOX_FACES:
        n_ = np.array(nrm, dtype=float)
        fa = max(range(3), key=lambda a: abs(nrm[a]))
        if M is not None:
            n_ = M @ n_
        base = col
        if nrm == (0, 1, 0) and top_col is not None:
            base = top_col
        elif nrm == (0, -1, 0):
            base = shade(col, 0.6)
        elif nrm[1] == 0:
            base = shade(col, 0.86 if nrm[0] != 0 else 0.93)
        o = [a for a in range(3) if a not in (fa, long)][0]
        ids = []
        for sg in corners:
            p = np.array([sg[a] * (half[a] - (0 if a == fa else ch)) for a in range(3)], dtype=float)
            if fa == long:                      # end grain: the rings show as short streaks
                a1, a2 = [a for a in range(3) if a != fa]
                g = (across + p[a1], along + p[a2] * 0.2)
            else:
                g = (across + p[o] + (half[fa] + half[o]) * (1 if nrm[fa] > 0 else 0), along + p[long])
            if M is not None:
                p = M @ p
            at[(fa, sg)] = mb.add(c0 + p, n_, base, (0, 0), wind, g, True)
            ids.append(at[(fa, sg)])
        mb.quad(*ids)
    if ch <= 0:
        return
    for a, b in ((0, 1), (1, 2), (2, 0)):       # the twelve edges: between the face across axis a and the one across axis b
        c = 3 - a - b
        for sa in (-1, 1):
            for sb in (-1, 1):
                def key(axis, sc):
                    sg = [0, 0, 0]
                    sg[a], sg[b], sg[c] = sa, sb, sc
                    return at[(axis, tuple(sg))]
                q = (key(a, -1), key(b, -1), key(b, 1), key(a, 1))
                mb.quad(*(q if sa * sb > 0 else q[::-1]))
    for sx in (-1, 1):                          # and the eight corners
        for sy in (-1, 1):
            for sz in (-1, 1):
                t = tuple(at[(a, (sx, sy, sz))] for a in range(3))
                mb.tri(*(t if sx * sy * sz > 0 else t[::-1]))


def cylinder(mb, p0, p1, r0, r1, sides, col, wind=(0.0, 0.0), cap=True, col1=None):
    pts = [np.array(p0, dtype=float), np.array(p1, dtype=float)]
    return tube(mb, pts, [r0, r1], sides, [col, col1 or col], [wind, wind], cap=cap)


def icosphere(subdiv):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    bm.verts.ensure_lookup_table()
    verts = [np.array(v.co) for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return verts, faces


def rock(rng, size, subdiv=3, planes=7, amp=0.22, base_col=(0.56, 0.54, 0.5), sink=0.3):
    """Chunky boulder: noisy icosphere clipped by random planes. Returns MB (no custom normals)."""
    verts, faces = icosphere(subdiv)
    off = v3(rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(-50, 50))
    cuts = []
    for _ in range(planes):
        n = norm(v3(rng.gauss(0, 1), rng.gauss(0, 0.8), rng.gauss(0, 1)))
        cuts.append((n, rng.uniform(0.6, 0.9)))
    mb = MB()
    sx, sy, sz = size
    out = []
    for p in verts:
        d = norm(p)
        r = 1.0 + amp * fnoise(d + off, 1.1, 4) + amp * 0.35 * fnoise(d + off, 3.3, 3)
        q = d * r
        for n, dist in cuts:
            e = float(np.dot(q, n)) - dist
            if e > 0:
                q = q - n * e * 0.94
        q = q + d * 0.03 * fnoise(d * 6 + off, 2.0, 2)
        q = v3(q[0] * sx, q[1] * sy, q[2] * sz)
        if q[1] < -sink * sy:
            q[1] = -sink * sy
        out.append((q, r))
    ymin = min(q[1] for q, _ in out); ymax = max(q[1] for q, _ in out)
    for q, r in out:
        h = (q[1] - ymin) / max(1e-6, ymax - ymin)
        tint = 0.72 + 0.34 * h + 0.5 * (r - 1.0) + 0.06 * fnoise(q + off, 0.9, 3)
        warm = fnoise(q * 0.6 + off * 2, 1.0, 2) * 0.05
        c = (base_col[0] * tint + warm, base_col[1] * tint + warm * 0.4, base_col[2] * tint - warm)
        mb.add(q, norm(q), tuple(min(1, max(0, x)) for x in c), (0, 0), (0, 0))
    for f in faces:
        mb.f.append(f)
    return mb


def export_glb(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_normals=True, export_texcoords=True, export_materials='PLACEHOLDER',
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=True, export_animations=False,
                              export_apply=False)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
