"""Where the skin is: straps, seats and necklaces are laid on the real character bodies (the outermost of the two)."""
import os

from lib import *
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
# A Blender that cannot read compressed packs: point HELD_BODIES at a folder of plain copies of male.glb and female.glb.
BODIES = os.environ.get('HELD_BODIES') or os.path.join(ROOT, 'public', 'models', 'characters')
_trees = {}


def _load(bone):
    if bone in _trees: return _trees[bone]
    r = []
    for who in ('male', 'female'):
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(BODIES, who + '.glb')); new = [o for o in bpy.data.objects if o not in before]
        arm = next(o for o in new if o.type == 'ARMATURE'); h = arm.matrix_world @ arm.data.bones[bone].head_local; at = v3(h.x, h.z, -h.y); V, F = [], []
        for o in new:
            if o.type == 'MESH' and o.name.split('.')[0] in ('Body', 'Top_Tee', 'Bottom_Shorts'):
                b = len(V); w = [o.matrix_world @ v.co for v in o.data.vertices]; V += [Vector((p.x - at[0], p.z - at[1], -p.y - at[2])) for p in w]; F += [tuple(b + i for i in p.vertices) for p in o.data.polygons]
        r.append(BVHTree.FromPolygons(V, F))
        for o in new: bpy.data.objects.remove(o)
    _trees[bone] = r; return r


def skin(bone, centre, d, off=0.0):
    """The body's surface seen from `centre` in direction d, in the bone's own rest-pose axes, plus `off`."""
    c, d = np.asarray(centre, float), norm(d); far = 0.0
    for t in _load(bone):
        o = c + d * 0.6; hit = t.ray_cast(Vector(o), Vector(-d), 0.6)
        if hit[0] is not None: far = max(far, float(np.dot(np.array(hit[0]) - c, d)))
    return c + d * (far + off)


def over_shoulder(bone, x0, x1, a0, a1, off, n=26, cy=0.03, cz=-0.02):
    """A line over one shoulder: angle 180 = back, 90 = top, 0 = chest."""
    P = []
    for k in range(n):
        t = k / (n - 1); a = math.radians(a0 + (a1 - a0) * t); x = x0 + (x1 - x0) * t; P.append(skin(bone, (x, cy, cz), (0, math.sin(a), math.cos(a)), off))
    P = np.array(P)
    for _ in range(3): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    return P


def round_(bone, y0, y1, a0, a1, off, n=26):
    """A line round the trunk: angle 0 = chest, 90 = left side, 180 = back; the height runs from y0 to y1."""
    P = []
    for k in range(n):
        t = k / (n - 1); a = math.radians(a0 + (a1 - a0) * t); P.append(skin(bone, (0, y0 + (y1 - y0) * t, 0), (math.sin(a), 0, math.cos(a)), off))
    P = np.array(P)
    for _ in range(3): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    return P
