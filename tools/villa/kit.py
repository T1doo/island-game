"""Furniture kit builder: small modelling vocabulary on top of bmesh, used by furniture.py.

Items are authored in game space around their own origin: x right, y up (0 = floor), z towards the item's front.
Sizes in metres. Every primitive takes a material name from materials.py.
"""
import math

import bpy  # isort: skip
import bmesh
from mathutils import Matrix, Vector

from core import B, get_mat
from materials import MATS

ITEMS = {}
PICTURES = {'mount_art'}  # materials of painted sheets, see bake_ao in build_kit.py
HANGING = set()          # items high on a wall: no floor under them when the occlusion is baked


def item(name, **kw):
    """Register a kit item: `fn(k, **kw)` draws it into a K."""
    def deco(fn):
        assert name not in ITEMS, f'two kit items are called {name}'
        ITEMS[name] = (fn, kw)
        return fn
    return deco


def variant(name, of, **kw):
    fn, kw0 = ITEMS[of]
    ITEMS[name] = (fn, {**kw0, **kw})


class K:
    def __init__(self, name):
        self.name = name
        self.V, self.F, self.FM, self.FS, self.FUV = [], [], [], [], []
        self.mats = []
        self.cols = []       # [x0, y0, z0, x1, y1, z1, cam]
        self.seats = []      # (kind, x, y, z, yaw_deg, label)
        self.lamps = []      # (x, y, z, power, color, radius)
        self.tvs = []        # (x, y, z, w, h)
        self.switches = []   # (x, y, z)
        self.stack = [Matrix.Identity(4)]

    # ------------------------------------------------------------ transforms
    def push(self, x=0.0, y=0.0, z=0.0, yaw=0.0, pitch=0.0, roll=0.0, s=1.0):
        """Local frame for what follows: move, then turn (degrees: yaw about y, pitch about x, roll about z)."""
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Y') @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Rotation(math.radians(roll), 4, 'Z') @ Matrix.Scale(s, 4)
        self.stack.append(self.stack[-1] @ m)
        return self

    def pop(self):
        self.stack.pop()

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.pop()

    # ------------------------------------------------------------ emit
    def _mi(self, mat):
        assert mat in MATS, mat
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def emit(self, bm, mat, flat=False, uvs=None):
        """Take the faces of a temporary bmesh. `uvs(face) -> [(u, v) per loop]` gives explicit texture coordinates."""
        mi = self._mi(mat)
        m = self.stack[-1]
        flip = m.determinant() < 0
        base = len(self.V)
        bm.verts.index_update()
        for v in bm.verts:
            self.V.append(m @ v.co)
        for f in bm.faces:
            idx = [base + v.index for v in f.verts]
            uv = uvs(f) if uvs else None
            if flip:
                idx.reverse()
                if uv:
                    uv = uv[::-1]
            self.F.append(idx)
            self.FM.append(mi)
            self.FS.append(not flat)
            self.FUV.append(uv)
        bm.free()

    # ------------------------------------------------------------ primitives
    def box(self, x0, y0, z0, x1, y1, z1, mat, r=0.0, seg=2, flat=False, uv01=None):
        """Box, optionally with rounded edges of radius r. uv01='S' (etc.) maps 0..1 across that face (art, screens)."""
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        z0, z1 = min(z0, z1), max(z0, z1)
        bm = bmesh.new()
        ret = bmesh.ops.create_cube(bm, size=1.0)
        for v in ret['verts']:
            v.co = Vector((x0 + (v.co.x + 0.5) * (x1 - x0), y0 + (v.co.y + 0.5) * (y1 - y0), z0 + (v.co.z + 0.5) * (z1 - z0)))
        r = min(r, 0.48 * min(x1 - x0, y1 - y0, z1 - z0))
        if r > 0.0005:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        uvs = None
        if uv01:
            axis = {'S': (2, 1), 'N': (2, -1), 'E': (0, 1), 'W': (0, -1), 'U': (1, 1), 'D': (1, -1)}[uv01]

            def uvs(f, axis=axis):
                n = f.normal
                if n[axis[0]] * axis[1] < 0.9:
                    return None
                out = []
                for v in f.verts:
                    c = v.co
                    if axis[0] == 2:
                        u = (c.x - x0) / (x1 - x0)
                        out.append((u if axis[1] > 0 else 1 - u, (c.y - y0) / (y1 - y0)))
                    elif axis[0] == 0:
                        u = (c.z - z0) / (z1 - z0)
                        out.append((1 - u if axis[1] > 0 else u, (c.y - y0) / (y1 - y0)))
                    else:
                        out.append(((c.x - x0) / (x1 - x0), 1 - (c.z - z0) / (z1 - z0)))
                return out
        self.emit(bm, mat, flat=flat or r <= 0.0005, uvs=uvs)

    def cyl(self, x, y0, z, r, h, mat, seg=20, r2=None, axis='y', bev=0.0, cap=True):
        """Cylinder or cone standing on (x, y0, z); axis 'x'/'z' lays it down starting at that point."""
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
        # Blender builds it along z, centred: stand it up along y
        rot = Matrix.Rotation(-math.pi / 2, 4, 'X') if axis == 'y' else Matrix.Rotation(math.pi / 2, 4, 'Y') if axis == 'x' else Matrix.Identity(4)
        off = Vector((0, h / 2, 0)) if axis == 'y' else Vector((h / 2, 0, 0)) if axis == 'x' else Vector((0, 0, h / 2))
        bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector((x, y0, z)) + off) @ rot, verts=list(bm.verts))
        if bev > 0 and cap:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 1.0]
            bmesh.ops.bevel(bm, geom=edges, offset=min(bev, r * 0.45, h * 0.45), segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        self.emit(bm, mat)

    def ball(self, x, y, z, r, mat, sy=1.0, seg=16, sx=1.0, sz=1.0):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2), radius=r)
        bmesh.ops.transform(bm, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), verts=list(bm.verts))
        self.emit(bm, mat)

    def lathe(self, profile, mat, x=0.0, z=0.0, y=0.0, seg=24, close=True, sx=1.0, sz=1.0):
        """Revolve [(radius, height), ...] (bottom to top) about the vertical axis. A radius of 0 closes that end."""
        bm = bmesh.new()
        rings = []
        for (r, h) in profile:
            if r <= 1e-6:
                rings.append([bm.verts.new((x, y + h, z))])
            else:
                rings.append([bm.verts.new((x + math.cos(a) * r * sx, y + h, z + math.sin(a) * r * sz)) for a in (k * 2 * math.pi / seg for k in range(seg))])
        for a, b in zip(rings, rings[1:]):
            for k in range(seg):
                k2 = (k + 1) % seg
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    bm.faces.new((a[0], b[k2], b[k]))
                elif len(b) == 1:
                    bm.faces.new((a[k], a[k2], b[0]))
                else:
                    bm.faces.new((a[k], a[k2], b[k2], b[k]))
        if close:
            for ring, rev in ((rings[0], False), (rings[-1], True)):
                if len(ring) > 1:
                    bm.faces.new(ring if not rev else ring[::-1])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        self.emit(bm, mat)

    def tube(self, pts, r, mat, seg=8, cap=True, r_end=None):
        """Round bar along a polyline; corners are mitred. r_end tapers it."""
        pts = [Vector(p) for p in pts]
        bm = bmesh.new()
        rings = []
        up = Vector((0, 1, 0))
        prev_n = None
        for i, p in enumerate(pts):
            d = ((pts[min(i + 1, len(pts) - 1)] - p).normalized() + (p - pts[max(i - 1, 0)]).normalized())
            d = d.normalized() if d.length > 1e-9 else Vector((0, 1, 0))
            n = prev_n - d * prev_n.dot(d) if prev_n is not None else (up.cross(d) if abs(d.dot(up)) < 0.95 else Vector((1, 0, 0)).cross(d))
            n.normalize()
            prev_n = n
            b = d.cross(n)
            rr = r if r_end is None else r + (r_end - r) * i / (len(pts) - 1)
            rings.append([bm.verts.new(p + (n * math.cos(a) + b * math.sin(a)) * rr) for a in (k * 2 * math.pi / seg for k in range(seg))])
        for a, b2 in zip(rings, rings[1:]):
            for k in range(seg):
                k2 = (k + 1) % seg
                bm.faces.new((a[k], a[k2], b2[k2], b2[k]))
        if cap:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        self.emit(bm, mat)

    def pillow(self, x, y, z, w, h, d, mat, yaw=0.0, pitch=0.0, roll=0.0, n=6, plump=0.3):
        """Soft cushion standing upright, centred on (x, y, z): full in the middle, pinched to a seam along the edges.
        Pitch it by 90 to lay it flat."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2.0)
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=n, use_grid_fill=True)
        for v in bm.verts:        # w across, h up, d = thickness (front to back)
            u, t, q = v.co.x, v.co.y, v.co.z
            fill = ((1 - u ** 4) * (1 - t ** 4)) ** 0.5
            ears = 1 + 0.06 * (abs(u) * abs(t)) ** 3
            v.co = Vector((u * w / 2 * ears, t * h / 2 * ears, q * d / 2 * (plump * 0.35 + (1 - plump * 0.35) * fill)))
        bmesh.ops.transform(bm, matrix=Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Y') @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Rotation(math.radians(roll), 4, 'Z'), verts=list(bm.verts))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        self.emit(bm, mat)

    def quad(self, a, b, c, d, mat, uv=None, flat=True):
        """One four-cornered face (counter-clockwise seen from its front)."""
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p) for p in (a, b, c, d)])
        self.emit(bm, mat, flat=flat, uvs=(lambda f: list(uv)) if uv else None)

    def strip(self, rows, mat, flat=False, uv=False):
        """Surface through rows of points (each row the same length); used for leaves, cloth and curved panels."""
        bm = bmesh.new()
        vs = [[bm.verts.new(p) for p in row] for row in rows]
        nr, nc = len(rows), len(rows[0])
        coords = {}
        for i in range(nr - 1):
            for j in range(nc - 1):
                f = bm.faces.new((vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]))
                coords[f] = [(j / (nc - 1), i / (nr - 1)), ((j + 1) / (nc - 1), i / (nr - 1)), ((j + 1) / (nc - 1), (i + 1) / (nr - 1)), (j / (nc - 1), (i + 1) / (nr - 1))]
        self.emit(bm, mat, flat=flat, uvs=(lambda f: coords[f]) if uv else None)

    # ------------------------------------------------------------ gameplay
    def _pt(self, x, y, z):
        return self.stack[-1] @ Vector((x, y, z))

    def col(self, x0, y0, z0, x1, y1, z1, cam=False, clear=False):
        """A solid box. `cam`: the camera stays out of it too; `clear`: of glass, the camera sees the player through it."""
        a, b = self._pt(x0, y0, z0), self._pt(x1, y1, z1)
        self.cols.append([min(a.x, b.x), min(a.y, b.y), min(a.z, b.z), max(a.x, b.x), max(a.y, b.y), max(a.z, b.z), 4 if clear else cam])

    def seat(self, kind, x, y, z, yaw=0.0, label=None):
        """Where someone can sit or lie. 'chair': the middle of the seat's FRONT EDGE at the height of its top (the game
        puts the knees just past that edge, so the legs never go through a deep cushion). 'lounge': where the hips rest,
        at the height of the surface. 'lie': the middle of the body on a bed. `yaw` is the way the sitter faces."""
        p = self._pt(x, y, z)
        m = self.stack[-1]
        f = m.to_3x3() @ Vector((math.sin(math.radians(yaw)), 0, math.cos(math.radians(yaw))))
        self.seats.append((kind, p.x, p.y, p.z, math.degrees(math.atan2(f.x, f.z)), label))

    def lamp(self, x, y, z, power=40, color=(1.0, 0.8, 0.58), radius=0.1):
        p = self._pt(x, y, z)
        self.lamps.append((p.x, p.y, p.z, power, color, radius))

    def tv(self, x, y, z, w, h):
        self.tvs.append((x, y, z, w, h))

    def switch(self, x, y, z):
        self.switches.append((x, y, z))

    # ------------------------------------------------------------ result
    def to_object(self, sharp=38.0):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([B(v) for v in self.V], [], self.F)
        me.update()
        for mn in self.mats:
            me.materials.append(get_mat(mn))
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        uvl = bm.loops.layers.uv.new('UVMap')
        lim = math.radians(sharp)
        for i, f in enumerate(bm.faces):
            f.material_index = self.FM[i]
            f.smooth = self.FS[i]
            uv = self.FUV[i]
            spec = MATS[self.mats[self.FM[i]]]
            if uv:
                for loop, c in zip(f.loops, uv):
                    loop[uvl].uv = c
            elif spec.get('art'):
                for loop in f.loops:        # stray faces of a picture or book block: its plain border colour
                    loop[uvl].uv = (0.004, 0.004)
            else:
                t = spec.get('tile', 1.0)
                n = f.normal        # Blender space: (x, -z, y)
                ax = max(range(3), key=lambda a: abs(n[a]))
                for loop in f.loops:
                    c = loop.vert.co
                    u, w = (c.x, -c.y) if ax == 2 else (-c.y, c.z) if ax == 0 else (c.x, c.z)
                    loop[uvl].uv = (w / t, u / t) if spec.get('rot') else (u / t, w / t)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim:
                e.smooth = False
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def build(name):
    fn, kw = ITEMS[name]
    k = K(name)
    fn(k, **kw)
    return k
