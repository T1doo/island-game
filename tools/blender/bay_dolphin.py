"""A bottlenose dolphin, 2.7 m, nose to +z, its middle at the origin; the game bends it along z (src/world/Dolphins.ts)."""
import math

import numpy as np
from kit import MB, UP, hexc, mix, norm, v3
from skit import sphere

BACK, FLANK, BELLY = hexc('#46586a'), hexc('#8296a3'), hexc('#e4e6e2')
# z, middle height, half width, half height
RINGS = [(-1.22, 0.0, 0.03, 0.045), (-1.1, 0.0, 0.035, 0.075), (-0.95, 0.0, 0.05, 0.1), (-0.75, 0.0, 0.085, 0.14), (-0.5, 0.0, 0.14, 0.19), (-0.2, 0.0, 0.2, 0.235), (0.1, 0.0, 0.232, 0.255), (0.4, 0.0, 0.228, 0.25),
         (0.65, 0.0, 0.2, 0.222), (0.82, 0.005, 0.172, 0.192), (0.95, 0.012, 0.145, 0.165), (1.04, 0.01, 0.115, 0.138), (1.09, -0.01, 0.085, 0.1), (1.115, -0.032, 0.062, 0.062), (1.18, -0.045, 0.05, 0.042), (1.27, -0.05, 0.042, 0.034), (1.335, -0.052, 0.028, 0.024), (1.355, -0.053, 0.004, 0.004)]


def colour(a, z):
    """a: 1 on the back, -1 under the belly."""
    edge = 0.12 + 0.14 * math.sin(z * 2.3 + 0.6)
    c = mix(FLANK, BACK, min(1, max(0, (a - edge) * 3.2)))
    return mix(c, BELLY, min(1, max(0, (-a - 0.18 + 0.15 * z) * 3.5)))


def fin(mb, root, tip, chord0, chord1, sweep, thick, up, n=6):
    """A swept fin from `root` to `tip`, its chord along z, rounded in front, thin behind."""
    span = tip - root
    side = norm(up)
    prof = [(0.5, 0), (0.3, 1), (0.0, 0.9), (-0.3, 0.45), (-0.5, 0), (-0.3, -0.45), (0.0, -0.9), (0.3, -1)]
    rows = []
    for i in range(n + 1):
        t = i / n
        c = (chord0 + (chord1 - chord0) * t ** 1.4) * (1 - max(0, t - 0.86) * 3.2)
        p = root + span * t + v3(0, 0, -sweep * t ** 1.5)
        th = thick * (1 - 0.8 * t)
        row = []
        for u, v in prof:
            nrm = norm(side * v + v3(0, 0, u * 0.6))
            row.append(mb.add(p + v3(0, 0, u * c) + side * v * th, nrm, mix(BACK, FLANK, 0.25 * t), (-1, 0)))
        rows.append(row)
    flip = float(np.dot(np.cross(span, v3(0, 0, 1)), side)) < 0
    for a, b in zip(rows, rows[1:]):
        for k in range(8):
            j = (k + 1) % 8
            q = (a[k], a[j], b[j], b[k])
            mb.quad(*(q[::-1] if flip else q))


def dolphin(emit):
    mb = MB()
    sides, rows = 18, []
    for z, y, w, h in RINGS:
        row = []
        for k in range(sides):
            t = math.tau * k / sides
            c, s = math.cos(t), math.sin(t)
            row.append(mb.add(v3(c * w, y + s * h, z), norm(v3(c / w, s / h, 0)), colour(s, z), (-1, 0)))
        rows.append(row)
    for (za, _, wa, ha), (zb, _, wb, hb), a, b in zip(RINGS, RINGS[1:], rows, rows[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            mb.quad(a[k], a[j], b[j], b[k])
    # normals lean with the taper
    for i, (z, y, w, h) in enumerate(RINGS):
        p, q = RINGS[max(0, i - 1)], RINGS[min(len(RINGS) - 1, i + 1)]
        slope = -((q[2] + q[3]) - (p[2] + p[3])) / 2 / (q[0] - p[0])
        for v in rows[i]:
            mb.n[v] = tuple(float(x) for x in norm(np.array(mb.n[v]) + v3(0, 0, slope)))
    fin(mb, v3(0, 0.2, 0.02), v3(0, 0.5, -0.05), 0.36, 0.1, 0.2, 0.022, v3(1, 0, 0))
    for sx in (-1, 1):
        fin(mb, v3(sx * 0.15, -0.12, 0.52), v3(sx * 0.46, -0.3, 0.42), 0.19, 0.07, 0.16, 0.018, v3(sx * 0.4, 1, 0))
        fin(mb, v3(0, 0, -1.2), v3(sx * 0.36, 0.0, -1.22), 0.24, 0.07, 0.17, 0.018, UP)
        sphere(mb, v3(sx * 0.133, 0.028, 0.985), 0.013, (0.03, 0.03, 0.04), 8)
        for k in range(5):                                      # the line of the mouth
            sphere(mb, v3(sx * (0.043 + 0.014 * (4 - k) / 4 + (0.02 if k == 0 else 0)), -0.05 - 0.004 * k + (0.012 if k == 0 else 0), 1.12 + 0.045 * k), 0.007, (0.16, 0.2, 0.24), 4, squash=(0.6, 0.5, 3))
    emit('dolphin', 'solid', 0, mb)
