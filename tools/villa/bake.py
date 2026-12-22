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


def see_through(names=('glass', 'glass_frost', 'sheer', 'sheer_net')):
    """Glass lets the light through in the bake (no caustics needed), and so do shades that go all round their lamp."""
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
        if name.startswith('glow'):
            tr.inputs[0].default_value = (1, 1, 1, 1)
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
    sc.cycles.use_adaptive_sampling = False      # it gives up early exactly where the light is scarce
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


def denoise(a, rects, edge=0.22):
    """Takes the path-tracing grain out of a baked map without blurring across faces or shadow edges.
    `a`: float (h, w, 3), row 0 = v 0; `rects`: (x, y, w, h) of every face in texels (core.pack_lightmap).
    A joint bilateral filter that never leaves a face's rectangle, wider where there is little light (rooms
    lit through one small window are the noisiest); then every texel outside the faces takes the value of
    the nearest texel inside one, so bilinear lookups at the edges stay clean."""
    from scipy import ndimage
    h, w = a.shape[:2]
    ids = np.full((h, w), -1, np.int32)
    for i, (x, y, bw, bh) in enumerate(rects):
        ids[y:y + bh, x:x + bw] = i
    inside = ids >= 0
    a = a.astype(np.float32)

    def shifted(dy, dx):
        return (slice(max(0, dy), h + min(0, dy)), slice(max(0, dx), w + min(0, dx))), (slice(max(0, -dy), h + min(0, -dy)), slice(max(0, -dx), w + min(0, -dx)))

    def spread(src, valid, guide, r, sg):
        acc = np.zeros_like(src)
        wsum = np.zeros((h, w), np.float32)
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                s, d = shifted(dy, dx)
                wt = ((ids[s] == ids[d]) & valid[s]).astype(np.float32) * math.exp(-(dx * dx + dy * dy) / (2 * sg * sg))
                if guide is not None:
                    df = (guide[s] - guide[d]) / edge
                    wt *= np.exp(-0.5 * df * df)
                acc[d] += src[s] * wt[..., None]
                wsum[d] += wt
        return acc / np.maximum(wsum, 1e-6)[..., None], wsum

    def grow(mask, n):
        for _ in range(n):
            out = mask.copy()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    s, d = shifted(dy, dx)
                    out[d] |= mask[s] & (ids[s] == ids[d])
            mask = out
        return mask

    # texels the bake never reached (a wall running on above a ceiling, a slab edge buried in another slab): whole
    # patches of zeros, as opposed to single unlucky samples. They and the half-dark texels at their rim stay out of
    # the averages and are filled in from the lit side afterwards.
    patch, _ = spread(a, inside, None, 2, 1e6)
    valid = inside & ~grow(inside & (patch.max(axis=2) < 1e-4), 3)
    soft, _ = spread(a, valid, None, 3, 1.8)
    lum = soft.mean(axis=2)
    guide = np.log(lum + 0.02).astype(np.float32)       # compares brightness as a ratio: keeps shadow edges
    fine, _ = spread(a, valid, guide, 4, 2.2)
    wide, _ = spread(a, valid, guide, 9, 4.5)
    dim = 1 - np.clip((lum - 0.012) / (0.07 - 0.012), 0, 1)
    out = fine + (wide - fine) * (dim * dim * (3 - 2 * dim))[..., None]
    ok = valid.copy()
    out[~ok] = 0
    steps = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]
    for _ in range(12):                          # grow the lit side into the unreached texels of the same face
        acc = np.zeros_like(out)
        cnt = np.zeros((h, w), np.float32)
        for dy, dx in steps:
            s, d = shifted(dy, dx)
            wt = ((ids[s] == ids[d]) & ok[s]).astype(np.float32)
            acc[d] += out[s] * wt[..., None]
            cnt[d] += wt
        more = inside & ~ok & (cnt > 0)
        if not more.any():
            break
        out[more] = acc[more] / cnt[more][..., None]
        ok |= more
    idx = ndimage.distance_transform_edt(~inside, return_distances=False, return_indices=True)
    return out[idx[0], idx[1]]


def lightmaps(shell, lamps, size, samples, out_dir, vid, rects=None):
    """Bakes both maps. Returns them as float arrays (row 0 = v 0) for the probe pass.

    Each finished map is kept in VILLA_TMP, so with BAKE_RESUME=1 a bake that was cut short goes on where it stopped.
    Only resume when neither the building nor its furniture has changed since."""
    t0 = time.time()

    def kept(kind, make):
        path = os.path.join(os.environ.get('VILLA_TMP', '/tmp/villa'), f'{vid}_{kind}_{size}_{samples}.npy')
        if os.environ.get('BAKE_RESUME') and os.path.exists(path):
            print(f'  {kind} map taken from {path}')
            return np.load(path)
        a = make()
        np.save(path + '.part.npy', a)
        os.replace(path + '.part.npy', path)
        return a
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
    sky = kept('sky', lambda: _bake(shell, img, samples * 2))        # daylight through small windows is the noisy one, and the cheap one
    print(f'  sky map {time.time() - t0:.0f}s, mean {sky.mean():.3f}')
    t1 = time.time()
    _world(0.0)
    for o in lights:
        o.hide_render = False
    lamp = kept('lamp', lambda: _bake(shell, img, samples))
    for o in lights:
        o.hide_render = True
    print(f'  lamp map {time.time() - t1:.0f}s, mean {lamp.mean():.3f}, p99 {np.percentile(lamp, 99):.2f}')
    if rects:
        t2 = time.time()
        sky, lamp = denoise(sky, rects), denoise(lamp, rects)
        print(f'  denoised in {time.time() - t2:.0f}s')
    save(np.sqrt(np.clip(sky, 0, 1)), os.path.join(out_dir, f'{vid}_sky.webp'))
    save(np.sqrt(np.clip(lamp / LAMP_RANGE, 0, 1)), os.path.join(out_dir, f'{vid}_lamp.webp'))
    return sky, lamp


def save(a, path):
    # Blender's row 0 is v = 0, and the glTF exporter turns v into 1 - v: the file's first row has to be Blender's last
    Image.fromarray((a[::-1] * 255 + 0.5).astype(np.uint8)).save(path, quality=92, method=6)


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
    reach2 = getattr(villa, 'lamp_reach', 9.0) ** 2        # halls with high lamps ask for more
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
                        if d2 > reach2:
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
