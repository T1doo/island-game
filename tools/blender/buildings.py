"""Island buildings: thatched hut, lookout pavilion, beach bar, pier shed.

Geometry only; the surfaces are textured at runtime with tiling photographed materials
(kinds `tri-thatch`, `tri-bamboo`, `tri-planks`, projected from three sides in object space),
so vertex colours here are just tints: white keeps the texture as is, grey darkens it.
All buildings are axis aligned, front towards +Z, origin on the ground at the centre.
"""
import math

from kit import MB, box, cylinder, rot_x, rot_z, shade, v3

WHITE = (1.0, 1.0, 1.0)
WARM = (1.0, 0.94, 0.84)
DARK = (0.55, 0.52, 0.5)


def gable(thatch, cx, ridge_y, cz, length, half_span, pitch, layers=3, tint=WHITE):
    """Thatched gable roof, ridge along X, built from overlapping slabs so the eaves look thick and shaggy."""
    W = half_span / math.cos(pitch)
    for sgn in (1, -1):
        for k in range(layers):
            t = k / layers
            w = W * (1 - t * 0.3)
            lift = 0.07 * k
            cy = ridge_y - math.sin(pitch) * w / 2 + lift
            z = cz + sgn * math.cos(pitch) * w / 2
            box(thatch, v3(cx, cy, z), (length / 2 - 0.06 * k, 0.07, w / 2), shade(tint, 0.82 + 0.09 * k), M=rot_x(sgn * pitch))
    cylinder(thatch, v3(cx - length / 2 - 0.05, ridge_y + 0.2, cz), v3(cx + length / 2 + 0.05, ridge_y + 0.2, cz), 0.16, 0.16, 7, shade(tint, 0.9))


def hut(name, emit, w=4.2, d=3.4, floor=0.55, wall_h=1.95, stilts=True, wall='bamboo', closed=False):
    planks, bamboo, thatch = MB(), MB(), MB()
    wallmb = bamboo if wall == 'bamboo' else planks
    hx, hz = w / 2, d / 2
    # posts and stilts
    for x in (-hx + 0.1, 0.0, hx - 0.1):
        for z in (-hz + 0.1, hz - 0.1):
            corner = x != 0.0
            top = floor + wall_h + 0.1 if corner else floor
            if corner or stilts:
                cylinder(planks, v3(x, -0.7, z), v3(x, top, z), 0.1, 0.085, 7, DARK)
    # floor: joists + deck
    box(planks, v3(0, floor - 0.1, 0), (hx + 0.05, 0.05, hz + 0.05), DARK)
    box(planks, v3(0, floor, 0), (hx + 0.12, 0.05, hz + 0.12), WARM, top_col=WHITE)
    if not stilts:
        box(planks, v3(0, floor / 2 - 0.1, 0), (hx, floor / 2, hz), DARK)
    # walls: back, sides (front half open as a porch unless closed), low front rail
    y = floor + wall_h / 2
    box(wallmb, v3(0, y, -hz + 0.1), (hx - 0.1, wall_h / 2, 0.05), WHITE)
    side_len = d - 0.2 if closed else d * 0.62
    for sx in (-1, 1):
        box(wallmb, v3(sx * (hx - 0.1), y, -hz + 0.1 + side_len / 2), (0.05, wall_h / 2, side_len / 2), shade(WHITE, 0.95))
        # window opening hinted by a darker inset panel with a frame
        box(planks, v3(sx * (hx - 0.1), y + 0.2, -hz + 0.1 + side_len * 0.5), (0.07, 0.36, 0.42), (0.16, 0.14, 0.12))
        for dz in (-0.45, 0.45):
            box(planks, v3(sx * (hx - 0.1), y + 0.2, -hz + 0.1 + side_len * 0.5 + dz), (0.085, 0.4, 0.04), WARM)
        for dy in (-0.38, 0.38):
            box(planks, v3(sx * (hx - 0.1), y + 0.2 + dy, -hz + 0.1 + side_len * 0.5), (0.085, 0.04, 0.48), WARM)
    if closed:
        # front wall with a door opening
        for sx in (-1, 1):
            box(wallmb, v3(sx * (hx / 2 + 0.25), y, hz - 0.1), (hx / 2 - 0.35, wall_h / 2, 0.05), WHITE)
        box(wallmb, v3(0, floor + wall_h - 0.15, hz - 0.1), (0.52, 0.15, 0.05), WHITE)
        box(planks, v3(0, floor + (wall_h - 0.3) / 2, hz - 0.14), (0.5, (wall_h - 0.3) / 2, 0.02), (0.12, 0.1, 0.09))
    else:
        for sx in (-1, 1):   # porch rail
            box(planks, v3(sx * (hx - 0.1), floor + 0.85, hz * 0.45), (0.04, 0.04, hz * 0.55), WARM)
            for k in range(4):
                z = -hz + 0.1 + side_len + 0.2 + k * (d - side_len - 0.4) / 3
                cylinder(planks, v3(sx * (hx - 0.1), floor, z), v3(sx * (hx - 0.1), floor + 0.85, z), 0.03, 0.03, 5, WARM)
    # top beams
    for z in (-hz + 0.1, hz - 0.1):
        box(planks, v3(0, floor + wall_h + 0.08, z), (hx + 0.25, 0.07, 0.07), DARK)
    for x in (-hx + 0.1, hx - 0.1):
        box(planks, v3(x, floor + wall_h + 0.08, 0), (0.07, 0.07, hz + 0.25), DARK)
    # gable ends (woven bamboo triangles) and the roof
    pitch = math.radians(38)
    span = hz + 0.75
    ridge = floor + wall_h + 0.15 + math.tan(pitch) * span
    for x in (-hx + 0.1, hx - 0.1):
        a = bamboo.add(v3(x, floor + wall_h + 0.1, -hz), v3(1 if x > 0 else -1, 0, 0), WHITE)
        b = bamboo.add(v3(x, floor + wall_h + 0.1, hz), v3(1 if x > 0 else -1, 0, 0), WHITE)
        c = bamboo.add(v3(x, floor + wall_h + 0.1 + math.tan(pitch) * hz, 0), v3(1 if x > 0 else -1, 0, 0), WHITE)
        bamboo.tri(a, b, c) if x > 0 else bamboo.tri(b, a, c)
    gable(thatch, 0, ridge, 0, w + 1.1, span, pitch)
    # steps up to the porch
    if floor > 0.3:
        n = 3
        for k in range(n):
            box(planks, v3(0, floor * (k + 0.5) / n - 0.02, hz + 0.25 + (n - 1 - k) * 0.3), (0.6, 0.04, 0.15), WARM, top_col=WHITE)
        for sx in (-1, 1):
            box(planks, v3(sx * 0.6, floor / 2 - 0.1, hz + 0.55), (0.04, floor / 2 + 0.1, 0.5), DARK)
    emit(name, 'tri-planks', 0, planks, custom_normals=False, sharp_angle=40)
    emit(name, 'tri-bamboo', 0, bamboo, custom_normals=False, sharp_angle=40)
    emit(name, 'tri-thatch', 0, thatch, custom_normals=False, sharp_angle=40)


def pavilion(name, emit, r=2.3):
    """Open lookout pavilion: plank deck, four posts, pyramid thatch roof, bench and rails."""
    planks, thatch = MB(), MB()
    box(planks, v3(0, 0.09, 0), (r + 0.25, 0.09, r + 0.25), WARM, top_col=WHITE)
    for sx in (-1, 1):
        for sz in (-1, 1):
            cylinder(planks, v3(sx * r, -0.5, sz * r), v3(sx * r, 2.55, sz * r), 0.11, 0.09, 7, DARK)
    for sx in (-1, 1):
        box(planks, v3(sx * r, 2.5, 0), (0.07, 0.07, r + 0.3), DARK)
        box(planks, v3(0, 2.5, sx * r), (r + 0.3, 0.07, 0.07), DARK)
    # rails on three sides (front open) and a bench along the back
    for (cx, cz, lx, lz) in ((0, -r, r, 0.04), (-r, 0, 0.04, r), (r, 0, 0.04, r)):
        box(planks, v3(cx, 0.95, cz), (lx, 0.045, lz), WARM)
        box(planks, v3(cx, 0.55, cz), (lx, 0.03, lz), WARM)
    box(planks, v3(0, 0.5, -r + 0.38), (r - 0.3, 0.04, 0.26), WARM, top_col=WHITE)
    for sx in (-1, 1):
        box(planks, v3(sx * (r - 0.6), 0.32, -r + 0.38), (0.05, 0.16, 0.22), DARK)
    # pyramid roof in three shaggy tiers
    apex_y, eave_y, over = 4.5, 2.5, 0.95
    for k in range(3):
        t0, t1 = k / 3, (k + 1) / 3 + 0.08
        y0, y1 = eave_y + (apex_y - eave_y) * t0 + 0.06 * k, eave_y + (apex_y - eave_y) * min(1, t1)
        e0, e1 = (r + over) * (1 - t0), (r + over) * (1 - min(1, t1))
        col = shade(WHITE, 0.82 + 0.09 * k)
        for i in range(4):
            a0, a1 = math.pi / 4 + i * math.pi / 2, math.pi / 4 + (i + 1) * math.pi / 2
            c0, s0, c1, s1 = math.cos(a0) * 1.4142, math.sin(a0) * 1.4142, math.cos(a1) * 1.4142, math.sin(a1) * 1.4142
            nrm = v3(math.cos((a0 + a1) / 2), 0.9, math.sin((a0 + a1) / 2))
            ids = [thatch.add(v3(c0 * e0, y0 - 0.12, s0 * e0), nrm, col), thatch.add(v3(c0 * e1, y1, s0 * e1), nrm, col),
                   thatch.add(v3(c1 * e1, y1, s1 * e1), nrm, col), thatch.add(v3(c1 * e0, y0 - 0.12, s1 * e0), nrm, col)]
            thatch.quad(*ids)
            # underside
            ids = [thatch.add(v3(c0 * e0, y0 - 0.16, s0 * e0), -nrm, shade(col, 0.5)), thatch.add(v3(c1 * e0, y0 - 0.16, s1 * e0), -nrm, shade(col, 0.5)),
                   thatch.add(v3(c1 * e1, y1 - 0.06, s1 * e1), -nrm, shade(col, 0.5)), thatch.add(v3(c0 * e1, y1 - 0.06, s0 * e1), -nrm, shade(col, 0.5))]
            thatch.quad(*ids)
    cylinder(thatch, v3(0, apex_y - 0.15, 0), v3(0, apex_y + 0.5, 0), 0.2, 0.04, 6, shade(WHITE, 0.85))
    emit(name, 'tri-planks', 0, planks, custom_normals=False, sharp_angle=40)
    emit(name, 'tri-thatch', 0, thatch, custom_normals=False, sharp_angle=40)


def beach_bar(name, emit):
    """Small tiki bar: bamboo-fronted counter, back shelf, lean-to thatch roof, three stools."""
    planks, bamboo, thatch = MB(), MB(), MB()
    w = 3.6
    box(bamboo, v3(0, 0.52, 0.6), (w / 2, 0.52, 0.06), WHITE)
    for sx in (-1, 1):
        box(bamboo, v3(sx * w / 2, 0.52, 0.05), (0.06, 0.52, 0.6), shade(WHITE, 0.92))
    box(planks, v3(0, 1.08, 0.5), (w / 2 + 0.18, 0.045, 0.42), WARM, top_col=WHITE)
    box(planks, v3(0, 0.75, -0.75), (w / 2 - 0.1, 0.04, 0.2), WARM, top_col=WHITE)
    box(planks, v3(0, 1.4, -0.8), (w / 2 - 0.1, 0.035, 0.16), WARM, top_col=WHITE)
    for sx in (-1, 1):
        cylinder(planks, v3(sx * (w / 2), -0.5, 0.6), v3(sx * (w / 2), 2.75, 0.6), 0.085, 0.07, 7, DARK)
        cylinder(planks, v3(sx * (w / 2), -0.5, -0.9), v3(sx * (w / 2), 2.25, -0.9), 0.085, 0.07, 7, DARK)
        box(planks, v3(sx * (w / 2), 0.75, -0.75), (0.04, 0.7, 0.04), DARK)
    pitch = math.radians(16)
    for k in range(3):
        wlen = 1.5 * (1 - 0.28 * k)
        cz = 0.9 - math.cos(pitch) * wlen + 0.25
        box(thatch, v3(0, 2.72 - math.sin(pitch) * (1.5 - wlen) + 0.07 * k - 0.2, cz - 0.3 + 0.0), (w / 2 + 0.45 - 0.05 * k, 0.07, wlen), shade(WHITE, 0.82 + 0.09 * k), M=rot_x(-pitch))
    for k in range(3):   # stools
        x = (k - 1) * 1.1
        cylinder(planks, v3(x, -0.3, 1.35), v3(x, 0.62, 1.35), 0.05, 0.05, 6, DARK)
        cylinder(planks, v3(x, 0.62, 1.35), v3(x, 0.7, 1.35), 0.2, 0.2, 10, WARM)
    emit(name, 'tri-planks', 0, planks, custom_normals=False, sharp_angle=40)
    emit(name, 'tri-bamboo', 0, bamboo, custom_normals=False, sharp_angle=40)
    emit(name, 'tri-thatch', 0, thatch, custom_normals=False, sharp_angle=40)


def build_buildings(emit):
    hut('hut', emit)
    hut('shed', emit, w=3.0, d=2.6, floor=0.16, wall_h=1.9, stilts=False, wall='planks', closed=True)
    pavilion('pavilion', emit)
    beach_bar('beachBar', emit)
