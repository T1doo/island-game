"""Putting several small houses into one building of the toolkit, so that a whole village shares one light map, one probe grid
and one set of draw calls.

Every house is an `arch.Villa` of its own, built round its own origin with its front to +z. `place` turns it by quarter turns and
moves everything it holds (walls, trim, doors, collision, furniture, seats, lamps, far model) into the village.
"""
import math

from core import Geo


def turned(q):
    """Quarter turns about y as a function on (x, z): 0 the front stays at +z, 1 it looks to +x, 2 to -z, 3 to -x."""
    return (lambda x, z: (x, z), lambda x, z: (z, -x), lambda x, z: (-x, -z), lambda x, z: (-z, x))[q % 4]


def place(v, h, x, y, z, q=0):
    """Puts the house `h` into `v` with its origin at (x, y, z). Returns the function that carries a point of the house along."""
    rot = turned(q)

    def at(p):
        a, b = rot(p[0], p[2])
        return (a + x, p[1] + y, b + z)

    def rect(x0, z0, x1, z1):
        a, b = rot(x0, z0), rot(x1, z1)
        return min(a[0], b[0]) + x, min(a[1], b[1]) + z, max(a[0], b[0]) + x, max(a[1], b[1]) + z

    def box(b):
        x0, z0, x1, z1 = rect(b[0], b[2], b[3], b[5])
        return [round(c, 3) for c in (x0, b[1] + y, z0, x1, b[4] + y, z1)]

    def faces(src, dst):
        for f in src.faces:
            dst.faces.append([[at(p) for p in f[0]], *f[1:]])
    for part in ('shell', 'trim', 'glass', 'lod'):
        faces(getattr(h, part), getattr(v, part))
    first, r = len(v.col.boxes), q * math.pi / 2
    v.col.boxes += [box(b) + b[6:] for b in h.col.boxes]
    for d in h.doors:
        g, meta = d
        n = Geo(f'door_{len(v.doors)}')
        faces(g, n)
        n.origin = at(g.origin)
        m = dict(meta, box=meta['box'] + first, y=round(meta['y'] + y, 3))
        m['at'] = [round(c, 3) for c in (lambda p: (p[0], p[2]))(at((meta['at'][0], 0, meta['at'][1])))]
        if 'slide' in meta:
            m['slide'] = list(rot(*meta['slide']))
        if 'hinge' in meta:
            m['hinge'] = [round(c, 3) for c in (lambda p: (p[0], p[2]))(at((meta['hinge'][0], 0, meta['hinge'][1])))]
        v.doors.append((n, m))
    for x0, z0, x1, z1, ya, yb, axis, *more in h.col.ramps:
        a, b = (x0, x1) if axis == 0 else (z0, z1)
        along = rot(1, 0) if axis == 0 else rot(0, 1)
        flip = along[0] + along[1] < 0                         # the end where the heights begin is now the far one
        v.col.ramps.append([round(c, 3) for c in rect(x0, z0, x1, z1)] + [round(c + y, 3) for c in ((yb, ya) if flip else (ya, yb))] + [0 if abs(along[0]) > 0.5 else 1] + more)
        assert a <= b
    for cx, cz, rad, y0, y1 in h.col.cyls:
        p = at((cx, 0, cz))
        v.col.cyls.append([round(c, 3) for c in (p[0], p[2], rad, y0 + y, y1 + y)])
    for it in h.col.items:
        v.col.items.append(dict(it, p=[round(c, 3) for c in at(it['p'])], r=round(it['r'] + r, 4)))
    for s in h.col.seats:
        v.col.seats.append(dict(s, p=[round(c, 3) for c in at(s['p'])], r=round(s['r'] + r, 4)))
    for lamp in h.col.lamps:
        v.col.lamps.append(dict(lamp, p=[round(c, 3) for c in at(lamp['p'])]))
    for corners, mat in h.roofs:
        v.roofs.append(([at(p) for p in corners], mat))
    for p0, p1, w, mat in h.ridges:
        v.ridges.append((at(p0), at(p1), w, mat))
    for b in h.col.extra.get('indoor', []):
        lo, hi = (b[4], b[5]) if len(b) > 4 else (-0.5, 40.0)
        v.col.extra.setdefault('indoor', []).append([round(c, 3) for c in (*rect(*b[:4]), lo + y, hi + y)])
    return at


def swap(geos, a, b, start=0):
    """Another material for faces already made."""
    for g in geos:
        for f in g.faces[start:]:
            if f[1] == a:
                f[1] = b
