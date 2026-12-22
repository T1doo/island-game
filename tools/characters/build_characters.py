"""Build the playable characters: python tools/characters/build_characters.py

Takes the CC0 Quaternius Universal Base Characters (see fetch_sources.py), and with headless Blender (pip install bpy)
  - re-fits every hairstyle to both heads and makes an under-hat variant of each,
  - tailors island clothes from the body surface (tee, tank, shorts, trousers, swimsuit, skirt),
  - models hats, sunglasses, a flower and sandals,
  - marks which skin each garment covers so the game can drop those triangles,
and writes public/models/characters/{male,female}.glb (geometry + skin weights only, textures are separate files).
"""
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('CHAR_SRC', os.path.join(HERE, '.cache'))
OUT = os.path.join(HERE, '..', '..', 'public', 'models', 'characters')
HAIRS = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns', 'Hair_Beard']
V = Vector


def import_gltf(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path, merge_vertices=True)
    return [o for o in bpy.data.objects if o not in before]


def material(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
    return m


def set_materials(ob, names):
    me = ob.data
    idx = [p.material_index for p in me.polygons]      # clearing the slots would reset these
    me.materials.clear()
    for n in names:
        me.materials.append(material(n))
    for p, i in zip(me.polygons, idx):
        p.material_index = min(i, len(names) - 1)


def strip_layers(ob, keep_uv=1):
    me = ob.data
    while len(me.uv_layers) > keep_uv:
        me.uv_layers.remove(me.uv_layers[-1])
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)


def world_bone(arm, name):
    b = arm.data.bones[name]
    return arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local


def new_object(name, bm, arm, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    set_materials(ob, mats)
    ob.parent = arm
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm
    return ob


def rigid(ob, bone):
    g = ob.vertex_groups.new(name=bone)
    g.add(range(len(ob.data.vertices)), 1.0, 'REPLACE')


def transfer_weights(ob, body, body_bvh):
    """Copy skin weights from the nearest body surface point (barycentric)."""
    me, bme = ob.data, body.data
    names = [g.name for g in body.vertex_groups]
    groups = {}
    for v in me.vertices:
        co, _n, fi, _d = body_bvh.find_nearest(v.co)
        poly = bme.polygons[fi]
        pts = [bme.vertices[i].co for i in poly.vertices]
        ws = barycentric(co, *pts[:3])
        acc = {}
        for w, vi in zip(ws, poly.vertices[:3]):
            for ge in bme.vertices[vi].groups:
                acc[ge.group] = acc.get(ge.group, 0.0) + ge.weight * w
        top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
        s = sum(w for _, w in top) or 1.0
        for gi, w in top:
            groups.setdefault(names[gi], []).append((v.index, w / s))
    for name, items in groups.items():
        g = ob.vertex_groups.new(name=name)
        for vi, w in items:
            if w > 1e-4:
                g.add([vi], w, 'REPLACE')


def barycentric(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1)
    den = d00 * d11 - d01 * d01 or 1e-12
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    u = 1 - v - w
    ws = [max(0.0, u), max(0.0, v), max(0.0, w)]
    s = sum(ws) or 1.0
    return [x / s for x in ws]


def smoothstep(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------------------------------------------------------
# Garments cut from the body surface
# ---------------------------------------------------------------------------------------------------------------
class Cut:
    """An edge of a garment. dist(p) > 0 is cloth, < 0 is cut away.
    flare: extra looseness (m) at the edge, fading over `reach`; trim: width of a contrast band along the edge."""
    flare, reach, trim = 0.0, 0.12, 0.0

    def opts(self, flare=0.0, reach=0.12, trim=0.0):
        self.flare, self.reach, self.trim = flare, reach, trim
        return self


class Plane(Cut):
    """Removes everything on the side the normal points to."""
    def __init__(self, co, no, **kw):
        self.co, self.no = V(co), V(no).normalized()
        self.opts(**kw)

    def dist(self, p):
        return -(p - self.co).dot(self.no)


class Capsule(Cut):
    """Removes everything within r of the segment a-b (collars, armholes)."""
    def __init__(self, a, b, r, squash=(1, 1, 1), **kw):
        self.a, self.b, self.r, self.sq = V(a), V(b), r, V(squash)
        self.opts(**kw)

    def dist(self, p):
        ab, ap = self.b - self.a, p - self.a
        t = min(1.0, max(0.0, ap.dot(ab) / ab.length_squared))
        d = ap - ab * t
        return V((d.x * self.sq.x, d.y * self.sq.y, d.z * self.sq.z)).length - self.r


class Collar(Cut):
    """A round neck opening: inside a vertical capsule around the neck, but never lower than a floor
    that runs from the nape down towards the chest (so the back stays high)."""
    def __init__(self, a, r, nape, slope, **kw):
        self.cap = Capsule(a, V(a) + V((0, 0, 0.6)), r)
        self.nape, self.slope = V(nape), slope
        self.opts(**kw)

    def dist(self, p):
        floor = self.nape.z - self.slope * max(0.0, self.nape.y - p.y)
        return max(self.cap.dist(p), (floor - p.z) * 0.8)


def cut_field(bm, f, clear=True, pos=None):
    """Slice the mesh along f(p) = 0 with clean edges; optionally delete the f < 0 side.
    pos: vertex layer holding the positions to measure at (defaults to where the vertices are now)."""
    bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 3])
    val = {}
    for v in bm.verts:
        d = f(V(v[pos]) if pos else v.co)
        val[v] = d if abs(d) > 1e-6 else 1e-6
    fresh = set()
    for e in list(bm.edges):
        va, vb = e.verts
        fa, fb = val[va], val[vb]
        if (fa > 0) != (fb > 0):
            _ne, nv = bmesh.utils.edge_split(e, va, fa / (fa - fb))
            fresh.add(nv)
    for face in list(bm.faces):
        zs = [v for v in face.verts if v in fresh]
        if len(zs) == 2 and len(face.verts) > 3:
            bmesh.utils.face_split(face, zs[0], zs[1])
    if clear:
        dead = [x for x in bm.faces if f(x.calc_center_median()) < 0]
        bmesh.ops.delete(bm, geom=dead, context='FACES')


def hull_radius(row, a_bins):
    """Radii of the convex hull of one cross-section given as radii per angle bin (0 where empty)."""
    pts = [(row[i] * math.cos(2 * math.pi * (i + 0.5) / a_bins), row[i] * math.sin(2 * math.pi * (i + 0.5) / a_bins)) for i in range(a_bins) if row[i] > 0]
    if len(pts) < 3:
        return row
    pts = sorted(set(pts))
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for q in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], q) <= 0:
            lower.pop()
        lower.append(q)
    for q in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], q) <= 0:
            upper.pop()
        upper.append(q)
    hull = lower[:-1] + upper[:-1]
    out = row.copy()
    for i in range(a_bins):
        ang = 2 * math.pi * (i + 0.5) / a_bins
        dx, dy = math.cos(ang), math.sin(ang)
        best = 0.0
        for k in range(len(hull)):
            (x1, y1), (x2, y2) = hull[k], hull[(k + 1) % len(hull)]
            ex, ey = x2 - x1, y2 - y1
            den = dx * ey - dy * ex
            if abs(den) < 1e-12:
                continue
            t = (x1 * ey - y1 * ex) / den
            u = (x1 * dy - y1 * dx) / den
            if t > 0 and -1e-6 <= u <= 1 + 1e-6:
                best = max(best, t)
        if best > 0:
            out[i] = max(row[i], best) if row[i] > 0 else best
    return out


def drape(verts, centre, z_top, alpha, x_max=9.0, bridge_top=None, z_bin=0.015, a_bins=48):
    """Make a skin-tight shell behave like cloth:
    - bridge: every horizontal cross-section becomes convex (cloth spans hollows instead of clinging to them), up to bridge_top;
    - hang: below z_top no point sits closer to the body axis than `alpha` of the widest point above it."""
    top = max(z_top, bridge_top or z_top)
    pts = [v for v in verts if v.co.z < top and abs(v.co.x) < x_max]
    if not pts:
        return
    z_min = min(v.co.z for v in pts)
    nz = int((top - z_min) / z_bin) + 2
    R = np.zeros((a_bins, nz))
    def key(v):
        d = v.co.xy - centre
        return (math.atan2(d.y, d.x) / (2 * math.pi) % 1.0) * a_bins, (top - v.co.z) / z_bin, d.length
    for v in pts:
        a, z, r = key(v)
        ai, zi = int(a) % a_bins, int(z)
        for da in (-1, 0, 1):
            R[(ai + da) % a_bins, zi] = max(R[(ai + da) % a_bins, zi], r)
    H = np.stack([hull_radius(R[:, zi], a_bins) for zi in range(nz)], axis=1)
    H = (np.roll(H, 1, 1) + 2 * H + np.roll(H, -1, 1)) / 4 if nz > 2 else H
    H[:, 0], H[:, -1] = np.maximum(H[:, 0], R[:, 0]), np.maximum(H[:, -1], R[:, -1])
    D = H.copy()
    z0h = int((top - z_top) / z_bin)
    for zi in range(z0h + 1, nz):
        D[:, zi] = np.maximum(D[:, zi], D[:, zi - 1])
    for _ in range(2):
        D = (np.roll(D, 1, 0) + 2 * D + np.roll(D, -1, 0)) / 4
    def sample(T, a, z):
        a0, zi = int(a - 0.5) % a_bins, min(int(z), nz - 2)
        fa, fz = (a - 0.5) % 1.0, min(1.0, z - zi)
        a1 = (a0 + 1) % a_bins
        return (T[a0, zi] * (1 - fa) + T[a1, zi] * fa) * (1 - fz) + (T[a0, zi + 1] * (1 - fa) + T[a1, zi + 1] * fa) * fz
    for v in pts:
        a, z, r = key(v)
        edge = smoothstep((x_max - abs(v.co.x)) / 0.03) if x_max < 9 else 1.0
        want = r + (sample(H, a, z) - r) * smoothstep((top - v.co.z) / 0.05) * edge
        if v.co.z < z_top:
            hang = sample(D, a, z)
            want = max(want, r + (hang - r) * alpha * smoothstep((z_top - v.co.z) / 0.06))
        if want > r:
            v.co.xy = centre + (v.co.xy - centre) * (want / r)


def cylinder_uv(bm, uv, parts, pos=None):
    """Per-face cylindrical UVs in metres. parts: list of (test(centroid)->bool, axis origin, axis dir, ref dir, circumference).
    pos: vertex layer with the positions the tests look at (defaults to where the vertices are now)."""
    for f in bm.faces:
        c = sum((V(v[pos]) for v in f.verts), V()) / len(f.verts) if pos else f.calc_center_median()
        for test, o, axis, ref, circ in parts:
            if not test(c):
                continue
            axis = V(axis).normalized()
            ref = V(ref).normalized()
            side = axis.cross(ref)
            us = []
            for l in f.loops:
                d = l.vert.co - V(o)
                a = math.atan2(d.dot(side), d.dot(ref)) / (2 * math.pi)
                us.append(a)
            m = max(us)
            for l, a in zip(f.loops, us):
                if m - a > 0.5:
                    a += 1.0
                l[uv].uv = (a * circ, (l.vert.co - V(o)).dot(axis))
            break


def make_garment(body, arm, name, cuts, uv_parts, base=0.006, smooth=6, rim=0.6, min_off=0.003, extra=None, hang=None, outside=(), seams=(), loose_below=None):
    ob = body.copy()
    ob.data = body.data.copy()
    ob.name = name
    ob.data.name = name
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)      # weld UV seams so the cloth is one surface
    bm.normal_update()
    nl = bm.verts.layers.float_vector.new('n0')
    for v in bm.verts:
        v[nl] = v.normal
    # a finer mesh along the edges, so collars, armholes and hems come out as clean curves
    near = lambda p: any(abs(c.dist(p)) < 0.03 for c in cuts)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    long_ = [e for e in bm.edges if e.calc_length() > 0.013 and near((e.verts[0].co + e.verts[1].co) / 2)]
    bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1, smooth=0.35, use_grid_fill=True)
    for v in bm.verts:
        if V(v[nl]).length < 0.5:
            v[nl] = v.normal
    for c in cuts:
        cut_field(bm, c.dist)
    # keep only the biggest connected piece (stray slivers from fingers etc.)
    seen, islands = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        stack, isl = [v], []
        seen.add(v)
        while stack:
            x = stack.pop()
            isl.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen:
                    seen.add(y)
                    stack.append(y)
        islands.append(isl)
    islands.sort(key=len, reverse=True)
    for isl in islands[1:]:
        if len(isl) < 0.25 * len(islands[0]):
            bmesh.ops.delete(bm, geom=isl, context='VERTS')
    pl = bm.verts.layers.float_vector.new('p0')
    for v in bm.verts:
        v[pl] = v.co
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    # contrast bands along the edges, measured on the unsmoothed surface so the lines stay crisp
    for c in cuts:
        if c.trim > 0:
            cut_field(bm, lambda p, c=c: c.dist(p) - c.trim, clear=False, pos=pl)
    for f in seams:      # clean lines where the UV mapping changes (sleeve seams)
        cut_field(bm, f, clear=False, pos=pl)
    in_trim = lambda p: any(c.trim > 0 and c.dist(p) < c.trim for c in cuts)
    for f in bm.faces:
        cen = sum((V(v[pl]) for v in f.verts), V()) / len(f.verts)
        f.material_index = 1 if in_trim(cen) else 0
    p0 = {v: V(v[pl]) for v in bm.verts}
    # garments worn underneath (waistbands under a shirt hem) push this one outwards; spread the push so it stays smooth
    push = {}
    for v in bm.verts:
        n = V(v[nl]).normalized()
        hits = [h[3] for h in (o.ray_cast(p0[v] - n * 0.002, n, 0.06) for o in outside) if h[0] is not None]
        push[v] = max(hits) + 0.005 if hits else 0.0
    for _ in range(4 if outside else 0):
        push = {v: max(d, sum(push[e.other_vert(v)] for e in v.link_edges) / max(1, len(v.link_edges))) for v, d in push.items()}
    for v in bm.verts:
        n = V(v[nl]).normalized()
        off = base
        for c in cuts:
            if c.flare:
                off += c.flare * smoothstep(1 - c.dist(p0[v]) / c.reach)
        if extra:
            off += extra(p0[v])
        co = v.co + n * off
        d = (co - p0[v]).dot(n)
        need = max(min_off + off * 0.5, push[v])
        if d < need:
            co += n * (need - d)
        v.co = co
    if hang:
        drape(bm.verts, **hang)
        for _ in range(2 if hang['alpha'] > 0 else 0):
            bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary and v.co.z < max(hang['z_top'], hang.get('bridge_top') or 0) + 0.03], factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=False)
    # even out the edges and the lines where the bands begin
    def on_line(e):
        return e.is_boundary or (len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index)
    chain = {}
    for e in bm.edges:
        if on_line(e):
            for v in e.verts:
                chain.setdefault(v, []).append(e.other_vert(v))
    chain = {v: nb for v, nb in chain.items() if len(nb) == 2}
    for _ in range(16):
        moved = {v: v.co * 0.5 + (nb[0].co + nb[1].co) * 0.25 for v, nb in chain.items()}
        for v, co in moved.items():
            v.co = co
    # the band has the same width all the way round
    for c in cuts:
        if c.trim <= 0 or isinstance(c, Plane):
            continue
        edge = [v for v in chain if v.is_boundary and abs(c.dist(p0[v])) < 2e-3]
        line = [v for v in chain if not v.is_boundary and abs(c.dist(p0[v]) - c.trim) < 2e-3]
        for v in line:
            if len(edge) < 3:
                break
            near_ = sorted(edge, key=lambda q: (q.co - v.co).length_squared)[:2]
            ab = near_[1].co - near_[0].co
            t = min(1.0, max(0.0, (v.co - near_[0].co).dot(ab) / max(1e-12, ab.length_squared)))
            foot = near_[0].co + ab * t
            d = v.co - foot
            if d.length > 1e-5:
                v.co = foot + d * (c.trim / d.length)
    for _ in range(3):      # and the cloth next to it follows
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if v not in chain and not v.is_boundary and any(e.other_vert(v) in chain for e in v.link_edges)], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    # straight cuts stay straight: flatten each hem, and the trim line next to it, back onto a plane,
    # and keep the cloth beside them in order so no face folds over
    for c in cuts:
        if not isinstance(c, Plane):
            continue
        level = {}
        for lv in ((0.0, c.trim) if c.trim > 0 else (0.0,)):
            loop = [v for v in bm.verts if abs(c.dist(p0[v]) - lv) < 2e-4]
            if len(loop) > 2:
                level[lv] = sum(v.co.dot(c.no) for v in loop) / len(loop)
        if 0.0 not in level:
            continue
        h0, h1 = level[0.0], (level.get(c.trim) if c.trim > 0 else None)
        for v in bm.verts:
            d = c.dist(p0[v])
            if d > 0.06 or d < -1e-4:
                continue
            s_ = v.co.dot(c.no)
            if h1 is not None and d <= c.trim + 2e-4:
                want = h0 + (h1 - h0) * max(0.0, d) / c.trim
            else:
                edge, at = (h1, c.trim) if h1 is not None else (h0, 0.0)
                want = min(s_, edge - 0.35 * (d - at))
            v.co += c.no * (want - s_)
    for v in bm.verts:
        n = V(v[nl]).normalized()
        v[nl] = n * max(0.004, (v.co - p0[v]).dot(n))      # how far out we went, for the hem lip
    # hem lip: turn the edge in towards the skin so the cloth reads as having thickness
    rim_edges = [e for e in bm.edges if e.is_boundary]
    ret = bmesh.ops.extrude_edge_only(bm, edges=rim_edges)
    for e in rim_edges:      # a crisp fold, not a swollen one
        e.smooth = False
    for g in ret['geom']:
        if isinstance(g, bmesh.types.BMVert):
            g.co -= V(g[nl]) * rim
    for g in ret['geom']:
        if isinstance(g, bmesh.types.BMFace) and in_trim(sum((V(v[pl]) for v in g.verts), V()) / len(g.verts)):
            g.material_index = 1
    cylinder_uv(bm, bm.loops.layers.uv[0], uv_parts, pos=pl)
    bm.verts.layers.float_vector.remove(nl)
    bm.verts.layers.float_vector.remove(pl)
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    strip_layers(ob)
    set_materials(ob, ['Cloth_' + name, 'Trim_' + name])
    if loose_below is not None:
        calm_weights(ob, loose_below)
    return ob


def calm_weights(ob, z):
    """The loose part of a shirt hangs from the trunk: below `z` the two thighs share their pull on it smoothly, so the hem does not split between the legs."""
    me = ob.data
    n, names = len(me.vertices), [g.name for g in ob.vertex_groups]
    W = np.zeros((n, len(names)))
    for v in me.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    # vertices are doubled along sharp folds and never along seams here: neighbours by edge are enough
    E = np.array([e.vertices[:] for e in me.edges])
    src, dst = np.concatenate([E[:, 0], E[:, 1]]), np.concatenate([E[:, 1], E[:, 0]])
    deg = np.maximum(1, np.bincount(src, minlength=n))[:, None]
    m = np.array([smoothstep((z - v.co.z) / 0.1) for v in me.vertices])[:, None]
    thighs, pelvis = [names.index('thigh_l'), names.index('thigh_r')], names.index('pelvis')
    for _ in range(40):
        acc = np.zeros_like(W)
        np.add.at(acc, src, W[dst])
        W += (acc / deg - W) * 0.6 * m
    keep = 1 - 0.35 * m[:, 0]
    for t in thighs:
        W[:, pelvis] += W[:, t] * (1 - keep)
        W[:, t] *= keep
    order = np.argsort(-W, axis=1)[:, :4]
    for g in list(ob.vertex_groups):
        ob.vertex_groups.remove(g)
    groups = [ob.vertex_groups.new(name=x) for x in names]
    for i in range(n):
        s = W[i, order[i]].sum() or 1.0
        for gi in order[i]:
            if W[i, gi] / s > 1e-3:
                groups[gi].add([i], W[i, gi] / s, 'REPLACE')


def hide_mask(body, cuts, margin=0.022):
    out = np.zeros(len(body.data.vertices), dtype=bool)
    for v in body.data.vertices:
        out[v.index] = all(c.dist(v.co) > margin for c in cuts)
    return out


# ---------------------------------------------------------------------------------------------------------------
# Modelled accessories
# ---------------------------------------------------------------------------------------------------------------
def lathe(profile, seg=40, wave=None, uv_scale=1.0):
    """profile: [(r, z)] from the centre outwards. Returns a bmesh with UVs (u around, v along the profile, metres)."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    lens = [0.0]
    for i in range(1, len(profile)):
        lens.append(lens[-1] + math.dist(profile[i], profile[i - 1]))
    rings = []
    for (r, z) in profile:
        ring = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            dz = wave(a, r) if wave else 0.0
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z + dz)))
        rings.append(ring)
    for i in range(len(profile) - 1):
        if profile[i][0] < 1e-6:
            c = rings[i][0]
            for s in range(seg):
                f = bm.faces.new((c, rings[i + 1][s], rings[i + 1][(s + 1) % seg]))
                for l, (u, vv) in zip(f.loops, [((s + 0.5) / seg, lens[i]), (s / seg, lens[i + 1]), ((s + 1) / seg, lens[i + 1])]):
                    l[uv].uv = (u * uv_scale, vv * uv_scale * 4)
        else:
            for s in range(seg):
                f = bm.faces.new((rings[i][s], rings[i + 1][s], rings[i + 1][(s + 1) % seg], rings[i][(s + 1) % seg]))
                for l, (u, vv) in zip(f.loops, [(s / seg, lens[i]), (s / seg, lens[i + 1]), ((s + 1) / seg, lens[i + 1]), ((s + 1) / seg, lens[i])]):
                    l[uv].uv = (u * uv_scale, vv * uv_scale * 4)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return bm


def place(bm, mat):
    bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)


def join_bm(dst, src, mat_index=0):
    """Append src into dst (keeping UVs), tagging its faces with a material index."""
    me = bpy.data.meshes.new('tmp')
    for f in src.faces:
        f.material_index = mat_index
    src.to_mesh(me)
    src.free()
    dst.from_mesh(me)
    bpy.data.meshes.remove(me)


def head_metrics(body, eyes):
    """Skull measurements in world space from the vertices owned by the Head bone."""
    gi = body.vertex_groups['Head'].index
    co = []
    for v in body.data.vertices:
        w = sum(g.weight for g in v.groups if g.group == gi)
        if w > 0.95:
            co.append(v.co)
    co = np.array(co)
    eye = np.array([v.co for v in eyes.data.vertices])
    top = co[:, 2].max()
    upper = co[co[:, 2] > top - 0.07]
    return {
        'top': float(top), 'cx': 0.0, 'cy': float((upper[:, 1].min() + upper[:, 1].max()) / 2),
        'half_w': float(np.abs(upper[:, 0]).max()), 'half_d': float((upper[:, 1].max() - upper[:, 1].min()) / 2),
        'eye_z': float(eye[:, 2].mean()), 'eye_y': float(eye[:, 1].min()), 'eye_x': float(np.abs(eye[:, 0]).mean()),
        'ear_x': float(np.abs(co[:, 0]).max()),
    }


def hat_frame(hm, drop=0.052, tilt=-0.14):
    """Matrix that puts a hat (modelled around the origin, rim plane z=0, front -Y) on the head."""
    return Matrix.Translation((0, hm['cy'] + 0.004, hm['top'] - drop)) @ Matrix.Rotation(tilt, 4, 'X')


def make_straw_hat(arm, hm, name='Hat_Straw', brim=0.215, crown_h=0.1, droop=0.022, wavy=0.006):
    a, b = hm['half_w'] + 0.022, hm['half_d'] + 0.022      # crown ellipse (hair fits underneath)
    r = 1.0
    prof = [(0, crown_h), (0.045, crown_h - 0.002), (0.072, crown_h - 0.012), (0.09, crown_h - 0.032), (0.098, crown_h - 0.06), (1.0 * 0.1, 0.012), (0.1005, 0.0)]
    outer = [(0.1 + (brim - 0.1) * t, -droop * t * t) for t in (0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1.0)]
    under = [(brim - 0.004, -droop - 0.006)] + [(0.1 + (brim - 0.1) * t, -droop * t * t - 0.006) for t in (0.8, 0.5, 0.2, 0.0)]
    bm = lathe(prof + outer + under, seg=44, wave=lambda ang, rr: wavy * math.sin(ang * 3 + 0.6) * max(0.0, (rr - 0.1) / (brim - 0.1)) ** 1.5 + 0.004 * math.sin(ang * 7) * max(0.0, (rr - 0.1) / (brim - 0.1)) ** 2)
    band = lathe([(0.1015, 0.036), (0.1035, 0.03), (0.1045, 0.006), (0.103, 0.001)], seg=44)
    join_bm(bm, band, 1)
    sx, sy = a / 0.1, b / 0.1
    for v in bm.verts:          # oval crown, round brim
        rr = math.hypot(v.co.x, v.co.y)
        k = smoothstep(1 - (rr - 0.1) / 0.1) if rr > 0.1 else 1.0
        v.co.x *= 1 + (sx - 1) * k
        v.co.y *= 1 + (sy - 1) * k
    place(bm, hat_frame(hm))
    bm.normal_update()
    ob = new_object(name, bm, arm, ['Straw', 'HatBand'])
    rigid(ob, 'Head')
    return ob


def make_bucket_hat(arm, hm):
    a, b = hm['half_w'] + 0.02, hm['half_d'] + 0.02
    prof = [(0, 0.082), (0.05, 0.08), (0.08, 0.07), (0.096, 0.048), (0.1, 0.0)]
    brimp = [(0.1 + 0.075 * t, -0.055 * t ** 1.2) for t in (0.2, 0.45, 0.7, 0.9, 1.0)]
    under = [(0.171, -0.059)] + [(0.1 + 0.075 * t - 0.004, -0.055 * t ** 1.2 - 0.004) for t in (0.7, 0.35, 0.0)]
    bm = lathe(prof + brimp + under, seg=40)
    band = lathe([(0.1012, 0.03), (0.1028, 0.024), (0.103, 0.006), (0.1015, 0.001)], seg=40)
    join_bm(bm, band, 1)
    for v in bm.verts:
        v.co.x *= a / 0.1
        v.co.y *= b / 0.1
    place(bm, hat_frame(hm, drop=0.048, tilt=-0.1))
    bm.normal_update()
    ob = new_object('Hat_Bucket', bm, arm, ['Cloth_Hat_Bucket', 'Trim_Hat_Bucket'])
    rigid(ob, 'Head')
    return ob


def tube(points, radius, seg=8, flat=1.0, up=V((0, 0, 1))):
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(points):
        p = V(p)
        d = (V(points[min(i + 1, len(points) - 1)]) - V(points[max(i - 1, 0)])).normalized()
        s = d.cross(up)
        if s.length < 1e-4:
            s = d.cross(V((1, 0, 0)))
        s.normalize()
        u = s.cross(d)
        rings.append([bm.verts.new(p + (s * math.cos(2 * math.pi * k / seg) * flat + u * math.sin(2 * math.pi * k / seg)) * radius) for k in range(seg)])
    for i in range(len(rings) - 1):
        for k in range(seg):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bm.loops.layers.uv.new('UVMap')
    return bm


def make_sunglasses(arm, hm):
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    ez, ey, ex = hm['eye_z'] + 0.002, hm['eye_y'] - 0.018, hm['eye_x']
    for s in (-1, 1):
        cx = s * (ex + 0.003)
        rx, rz = 0.029, 0.0225
        pts, rim = [], []
        n = 22
        for k in range(n):
            a = 2 * math.pi * k / n
            # squircle lens, a little flatter on top (wayfarer-ish)
            cxk, szk = math.cos(a), math.sin(a)
            px = abs(cxk) ** 0.75 * math.copysign(1, cxk) * rx
            pz = abs(szk) ** 0.75 * math.copysign(1, szk) * rz * (0.92 if szk > 0 else 1.0)
            wrap = (abs(cx + px) - ex) * 0.35 + (cx + px) ** 2 * 1.6     # wrap around the face
            pts.append(V((cx + px, ey + wrap, ez + pz)))
        lens = bmesh.new()
        lens.loops.layers.uv.new('UVMap')
        vs = [lens.verts.new(p) for p in pts]
        c = lens.verts.new(sum(pts, V()) / n + V((0, -0.002, 0)))
        for k in range(n):
            lens.faces.new((c, vs[(k + 1) % n], vs[k]) if s else (c, vs[k], vs[(k + 1) % n]))
        join_bm(bm, lens, 1)
        fr = tube(pts + pts[:2], 0.0026, seg=6)
        join_bm(bm, fr, 0)
        # temple arm back to the ear
        hinge = V((s * (ex + 0.003 + rx), ey + 0.012, ez + 0.008))
        ear = V((s * (hm['ear_x'] - 0.004), ey + 0.105, ez + 0.006))
        tip = V((s * (hm['ear_x'] - 0.008), ey + 0.135, ez - 0.014))
        join_bm(bm, tube([hinge, (hinge + ear) / 2 + V((s * 0.004, 0, 0)), ear, tip], 0.0022, seg=6, flat=0.6), 0)
    bridge = [V((-(ex + 0.003 - 0.027), ey - 0.001, ez + 0.006)), V((0, ey - 0.006, ez + 0.011)), V((ex + 0.003 - 0.027, ey - 0.001, ez + 0.006))]
    join_bm(bm, tube(bridge, 0.0026, seg=6), 0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    ob = new_object('Acc_Sunglasses', bm, arm, ['Frame', 'Lens'])
    rigid(ob, 'Head')
    return ob


def make_flower(arm, hm):
    """A hibiscus tucked above the left ear: five broad, overlapping, slightly cupped petals and a long stamen."""
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    petals, rings, cols = 5, 7, 7
    for p in range(petals):
        a0 = 2 * math.pi * p / petals
        grid = []
        for i in range(rings + 1):
            t = i / rings
            row = []
            width = 0.1 + 1.25 * math.sin(min(1.0, t * 1.15) * math.pi) ** 0.6 * (1 - 0.25 * t)
            for j in range(cols):
                u = j / (cols - 1) - 0.5
                r = 0.005 + t * 0.046 * (1 - 0.1 * (2 * u) ** 2)
                ang = a0 + u * width
                # cupped at the base, curling back at the tip, each petal tilted so they overlap like a pinwheel
                z = 0.016 * math.sin(t * math.pi * 0.55) - 0.016 * t ** 3 + 0.006 * u * t + 0.003 * math.cos(u * math.pi * 3) * t
                row.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
            grid.append(row)
        for i in range(rings):
            for j in range(cols - 1):
                bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    st = tube([(0, 0, 0.004), (0.002, 0.001, 0.022), (0.005, 0.003, 0.04)], 0.0026, seg=6)
    join_bm(bm, st, 1)
    tip = bmesh.new()
    tip.loops.layers.uv.new('UVMap')
    bmesh.ops.create_icosphere(tip, subdivisions=1, radius=0.0055)
    place(tip, Matrix.Translation((0.0055, 0.0033, 0.042)))
    join_bm(bm, tip, 1)
    m = (Matrix.Translation((hm['ear_x'] + 0.003, hm['cy'] - 0.045, hm['eye_z'] + 0.066)) @ Matrix.Rotation(math.radians(-38), 4, 'Z')
         @ Matrix.Rotation(math.radians(62), 4, 'Y') @ Matrix.Rotation(math.radians(20), 4, 'Z'))
    place(bm, m)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    ob = new_object('Acc_Flower', bm, arm, ['Petal', 'Stamen'])
    rigid(ob, 'Head')
    return ob


def make_sandals(body, arm, bvh):
    """Slides: a sole traced around each foot and a wide strap across the forefoot."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    names = {g.index: g.name for g in body.vertex_groups}
    thick = 0.014
    for s in (1, -1):
        side = 'l' if s > 0 else 'r'
        pts = []
        for v in body.data.vertices:
            w = sum(g.weight for g in v.groups if names[g.group] in ('foot_' + side, 'ball_' + side))
            if w > 0.6 and v.co.z < 0.07:
                pts.append(v.co)
        pts = np.array(pts)
        y0, y1 = pts[:, 1].min() - 0.008, pts[:, 1].max() + 0.008
        n = 16
        top_l, top_r, bot_l, bot_r = [], [], [], []
        for i in range(n + 1):
            t = i / n
            y = y0 + (y1 - y0) * t
            sel = pts[np.abs(pts[:, 1] - y) < 0.022]
            xl, xr = sel[:, 0].min() - 0.007, sel[:, 0].max() + 0.007
            cap = math.sqrt(max(0.0, 1 - (2 * t - 1) ** 10))      # rounded toe and heel
            xc = (xl + xr) / 2
            xl, xr = xc + (xl - xc) * cap, xc + (xr - xc) * cap
            top_l.append(bm.verts.new((xl, y, 0.0)))
            top_r.append(bm.verts.new((xr, y, 0.0)))
            bot_l.append(bm.verts.new((xl + 0.002, y, -thick)))
            bot_r.append(bm.verts.new((xr - 0.002, y, -thick)))
        for i in range(n):
            for quad, mi in (((top_l[i], top_r[i], top_r[i + 1], top_l[i + 1]), 0), ((bot_r[i], bot_l[i], bot_l[i + 1], bot_r[i + 1]), 0),
                             ((bot_l[i], top_l[i], top_l[i + 1], bot_l[i + 1]), 0), ((top_r[i], bot_r[i], bot_r[i + 1], top_r[i + 1]), 0)):
                f = bm.faces.new(quad)
                f.material_index = mi
                for l in f.loops:
                    l[uv].uv = (l.vert.co.x * 8, l.vert.co.y * 8)
        bm.faces.new((top_l[0], bot_l[0], bot_r[0], top_r[0]))
        bm.faces.new((top_r[n], bot_r[n], bot_l[n], top_l[n]))
        # strap: follow the top of the foot between two cross-sections
        ball_y = world_bone(arm, 'ball_' + side)[0].y
        ya, yb = ball_y - 0.012, ball_y + 0.058
        cols = 5
        m = 14
        grid = []
        for ci in range(cols + 1):
            y = ya + (yb - ya) * ci / cols
            sel = pts[np.abs(pts[:, 1] - y) < 0.02]
            xl, xr = sel[:, 0].min() - 0.006, sel[:, 0].max() + 0.006
            row = []
            for k in range(m + 1):
                x = xl + (xr - xl) * k / m
                hit = bvh.ray_cast(V((x, y, 0.3)), V((0, 0, -1)))
                z = hit[0].z if hit[0] is not None else 0.0
                edge = min(k, m - k) / (m / 2)
                z = max(z, 0.0) + 0.005
                if k in (0, m):
                    z = 0.0
                elif k in (1, m - 1):
                    z = min(z, 0.03 + 0.5 * z)
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)
        for ci in range(cols):
            for k in range(m):
                f = bm.faces.new((grid[ci][k], grid[ci][k + 1], grid[ci + 1][k + 1], grid[ci + 1][k]))
                f.material_index = 1
                for l in f.loops:
                    l[uv].uv = (l.vert.co.x * 8, l.vert.co.y * 8)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    ob = new_object('Shoes_Sandals', bm, arm, ['Sole', 'Strap'])
    ob.modifiers.clear()
    transfer_weights(ob, body, bvh)
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm
    return ob, thick


def trunk_bvh(body):
    """The body without arms and hands, for fitting things around the hips."""
    keep = {g.index for g in body.vertex_groups if g.name in ('pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'spine_01', 'spine_02')}
    dom = [bool(v.groups) and max(v.groups, key=lambda g: g.weight).group in keep for v in body.data.vertices]
    polys = [p.vertices[:] for p in body.data.polygons if all(dom[i] for i in p.vertices)]
    return BVHTree.FromPolygons([v.co for v in body.data.vertices], polys)


def make_skirt(body, arm, name, z_top, z_hem, flare=0.052, base=0.006):
    """A flared skirt: a snug waistband, then rings around the hips that widen downwards."""
    seg, rows = 96, 18
    bvh = trunk_bvh(body)
    cy = world_bone(arm, 'pelvis')[0].y
    # body radius per ring and direction, never tucking back in under the hips
    radius = []
    prev = [0.0] * seg
    for i in range(rows + 1):
        z = z_top + (z_hem - z_top) * i / rows
        row = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            d = V((math.sin(a), -math.cos(a), 0))
            o = V((0, cy, z))
            hit = bvh.ray_cast(o + d * 0.6, -d, 0.6)
            r = (hit[0] - o).length if hit[0] is not None else 0.0
            row.append(max(r, prev[s]))
        for _ in range(16):      # bridge hollows (between the legs, the small of the back)
            row = [max(row[s], (row[s - 1] + row[(s + 1) % seg]) / 2) for s in range(seg)]
        prev = row
        radius.append(row)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rings, wts = [], []
    for i in range(rows + 1):
        t = i / rows
        z = z_top + (z_hem - z_top) * t
        ring = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            d = V((math.sin(a), -math.cos(a), 0))
            # soft folds that open out from the waistband: rounded crests, narrower valleys, no two alike
            ph = a * 11 + 0.9 * math.sin(a * 2 + 0.7) + 0.6 * math.sin(a * 3 + 2.1)
            f_ = math.sin(ph) + 0.28 * math.sin(2 * ph + 0.9 + 0.5 * math.sin(a * 2))
            deep = (0.0035 * smoothstep(t * 5) + 0.017 * t ** 1.1) * (1 + 0.25 * math.sin(a * 5 + 1.3))
            v = bm.verts.new(V((0, cy, z - 0.006 * t * f_)) + d * (radius[i][s] + base + 0.007 * smoothstep(t * 6) + flare * t ** 1.1 + deep * f_ + deep * 0.6))
            ring.append(v)
            # the waistband rides on the pelvis; further down each side swings with its thigh
            k = smoothstep((t - 0.08) / 0.6) * 0.92
            lr = smoothstep(0.5 + d.x * 2.4)
            wts.append((v, {'pelvis': 1 - k, 'thigh_l': k * lr, 'thigh_r': k * (1 - lr)}))
        rings.append(ring)
    for i in range(rows):
        for s in range(seg):
            f = bm.faces.new((rings[i][s], rings[i + 1][s], rings[i + 1][(s + 1) % seg], rings[i][(s + 1) % seg]))
            f.material_index = 1 if i == 0 else 0
            zs = [z_top + (z_hem - z_top) * (i / rows), z_top + (z_hem - z_top) * ((i + 1) / rows)]
            for l, (u, zz) in zip(f.loops, [(s / seg, zs[0]), (s / seg, zs[1]), ((s + 1) / seg, zs[1]), ((s + 1) / seg, zs[0])]):
                l[uv].uv = (u, zz - z_top)
    bm.verts.index_update()
    order = [(v.index, w) for v, w in wts]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    ob = new_object(name, bm, arm, ['Cloth_' + name, 'Trim_' + name])
    for bone in ('pelvis', 'thigh_l', 'thigh_r'):
        g = ob.vertex_groups.new(name=bone)
        for vi, w in order:
            if w[bone] > 1e-4:
                g.add([vi], w[bone], 'REPLACE')
    return ob


def refine_body(body, arm, female):
    """Turn the comic-book physique of the source model into a lean, natural one.
    The surface is relaxed towards a smoothed copy of itself (muscle bulges and cuts soften, limbs slim a little),
    and the arms are narrowed around their bones. Head, hands and feet are left alone."""
    me = body.data
    n = len(me.vertices)
    P = np.array([v.co[:] for v in me.vertices], dtype=np.float64)
    # UV seams split the mesh: weld by position so the two sides move together
    key = {}
    weld = np.zeros(n, dtype=np.int64)
    for i, co in enumerate(P):
        weld[i] = key.setdefault((round(co[0], 5), round(co[1], 5), round(co[2], 5)), len(key))
    m = len(key)
    W = np.zeros((m, 3))
    W[weld] = P
    nb = [set() for _ in range(m)]
    for poly in me.polygons:
        vs = [int(weld[i]) for i in poly.vertices]
        for a, b in zip(vs, vs[1:] + vs[:1]):
            if a != b:
                nb[a].add(b)
                nb[b].add(a)
    src = np.concatenate([np.full(len(x), i) for i, x in enumerate(nb)])
    dst = np.concatenate([np.fromiter(x, dtype=np.int64, count=len(x)) for x in nb])
    deg = np.maximum(1, np.array([len(x) for x in nb]))[:, None]

    def group_weight(names):
        idx = {body.vertex_groups[g].index for g in names if g in body.vertex_groups}
        out = np.zeros(m)
        for v in me.vertices:
            out[weld[v.index]] = max(out[weld[v.index]], sum(g.weight for g in v.groups if g.group in idx))
        return out
    limbs = ['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r']
    arms_w = group_weight(limbs[:6])
    region = np.clip(arms_w + 0.9 * group_weight(['spine_01', 'spine_02', 'spine_03']) + 0.5 * group_weight(['pelvis'] + limbs[6:]), 0, 1)
    for _ in range(3):      # feather the border of the region
        acc = np.zeros(m)
        np.add.at(acc, src, region[dst])
        region = np.minimum(region, acc / deg[:, 0])
    S = W.copy()
    for _ in range(7 if not female else 5):
        acc = np.zeros((m, 3))
        np.add.at(acc, src, S[dst])
        S += 0.5 * (acc / deg - S)
    # move along the surface normal only, so the skin texture stays where it was painted
    N = np.zeros((m, 3))
    for v in me.vertices:
        N[weld[v.index]] += v.normal
    N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]
    W += N * (np.einsum('ij,ij->i', S - W, N) * region * (0.75 if not female else 0.5))[:, None]
    # narrower arms, and for him a less heroic chest and shoulders
    def squeeze(bone, child, amount, names):
        a = np.array(world_bone(arm, bone)[0])
        b = np.array(world_bone(arm, child)[0])
        ax = (b - a) / np.linalg.norm(b - a)
        w = group_weight(names)
        rel = W - a
        along = np.clip(rel @ ax, 0, np.linalg.norm(b - a))[:, None] * ax
        W[:] = W - (rel - along) * (amount * w)[:, None]
    arm_k = 0.07 if not female else 0.03
    for s_ in ('l', 'r'):
        squeeze('upperarm_' + s_, 'lowerarm_' + s_, arm_k, ['upperarm_' + s_])
        squeeze('lowerarm_' + s_, 'hand_' + s_, arm_k * 0.8, ['lowerarm_' + s_])
        squeeze('thigh_' + s_, 'calf_' + s_, 0.02 if not female else 0.01, ['thigh_' + s_])
    if not female:
        c = np.array(world_bone(arm, 'spine_03')[0])
        w = group_weight(['spine_03', 'spine_02', 'clavicle_l', 'clavicle_r'])
        W[:, 0] -= (W[:, 0] - c[0]) * 0.03 * w
        W[:, 1] -= (W[:, 1] - c[1]) * 0.05 * w
    me.vertices.foreach_set('co', W[weld].astype(np.float32).ravel())
    me.update()


# ---------------------------------------------------------------------------------------------------------------
def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    female = kind == 'female'
    objs = import_gltf(os.path.join(SRC, 'ubc', f'Superhero_{"Female" if female else "Male"}_FullBody.gltf'))
    arm = next(o for o in objs if o.type == 'ARMATURE')
    arm.name = 'Rig'
    for o in [o for o in objs if o.type == 'MESH' and o.parent is None]:
        objs.remove(o)
        bpy.data.objects.remove(o)      # stray bone-shape helper
    meshes = [o for o in objs if o.type == 'MESH']
    body = max(meshes, key=lambda o: len(o.data.vertices))
    eyes = next(o for o in meshes if o.data.materials[0].name == 'MI_Eyes')
    brows = next(o for o in meshes if o not in (body, eyes))
    body.name, eyes.name, brows.name = 'Body', 'Eyes', 'Brows'
    brow_mat = 'Hair1' if brows.data.materials[0].name.endswith('1') else 'Hair2'
    for o, m, k in ((body, 'Skin', 1), (eyes, 'Eyes', 1), (brows, brow_mat, 1)):
        strip_layers(o, k)
        set_materials(o, [m])
    refine_body(body, arm, female)
    hm = head_metrics(body, eyes)
    head_m = arm.matrix_world @ arm.data.bones['Head'].matrix_local

    # ---- hair: move every style from the head it was modelled on to this one
    hat_m = hat_frame(hm)
    hat_inv = hat_m.inverted()
    hairs = []
    for h in HAIRS:
        if h == 'Hair_Beard' and female:
            continue
        src_name = 'Hair_BuzzedFemale' if h == 'Hair_Buzzed' and female else h      # the buzz cut has its own hairline per head
        hobjs = import_gltf(os.path.join(SRC, 'ubc', 'hair', src_name + '.gltf'))
        harm = next(o for o in hobjs if o.type == 'ARMATURE')
        hmesh = next(o for o in hobjs if o.type == 'MESH' and o.parent == harm)
        src_m = harm.matrix_world @ harm.data.bones['Head'].matrix_local
        src_female = harm.data.bones['Head'].head_local.z < 1.58
        fit = head_m @ src_m.inverted()
        hmesh.data.transform(fit)
        hmesh.parent = arm
        for mod in hmesh.modifiers:
            if mod.type == 'ARMATURE':
                mod.object = arm
        for o in hobjs:
            if o is not hmesh:
                bpy.data.objects.remove(o)
        hmesh.name = h
        hair_mat = 'Hair1' if hmesh.data.materials[0].name.endswith('1') else 'Hair2'
        strip_layers(hmesh)
        set_materials(hmesh, [hair_mat])
        hairs.append(hmesh)
        if h == 'Hair_Beard':
            continue
        # under-hat variant: nothing above the hat's rim
        cap = hmesh.copy()
        cap.data = hmesh.data.copy()
        cap.name = h + '_Hat'
        bpy.context.scene.collection.objects.link(cap)
        bm = bmesh.new()
        bm.from_mesh(cap.data)
        co = hat_m @ V((0, 0, 0.012))
        no = (hat_m.to_3x3() @ V((0, 0, 1))).normalized()
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no, clear_outer=True)
        # tuck what is left inside the crown at the rim
        a, b = hm['half_w'] + 0.022, hm['half_d'] + 0.022
        for v in bm.verts:
            l = hat_inv @ v.co
            if l.z > -0.03:
                r = math.hypot(l.x / a, l.y / b)
                lim = 0.97 + 0.25 * max(0.0, -l.z) / 0.03 * 0.3
                if r > lim:
                    l.x *= lim / r
                    l.y *= lim / r
                    v.co = hat_m @ l
        bm.to_mesh(cap.data)
        bm.free()

    # ---- landmarks
    P = lambda n: world_bone(arm, n)[0]
    sh, el, wr = P('upperarm_l'), P('lowerarm_l'), P('hand_l')
    hip, knee, ankle = P('thigh_l'), P('calf_l'), P('foot_l')
    neck, headb = P('neck_01'), P('Head')
    waist = world_bone(arm, 'pelvis')[1].z            # top of the pelvis bone
    navel = P('spine_01').z + 0.03
    chest = P('spine_03').z
    crotch = hip.z - 0.085
    # the cloth texture has its folds where the garment has them: v counts up from the hem of a shirt, down from a waistband
    tee_hem = hip.z - 0.035
    torso_c = V((0, hip.y - 0.02, tee_hem))
    seat_z = waist - 0.045
    Z, X = V((0, 0, 1)), V((1, 0, 0))
    # sleeves are unwrapped around the arm, everything else around the trunk; wide hips must not count as sleeves
    on_arm = lambda c: abs(c.x) >= sh.x + 0.03 and c.z > sh.z - 0.2 - (abs(c.x) - sh.x - 0.03) * 1.2
    torso_uv = lambda: (lambda c: not on_arm(c), torso_c, Z, V((0, -1, 0)), 1.0)
    sleeve_seams = [lambda p: p.x - (sh.x + 0.03), lambda p: -p.x - (sh.x + 0.03)]
    sleeve_uv = [(lambda c: on_arm(c) and c.x > 0, V((sh.x - 0.55, sh.y, sh.z)), X, V((0, 0, 1)), 0.5), (lambda c: on_arm(c) and c.x < 0, V((0.55 - sh.x, sh.y, sh.z)), -X, V((0, 0, 1)), 0.5)]
    leg_uv = [(lambda c: c.z < crotch and c.x >= 0, V((hip.x, hip.y, seat_z)), Z, V((0, -1, 0)), 0.5), (lambda c: c.z < crotch and c.x < 0, V((-hip.x, hip.y, seat_z)), Z, V((0, -1, 0)), 0.5)]
    everything = (lambda c: True, torso_c, Z, V((0, -1, 0)), 1.0)

    neck_dir = (headb - neck).normalized()
    armpit = sh.z - 0.085
    ring = [v.co for v in body.data.vertices if abs(v.co.z - (neck.z + 0.035)) < 0.012 and abs(v.co.x) < 0.1]
    neck_y = (min(c.y for c in ring) + max(c.y for c in ring)) / 2
    neck_r = max(max(abs(c.x) for c in ring), (max(c.y for c in ring) - min(c.y for c in ring)) / 2)
    def collar(grow, drop=0.0, fwd=0.0, trim=0.012):
        # a round opening around the neck (vertical axis, so it never grazes the back), and nothing above it
        a = V((0, neck_y - fwd, neck.z - drop))
        nape = V((0, max(c.y for c in ring), neck.z + 0.012 - drop * 0.3))
        return [Collar(a, neck_r + grow, nape, 0.45 + drop * 6, trim=trim), Plane((0, 0, neck.z + 0.075), Z)]
    def sleeves(x, flare, trim=0.012):
        return [Plane((x, 0, 0), X, flare=flare, reach=0.1, trim=trim), Plane((-x, 0, 0), -X, flare=flare, reach=0.1, trim=trim)]
    def armholes(r, inset=0.0, trim=0.012):
        out = []
        for s_ in (1, -1):
            a = V((s_ * (sh.x - inset), sh.y, sh.z - 0.012))
            out.append(Capsule(a, a + V((s_ * 0.9, 0, 0)), r, squash=(1, 0.8, 1), trim=trim))
        return out
    def hem(z, flare=0.008, trim=0.0, reach=0.14):
        return Plane((0, 0, z), -Z, flare=flare, reach=reach, trim=trim)
    def top(z):
        return Plane((0, 0, z), Z, trim=0.022)
    centre = V((0.0, hip.y - 0.01))
    over = lambda p: 0.008 * smoothstep((waist + 0.04 - p.z) / 0.07)      # tops sit over waistbands
    def drape_folds(p, amp=0.0045):
        """Soft vertical folds that deepen towards the hem, the way a loose shirt hangs from the chest."""
        if on_arm(p):
            return 0.0
        a = math.atan2(p.x, -(p.y - centre.y))
        t = smoothstep((armpit - 0.06 - p.z) / 0.32)
        return amp * t * (0.6 * math.sin(a * 7 + 1.3 + 2.0 * p.z) + 0.4 * math.sin(a * 12 + 4.1 - 5.0 * p.z) + 0.45)
    loose_top = lambda p: over(p) + drape_folds(p)

    garments, masks, meta = [], {}, {}
    def add(name, cuts, uv_parts, slot, hides=True, **kw):
        ob = make_garment(body, arm, name, cuts, uv_parts, **kw)
        garments.append(ob)
        meta[name] = {'slot': slot}
        if hides:
            masks[name] = hide_mask(body, cuts)
        return ob

    short_hem = knee.z + (0.1 if not female else 0.24)
    loose = lambda p: 0.012 * smoothstep((crotch + 0.03 - p.z) / 0.12)
    pelvis_uv = (lambda c: c.z >= crotch, V((0, hip.y - 0.02, seat_z)), Z, V((0, -1, 0)), 1.0)
    add('Bottom_Shorts', [top(waist - 0.045), hem(short_hem, flare=0.012, trim=0.012, reach=0.16)], [pelvis_uv] + leg_uv, 'bottom', base=0.006, smooth=7, min_off=0.0045, extra=loose)
    add('Bottom_Pants', [top(waist - 0.045), hem(ankle.z + 0.2, flare=0.016, trim=0.03, reach=0.3)], [pelvis_uv] + leg_uv, 'bottom', base=0.006, smooth=8, min_off=0.0045, extra=loose)

    bvh = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices for p in body.data.polygons])
    if female:
        skirt_top = waist + 0.025
        garments.append(make_skirt(body, arm, 'Bottom_Skirt', skirt_top, knee.z + 0.115))
        meta['Bottom_Skirt'] = {'slot': 'bottom'}
        masks['Bottom_Skirt'] = np.array([skirt_top - 0.02 > v.co.z > crotch + 0.03 and abs(v.co.x) < hip.x + 0.13 for v in body.data.vertices])
    def mesh_bvh(ob):
        return BVHTree.FromPolygons([v.co for v in ob.data.vertices], [p.vertices for p in ob.data.polygons])
    under = [mesh_bvh(o) for o in garments]      # tops are fitted over every bottom


    bicep = sh.x + (el.x - sh.x) * (0.6 if not female else 0.45)
    add('Top_Tee', collar(0.014, drop=0.0, fwd=0.008) + [hem(tee_hem, flare=0.01, reach=0.3)] + sleeves(bicep, 0.012),
        [torso_uv()] + sleeve_uv, 'top', base=0.009, smooth=9, extra=loose_top, seams=sleeve_seams, loose_below=navel + 0.02, outside=under, hang=dict(centre=centre, z_top=armpit - 0.02, alpha=0.75 if not female else 0.7, x_max=sh.x - 0.01, bridge_top=sh.z - 0.02))
    tank_cuts = collar(0.04, drop=0.03, fwd=0.03) + [hem(tee_hem + 0.01, flare=0.008, reach=0.3)] + armholes(0.098 if not female else 0.082, inset=0.0 if not female else -0.012)
    add('Top_Tank', tank_cuts, [everything], 'top', base=0.008, smooth=8, extra=lambda p: over(p) + drape_folds(p, 0.003), loose_below=navel + 0.02, outside=under, hang=dict(centre=centre, z_top=armpit - 0.03, alpha=0.55 if not female else 0.5, x_max=sh.x - 0.01, bridge_top=sh.z - 0.04))
    if female:
        crop_cuts = collar(0.04, drop=0.03, fwd=0.03) + [hem(navel + 0.085, flare=0.004, trim=0.014)] + armholes(0.082, inset=-0.012)
        add('Top_Crop', crop_cuts, [everything], 'top', base=0.006, smooth=6, outside=under, hang=dict(centre=centre, z_top=navel + 0.06, alpha=0.0, x_max=sh.x - 0.01, bridge_top=sh.z - 0.04))
        legs = [Plane(V((s_ * 0.012, 0, crotch - 0.012)), (s_ * 0.60, 0, -0.80), trim=0.01) for s_ in (1, -1)]
        add('Suit_Swim', collar(0.045, drop=0.045, fwd=0.035, trim=0.01) + legs + armholes(0.085, inset=-0.012, trim=0.01), [everything], 'suit', base=0.0035, smooth=3, rim=0.9, min_off=0.002, hang=dict(centre=centre, z_top=armpit - 0.14, alpha=0.0, x_max=sh.x - 0.01, bridge_top=sh.z - 0.04))
    else:
        long_cuts = collar(0.014, drop=0.0, fwd=0.008) + [hem(tee_hem, flare=0.01, reach=0.3)] + sleeves(el.x + (wr.x - el.x) * 0.9, 0.006, trim=0.02)
        add('Top_Long', long_cuts, [torso_uv()] + sleeve_uv, 'top', base=0.009, smooth=9, extra=loose_top, seams=sleeve_seams, loose_below=navel + 0.02, outside=under, hang=dict(centre=centre, z_top=armpit - 0.02, alpha=0.75, x_max=sh.x - 0.01, bridge_top=sh.z - 0.02))

    sandals, lift = make_sandals(body, arm, bvh)
    meta['Shoes_Sandals'] = {'slot': 'shoes', 'lift': lift}
    extras = [sandals, make_straw_hat(arm, hm), make_bucket_hat(arm, hm), make_sunglasses(arm, hm)]
    if True:
        extras.append(make_flower(arm, hm))

    # ---- which skin each garment covers (bit per garment, read by the game to drop hidden triangles)
    names = sorted(masks)
    bits = np.zeros(len(body.data.vertices), dtype=np.float32)
    for i, n in enumerate(names):
        bits += masks[n] * float(1 << i)
        meta[n]['hideBit'] = i
    attr = body.data.attributes.new('_hide', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', bits)

    for o in bpy.data.objects:
        o.select_set(o.type in ('MESH', 'ARMATURE'))
        if o.type == 'MESH':
            o.data.name = o.name
    os.makedirs(OUT, exist_ok=True)
    out = os.path.join(OUT, kind + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_skins=True, export_animations=False,
                              export_image_format='NONE', export_attributes=True, export_tangents=False, export_morph=False, export_all_influences=False,
                              export_vertex_color='NONE', export_extras=False)
    info = {'height': float(max(v.co.z for v in body.data.vertices)), 'head': hm, 'garments': meta,
            'hair': [o.name for o in hairs], 'pelvis': float(P('pelvis').z)}
    print(kind, os.path.getsize(out), json.dumps(info))
    return info


if __name__ == '__main__':
    kinds = [a for a in sys.argv[1:] if a in ('male', 'female')] or ['male', 'female']
    infos = {k: build(k) for k in kinds}
    path = os.path.join(OUT, 'characters.json')
    old = json.load(open(path)) if os.path.exists(path) else {}
    old.update(infos)
    json.dump(old, open(path, 'w'), indent=1)
