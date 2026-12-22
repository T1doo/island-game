"""Crowns of twig cards, for the trees of build_all.py and the islands of bay_isles.py."""
import math

from kit import UP, fnoise, mix, norm, np, rot_axis, shade, v3
from skit import sphere


def canopy(leaf, core, rng, center, radii, card, count, col_lo, col_hi, cell_choices, tree_h, phase, core_scale=0.74, top_bias=0.25, lod=0):
    """A crown lobe built from twig cards (cells of the leaves2 atlas, see tools/textures/make_leaf_atlas.py).

    Each card is anchored at its bottom centre just inside the lobe and leans outwards like a shingle,
    so the crown reads as overlapping sprays of leaves from every side instead of a ball of flat quads."""
    cx, cy, cz = center
    rx, ry, rz = radii
    if core is not None:
        sphere(core, center, 1.0, shade(col_lo, 0.32), 8 if lod == 0 else 6, wind=(0.3, phase), squash=(rx * core_scale, ry * core_scale, rz * core_scale), col_top=shade(col_lo, 0.5))
    for k in range(count):
        y = 1 - 2 * (k + 0.5) / count
        if y < -0.75 and rng.random() < 0.6:
            continue
        r = math.sqrt(max(0, 1 - y * y))
        ph = k * 2.39996 + rng.uniform(-0.3, 0.3)
        d = norm(v3(r * math.cos(ph), y, r * math.sin(ph)))
        bump = 0.8 + 0.22 * fnoise(d * 1.7 + v3(cx, cy, cz) * 0.3, 1.0, 2)
        p = v3(cx + d[0] * rx * bump, cy + d[1] * ry * bump, cz + d[2] * rz * bump)
        # stem direction: along the lobe surface (up on top, drooping at the lower fringe), leaning outwards
        tang = UP - d * float(np.dot(UP, d))
        tang = norm(tang) if np.linalg.norm(tang) > 0.05 else v3(1, 0, 0)
        if d[1] < -0.1 and rng.random() < 0.7:
            tang = -tang
        tang = rot_axis(d, rng.uniform(-1.2, 1.2)) @ tang
        stem = norm(tang * 0.85 + d * rng.uniform(0.35, 0.7) + UP * 0.1)
        face = d - stem * float(np.dot(d, stem))
        face = norm(face)
        side = np.cross(stem, face)
        s = card * rng.uniform(0.85, 1.3)
        hrel = max(0.0, min(1.0, (p[1] - (cy - ry)) / (2 * ry)))
        lum = 0.82 + 0.5 * hrel + rng.uniform(-0.08, 0.08)
        tintc = mix(col_lo, col_hi, max(0.0, min(1.0, hrel + rng.uniform(-0.25, 0.25))))
        col = shade(tintc, lum)
        n = norm(d * 0.75 + face * 0.25 + UP * top_bias)
        cell = rng.choice(cell_choices)
        u0, v0 = (cell % 2) * 0.5 + 0.008, 1.0 - (cell // 2 + 1) * 0.5 + 0.008
        flip = rng.random() < 0.5
        root = p - stem * s * 0.08
        rows = 3 if lod == 0 else 2
        prev = None
        for i in range(rows):
            t = i / (rows - 1)
            bow = face * s * 0.14 * math.sin(t * math.pi) - d * s * 0.1 * t * t      # cup the card a little
            c = root + stem * s * t + bow
            w = (0.4 + 0.45 * hrel + 0.25 * t, phase + rng.uniform(-0.15, 0.15))
            ua, ub = (0.484, 0.0) if flip else (0.0, 0.484)
            cur = (leaf.add(c - side * s * 0.5, n, shade(col, 0.82 + 0.25 * t), (u0 + ua, v0 + 0.484 * t), w),
                   leaf.add(c + side * s * 0.5, n, shade(col, 0.82 + 0.25 * t), (u0 + ub, v0 + 0.484 * t), w))
            if prev:
                leaf.quad(prev[0], prev[1], cur[1], cur[0])
            prev = cur
