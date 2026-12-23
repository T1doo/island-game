"""Hard-surface helpers for the vehicle models (tools/blender/vehicle_*.py).

Everything is authored in game space: +X is the vehicle's left, +Y up, +Z forward, metres.
A part is a bmesh handed to `emit(node, material, bm)`; `build_nodes()` joins the parts of each node into one
object (one primitive per material), smooths it with weighted normals and moves it to its pivot.
"""
import math

import bpy  # isort: skip
import bmesh
import numpy as np
from mathutils import Matrix, Vector

PARTS = {}      # node name -> [(mesh, material name)]
PIVOT = {}      # node name -> pivot in game space
PALETTE = {}    # material name -> dict(color, metal, rough, emit, alpha)
SHARP = {}      # node name -> angle (degrees) above which an edge stays hard
DECALS = {}     # vehicle -> [{id, cols, rows, grid}]: painted signs, laid on the surface by the game (src/game/vehicles/decals.ts)


def g2b(p):
    """game (x, y, z) -> Blender (x, -z, y)"""
    return Vector((p[0], -p[2], p[1]))


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lin(c):
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def define(name, color, metal=0.0, rough=0.5, emit=0.0, alpha=1.0):
    PALETTE[name] = dict(color=hexc(color) if isinstance(color, str) else color, metal=metal, rough=rough, emit=emit, alpha=alpha)


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    d = PALETTE[name]
    m = bpy.data.materials.new(name)
    if not m.node_tree:
        m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    col = lin(d['color'])
    b.inputs['Base Color'].default_value = (*col, 1.0)
    b.inputs['Metallic'].default_value = d['metal']
    b.inputs['Roughness'].default_value = d['rough']
    if d['emit'] > 0:
        b.inputs['Emission Color'].default_value = (*col, 1.0)
        b.inputs['Emission Strength'].default_value = d['emit']
    if d['alpha'] < 1:
        b.inputs['Alpha'].default_value = d['alpha']
        m.surface_render_method = 'BLENDED'
    return m


# ------------------------------------------------------------------ parts
def emit(node, mat, bm, center=None, flip=False, recalc=True):
    """Hand a finished bmesh to a node. `center`: a point the faces should face away from (for open shells)."""
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if center is not None:
        c = Vector(center)
        s = sum(f.normal.dot(f.calc_center_median() - c) * f.calc_area() for f in bm.faces)
        if s < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    if flip:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('part')
    bm.to_mesh(me)
    bm.free()
    PARTS.setdefault(node, []).append((me, mat))


def copy_parts(src, dst, M=None, t=(0, 0, 0)):
    """Add a transformed copy of everything in node `src` to node `dst` (a spare wheel on the tailgate)."""
    for me, mat in list(PARTS[src]):
        bm = bmesh.new()
        bm.from_mesh(me)
        xf(bm, M=M, t=t)
        if M is not None and Matrix(M).determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        emit(dst, mat, bm, recalc=False)


def build_nodes(only=None):
    out = []
    for node, parts in PARTS.items():
        if only and not node.startswith(only):
            continue
        bm = bmesh.new()
        mats = []
        for me, mat in parts:
            names = mat if isinstance(mat, (list, tuple)) else [mat]
            for m in names:
                if m not in mats:
                    mats.append(m)
            n0 = len(bm.faces)
            bm.from_mesh(me)
            bm.faces.ensure_lookup_table()
            for f in bm.faces[n0:]:
                f.material_index = mats.index(names[min(f.material_index, len(names) - 1)] if isinstance(mat, (list, tuple)) else mat)
                f.smooth = True
        pv = Vector(PIVOT.get(node, (0, 0, 0)))
        for v in bm.verts:
            v.co = g2b(v.co - pv)
        me = bpy.data.meshes.new(node)
        bm.to_mesh(me)
        tris = sum(len(f.verts) - 2 for f in bm.faces)
        bm.free()
        for m in mats:
            me.materials.append(material(m))
        me.set_sharp_from_angle(angle=math.radians(SHARP.get(node, 38)))
        ob = bpy.data.objects.new(node, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = g2b(pv)
        mod = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
        mod.weight = 60
        out.append((ob, tris))
    return out


# ------------------------------------------------------------------ transforms
def rx(a):
    return Matrix.Rotation(a, 3, 'X')


def ry(a):
    return Matrix.Rotation(a, 3, 'Y')


def rz(a):
    return Matrix.Rotation(a, 3, 'Z')


def xf(bm, M=None, t=None, fn=None, s=None):
    for v in bm.verts:
        p = v.co
        if s is not None:
            p = Vector((p.x * s[0], p.y * s[1], p.z * s[2]))
        if fn is not None:
            p = Vector(fn(p))
        if M is not None:
            p = Matrix(M) @ p
        if t is not None:
            p = p + Vector(t)
        v.co = p
    return bm


def mirror_x(bm):
    """Mirror a bmesh across the YZ plane (left side -> right side), keeping faces outward."""
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm


def both(node, mat, make, **kw):
    """Emit a part and its mirror image."""
    emit(node, mat, make(), **kw)
    c = kw.pop('center', None)
    if c is not None:
        kw['center'] = (-c[0], c[1], c[2])
    b = make()
    for v in b.verts:
        v.co.x = -v.co.x
    emit(node, mat, b, **kw)


# ------------------------------------------------------------------ primitives
def box(size, at=(0, 0, 0), bevel=0.0, seg=2, M=None, fn=None):
    """Box with rounded edges. `fn` reshapes it (taper, shear) before the edges are rounded."""
    if max(size) < 0.13 and seg == 2:
        seg = 1             # small parts: one cut is round enough
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    xf(bm, s=size)
    if fn is not None:
        xf(bm, fn=fn)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    xf(bm, M=M, t=at)
    return bm


def box_between(lo, hi, bevel=0.0, seg=2, fn=None):
    size = (hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
    at = ((hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2, (hi[2] + lo[2]) / 2)
    if fn is None:
        return box(size, at, bevel, seg)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    xf(bm, s=size, t=at)
    xf(bm, fn=fn)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    return bm


def cyl(r0, r1, a, b, seg=16, cap=True):
    """Cylinder or cone from point a (radius r0) to point b (radius r1)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r0, radius2=r1, depth=d.length)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    xf(bm, M=q.to_matrix(), t=(a + b) / 2)
    return bm


def sphere(r, at=(0, 0, 0), seg=16, s=(1, 1, 1), M=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2), radius=r)
    xf(bm, s=s, M=M, t=at)
    return bm


def torus(R, r, seg=32, sides=10, axis='Z', at=(0, 0, 0), arc=math.tau):
    """Ring about the given axis."""
    bm = bmesh.new()
    closed = arc >= math.tau - 1e-6
    n = seg if closed else seg + 1
    rings = []
    for i in range(n):
        a = arc * i / seg
        ring = []
        for j in range(sides):
            b = math.tau * j / sides
            rr = R + r * math.cos(b)
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), r * math.sin(b))))
        rings.append(ring)
    for i in range(seg if not closed else n):
        a_, b_ = rings[i], rings[(i + 1) % n]
        if not closed and i + 1 >= n:
            break
        for j in range(sides):
            k = (j + 1) % sides
            bm.faces.new((a_[j], b_[j], b_[k], a_[k]))
    if not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    M = {'Z': Matrix.Identity(3), 'X': ry(math.pi / 2), 'Y': rx(-math.pi / 2)}[axis]
    xf(bm, M=M, t=at)
    return bm


def lathe(profile, seg=24, axis='Y', at=(0, 0, 0), cap0=False, cap1=False):
    """Surface of revolution. profile: [(radius, height), ...] along the axis."""
    bm = bmesh.new()
    rings = []
    for r, h in profile:
        rings.append([bm.verts.new((r * math.cos(math.tau * j / seg), r * math.sin(math.tau * j / seg), h)) for j in range(seg)])
    for i in range(len(rings) - 1):
        for j in range(seg):
            k = (j + 1) % seg
            bm.faces.new((rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]))
    if cap0:
        bm.faces.new(rings[0][::-1])
    if cap1:
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    M = {'Z': Matrix.Identity(3), 'X': ry(math.pi / 2), 'Y': rx(-math.pi / 2)}[axis]
    xf(bm, M=M, t=at)
    return bm


def loft(rings, cap0=True, cap1=True, closed=True):
    """Skin a list of rings (each a list of points with the same count)."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    for i in range(len(vs) - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            try:
                bm.faces.new((vs[i][j], vs[i][k], vs[i + 1][k], vs[i + 1][j]))
            except ValueError:
                pass
    if cap0 and closed:
        bm.faces.new(vs[0][::-1])
    if cap1 and closed:
        bm.faces.new(vs[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    return bm


def loft_mats(rings, pick, closed=True):
    """Like loft(), without caps; `pick(i, j)` names the material of the quad between ring i, i+1 and point j, j+1
    (None leaves a hole). Returns (bmesh, material names) for emit()."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    names = []
    for i in range(len(vs) - 1):
        for j in range(n if closed else n - 1):
            m = pick(i, j)
            if m is None:
                continue
            if m not in names:
                names.append(m)
            k = (j + 1) % n
            try:
                f = bm.faces.new((vs[i][j], vs[i][k], vs[i + 1][k], vs[i + 1][j]))
                f.material_index = names.index(m)
            except ValueError:
                pass
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    return bm, names


def fillet(points, radius, n=5):
    """Round the corners of a polyline."""
    pts = [Vector(p) for p in points]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        d0, d1 = (a - b), (c - b)
        r = min(radius, d0.length * 0.45, d1.length * 0.45)
        p0, p1 = b + d0.normalized() * r, b + d1.normalized() * r
        for k in range(n + 1):
            t = k / n
            out.append((1 - t) * (1 - t) * p0 + 2 * t * (1 - t) * b + t * t * p1)
    out.append(pts[-1])
    return out


def tube(points, r, seg=8, cap=True, radii=None, closed=False):
    """Round tube along a polyline (use fillet() for bends)."""
    pts = [Vector(p) for p in points]
    n = len(pts)
    bm = bmesh.new()
    t0 = (pts[1] - pts[0]).normalized()
    ref = Vector((1, 0, 0)) if abs(t0.x) < 0.9 else Vector((0, 1, 0))
    nrm = (ref - t0 * ref.dot(t0)).normalized()
    rings = []
    for i in range(n):
        if closed:
            tg = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        else:
            tg = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        nrm = (nrm - tg * nrm.dot(tg)).normalized()
        bn = tg.cross(nrm)
        rr = radii[i] if radii else r
        rings.append([bm.verts.new(pts[i] + (nrm * math.cos(math.tau * j / seg) + bn * math.sin(math.tau * j / seg)) * rr) for j in range(seg)])
    for i in range(n if closed else n - 1):
        a_, b_ = rings[i], rings[(i + 1) % n]
        for j in range(seg):
            k = (j + 1) % seg
            bm.faces.new((a_[j], a_[k], b_[k], b_[j]))
    if cap and not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    return bm


def plate(outline, x0, x1, bevel=0.0, seg=2, plane='zy'):
    """Extrude a 2D outline. plane 'zy': outline points are (z, y), extruded along x from x0 to x1;
    'xz': points (x, z) extruded along y; 'xy': points (x, y) extruded along z."""
    bm = bmesh.new()

    def P(u, v, w):
        return {'zy': (w, v, u), 'xz': (u, w, v), 'xy': (u, v, w)}[plane]

    a = [bm.verts.new(P(u, v, x0)) for u, v in outline]
    b = [bm.verts.new(P(u, v, x1)) for u, v in outline]
    n = len(outline)
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((a[i], b[i], b[k], a[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    return bm


def superellipse(w, hu, hd, n, e=2.5, cy=0.0, z=0.0):
    """Ring in the XY plane at depth z: half width w, height hu above and hd below the centre line cy."""
    ring = []
    for j in range(n):
        a = math.tau * j / n
        c, s = math.cos(a), math.sin(a)
        x = w * math.copysign(abs(c) ** (2 / e), c)
        y = (hu if s >= 0 else hd) * math.copysign(abs(s) ** (2 / e), s)
        ring.append((x, cy + y, z))
    return ring


def pchip(xs, ys, x):
    """Monotone cubic interpolation of rows `ys` (n x k) at the positions `x`."""
    xs = np.asarray(xs, float)
    ys = np.asarray(ys, float)
    h = np.diff(xs)
    d = np.diff(ys, axis=0) / h[:, None]
    m = np.zeros_like(ys)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1):
        for k in range(ys.shape[1]):
            if d[i - 1, k] * d[i, k] > 0:
                w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                m[i, k] = (w1 + w2) / (w1 / d[i - 1, k] + w2 / d[i, k])
    out = []
    for xv in np.atleast_1d(x):
        i = int(np.clip(np.searchsorted(xs, xv) - 1, 0, len(xs) - 2))
        t = (xv - xs[i]) / h[i]
        h00, h10, h01, h11 = 2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2
        out.append(h00 * ys[i] + h10 * h[i] * m[i] + h01 * ys[i + 1] + h11 * h[i] * m[i + 1])
    return np.array(out)


def spread(a, b, n, ease=False):
    """n values from a to b; `ease` bunches them towards both ends."""
    out = []
    for i in range(n):
        t = i / (n - 1)
        if ease:
            t = 0.5 - 0.5 * math.cos(math.pi * t)
        out.append(a + (b - a) * t)
    return out


def helix(a, b, radius, turns, per_turn=12):
    a, b = Vector(a), Vector(b)
    d = b - a
    ax = d.normalized()
    ref = Vector((1, 0, 0)) if abs(ax.x) < 0.9 else Vector((0, 0, 1))
    u = (ref - ax * ref.dot(ax)).normalized()
    v = ax.cross(u)
    n = int(turns * per_turn)
    return [a + d * (i / n) + (u * math.cos(math.tau * i / per_turn) + v * math.sin(math.tau * i / per_turn)) * radius for i in range(n + 1)]


def seam(node, mat, points, r=0.0035, closed=False):
    """A panel gap: a dark hairline half sunk into the surface along the given points."""
    emit(node, mat, tube(points, r, 5, closed=closed), recalc=True)


def bolts(node, mat, points, axis, r=0.008, h=0.006, seg=6):
    """Bolt heads standing on a surface; `axis` is the outward direction, or a function of the point."""
    for p in points:
        a = Vector(axis(p) if callable(axis) else axis).normalized()
        p = Vector(p)
        emit(node, mat, cyl(r, r * 0.85, p - a * 0.002, p + a * h, seg))


def decal(vehicle, name, fn, cols=2, rows=2, glow=False, on='', pivot=(0, 0, 0)):
    """A painted sign. fn(u, v) gives the surface point for u 0..1 left to right and v 0..1 top to bottom as read.
    `on`: the turning node that carries it, with its pivot."""
    grid = []
    for j in range(rows):
        for i in range(cols):
            grid += [round(float(c), 4) for c in Vector(fn(i / (cols - 1), j / (rows - 1))) - Vector(pivot)]
    DECALS.setdefault(vehicle, []).append({'id': name, 'cols': cols, 'rows': rows, 'glow': glow, 'on': on, 'grid': grid})


def flat(centre, right, down, w, h):
    """For decal(): a flat sign round `centre`, `right` and `down` as seen by the reader."""
    c, r, d = Vector(centre), Vector(right).normalized(), Vector(down).normalized()
    return lambda u, v: c + r * (u - 0.5) * w + d * (v - 0.5) * h


def bake_shade(objs, rays=40, reach=0.9, panels=False):
    """Store how much of the sky every vertex sees in the attribute _AO (1 open, 0 closed in). The parts of a vehicle
    shade each other; turning parts (wheels, rotors, propellers) only shade themselves. `panels`: the corners of a large
    sheet mostly stick in a post or a rail and would blacken all of it, so they look out from a third of the way to its middle (a number: the area in square metres from which a sheet is large)."""
    from mathutils.bvhtree import BVHTree
    rnd = np.random.default_rng(7)
    u, v = (np.arange(rays) + 0.5) / rays, (np.arange(rays) * 0.618034) % 1.0
    dirs = np.stack([np.sqrt(u) * np.cos(2 * np.pi * v), np.sqrt(u) * np.sin(2 * np.pi * v), np.sqrt(1 - u)], 1)      # cosine weighted
    turning = ('wheel', 'rotor', 'tail', 'prop', 'far')
    byv = {}
    for ob, _ in objs:
        byv.setdefault(ob.name.split('_')[0], []).append(ob)
    for obs in byv.values():
        soup = {}
        for ob in obs:
            me = ob.data
            clear = {i for i, m in enumerate(me.materials) if 'glass' in m.name}
            soup[ob.name] = ([v.co + ob.location for v in me.vertices], [tuple(p.vertices) for p in me.polygons if p.material_index not in clear])
        fixed = [o for o in obs if not any(o.name.endswith(t) or f'_{t}_' in o.name for t in turning)]
        for ob in obs:
            verts, faces = [], []
            alone = ob not in fixed
            for src in ([ob] if alone else fixed):
                n = len(verts)
                verts += soup[src.name][0]
                faces += [tuple(i + n for i in f) for f in soup[src.name][1]]
            tree = BVHTree.FromPolygons(verts, faces)
            me = ob.data
            ao = np.ones(len(me.vertices), np.float32)
            sheet = {}
            for f in me.polygons if panels else ():
                if f.area > (0.02 if panels is True else panels):
                    for i in f.vertices:
                        if i not in sheet or sheet[i].area < f.area:
                            sheet[i] = f
            for v in me.vertices:
                nrm, co = v.normal, v.co
                if v.index in sheet:
                    f = sheet[v.index]
                    nrm, co = f.normal, co.lerp(f.center, 0.33)
                if nrm.length < 0.5:
                    continue
                t = nrm.orthogonal().normalized()
                b = nrm.cross(t)
                o = co + ob.location + nrm * 0.004
                a = rnd.random() * 6.2832
                ca, sa = math.cos(a), math.sin(a)
                hit = 0.0
                for dx, dy, dz in dirs:
                    d = t * (dx * ca - dy * sa) + b * (dx * sa + dy * ca) + nrm * dz
                    h = tree.ray_cast(o, d, reach)
                    if h[3] is not None:
                        hit += 1.0 - 0.55 * (h[3] / reach)
                ao[v.index] = max(0.0, 1.0 - hit / rays)
            at = me.attributes.new('_AO', 'FLOAT', 'POINT')
            at.data.foreach_set('value', ao)


def build_far(name, nodes, target):
    """One light mesh for looking at a vehicle from afar: every part bigger than a hand, thinned out to `target` triangles.
    nodes: [(node, [(matrix, offset), …])]"""
    bm = bmesh.new()
    mats = []
    for node, places in nodes:
        for me, mat in PARTS[node]:
            co = np.array([v.co for v in me.vertices])
            if np.linalg.norm(co.max(0) - co.min(0)) < 0.13:
                continue
            names = mat if isinstance(mat, (list, tuple)) else [mat]
            for m in names:
                if m not in mats:
                    mats.append(m)
            for M, t in places:
                n0, v0 = len(bm.faces), len(bm.verts)
                bm.from_mesh(me)
                bm.faces.ensure_lookup_table()
                bm.verts.ensure_lookup_table()
                for f in bm.faces[n0:]:
                    f.material_index = mats.index(names[min(f.material_index, len(names) - 1)] if isinstance(mat, (list, tuple)) else mat)
                    f.smooth = True
                for v in bm.verts[v0:]:
                    v.co = g2b(Matrix(M) @ v.co + Vector(t))
    me = bpy.data.meshes.new(name)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    n = len(bm.faces)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(material(m))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    dec = ob.modifiers.new('thin', 'DECIMATE')
    dec.ratio = min(1.0, target / n)
    thin = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = thin
    thin.name = name
    thin.validate()
    thin.set_sharp_from_angle(angle=math.radians(42))
    mod = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True
    return ob, len(thin.polygons)


def report(node, top=14):
    """Which materials and part sizes cost the most triangles."""
    n = {}
    for me, mat in PARTS[node]:
        t = sum(len(p.vertices) - 2 for p in me.polygons)
        k = (mat if isinstance(mat, str) else 'mixed', t)
        n[k] = n.get(k, 0) + 1
    for (mat, t), c in sorted(n.items(), key=lambda q: -q[0][1] * q[1])[:top]:
        print(f'    {t * c:7d}  {c:3d} x {t:5d}  {mat}')


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    DECALS.clear()
    PARTS.clear()
    PIVOT.clear()


def export_glb(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_normals=True, export_texcoords=False, export_materials='EXPORT',
                              export_vertex_color='NONE', export_attributes=True, export_animations=False, export_apply=True)
