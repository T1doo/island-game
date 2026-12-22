"""The spring: a small outcrop of mossy stones with a dark cleft between them where the mountain's water wells up.
Part of forest.glb. Origin at the foot of the cleft at the height of the basin; the water leaves towards +Z and falls 0.62 m from the
lip (0, 0.62, 0.3). Places are repeated in src/world/Streams.ts."""
import math

from forest_pool import block
from kit import MB, v3
from scenery_beach import out


def build_spring(emit):
    mb = MB()
    # two big shoulders lean towards each other, a capstone bridges the cleft between them
    block(mb, (-1.5, 0.75, -0.55), (1.15, 1.5, 1.15), 0.35, 21, 0.6, (34, 20), 0.2)
    block(mb, (1.45, 0.6, -0.5), (1.1, 1.35, 1.2), -0.4, 22, 0.6, (34, 20), 0.2)
    block(mb, (0.05, 1.86, -0.85), (1.55, 0.52, 1.0), 0.08, 23, 0.8, (34, 18), 0.18)
    # the ledge the water runs out over, worn round and smooth
    block(mb, (0.02, 0.18, -0.5), (0.62, 0.4, 0.86), 0.05, 24, 1.0, (28, 16), 0.07)
    # behind it the rock goes on into the slope
    block(mb, (0.2, 1.0, -2.3), (2.1, 1.5, 1.2), 0.15, 25, 0.5, (30, 18), 0.2)
    # smaller stones that have come down, along both sides of the basin
    for k, (x, y, z, r, a) in enumerate([(-2.15, 0.12, 0.85, 0.62, 0.4), (2.05, 0.08, 0.95, 0.66, 1.1), (-1.75, -0.05, 1.95, 0.42, 0.9), (1.9, -0.05, 2.15, 0.46, 0.2),
                                         (-0.85, 0.05, 0.62, 0.3, 0.6), (0.92, 0.02, 0.7, 0.34, 1.4), (-2.6, 0.5, -0.1, 0.55, 0.2), (2.55, 0.42, 0.05, 0.6, 0.8)]):
        block(mb, (x, y, z), (r, r * 0.72, r * 0.88), a, 30 + k, 0.7, (20, 12), 0.2)
    # darker than the bleached stones in the sun, darkest where the water splashes them
    for i, (p, c) in enumerate(zip(mb.v, mb.c)):
        damp = max(0.0, min(1.0, 1.15 - p[1] * 0.9)) * max(0.0, min(1.0, 1.7 - abs(p[0]) * 0.75))
        k = 0.86 - 0.36 * damp
        mb.c[i] = (c[0] * k * 0.98, c[1] * k, c[2] * k)
    # the cleft itself: a pocket of darkness, so that nothing behind the water shows
    dark = MB()
    n = 10
    ring = [v3(0.52 * math.cos(math.tau * k / n), 0.98 + 0.5 * math.sin(math.tau * k / n), -0.62) for k in range(n)]
    c = dark.add(v3(0, 0.98, -0.62), v3(0, 0, 1), (0.012, 0.012, 0.01, 1), (0, 0), (0, 0))
    ids = [dark.add(p, v3(0, 0, 1), (0.02, 0.018, 0.014, 1), (0, 0), (0, 0)) for p in ring]
    for k in range(n):
        dark.f.append((c, ids[k], ids[(k + 1) % n]))
    emit('springRocks', 'rock', 0, mb, custom_normals=False, sharp_angle=50)
    out(emit, 'springRocks', solid=dark)
