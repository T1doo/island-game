"""Reading third-party animal models: one welded mesh in the game's axes (feet on the ground, facing +Z, real size)."""
import os
import re

import logging

import bpy
import numpy as np
from mathutils import Matrix

logging.getLogger().setLevel(logging.ERROR)
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache')


def load(path, clip=None, at=0.0, rest=False, skip=(), only_pose=None):
    """Import a GLB and return its visible meshes as (positions, triangles, corner uvs, material index, images)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    sc = bpy.context.scene
    arms = [o for o in sc.objects if o.type == 'ARMATURE']
    for a in arms:
        if rest:
            a.data.pose_position = 'REST'
        elif clip is not None and a.animation_data:
            act = bpy.data.actions[clip] if isinstance(clip, int) else bpy.data.actions.get(clip)
            a.animation_data.action = act
            sc.frame_set(int(act.frame_range[0] + at * (act.frame_range[1] - act.frame_range[0])))
        if only_pose:                                  # keep the pose of these bones only, the rest stands as modelled
            keep = {b.name: b.matrix_basis.copy() for b in a.pose.bones if re.search(only_pose, b.name)}
            a.animation_data.action = None
            for b in a.pose.bones:
                b.matrix_basis = keep.get(b.name, Matrix())
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    P, F, U, M, images, mats = [], [], [], [], [], {}
    n = 0
    for o in sc.objects:
        if o.type != 'MESH' or any(s in o.name or any(m and s in m.name for m in o.data.materials) for s in skip) or o.name.startswith('Icosphere'):
            continue
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        me.calc_loop_triangles()
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co)
        w = np.array(ev.matrix_world)
        co = co.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3]
        tri = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', tri)
        loops = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', loops)
        mi = np.empty(len(me.loop_triangles), int); me.loop_triangles.foreach_get('material_index', mi)
        if me.uv_layers.active:
            uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[loops].reshape(-1, 3, 2)
        else:
            uv = np.zeros((len(tri) // 3, 3, 2))
        tri = tri.reshape(-1, 3)
        if np.linalg.det(w[:3, :3]) < 0:
            tri = tri[:, ::-1]; uv = uv[:, ::-1]
        slot = []
        for m in (o.data.materials or [None]):
            key = m.name if m else ''
            if key not in mats:
                mats[key] = len(mats); images.append(picture(m))
            slot.append(mats[key])
        P.append(co); F.append(tri + n); U.append(uv); M.append(np.array(slot or [0])[np.clip(mi, 0, max(0, len(slot) - 1))]); n += len(co)
        ev.to_mesh_clear()
    P = np.concatenate(P); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)      # Blender's Z up to Y up
    bones = {}
    for a in arms:
        for b in a.pose.bones:
            q = a.matrix_world @ (b.bone.head_local if rest else b.head)
            bones[b.name] = np.array([q[0], q[2], -q[1]])
    return dict(P=P, F=np.concatenate(F), UV=np.concatenate(U), M=np.concatenate(M), images=images, names=list(mats), bones=bones)


def picture(m):
    """The base colour of a material: its image as an sRGB array, or a flat colour."""
    if m is None:
        return np.array([0.8, 0.8, 0.8])
    if m.use_nodes:
        im = [n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        src = None
        if b is not None:
            stack = [l.from_node for l in b.inputs['Base Color'].links]
            while stack:
                x = stack.pop()
                if x.type == 'TEX_IMAGE' and x.image:
                    src = x.image; break
                stack += [l.from_node for i in x.inputs for l in i.links]
        src = src or (im[0] if im else None)
        if src is not None:
            w, h = src.size; a = np.empty(w * h * 4, 'f4'); src.pixels.foreach_get(a)
            return a.reshape(h, w, 4)[::-1]
        if b is not None:
            return np.array(b.inputs['Base Color'].default_value[:3])
    return np.array(m.diffuse_color[:3])


def place(s, height=None, length=None, fwd=(0, 0, 1), up=(0, 1, 0), tilt=0.0, shift=(0, 0, 0)):
    """Turn so that `fwd` faces +Z and `up` is up, stand on the ground, centre and scale to a real height or length (metres)."""
    z = np.asarray(fwd, float); z /= np.linalg.norm(z)
    y = np.asarray(up, float); y = y - z * (y @ z); y /= np.linalg.norm(y)
    c, n = np.cos(tilt), np.sin(tilt)
    R = np.array([[1, 0, 0], [0, c, -n], [0, n, c]]) @ np.stack([np.cross(y, z), y, z])
    f = lambda q: q @ R.T
    P = f(s['P']); lo, hi = P.min(0), P.max(0)
    k = height / (hi[1] - lo[1]) if height else length / (hi[2] - lo[2]) if length else 1
    o = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    s['P'] = (P - o) * k + shift
    s['bones'] = {n: (f(b[None])[0] - o) * k + shift for n, b in s['bones'].items()}
    return s


def sample_colours(s):
    """Average colour of each triangle (for the drawings below)."""
    col = np.zeros((len(s['F']), 3)); uv = s['UV'].mean(1)
    for i, im in enumerate(s['images']):
        k = s['M'] == i
        if im.ndim == 1:
            col[k] = im
        else:
            h, w = im.shape[:2]
            col[k] = im[(np.clip((1 - uv[k, 1] % 1) * h, 0, h - 1)).astype(int), (np.clip(uv[k, 0] % 1 * w, 0, w - 1)).astype(int), :3]
    return np.clip(col, 0, 1)


def sheet(s, title, path, joints=None):
    """Side and front view with rulers: for reading off where the joints go."""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.collections import PolyCollection
    P, F = s['P'], s['F']; col = sample_colours(s)
    q = P[F]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    ext = P.max(0) - P.min(0)
    fig, ax = plt.subplots(1, 2, figsize=(15, 15 * 0.62 * max(0.45, min(1.3, ext[1] / max(ext[2], 0.6 * ext[1])))), gridspec_kw=dict(width_ratios=[max(ext[2], 0.6 * ext[1]), max(ext[0], 0.5 * ext[1])]))
    for a, (u, d, sg) in zip(ax, ((2, 0, 1), (0, 2, 1))):
        k = np.argsort(sg * q[:, :, d].mean(1)); vis = k[(sg * n[k, d]) > -0.05]
        sh = 0.45 + 0.55 * np.clip(n[vis] @ np.array([0.45, 0.75, 0.48]), 0, 1)
        a.add_collection(PolyCollection(q[vis][:, :, [u, 1]], facecolors=np.clip(col[vis] * sh[:, None] * 1.2, 0, 1), edgecolors='none', linewidths=0))
        a.autoscale(); a.set_aspect('equal'); a.grid(True, lw=0.4, alpha=0.8, color='k'); a.set_axisbelow(False); a.locator_params(nbins=16)
        for nme, b in (joints or {}).items():
            a.plot(b[u], b[1], 'o', ms=4, mfc='yellow', mec='k'); a.annotate(nme, (b[u], b[1]), fontsize=7, color='b')
        a.set_xlabel('zx'[u == 0] + ' (side)' * (u == 2))
    fig.suptitle(f'{title}  tris {len(F)}  size {ext.round(3)}'); fig.tight_layout(); fig.savefig(path, dpi=75); plt.close(fig)
