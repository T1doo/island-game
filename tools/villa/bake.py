"""Baked light for a villa: two lightmaps for the shell and a probe volume for everything else.

  <id>_sky.webp    how much sky light reaches each texel (with bounces), stored as sqrt
  <id>_lamp.webp   light of the lamps, stored as sqrt(value / LAMP_RANGE)
  <id>_probe.bin   3D grid, two RGBA volumes (light arriving from above / from below): rgb lamps, a sky; same encodings

Values are Cycles "diffuse lighting": the radiance a white matt surface would send back (irradiance / pi).
"""
import math
import os
import time

import bpy  # isort: skip
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

import core
from core import B

LAMP_RANGE = 6.0
POINT_K = 1.0 / (4 * math.pi ** 2)        # lighting value of a point lamp: power * cos / d^2 * POINT_K
ALBEDO = 0.6


def see_through(names=('glass', 'glass_frost', 'sheer')):
    """Glass lets the light through in the bake (no caustics needed)."""
    for name in names:
        m = bpy.data.materials.get(name)
        if not m:
            continue
        nt = m.node_tree
        for n in list(nt.nodes):
            if n.type != 'OUTPUT_MATERIAL':
                nt.nodes.remove(n)
        out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
        tr = nt.nodes.new('ShaderNodeBsdfTransparent')
        tr.inputs[0].default_value = (0.92, 0.96, 0.96, 1) if name != 'sheer' else (0.6, 0.6, 0.58, 1)
        nt.links.new(tr.outputs[0], out.inputs[0])


def _world(strength):
    w = bpy.data.worlds.get('bake') or bpy.data.worlds.new('bake')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (1, 1, 1, 1)
    bg.inputs[1].default_value = strength
    bpy.context.scene.world = w


def _bake(shell, img, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.max_bounces = 5
    sc.cycles.diffuse_bounces = 4
    sc.cycles.transparent_max_bounces = 12
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.sample_clamp_indirect = 4.0
    sc.cycles.use_denoising = True
    for m in shell.data.materials:
        nt = m.node_tree
        node = nt.nodes.get('BakeTarget') or nt.nodes.new('ShaderNodeTexImage')
        node.name = 'BakeTarget'
        uvn = nt.nodes.get('BakeUV') or nt.nodes.new('ShaderNodeUVMap')
        uvn.name = 'BakeUV'
        uvn.uv_map = 'LM'
        nt.links.new(uvn.outputs[0], node.inputs[0])
        node.image = img
        for n in nt.nodes:
            n.select = False
        node.select = True
        nt.nodes.active = node
    shell.data.uv_layers.active = shell.data.uv_layers['LM']
    bpy.ops.object.select_all(action='DESELECT')
    shell.select_set(True)
    bpy.context.view_layer.objects.active = shell
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=3, margin_type='EXTEND', use_clear=True)
    px = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(img.size[1], img.size[0], 4)[..., :3].copy()


def lightmaps(shell, lamps, size, samples, out_dir, vid):
    """Bakes both maps. Returns them as float arrays (row 0 = v 0) for the probe pass."""
    t0 = time.time()
    img = bpy.data.images.new('villa_bake', size, size, float_buffer=True, alpha=False)
    lights = []
    for l in lamps:
        d = bpy.data.lights.new('lamp', 'POINT')
        d.energy = l['power']
        d.color = l['color']
        d.shadow_soft_size = l.get('radius', 0.1)
        o = bpy.data.objects.new('lamp', d)
        o.location = B(l['p'])
        bpy.context.scene.collection.objects.link(o)
        o.hide_render = True
        lights.append(o)
    _world(1.0)
    sky = _bake(shell, img, samples)
    print(f'  sky map {time.time() - t0:.0f}s, mean {sky.mean():.3f}')
    t1 = time.time()
    _world(0.0)
    for o in lights:
        o.hide_render = False
    lamp = _bake(shell, img, samples)
    for o in lights:
        o.hide_render = True
    print(f'  lamp map {time.time() - t1:.0f}s, mean {lamp.mean():.3f}, p99 {np.percentile(lamp, 99):.2f}')
    save(np.sqrt(np.clip(sky, 0, 1)), os.path.join(out_dir, f'{vid}_sky.webp'))
    save(np.sqrt(np.clip(lamp / LAMP_RANGE, 0, 1)), os.path.join(out_dir, f'{vid}_lamp.webp'))
    return sky, lamp


def save(a, path):
    # Blender's row 0 is v = 0; written first, it is what the game reads at v = 0 with flipY off
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(path, quality=92, method=6)


# ---------------------------------------------------------------- probes
def _dirs(n, seed):
    rs = np.random.RandomState(seed)
    u, v = (np.arange(n) + rs.rand(n)) / n, rs.rand(n)
    r, phi = np.sqrt(u), 2 * np.pi * v
    return np.stack([r * np.cos(phi), np.sqrt(1 - u), r * np.sin(phi)], axis=1)        # around +y


def probes(villa, sky, lamp, lamps, out_dir, vid, bounds, cell=(1.0, 0.9, 1.0), rays=28):
    """Light probes on a regular grid over `bounds` = (x0, y0, z0, x1, y1, z1), game space."""
    t0 = time.time()
    size = sky.shape[0]
    verts, polys, info = [], [], []
    for f in villa.shell.faces:
        base = len(verts)
        verts.extend(Vector(v) for v in f[0])
        polys.append(tuple(range(base, base + len(f[0]))))
        v0, v1, v2 = (np.array(f[0][i]) for i in range(3))
        e1, e2 = v1 - v0, v2 - v0
        m = np.array([[e1 @ e1, e1 @ e2], [e1 @ e2, e2 @ e2]])
        info.append((v0, e1, e2, np.linalg.inv(m), np.array(f[4][0]), np.array(f[4][1]) - np.array(f[4][0]), np.array(f[4][2]) - np.array(f[4][0])))
    n_shell = len(polys)
    for g in [villa.trim] + [d[0] for d in villa.doors if not d[1].get('type') == 'slide']:
        ox, oy, oz = g.origin
        for f in g.faces:
            base = len(verts)
            verts.extend(Vector(v) for v in f[0])
            polys.append(tuple(range(base, base + len(f[0]))))
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)

    def sample(i, p):
        v0, e1, e2, inv, uv0, du1, du2 = info[i]
        d = np.array(p) - v0
        a, b = inv @ np.array([d @ e1, d @ e2])
        uv = uv0 + du1 * a + du2 * b
        x, y = min(size - 1, max(0, int(uv[0] * size))), min(size - 1, max(0, int(uv[1] * size)))
        return sky[y, x], lamp[y, x]

    x0, y0, z0, x1, y1, z1 = bounds
    nx, ny, nz = (int(round((x1 - x0) / cell[0])) + 1, int(round((y1 - y0) / cell[1])) + 1, int(round((z1 - z0) / cell[2])) + 1)
    up, down = np.zeros((nz, ny, nx, 4), np.float32), np.zeros((nz, ny, nx, 4), np.float32)
    valid = np.ones((nz, ny, nx), bool)
    dirs = _dirs(rays, 3)
    lamp_p = [(Vector(l['p']), l['power'], np.array(l['color'])) for l in lamps]
    for iz in range(nz):
        for iy in range(ny):
            for ix in range(nx):
                p = Vector((x0 + ix * cell[0], y0 + iy * cell[1] + 0.05, z0 + iz * cell[2]))
                back = 0
                for sgn, out in ((1, up), (-1, down)):
                    s_acc, l_acc, cnt = 0.0, np.zeros(3), 0
                    for d in dirs:
                        dv = Vector((d[0], d[1] * sgn, d[2]))
                        hit, nrm, idx, dist = tree.ray_cast(p, dv, 60.0)
                        if hit is None:
                            s_acc += 1.0 if dv.y > -0.05 else 0.3
                            cnt += 1
                            continue
                        if nrm.dot(dv) > 0:
                            back += 1
                        if idx < n_shell:
                            s, l = sample(idx, hit)
                            s_acc += float(s.mean()) * ALBEDO
                            l_acc += l * ALBEDO
                            cnt += 1
                    direct = np.zeros(3)
                    for lp, power, color in lamp_p:
                        to = lp - p
                        d2 = to.length_squared
                        if d2 > 81.0:
                            continue
                        dist = math.sqrt(d2)
                        if dist > 0.15 and tree.ray_cast(p, to / dist, dist - 0.05)[0] is not None:
                            continue
                        wrap = 0.5 + 0.5 * (to.y / max(dist, 1e-3)) * sgn
                        direct += color * (power * POINT_K * wrap / max(d2, 0.35))
                    out[iz, iy, ix, :3] = l_acc / max(cnt, 1) + direct
                    out[iz, iy, ix, 3] = s_acc / max(cnt, 1)
                if back > rays * 2 * 0.4:
                    valid[iz, iy, ix] = False
    # probes buried in walls and slabs take the light of their free neighbours
    for _ in range(4):
        bad = np.argwhere(~valid)
        if not len(bad):
            break
        fixed = []
        for (iz, iy, ix) in bad:
            acc_u, acc_d, n = np.zeros(4), np.zeros(4), 0
            for dz, dy, dx in ((0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)):
                a, b, c = iz + dz, iy + dy, ix + dx
                if 0 <= a < nz and 0 <= b < ny and 0 <= c < nx and valid[a, b, c]:
                    acc_u += up[a, b, c]
                    acc_d += down[a, b, c]
                    n += 1
            if n:
                up[iz, iy, ix], down[iz, iy, ix] = acc_u / n, acc_d / n
                fixed.append((iz, iy, ix))
        for f in fixed:
            valid[f] = True

    def enc(a):
        o = np.empty(a.shape, np.uint8)
        o[..., :3] = (np.sqrt(np.clip(a[..., :3] / LAMP_RANGE, 0, 1)) * 255 + 0.5).astype(np.uint8)
        o[..., 3] = (np.sqrt(np.clip(a[..., 3], 0, 1)) * 255 + 0.5).astype(np.uint8)
        return o
    with open(os.path.join(out_dir, f'{vid}_probe.bin'), 'wb') as f:
        f.write(enc(up).tobytes())
        f.write(enc(down).tobytes())
    print(f'  probes {nx}x{ny}x{nz} in {time.time() - t0:.0f}s, sky mean {up[..., 3].mean():.2f}')
    return dict(min=[x0, y0 + 0.05, z0], size=[nx, ny, nz], cell=list(cell))
