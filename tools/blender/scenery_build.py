"""The kit for building one's own house: floors, walls, stairs and roofs that lock together on a 3 m grid, and the
furniture to put in. Exported as public/models/build.glb (see build_scenery.py); src/game/build/ puts the pieces together.

Measures (metres): a cell is U = 3 square, a storey H = 2.8 high. Every piece hangs from one of these origins:
  floor, roof, stairs   the middle of the cell; y = 0 is the top of the floor (roofs: the top of the walls below)
  walls, rails, gables  the middle of a cell's edge, x along the edge, +z outwards, y = 0 the top of the floor
  posts                 the corner of the cell
Roofs fall towards +z with a slope of PITCH, and their under side is the plane y = PITCH * (1.5 - z), so any two that meet
fit. What closes a gap between pieces (corner posts, gables, verges, ridge caps, stilts) is placed by the game.
`paint` parts take the colour that the builder picks.
"""
import math
import random

import numpy as np
from buildings import fringe
from kit import MB, UP, box, cylinder, hexc, mix, norm, rot_x, rot_y, rot_z, shade, tube, v3
from scenery_beach import out as write
from skit import DARK, IRON, PAINT_WHITE, ROPE, WARM, WHITE, WOOD, WOOD_DARK, WOOD_PALE, lathe, post, rope, sheet, sphere, torus

U, H, PITCH = 3.0, 2.8, 0.7
HALF = U / 2
SL = math.sqrt(1 + PITCH * PITCH)              # metres along the roof per metre of plan
PLATE = 0.075                                  # half width of the beams on top of the walls
OPEN = 0.6086                                  # half width of a door or window opening
SILL, HEAD, TOP = 0.99, 2.145, 2.64            # window sill, top of the openings, underside of the wall beam
BEAM = (0.66, 0.6, 0.55)
PLASTER = hexc('#f3ead8')
CREAM = hexc('#f1e8d6')
BRASS = hexc('#c79a4b')
LINEN = hexc('#f4eee2')
CLAY = hexc('#b8653f')
LEAF, LEAF2 = hexc('#4f8a3c'), hexc('#7db04f')


def out(emit, name, **parts):
    """Painted and plain parts open up in front of the player like the timber does (the suffix -cut, see dressMaterials.ts)."""
    write(emit, name, **{k + '_cut' if k in ('solid', 'paint') else k: mb for k, mb in parts.items()})


def prism(mb, x0, x1, yb0, yb1, y0, y1, z0, z1, col):
    """A board between x0 and x1 whose foot runs from yb0 to yb1 and whose head from y0 to y1 (a board cut to the roof)."""
    from kit import grain_offset
    ga, gl = grain_offset(v3((x0 + x1) / 2, (y0 + y1) / 2, z0))
    P = [(x0, yb0), (x1, yb1), (x1, y1), (x0, y0)]
    for z, nz, sh in ((z1, 1, 0.93), (z0, -1, 0.93)):
        ids = [mb.add(v3(x, y, z), v3(0, 0, nz), shade(col, sh), (0, 0), (0, 0), (ga + x - x0 + (0 if nz > 0 else 0.4), gl + y), True) for x, y in P]
        mb.quad(*(ids if nz > 0 else ids[::-1]))
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
        (ax, ay), (bx, by) = P[a], P[b]
        n = norm(v3(by - ay, ax - bx, 0))
        ids = [mb.add(v3(x, y, z), n, shade(col, 0.86), (0, 0), (0, 0), (ga + z, gl + y + x), True) for x, y, z in ((ax, ay, z1), (ax, ay, z0), (bx, by, z0), (bx, by, z1))]
        mb.quad(*ids)


# ------------------------------------------------------------------ floors, posts, stairs
def floor(emit):
    p = MB()
    rng = random.Random(4)
    n = 15
    w = U / n
    for i in range(n):
        f = rng.uniform(0.82, 1.0)
        z = -HALF + (i + 0.5) * w
        cut = rng.choice((-0.6, 0.0, 0.6, None))
        spans = [(-HALF, HALF)] if cut is None else [(-HALF, cut - 0.003), (cut + 0.003, HALF)]
        for a, b in spans:
            g = f * rng.uniform(0.95, 1.05)
            box(p, v3((a + b) / 2, -0.02, z), ((b - a) / 2, 0.02, w / 2 - 0.003), shade(WARM, g), top_col=shade(WHITE, min(1, g)), ch=0.003)
    for x in (-1.32, -0.66, 0.0, 0.66, 1.32):                   # joists: the ceiling of the room below
        box(p, v3(x, -0.095, 0), (0.035, 0.055, HALF - 0.06), BEAM)
    for s in (-1, 1):
        box(p, v3(0, -0.097, s * (HALF - 0.03)), (HALF, 0.056, 0.029), BEAM)
        box(p, v3(s * (HALF - 0.03), -0.097, 0), (0.029, 0.056, HALF - 0.06), BEAM)
    s = MB()                                                     # whitewashed boards between the joists
    for i, (a, b) in enumerate(zip((-1.41, -1.28, -0.62, 0.04, 0.7, 1.36), (-1.36, -0.7, -0.04, 0.62, 1.28, 1.41))):
        for k in range(8):
            z = -HALF + 0.06 + (k + 0.5) * (U - 0.12) / 8
            box(s, v3((a + b) / 2, -0.046, z), ((b - a) / 2, 0.005, (U - 0.12) / 16 - 0.002), shade(CREAM, 0.94 + 0.03 * ((i + k) % 3)), ch=0)
    out(emit, 'bFloor', tri_planks=p, solid=s)


def posts(emit):
    p, s = MB(), MB()
    # stilt under a floor: a round log on a flat stone, long enough for a slope
    cylinder(p, v3(0, -3.6, 0), v3(0, -0.14, 0), 0.125, 0.105, 10, shade(BEAM, 0.95))
    box(p, v3(0, -0.17, 0), (0.17, 0.035, 0.17), BEAM)
    out(emit, 'bStilt', tri_planks=p)
    # corner post of a storey, planed square, with a cap and a foot
    p = MB()
    box(p, v3(0, H / 2, 0), (0.085, H / 2, 0.085), shade(BEAM, 1.08), ch=0.014)
    box(p, v3(0, 0.06, 0), (0.1, 0.06, 0.1), BEAM, ch=0.012)
    box(p, v3(0, TOP - 0.03, 0), (0.1, 0.035, 0.1), BEAM, ch=0.012)
    out(emit, 'bPost', tri_planks=p)
    # beam from post to post where there is no wall below, with a brace at each end
    p = MB()
    box(p, v3(0, (TOP + H - 0.01) / 2, 0), (HALF, (H - 0.01 - TOP) / 2, PLATE), BEAM, ch=0.012)
    for sx in (-1, 1):
        box(p, v3(sx * (HALF - 0.29), TOP - 0.2, 0), (0.035, 0.3, 0.035), shade(BEAM, 1.1), M=rot_z(sx * 0.785), ch=0.008)
    out(emit, 'bBeam', tri_planks=p)
    # post of a railing
    p = MB()
    box(p, v3(0, 0.52, 0), (0.05, 0.52, 0.05), shade(BEAM, 1.15), ch=0.01)
    box(p, v3(0, 1.055, 0), (0.068, 0.018, 0.068), BEAM, ch=0.008)
    lathe(p, [(0.03, 1.07), (0.048, 1.1), (0.046, 1.14), (0.02, 1.17)], 8, shade(BEAM, 1.15), cap=True)
    out(emit, 'bNewel', tri_planks=p)
    # railing: turned balusters between two rails
    p = MB()
    L = HALF - 0.05
    box(p, v3(0, 0.98, 0), (L, 0.028, 0.045), shade(BEAM, 1.2), ch=0.01)
    box(p, v3(0, 0.13, 0), (L, 0.025, 0.03), BEAM)
    n = 14
    for i in range(n):
        x = -L + (i + 0.5) * 2 * L / n
        lathe(p, [(0.015, 0.155), (0.021, 0.19), (0.013, 0.24), (0.024, 0.42), (0.013, 0.66), (0.02, 0.9), (0.015, 0.955)], 6, shade(BEAM, 1.3), at=(x, 0, 0))
    out(emit, 'bRail', tri_planks=p)


def stairs(emit):
    """Flight to the next storey: 14 treads rising towards +z along the -x side of the cell, a railing on the open side."""
    p = MB()
    n, rise, run = 14, H / 14, U / 14
    x0, x1 = -1.4, -0.12
    xm, hw = (x0 + x1) / 2, (x1 - x0) / 2
    for i in range(n):
        y, z = rise * (i + 1), -HALF + run * (i + 0.5)
        if i < n - 1:
            box(p, v3(xm, y - 0.022, z - 0.012), (hw - 0.02, 0.022, run / 2 + 0.018), shade(WARM, 0.88 + 0.06 * (i % 3)), top_col=WHITE, ch=0.008)
        box(p, v3(xm, y - rise / 2 - 0.02, z - run / 2 + 0.012), (hw - 0.03, rise / 2 - 0.02, 0.011), shade(WARM, 0.72))
    box(p, v3(xm, H - 0.022, HALF - run / 2 - 0.012), (hw - 0.02, 0.0215, run / 2 + 0.01), shade(WARM, 0.9), top_col=WHITE, ch=0.008)
    ang = math.atan2(H, U)
    L = math.hypot(H, U)
    for x in (x0, x1):                                           # strings
        box(p, v3(x, H / 2 - 0.04, -0.03), (0.026, 0.13, L / 2 - 0.09), BEAM, M=rot_x(-ang), ch=0.008)
    # hand rail
    for i in range(0, n, 1):
        y, z = rise * (i + 1), -HALF + run * (i + 0.5)
        lathe(p, [(0.014, 0.0), (0.02, 0.05), (0.012, 0.12), (0.022, 0.4), (0.012, 0.72), (0.014, 0.86)], 6, shade(BEAM, 1.3), at=(x1, y - 0.01, z))
    box(p, v3(x1, H / 2 + rise * 0.5 + 0.9, 0), (0.04, 0.026, L / 2 - 0.02), shade(BEAM, 1.2), M=rot_x(-ang), ch=0.01)
    box(p, v3(x1, 0.58, -HALF + 0.06), (0.05, 0.58, 0.05), shade(BEAM, 1.15), ch=0.01)
    box(p, v3(x1, 1.175, -HALF + 0.06), (0.066, 0.018, 0.066), BEAM, ch=0.008)
    out(emit, 'bStairs', tri_planks=p)

    # steps from the edge of a floor down to the ground (+z): what is not needed stays under the ground
    p = MB()
    n, rise, run = 13, 0.2, 0.29
    for i in range(n):
        y, z = -rise * (i + 1), 0.1 + run * (i + 0.5)
        box(p, v3(0, y - 0.028, z), (0.72, 0.028, run / 2 + 0.015), shade(WARM, 0.85 + 0.06 * ((i * 2) % 3)), top_col=WHITE, ch=0.01)
    ang = math.atan2(rise, run)
    L = math.hypot(rise, run) * n
    for sx in (-1, 1):
        box(p, v3(sx * 0.74, -rise * (n / 2) - 0.12, 0.08 + run * n / 2), (0.03, 0.13, L / 2), BEAM, M=rot_x(ang), ch=0.008)
    out(emit, 'bSteps', tri_planks=p)


# ------------------------------------------------------------------ walls
class Finish:
    """What a wall is made of. Each finish draws the outside, the inside and the trim of a panel with an optional opening."""

    def __init__(self, name):
        self.name = name
        self.wood, self.solid, self.paint, self.plaster = MB(), MB(), MB(), MB()

    def emit(self, emit, name):
        out(emit, f'{name}_{self.name}', tri_planks=self.wood, solid=self.solid, paint=self.paint, tri_plaster=self.plaster)

    @property
    def trim(self):
        return (self.solid, PAINT_WHITE) if self.name == 'paint' else (self.wood, shade(BEAM, 1.05))


def lap(mb, x0, x1, y, h, z, col):
    """One lap board: thicker at its lower edge, so that every board throws a line of shadow on the next."""
    from kit import grain_offset
    ga, gl = grain_offset(v3((x0 + x1) / 2, y, z))
    a, b = z + 0.026, z + 0.008                  # face at the foot and at the head
    fn = norm(v3(0, 0.018, h))
    c = shade(col, 0.95)
    q = [mb.add(v3(x, yy, zz), fn, c, (0, 0), (0, 0), (ga + yy - y, gl + x), True) for x, yy, zz in ((x0, y, a), (x1, y, a), (x1, y + h, b), (x0, y + h, b))]
    mb.quad(*q)
    q = [mb.add(v3(x, y, zz), -UP, shade(col, 0.5), (0, 0), (0, 0), (ga + 0.2, gl + x), True) for x, zz in ((x0, z), (x1, z), (x1, a), (x0, a))]
    mb.quad(*q)


def rows_and_boards(f, hole, seed):
    """Lap boards outside, upright boards inside; `hole` = (half width, sill, head) or None."""
    rng = random.Random(seed)
    outer = f.paint if f.name == 'paint' else f.wood
    inner = f.solid if f.name == 'paint' else f.wood
    h, L = TOP / 16, HALF - 0.08
    for r in range(16):
        y = r * h
        spans = [(-L, L)]
        if hole and hole[1] - 0.01 < y + h / 2 < hole[2] + 0.01:
            spans = [(-L, -hole[0]), (hole[0], L)]
        for a, b in spans:
            f0 = rng.uniform(0.9, 1.0)
            col = shade(PAINT_WHITE, 0.95 + 0.05 * f0) if f.name == 'paint' else shade(WARM, 0.68 + 0.32 * f0)
            if b - a > 2 and rng.random() < 0.5:
                m = rng.uniform(-0.7, 0.7)
                lap(outer, a, m - 0.002, y, h, 0.012, col); lap(outer, m + 0.002, b, y, h, 0.012, shade(col, 0.95))
            else:
                lap(outer, a, b, y, h, 0.012, col)
    n = 14
    w = 2 * L / n
    for i in range(n):
        a = -L + i * w
        spans = [(0.0, TOP)]
        if hole and abs(a + w / 2) < hole[0]:
            spans = [(0.0, hole[1]), (hole[2], TOP)] if hole[1] > 0.1 else [(hole[2], TOP)]
        for lo, hi in spans:
            g = rng.uniform(0.92, 1.0)
            col = shade(CREAM, g) if f.name == 'paint' else shade(WHITE, 0.88 * g)
            box(inner, v3(a + w / 2, (lo + hi) / 2, -0.026), (w / 2 - 0.0015, (hi - lo) / 2, 0.012), col, ch=0.004 if hi - lo > 1 else 0)
    # the core, so that no light comes through the joints
    core = f.wood
    def slab(xa, xb, ya, yb):
        box(core, v3((xa + xb) / 2, (ya + yb) / 2, -0.001), ((xb - xa) / 2, (yb - ya) / 2, 0.0135), shade(BEAM, 0.8), ch=0)
    if hole:
        slab(-L, -hole[0], 0, TOP); slab(hole[0], L, 0, TOP); slab(-hole[0], hole[0], hole[2], TOP)
        if hole[1] > 0.1:
            slab(-hole[0], hole[0], 0, hole[1])
    else:
        slab(-L, L, 0, TOP)


def plastered(f, hole, seed):
    """Lime plaster between dark timbers."""
    L = HALF - 0.08
    def slab(xa, xb, ya, yb):
        box(f.plaster, v3((xa + xb) / 2, (ya + yb) / 2, 0), ((xb - xa) / 2, (yb - ya) / 2, 0.036), PLASTER, ch=0)
    def wood(a, b, w=0.055, c=BEAM):
        a, b = np.array(a, dtype=float), np.array(b, dtype=float)
        d = b - a
        l = math.hypot(d[0], d[1])
        for z, t in ((0.04, 0.012), (-0.04, 0.012)):
            box(f.wood, v3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z), (w, l / 2, t), c, M=rot_z(-math.atan2(d[0], d[1])), ch=0.006)
    if hole:
        slab(-L, -hole[0], 0, TOP); slab(hole[0], L, 0, TOP); slab(-hole[0], hole[0], hole[2], TOP)
        if hole[1] > 0.1:
            slab(-hole[0], hole[0], 0, hole[1])
            wood((-hole[0] - 0.05, 0.12), (-hole[0] - 0.05, TOP)); wood((hole[0] + 0.05, 0.12), (hole[0] + 0.05, TOP))
            wood((-L, hole[1] - 0.06), (L, hole[1] - 0.06), 0.05)
            wood((-hole[0], 0.12), (0, hole[1] - 0.1), 0.045); wood((hole[0], 0.12), (0, hole[1] - 0.1), 0.045)
        else:
            wood((-hole[0] - 0.05, 0.0), (-hole[0] - 0.05, TOP)); wood((hole[0] + 0.05, 0.0), (hole[0] + 0.05, TOP))
            wood((-L, 1.3), (-hole[0] - 0.1, 1.3), 0.05); wood((hole[0] + 0.1, 1.3), (L, 1.3), 0.05)
    else:
        slab(-L, L, 0, TOP)
        for x in (-0.5, 0.5):
            wood((x, 0.12), (x, TOP))
        wood((-L, 1.38), (-0.555, 1.38), 0.05); wood((0.555, 1.38), (L, 1.38), 0.05); wood((-0.445, 1.38), (0.445, 1.38), 0.05)
        wood((-L + 0.02, 0.16), (-0.57, 1.32), 0.045); wood((L - 0.02, 0.16), (0.57, 1.32), 0.045)
    if not hole or hole[1] > 0.1:
        for z in (0.04, -0.04):
            box(f.wood, v3(0, 0.06, z), (L, 0.06, 0.016), BEAM, ch=0.006)
    else:
        for s in (-1, 1):
            for z in (0.04, -0.04):
                box(f.wood, v3(s * (L + hole[0] + 0.1) / 2, 0.06, z), ((L - hole[0] - 0.1) / 2, 0.06, 0.016), BEAM, ch=0.006)


def panel(name, hole=None, seed=1):
    f = Finish(name)
    (plastered if name == 'plaster' else rows_and_boards)(f, hole, seed)
    # the beam on top, and boards that cover the joints to floor and beam
    box(f.wood, v3(0, (TOP + H - 0.01) / 2, 0), (HALF, (H - 0.01 - TOP) / 2, PLATE), BEAM, ch=0.012)
    t, c = f.trim
    if name != 'plaster':
        L = HALF - 0.09
        spans = [(-L, L)] if not hole or hole[1] > 0.1 else [(-L, -hole[0] - 0.09), (hole[0] + 0.09, L)]
        for a, b in spans:
            box(t, v3((a + b) / 2, 0.07, -0.043), ((b - a) / 2, 0.07, 0.009), c, ch=0.005)
        box(t, v3(0, TOP - 0.035, -0.043), (L, 0.035, 0.009), c, ch=0.005)
    return f


def casing(f, sill, head, z_out=0.052, z_in=-0.052):
    """Lining of an opening and the boards round it on both sides."""
    t, c = f.trim
    w = OPEN
    for s in (-1, 1):
        box(t, v3(s * (w - 0.014), (sill + head) / 2, 0), (0.014, (head - sill) / 2, 0.06), c, ch=0.004)
        for z in (z_out, z_in):
            box(t, v3(s * (w + 0.035), (sill + head) / 2 + 0.0, z), (0.048, (head - sill) / 2, 0.012), c, ch=0.006)
    box(t, v3(0, head - 0.014, 0), (w, 0.014, 0.06), c, ch=0.004)
    for z in (z_out, z_in):
        box(t, v3(0, head + 0.045, z + math.copysign(0.004, z)), (w + 0.11, 0.05, 0.016), c, ch=0.008)
    box(t, v3(0, head + 0.105, z_out + 0.012), (w + 0.13, 0.012, 0.032), c, ch=0.006)      # drip board


def walls(emit):
    for k, name in enumerate(('timber', 'plaster', 'paint')):
        panel(name, None, 10 + k).emit(emit, 'bWall')

        # ---- window: casement open to the breeze, shutters folded back, a curtain inside
        f = panel(name, (OPEN, SILL, HEAD), 20 + k)
        casing(f, SILL, HEAD)
        t, c = f.trim
        box(t, v3(0, SILL + 0.012, 0.03), (OPEN + 0.12, 0.018, 0.115), c, ch=0.008)
        box(t, v3(0, SILL + 0.012, -0.075), (OPEN + 0.1, 0.018, 0.05), c, ch=0.008)
        mid = (SILL + HEAD) / 2
        box(t, v3(0, mid, 0.0), (0.017, (HEAD - SILL) / 2 - 0.02, 0.018), c, ch=0.004)
        for y in (SILL + 0.41, SILL + 0.79):
            box(t, v3(0, y, 0.0), (OPEN - 0.02, 0.012, 0.014), c, ch=0.003)
        for s in (-1, 1):                          # louvred shutters
            x0 = s * (OPEN + 0.09 + 0.24)
            for dx in (-0.21, 0.21):
                box(f.paint, v3(x0 + dx, mid, 0.075), (0.03, (HEAD - SILL) / 2, 0.014), PAINT_WHITE, ch=0.005)
            for y in (SILL + 0.035, mid, HEAD - 0.035):
                box(f.paint, v3(x0, y, 0.075), (0.18, 0.035, 0.014), PAINT_WHITE, ch=0.005)
            for i in range(14):
                y = SILL + 0.095 + i * (HEAD - SILL - 0.19) / 13
                if abs(y - mid) > 0.045:
                    box(f.paint, v3(x0, y, 0.073), (0.18, 0.021, 0.004), shade(PAINT_WHITE, 0.95), M=rot_x(-0.6), ch=0)
            for y in (SILL + 0.16, HEAD - 0.16):
                box(f.solid, v3(s * (OPEN + 0.075), y, 0.08), (0.035, 0.012, 0.006), IRON, ch=0)
        cylinder(f.wood, v3(-OPEN - 0.18, HEAD + 0.13, -0.11), v3(OPEN + 0.18, HEAD + 0.13, -0.11), 0.012, 0.012, 6, BEAM)
        for s in (-1, 1):
            sphere(f.wood, v3(s * (OPEN + 0.2), HEAD + 0.13, -0.11), 0.024, BEAM, 6)
            box(f.wood, v3(s * (OPEN + 0.12), HEAD + 0.13, -0.08), (0.008, 0.012, 0.035), BEAM, ch=0)
            for side, flip in ((0.0, False), (0.004, True)):      # curtain, drawn to the side and tied
                def P(u, v, s=s, side=side):
                    pinch = 0.09 + 0.17 * (1 - math.sin(math.pi * min(1.0, v * 1.02)) ** 1.3 * (0.75 if v < 0.62 else 1.0 - 0.6 * (v - 0.62)))
                    x = s * (OPEN + 0.14 - u * pinch * 1.5 + 0.02)
                    fold = 0.016 * math.sin(u * 5 * math.tau)
                    return v3(x, HEAD + 0.12 - v * (HEAD - SILL + 0.24), -0.112 + fold - side)
                sheet(f.solid, P, 20, 7, lambda u, v: shade(LINEN, 0.9 + 0.1 * math.sin(u * 5 * math.tau)), flip=flip ^ (s > 0))
        f.emit(emit, 'bWindow')

        # ---- doorway; the leaf hangs in it as a model of its own
        f = panel(name, (OPEN, 0.0, HEAD), 30 + k)
        casing(f, 0.0, HEAD)
        t, c = f.trim
        box(f.wood, v3(0, 0.006, 0), (OPEN - 0.028, 0.009, 0.075), shade(BEAM, 0.9), ch=0.004)
        f.emit(emit, 'bDoorway')
        out_gables(emit, name, 40 + k)

    # door leaf: hinges at the origin, x along the leaf, y from the floor
    p, s = MB(), MB()
    W, D = 2 * OPEN - 0.07, HEAD - 0.045
    n = 6
    for i in range(n):
        box(p, v3((i + 0.5) * W / n, 0.02 + D / 2, 0), (W / n / 2 - 0.002, D / 2, 0.017), shade(PAINT_WHITE, 0.93 + 0.05 * (i % 2)), ch=0.004)
    for z in (0.026, -0.026):
        for y in (0.27, 1.05, 1.85):
            box(p, v3(W / 2, y, z), (W / 2 - 0.03, 0.055, 0.01), PAINT_WHITE, ch=0.004)
    for y in (0.27, 1.85):
        box(s, v3(0.2, y, 0.039), (0.2, 0.016, 0.004), IRON, ch=0)
        for x in (0.06, 0.2, 0.34):
            sphere(s, v3(x, y, 0.043), 0.008, IRON, 5)
    for z in (-1, 1):
        box(s, v3(W - 0.1, 1.06, z * 0.038), (0.022, 0.08, 0.004), BRASS, ch=0)
        cylinder(s, v3(W - 0.1, 1.08, z * 0.04), v3(W - 0.1, 1.08, z * 0.075), 0.009, 0.009, 6, BRASS)
        tube(s, [v3(W - 0.1, 1.08, z * 0.075), v3(W - 0.15, 1.082, z * 0.08), v3(W - 0.21, 1.075, z * 0.076)], [0.011, 0.01, 0.009], 6, [BRASS] * 3, [(0, 0)] * 3)
    # a wreath of shells
    for i in range(14):
        a = i * math.tau / 14
        c0 = v3(W / 2 + 0.13 * math.cos(a), 1.5 + 0.13 * math.sin(a), 0.036)
        sphere(s, c0, 0.026, (hexc('#f6ead6'), hexc('#efc7ab'), hexc('#f3dfc4'))[i % 3], 6, squash=(1, 1, 0.55))
    torus(s, (W / 2, 1.5, 0.026), 0.13, 0.014, ROPE, 16, 5, M=rot_x(math.pi / 2))
    out(emit, 'bDoor', paint=p, solid=s)


def out_gables(emit, name, seed):
    """Boards that close the space between a wall and the roof: under a slope (L: low end at -x, R: at +x), under a gable, behind a lean-to."""
    def fill(tag, height, base=0.0):
        f = Finish(name)
        rng = random.Random(seed)
        n = 16
        L = HALF - 0.004
        w = 2 * L / n
        for i in range(n):
            a, b = -L + i * w, -L + (i + 1) * w
            ha, hb = max(0.0, height(a)), max(0.0, height(b))
            if ha + hb < 0.02:
                continue
            g = rng.uniform(0.9, 1.0)
            if name == 'plaster':
                prism(f.plaster, a, b, base, base, ha, hb, -0.036, 0.036, PLASTER)
            elif name == 'paint':
                prism(f.paint, a + 0.001, b - 0.001, base, base, ha, hb, 0.0, 0.034 if i % 2 else 0.028, shade(PAINT_WHITE, 0.93 + 0.06 * g))
                prism(f.solid, a, b, base, base, ha, hb, -0.034, 0.0, shade(CREAM, g))
            else:
                prism(f.wood, a + 0.001, b - 0.001, base, base, ha, hb, -0.034, 0.034 if i % 2 else 0.028, shade(WARM, 0.62 + 0.36 * g))
        t, c = f.trim
        if name == 'plaster':
            for x in ((-0.75, 0.0, 0.75) if tag != 'M' else (0.0,)):
                h = height(x)
                if h > 0.3:
                    for z in (0.04, -0.04):
                        box(f.wood, v3(x, h / 2, z), (0.05, h / 2 - 0.03, 0.012), BEAM, ch=0.006)
        box(t, v3(0, 0.03, 0.045), (HALF - 0.02, 0.045, 0.012), c, ch=0.006)
        if tag == 'M':                                   # a round vent with a wooden rim
            torus(t, (0, 0.52, 0.038), 0.15, 0.022, c, 18, 6, M=rot_x(math.pi / 2))
            lathe(f.solid, [(0.15, 0.0), (0.0, 0.0)], 18, hexc('#2c241d'), at=(0, 0.52, 0.0375), M=rot_x(math.pi / 2))
            for k in range(-2, 3):
                hw = math.sqrt(max(0, 0.14 ** 2 - (k * 0.052) ** 2))
                box(t, v3(0, 0.52 + k * 0.052, 0.046), (hw, 0.016, 0.004), c, M=rot_x(-0.5), ch=0)
        f.emit(emit, f'bFill{tag}')
    under = 0.0
    fill('L', lambda x: PITCH * (x + HALF) + under)
    fill('R', lambda x: PITCH * (HALF - x) + under)
    fill('M', lambda x: PITCH * (HALF - abs(x)) + under)
    fill('H', lambda x: PITCH * U)


# ------------------------------------------------------------------ roofs
RN = v3(0, 1 / SL, PITCH / SL)                  # normal of a slope that falls towards +z
EAVE = HALF + 0.38


def on(x, z, lift):
    """The point over plan (x, z), `lift` metres above the under side of the roof."""
    return v3(x, PITCH * (HALF - z), z) + RN * lift


def slab(mb, xl0, xr0, z0, xl1, xr1, z1, lo0, lo1, thick, col):
    """A course: upper edge at z0 from xl0 to xr0, lower edge at z1 from xl1 to xr1; lo0, lo1: its height over the roof plane there."""
    A = [on(xl0, z0, lo0 + thick), on(xr0, z0, lo0 + thick), on(xr1, z1, lo1 + thick), on(xl1, z1, lo1 + thick)]
    B = [on(xl0, z0, lo0), on(xr0, z0, lo0), on(xr1, z1, lo1), on(xl1, z1, lo1)]
    n = norm(np.cross(A[3] - A[0], A[1] - A[0]))
    if n[1] < 0:
        n = -n
    down = norm(on(0, 1, 0) - on(0, 0, 0))
    def quad(pts, nn, c):
        ids = [mb.add(p, nn, c, fix=True) for p in pts]
        a, b, d = pts[0], pts[1], pts[2]
        ok = float(np.dot(np.cross(b - a, d - a), nn)) > 0
        mb.quad(*(ids if ok else ids[::-1]))
    quad(A, n, col)
    quad([A[3], A[2], B[2], B[3]], down, shade(col, 0.74))
    quad(B, -n, shade(col, 0.5))
    quad([A[0], A[3], B[3], B[0]], v3(-1, 0, 0), shade(col, 0.7))
    quad([A[1], A[2], B[2], B[1]], v3(1, 0, 0), shade(col, 0.7))


class Roof:
    def __init__(self, name, seed):
        self.name, self.rng = name, random.Random(seed)
        self.cover, self.wood, self.solid = MB(), MB(), MB()

    def emit(self, emit, name):
        parts = {'tri_planks': self.wood, 'solid': self.solid}
        parts['tri_thatch' if self.name == 'thatch' else 'paint'] = self.cover
        out(emit, f'{name}_{self.name}', **parts)

    def merge(self, o, M=None):
        """Another roof turned by M, which may also be a reflection."""
        flip = M is not None and np.linalg.det(M) < 0
        for a, b in ((self.cover, o.cover), (self.wood, o.wood), (self.solid, o.solid)):
            n = len(a.f)
            a.merge(b, M)
            if flip:
                a.f[n:] = [tuple(reversed(f)) for f in a.f[n:]]

    def face(self, z0, xl, xr, sheath=True, eave=EAVE):
        """Cover the slope from z0 down to the eave between the lines xl(z) and xr(z)."""
        rng = self.rng
        run = (eave - z0) * SL
        if self.name == 'thatch':
            courses = max(1, round(run / 0.56))
            step = (eave - z0) / courses
            for k in range(courses):                         # from the eave up
                z1 = eave - k * step
                zt = max(z0, z1 - step * 1.45)
                c = shade(WHITE, 0.84 + 0.14 * k / max(1, courses - 1) + rng.uniform(-0.03, 0.03))
                slab(self.cover, xl(zt), xr(zt), zt, xl(z1), xr(z1), z1, 0.035, 0.1, 0.12, c)
                a, b = on(xl(z1), z1, 0.2), on(xr(z1), z1, 0.2)
                fringe(self.cover, rng, a, b, norm(on(0, 1, 0) - on(0, 0, 0)), RN, 0.1, c, step=0.1)
        else:
            courses = max(1, round(run / 0.3))
            step = (eave - z0) / courses
            for k in range(courses):
                z1 = eave - k * step
                zt = max(z0, z1 - step * 1.12)
                a, b = xl(z1), xr(z1)
                n = max(1, round((b - a) / 0.25))
                off = 0.5 if k % 2 else 0.0
                xs = [a] + [a + (i + off) * (b - a) / n for i in range(1 if off == 0 else 0, n)] + [b]
                for x0, x1 in zip(xs, xs[1:]):
                    if x1 - x0 < 0.02:
                        continue
                    f = rng.uniform(0.82, 1.0)
                    t0, t1 = max(x0 + 0.002, xl(zt)), min(x1 - 0.002, xr(zt))
                    if t1 < t0:
                        t0 = t1 = (t0 + t1) / 2
                    slab(self.cover, t0, t1, zt, x0 + 0.002, x1 - 0.002, z1 + rng.uniform(-0.008, 0.008), 0.028, 0.048 + rng.uniform(0, 0.006), 0.018, shade(PAINT_WHITE, f))
        if sheath:                                          # boards under the cover: what one sees from inside
            n = max(1, round(run / 0.24))
            dz = (eave - 0.02 - z0) / n
            for i in range(n):
                za, zb = z0 + i * dz, z0 + (i + 1) * dz - 0.004
                slab(self.solid, xl(za), xr(za), za, xl(zb), xr(zb), zb, 0.001, 0.001, 0.024, shade(CREAM, 1.7 + 0.1 * ((i * 7) % 3) / 2))      # (its under side is drawn at half the brightness)

    def rafter(self, x, z0, z1=EAVE - 0.06):
        a, b = on(x, z0, -0.05), on(x, z1, -0.05)
        ang = math.atan(PITCH)
        box(self.wood, (a + b) / 2, (0.035, 0.048, float(np.linalg.norm(b - a)) / 2), BEAM, M=rot_x(ang), ch=0.006)

    def fascia(self, x0, x1):
        box(self.wood, on((x0 + x1) / 2, EAVE - 0.035, -0.045), ((x1 - x0) / 2, 0.055, 0.014), BEAM, ch=0.005)

    def roll(self, p0, p1, r=0.17):
        """What covers the line where two slopes meet: a bound roll of straw, or two capping boards."""
        p0, p1 = np.array(p0, dtype=float), np.array(p1, dtype=float)
        L = float(np.linalg.norm(p1 - p0))
        if self.name == 'thatch':
            cylinder(self.cover, p0, p1, r, r, 10, shade(WHITE, 0.82))
            m = max(2, round(L / 0.75))
            for i in range(m):
                c = p0 + (p1 - p0) * ((i + 0.5) / m)
                d = (p1 - p0) / L * 0.035
                cylinder(self.wood, c - d, c + d, r + 0.016, r + 0.016, 10, shade(BEAM, 0.9))
        else:
            d = (p1 - p0) / L
            side = norm(np.cross(d, UP))
            up = np.cross(side, d)
            for s in (-1, 1):
                ex = norm(side * s * math.cos(0.55) - up * math.sin(0.55))
                ey = np.cross(d, ex) * (1 if s < 0 else -1)
                if ey[1] < 0:
                    ey = -ey
                M = np.column_stack([ex, ey, np.cross(ex, ey)])
                box(self.cover, (p0 + p1) / 2 + ex * 0.085 + UP * 0.01, (0.095, 0.012, L / 2), shade(PAINT_WHITE, 0.9), M=M, ch=0.004)


SWAP = np.array([[0.0, 0, 1], [0, 1, 0], [1, 0, 0]])      # x ↔ z


def roofs(emit):
    for name in ('thatch', 'shingle'):
        lift = 0.2 if name == 'thatch' else 0.07
        r = Roof(name, 1)                                 # one slope over the whole cell
        r.face(-HALF, lambda z: -HALF, lambda z: HALF)
        for x in (-1.125, -0.375, 0.375, 1.125):
            r.rafter(x, -HALF + 0.03)
        r.fascia(-HALF, HALF)
        r.emit(emit, 'bSlope')

        r = Roof(name, 2)                                 # two slopes, the ridge over the middle of the cell (along x)
        half = Roof(name, 3)
        half.face(0.0, lambda z: -HALF, lambda z: HALF)
        for x in (-1.125, -0.375, 0.375, 1.125):
            half.rafter(x, 0.03)
        half.fascia(-HALF, HALF)
        r.merge(half); r.merge(half, rot_y(math.pi))
        rise = PITCH * HALF
        r.roll((-HALF, rise + lift, 0), (HALF, rise + lift, 0))
        box(r.wood, v3(0, rise - 0.1, 0), (HALF, 0.07, 0.03), BEAM, ch=0.008)
        for x in (-1.125, 1.125):                          # collar beams tie the rafters
            box(r.wood, v3(x, 0.42, 0), (0.028, 0.045, HALF - 0.62), BEAM, ch=0.006)
        r.emit(emit, 'bGable')

        r = Roof(name, 4)                                 # corner: falls to +z and to +x
        half = Roof(name, 5)
        half.face(-HALF, lambda z: -HALF, lambda z: max(z, -HALF + 0.001))
        for x in (-1.125, -0.375, 0.375, 1.125):
            half.rafter(x, x + 0.05)
        half.fascia(-HALF, EAVE)
        r.merge(half); r.merge(half, SWAP)
        k = 0.75
        r.roll(v3(-HALF, PITCH * U + lift * k, -HALF), v3(EAVE + 0.02, PITCH * (HALF - EAVE) + lift * k + 0.05, EAVE + 0.02), 0.15)
        a, b = v3(-HALF, PITCH * U - 0.1, -HALF), v3(HALF + 0.2, -PITCH * 0.2 - 0.1, HALF + 0.2)
        d = b - a
        ez = norm(d); ex = norm(np.cross(UP, ez)); ey = np.cross(ez, ex)
        box(r.wood, (a + b) / 2, (0.035, 0.06, float(np.linalg.norm(d)) / 2), BEAM, M=np.column_stack([ex, ey, ez]), ch=0.006)
        r.emit(emit, 'bHip')

        # verges: the roof reaching over a gable. In the frame of the slope, for its +x side (E) and its -x side (W)
        def barge(rr, z0, x):
            a, b = on(x, z0, 0.0), on(x, EAVE + 0.03, 0.0)
            box(rr.wood, (a + b) / 2, (0.018, 0.105, float(np.linalg.norm(b - a)) / 2 + 0.02), shade(BEAM, 1.1), M=rot_x(math.atan(PITCH)), ch=0.007)
        r = Roof(name, 6)
        r.face(-HALF, lambda z: HALF, lambda z: HALF + 0.3)
        barge(r, -HALF, HALF + 0.29)
        for z in (-1.0, 0.2, 1.4):                         # purlin ends carry it
            c = on(HALF + 0.13, z, -0.05)
            box(r.wood, c, (0.15, 0.04, 0.035), BEAM, M=None, ch=0.006)
        r.emit(emit, 'bVergeE')
        m = Roof(name, 6)
        m.merge(r, np.diag([-1.0, 1.0, 1.0]))
        m.emit(emit, 'bVergeW')
        r = Roof(name, 7)                                  # of a gable: placed on the edge, +z outwards
        half = Roof(name, 8)
        half.face(0.0, lambda z: HALF, lambda z: HALF + 0.3)
        barge(half, 0.0, HALF + 0.29)
        c = on(HALF + 0.13, 1.35, -0.05)
        box(half.wood, c, (0.15, 0.04, 0.035), BEAM, ch=0.006)
        both = Roof(name, 9)
        both.merge(half); both.merge(half, np.diag([1.0, 1.0, -1.0]))
        both.roll((HALF, rise + lift, 0), (HALF + 0.33, rise + lift, 0))
        box(both.wood, v3(HALF + 0.12, rise - 0.1, 0), (0.17, 0.07, 0.03), BEAM, ch=0.008)
        # from the +x side of the cell to the frame of an edge piece: x → z, and the cell's middle to the edge's middle
        shifted = Roof(name, 9)
        for a, b in ((shifted.cover, both.cover), (shifted.wood, both.wood), (shifted.solid, both.solid)):
            a.merge(b, rot_y(-math.pi / 2), v3(0, 0, -HALF))
        shifted.emit(emit, 'bVergeM')
        # ridge cap over an edge where two slopes meet, and its short end over a gable
        r = Roof(name, 10)
        y = PITCH * U
        r.roll((-HALF, y + lift, 0), (HALF, y + lift, 0))
        box(r.wood, v3(0, y - 0.1, 0), (HALF, 0.07, 0.03), BEAM, ch=0.008)
        r.emit(emit, 'bRidge')
        r = Roof(name, 11)
        r.roll((0, lift, 0), (0.33, lift, 0))
        box(r.wood, v3(0.13, -0.1, 0), (0.17, 0.07, 0.03), BEAM, ch=0.008)
        r.emit(emit, 'bRidgeEnd')


# ------------------------------------------------------------------ furniture (origin on the floor, front to +z)
def cushion(mb, c, half, col, M=None, puff=0.35):
    """A stuffed cushion: a rounded block."""
    c = np.array(c, dtype=float)
    nu, nv = 14, 8
    ids = []
    for j in range(nv + 1):
        t = -math.pi / 2 + math.pi * j / nv
        row = []
        for i in range(nu):
            a = math.tau * i / nu
            def pw(v, e):
                return math.copysign(abs(v) ** e, v)
            d = v3(pw(math.cos(t), 0.55) * pw(math.cos(a), puff), pw(math.sin(t), 0.75), pw(math.cos(t), 0.55) * pw(math.sin(a), puff))
            p = d * np.array(half)
            n = norm(d / np.array(half))
            if M is not None:
                p, n = M @ p, M @ n
            row.append(mb.add(c + p, n, shade(col, 0.86 + 0.14 * (d[1] + 1) / 2), fix=True))
        ids.append(row)
    for j in range(nv):
        for i in range(nu):
            k = (i + 1) % nu
            mb.quad(ids[j][i], ids[j + 1][i], ids[j + 1][k], ids[j][k])


def leaf(mb, base, tip, width, col, bend=0.25, n=5):
    """A strap leaf, two-sided, folded along its rib."""
    base, tip = np.array(base, dtype=float), np.array(tip, dtype=float)
    d = tip - base
    L = float(np.linalg.norm(d))
    side = norm(np.cross(d, UP)) if abs(d[0]) + abs(d[2]) > 1e-4 else v3(1, 0, 0)
    pts = []
    for i in range(n + 1):
        t = i / n
        c = base + d * t + UP * bend * L * (4 * t * (1 - t)) * 0.5
        w = width * math.sin(math.pi * min(1, 0.12 + t * 0.88)) ** 0.8
        pts.append((c - side * w + UP * w * 0.35, c, c + side * w + UP * w * 0.35, t))
    for sgn in (1, -1):
        rows = []
        for a, b, c, t in pts:
            cc = mix(shade(col, 0.72), col, t) if sgn > 0 else shade(col, 0.6)
            rows.append([mb.add(p, UP * sgn, cc, fix=True) for p in (a, b, c)])
        for r0, r1 in zip(rows, rows[1:]):
            for k in range(2):
                q = (r0[k], r0[k + 1], r1[k + 1], r1[k])
                mb.quad(*(q if sgn > 0 else q[::-1]))


def leg(mb, x, z, h, r=0.03, col=BEAM):
    lathe(mb, [(r * 0.62, 0.0), (r * 0.7, 0.03), (r * 0.9, h * 0.35), (r * 1.1, h * 0.72), (r * 0.8, h * 0.78), (r * 1.15, h * 0.84), (r * 1.15, h)], 8, col, at=(x, 0, z))


def bed(emit):
    """Double bed, 1.6 x 2.1: head at -z. Mattress top at y = 0.52."""
    w, s, p = MB(), MB(), MB()
    for x in (-0.82, 0.82):
        box(w, v3(x, 0.58, -1.02), (0.045, 0.58, 0.045), BEAM, ch=0.01)
        sphere(w, v3(x, 1.2, -1.02), 0.055, BEAM, 8)
        box(w, v3(x, 0.36, 1.02), (0.045, 0.36, 0.045), BEAM, ch=0.01)
        sphere(w, v3(x, 0.76, 1.02), 0.05, BEAM, 8)
        box(w, v3(x, 0.27, 0), (0.025, 0.09, 1.0), shade(BEAM, 1.15), ch=0.008)
    box(w, v3(0, 1.08, -1.02), (0.8, 0.045, 0.028), shade(BEAM, 1.1), ch=0.01)
    box(w, v3(0, 0.5, -1.02), (0.8, 0.045, 0.028), shade(BEAM, 1.1), ch=0.01)
    for i in range(9):
        lathe(w, [(0.014, 0.54), (0.022, 0.66), (0.013, 0.78), (0.024, 0.92), (0.014, 1.04)], 6, shade(BEAM, 1.3), at=(-0.66 + i * 0.165, 0, -1.02))
    box(w, v3(0, 0.56, 1.02), (0.8, 0.045, 0.028), shade(BEAM, 1.1), ch=0.01)
    box(w, v3(0, 0.3, 1.02), (0.8, 0.13, 0.018), shade(WARM, 0.85), ch=0.008)
    box(w, v3(0, 0.26, 0), (0.78, 0.02, 0.98), shade(BEAM, 0.8))
    cushion(s, (0, 0.38, 0), (0.79, 0.12, 0.99), LINEN, puff=0.16)
    # blanket: over the lower two thirds, hanging down the sides, turned back at the top, with soft folds
    def P(u, v):
        x = (u - 0.5) * 2
        k = abs(x)
        top, drop = 0.80, 0.3
        z = -0.32 + v * 1.3
        crown = 0.525 + 0.012 * math.sin(v * 7 + u * 3) + 0.008 * math.sin(u * 17)
        if k < 0.72:
            return v3(x / 0.72 * (top - 0.03), crown, z)
        t = (k - 0.72) / 0.28
        return v3(math.copysign(top - 0.03 + 0.05 * math.sin(min(1, t * 2) * math.pi / 2) + 0.012 * math.sin(v * 26) * t, x), crown - drop * t ** 1.25, z)
    band = lambda u, v: PAINT_WHITE if not (0.12 < v < 0.16 or 0.2 < v < 0.23 or 0.8 < v < 0.84 or 0.88 < v < 0.91) else shade(PAINT_WHITE, 0.62)
    sheet(p, P, 30, 34, band)
    sheet(s, lambda u, v: P(u, v * 0.14 - 0.03) + UP * 0.018, 30, 4, LINEN)
    for x in (-0.39, 0.39):
        cushion(s, (x, 0.585, -0.72), (0.33, 0.085, 0.2), LINEN, M=rot_x(0.22), puff=0.5)
    cushion(p, (0.05, 0.63, -0.5), (0.2, 0.07, 0.15), shade(PAINT_WHITE, 0.9), M=rot_x(0.5), puff=0.45)
    out(emit, 'bBed', tri_planks=w, solid=s, paint=p)


def table(emit):
    """Dining table 1.5 x 0.85, top at 0.75, laid for tea."""
    w, s = MB(), MB()
    for i in range(6):
        box(w, v3(0, 0.735, -0.355 + i * 0.142), (0.75, 0.018, 0.0695), shade(WARM, 0.88 + 0.05 * ((i * 5) % 3)), top_col=shade(WHITE, 0.92 + 0.04 * ((i * 5) % 3)), ch=0.005)
    for x in (-0.66, 0.66):
        for z in (-0.34, 0.34):
            leg(w, x, z, 0.715, 0.036)
    for z in (-0.34, 0.34):
        box(w, v3(0, 0.665, z), (0.63, 0.045, 0.012), BEAM, ch=0.004)
    for x in (-0.66, 0.66):
        box(w, v3(x, 0.665, 0), (0.012, 0.045, 0.31), BEAM, ch=0.004)
    y = 0.753
    lathe(s, [(0.0, 0.004), (0.07, 0.0), (0.12, 0.035), (0.17, 0.075), (0.163, 0.076), (0.11, 0.04), (0.0, 0.018)], 18, hexc('#7f9fb0'), at=(0.0, y, 0.02), cols=[hexc('#5c7f93')] * 3 + [hexc('#e9e2d2')] * 4)
    for a, r, c in ((0.3, 0.07, '#e8892c'), (2.2, 0.075, '#e0a53a'), (4.1, 0.07, '#d9572f'), (5.4, 0.05, '#b6c24a')):
        sphere(s, v3(math.cos(a) * r, y + 0.075, 0.02 + math.sin(a) * r), 0.048, hexc(c), 10)
    sphere(s, v3(0, y + 0.12, 0.02), 0.046, hexc('#e8892c'), 10)
    for x, z in ((-0.45, 0.2), (0.45, -0.2)):
        lathe(s, [(0.0, 0.0), (0.06, 0.002), (0.095, 0.014), (0.09, 0.016), (0.0, 0.008)], 16, LINEN, at=(x, y, z))
        lathe(s, [(0.024, 0.01), (0.036, 0.03), (0.042, 0.075), (0.038, 0.075), (0.03, 0.03), (0.0, 0.02)], 12, hexc('#c96f4a'), at=(x, y, z))
        lathe(s, [(0.038, 0.063), (0.0, 0.063)], 12, hexc('#6b3f22'), at=(x, y, z))
        torus(s, (x + 0.052, y + 0.045, z), 0.019, 0.0055, hexc('#c96f4a'), 10, 5, M=rot_x(math.pi / 2))
    out(emit, 'bTable', tri_planks=w, solid=s)


def chair(emit):
    """Ladder-back chair, woven seat at 0.45."""
    w, s = MB(), MB()
    for x in (-0.19, 0.19):
        leg(w, x, 0.19, 0.43, 0.022)
        tube(w, [v3(x, 0, -0.2), v3(x, 0.45, -0.19), v3(x * 1.02, 0.72, -0.215), v3(x * 1.05, 0.96, -0.265)], [0.018, 0.022, 0.02, 0.015], 8, [BEAM] * 4, [(0, 0)] * 4)
        for y in (0.13, 0.27):
            cylinder(w, v3(x, y, -0.19), v3(x, y, 0.19), 0.011, 0.011, 6, BEAM)
    for y in (0.16, 0.3):
        cylinder(w, v3(-0.19, y, 0.19), v3(0.19, y, 0.19), 0.011, 0.011, 6, BEAM)
    for k, y in enumerate((0.6, 0.74, 0.88)):
        sheet(w, lambda u, v, y=y: v3(-0.19 + 0.38 * u, y + 0.055 * v + 0.012 * math.sin(math.pi * u) * v, -0.2 - (y - 0.45) * 0.12 - 0.02 * math.sin(math.pi * u) + 0.008), 6, 2, shade(BEAM, 1.2))
        sheet(w, lambda u, v, y=y: v3(-0.19 + 0.38 * u, y + 0.055 * v + 0.012 * math.sin(math.pi * u) * v, -0.2 - (y - 0.45) * 0.12 - 0.02 * math.sin(math.pi * u) - 0.008), 6, 2, shade(BEAM, 1.0), flip=True)
    # rush seat: four triangles of cords that meet in the middle
    n = 10
    for q in range(4):
        M = rot_y(q * math.pi / 2)
        for i in range(n):
            d = 0.205 * (i + 0.5) / n
            a, b = M @ v3(-d, 0, d), M @ v3(d, 0, d)
            y = 0.448 + 0.004 * (i / n)
            cylinder(s, v3(a[0], y, a[2]), v3(b[0], y, b[2]), 0.0125, 0.0125, 5, shade(hexc('#c9a869'), 0.86 + 0.12 * (i % 2)), cap=False)
    out(emit, 'bChair', tri_planks=w, solid=s)


def armchair(emit):
    """Rattan armchair with cushions; seat at 0.44."""
    s, p = MB(), MB()
    cane = hexc('#c79a5f')
    R = 0.36
    def ring(y, r0, a0, a1, rad, n=18, lift=0.0):
        pts = [v3(math.sin(a) * r0, y + lift * (1 - math.cos(a)) / 2 * 1.0, math.cos(a) * r0 * 0.95) for a in [a0 + (a1 - a0) * i / n for i in range(n + 1)]]
        tube(s, pts, [rad] * (n + 1), 7, [shade(cane, 0.92 + 0.08 * (i % 2)) for i in range(n + 1)], [(0, 0)] * (n + 1))
    full = (0.0, math.tau)
    ring(0.03, R * 0.86, *full, 0.018)
    ring(0.36, R, *full, 0.02)
    ring(0.6, R * 1.05, 0.95, math.tau - 0.95, 0.02, lift=0.36)
    for i in range(26):                                 # upright canes from the foot to the seat, crossing
        a = i * math.tau / 26
        b = a + (0.24 if i % 2 else -0.24)
        cylinder(s, v3(math.sin(a) * R * 0.86, 0.03, math.cos(a) * R * 0.82), v3(math.sin(b) * R, 0.36, math.cos(b) * R * 0.95), 0.007, 0.007, 5, shade(cane, 0.85 + 0.1 * (i % 3)))
    for i in range(21):                                 # and the back
        a = 0.95 + (math.tau - 1.9) * i / 20
        top = 0.6 + 0.36 * (1 - math.cos(a)) / 2
        cylinder(s, v3(math.sin(a) * R, 0.36, math.cos(a) * R * 0.95), v3(math.sin(a) * R * 1.05, top, math.cos(a) * R * 0.9975), 0.007, 0.007, 5, shade(cane, 0.85 + 0.1 * (i % 3)))
    lathe(s, [(0.0, 0.352), (R, 0.352), (R, 0.366), (0.0, 0.366)], 20, shade(cane, 0.8))
    cushion(p, (0, 0.405, 0.015), (0.3, 0.05, 0.3), PAINT_WHITE, puff=0.6)
    cushion(p, (0, 0.63, -0.21), (0.21, 0.19, 0.07), shade(PAINT_WHITE, 0.94), M=rot_x(-0.22), puff=0.5)
    out(emit, 'bArmchair', solid=s, paint=p)


def shelf(emit):
    """Open shelves 1.2 wide, 1.9 high: books, a ship in a bottle's place, shells and a plant."""
    w, s = MB(), MB()
    rng = random.Random(8)
    for x in (-0.58, 0.58):
        box(w, v3(x, 0.95, 0), (0.02, 0.95, 0.16), BEAM, ch=0.006)
    box(w, v3(0, 0.95, -0.15), (0.565, 0.95, 0.008), shade(WARM, 0.62))
    ys = [0.08, 0.5, 0.9, 1.3, 1.66]
    for y in ys + [1.89]:
        box(w, v3(0, y, 0), (0.565 if y < 1.8 else 0.62, 0.014, 0.158 if y < 1.8 else 0.175), shade(BEAM, 1.2), ch=0.005)
    cols = [hexc(c) for c in ('#8c3b32', '#2f5d6b', '#d9b66a', '#4b6b46', '#e7dcc4', '#6d4a6b', '#b8653f', '#35485e')]
    for y, spans in ((0.514, [(-0.54, 0.1)]), (0.914, [(-0.12, 0.52)]), (1.314, [(-0.54, -0.1)]), (0.094, [(-0.3, 0.52)])):
        for a, b in spans:
            x = a
            while x < b - 0.05:
                t, h, d = rng.uniform(0.018, 0.045), rng.uniform(0.2, 0.3), rng.uniform(0.09, 0.115)
                c = rng.choice(cols)
                lean = 0.0 if rng.random() < 0.85 else 0.12
                box(s, v3(x + t / 2 + lean * h / 2, y + h / 2, 0.02), (t / 2 - 0.001, h / 2, d), c, M=rot_z(-lean), ch=0.002)
                box(s, v3(x + t / 2 + lean * h * 0.75, y + h * 0.78, 0.021), (t / 2 + 0.0002, 0.008, d + 0.0006), shade(BRASS, 1.1), M=rot_z(-lean), ch=0)
                x += t + lean * h * 0.9
    # little boat on the third shelf
    y = 0.914
    tube(s, [v3(-0.47, y + 0.05, 0.02), v3(-0.42, y + 0.035, 0.02), v3(-0.34, y + 0.03, 0.02), v3(-0.25, y + 0.035, 0.02), v3(-0.2, y + 0.055, 0.02)], [0.008, 0.03, 0.036, 0.03, 0.005], 8, [hexc('#8c3b32')] * 5, [(0, 0)] * 5)
    cylinder(w, v3(-0.34, y + 0.03, 0.02), v3(-0.34, y + 0.3, 0.02), 0.005, 0.004, 5, BEAM)
    for sgn, a, b in ((1, 0.12, 0.27), (-1, 0.1, 0.23)):
        for fl in (False, True):
            ids = [s.add(q, v3(0, 0, -1 if fl else 1), LINEN) for q in (v3(-0.34 + sgn * 0.008, y + 0.08, 0.021), v3(-0.34 + sgn * a, y + 0.09, 0.021), v3(-0.34 + sgn * 0.008, y + b, 0.021))]
            s.tri(*(ids if (sgn > 0) != fl else ids[::-1]))
    # shells, a jar, a pot with a trailing plant
    for k, (x, r, c) in enumerate(((0.24, 0.045, '#f0d3b8'), (0.35, 0.035, '#e9b7a1'), (0.45, 0.05, '#f6ead6'))):
        lathe(s, [(0.0, 0.0), (r * 0.7, 0.003), (r, r * 0.35), (r * 0.75, r * 0.8), (r * 0.42, r * 1.15), (r * 0.2, r * 1.5), (0.0, r * 1.7)], 10, hexc(c), at=(x, 0.514, 0.03), M=rot_z(0.5 * (1 - k)))
    lathe(s, [(0.05, 0.0), (0.066, 0.05), (0.066, 0.13), (0.04, 0.17), (0.046, 0.185), (0.036, 0.185)], 14, hexc('#6fa3a0'), at=(0.05, 1.314, 0.02))
    lathe(s, [(0.055, 0.0), (0.075, 0.12), (0.08, 0.125), (0.066, 0.125), (0.0, 0.1)], 14, CLAY, at=(0.36, 1.314, 0.02))
    for i in range(16):
        a = i * 2.4
        b = v3(0.36 + 0.03 * math.cos(a), 1.43, 0.02 + 0.03 * math.sin(a))
        leaf(s, b, b + v3(0.13 * math.cos(a), 0.09 - 0.2 * (i % 3) / 2, 0.1 * abs(math.sin(a)) + 0.02), 0.02, LEAF if i % 2 else LEAF2, 0.5, 4)
    for x, c in ((-0.35, '#d8c39a'), (0.3, '#c9ad7c')):      # baskets at the top
        lathe(s, [(0.12, 0.0), (0.14, 0.06), (0.145, 0.13), (0.13, 0.13), (0.12, 0.03), (0.0, 0.02)], 14, hexc(c), at=(x, 1.674, 0.0), cols=[shade(hexc(c), 0.8), hexc(c), shade(hexc(c), 0.9), hexc(c), shade(hexc(c), 0.6), shade(hexc(c), 0.5)])
    out(emit, 'bShelf', tri_planks=w, solid=s)


def dresser(emit):
    """Chest of drawers with a round mirror; 1.1 wide."""
    w, s, p = MB(), MB(), MB()
    box(p, v3(0, 0.45, -0.01), (0.53, 0.35, 0.21), PAINT_WHITE, ch=0.01)
    box(w, v3(0, 0.815, 0), (0.57, 0.017, 0.245), WARM, top_col=WHITE, ch=0.008)
    for x in (-0.48, 0.48):
        for z in (-0.17, 0.16):
            leg(w, x, z, 0.1, 0.03)
    for j, (y, h) in enumerate(((0.24, 0.1), (0.46, 0.1), (0.68, 0.09))):
        for x in ((-0.262, 0.262) if j == 2 else (0.0,)):
            hw = 0.25 if j == 2 else 0.512
            box(p, v3(x, y, 0.205), (hw - 0.006, h, 0.012), shade(PAINT_WHITE, 0.96), ch=0.008)
            box(p, v3(x, y, 0.217), (hw - 0.04, h - 0.035, 0.004), shade(PAINT_WHITE, 0.9), ch=0.003)
            for k in ((x,) if j == 2 else (-0.26, 0.26)):
                sphere(s, v3(k, y, 0.235), 0.016, BRASS, 8)
    for x in (-0.3, 0.3):
        box(w, v3(x, 1.1, -0.16), (0.018, 0.27, 0.018), BEAM, ch=0.005)
    M = rot_x(math.pi / 2 - 0.08)
    torus(w, (0, 1.3, -0.15), 0.3, 0.024, shade(BEAM, 1.2), 28, 8, M=M)
    lathe(s, [(0.29, 0.0), (0.0, 0.0)], 28, hexc('#cfe0e4'), at=(0, 1.3, -0.145), M=M, cols=[hexc('#b4ccd3'), hexc('#eef6f6')])
    lathe(s, [(0.0, -0.012), (0.29, -0.012)], 28, shade(BEAM, 0.7), at=(0, 1.3, -0.15), M=M)
    lathe(s, [(0.035, 0.0), (0.05, 0.05), (0.022, 0.11), (0.03, 0.14), (0.02, 0.14)], 12, hexc('#5c8fa0'), at=(-0.4, 0.832, 0.02))
    for i in range(7):
        a = i * 0.9
        tip = v3(-0.4 + 0.09 * math.cos(a), 1.18 + 0.05 * math.sin(i * 2.1), 0.02 + 0.09 * math.sin(a))
        tube(s, [v3(-0.4, 0.95, 0.02), (v3(-0.4, 1.02, 0.02) + tip) / 2, tip], [0.003, 0.003, 0.002], 4, [LEAF] * 3, [(0, 0)] * 3)
        sphere(s, tip, 0.024, hexc(('#f3c5cf', '#f7f0e4', '#e98f7a')[i % 3]), 7, squash=(1, 0.7, 1))
    box(s, v3(0.33, 0.855, 0.03), (0.09, 0.022, 0.06), hexc('#8c5a3c'), M=rot_y(0.2), ch=0.006)
    out(emit, 'bDresser', tri_planks=w, solid=s, paint=p)


def kitchen(emit):
    """Kitchen counter 1.8 wide with a clay stove, a basin, pans on a rail. Top at 0.9."""
    w, s, p, g = MB(), MB(), MB(), MB()
    box(p, v3(0, 0.47, -0.01), (0.88, 0.39, 0.27), PAINT_WHITE, ch=0.01)
    box(w, v3(0, 0.05, -0.02), (0.86, 0.05, 0.24), shade(BEAM, 0.6))
    box(w, v3(0, 0.885, 0), (0.92, 0.025, 0.31), WARM, top_col=WHITE, ch=0.01)
    for i, x in enumerate((-0.66, -0.22, 0.22, 0.66)):
        box(p, v3(x, 0.42, 0.262), (0.205, 0.3, 0.012), shade(PAINT_WHITE, 0.97), ch=0.007)
        box(p, v3(x, 0.42, 0.274), (0.15, 0.245, 0.004), shade(PAINT_WHITE, 0.9), ch=0.003)
        box(p, v3(x, 0.79, 0.262), (0.205, 0.05, 0.012), shade(PAINT_WHITE, 0.95), ch=0.006)
        sphere(s, v3(x, 0.79, 0.285), 0.013, BRASS, 8)
        sphere(s, v3(x + (0.15 if i % 2 == 0 else -0.15), 0.6, 0.285), 0.013, BRASS, 8)
    # stove: a clay block with an iron plate, embers in its mouth, a kettle on top
    box(s, v3(-0.5, 0.965, 0), (0.27, 0.06, 0.22), CLAY, ch=0.02)
    box(s, v3(-0.5, 1.03, 0), (0.24, 0.008, 0.19), IRON, ch=0.004)
    box(s, v3(-0.5, 0.965, 0.214), (0.13, 0.035, 0.008), hexc('#1d1613'), ch=0)
    for i in range(6):
        sphere(g, v3(-0.59 + i * 0.036, 0.943 + 0.006 * (i % 2), 0.215), 0.014, hexc(('#ff7a2a', '#ffb347', '#e8431c')[i % 3]), 5)
    lathe(s, [(0.07, 0.0), (0.095, 0.02), (0.1, 0.07), (0.075, 0.12), (0.035, 0.135), (0.03, 0.145), (0.0, 0.16)], 14, hexc('#3f7f86'), at=(-0.58, 1.038, 0.0))
    tube(s, [v3(-0.5, 1.09, 0), v3(-0.455, 1.12, 0), v3(-0.44, 1.16, 0)], [0.016, 0.012, 0.009], 6, [hexc('#3f7f86')] * 3, [(0, 0)] * 3)
    tube(s, [v3(-0.65, 1.15, 0), v3(-0.62, 1.22, 0), v3(-0.54, 1.22, 0), v3(-0.51, 1.15, 0)], [0.007] * 4, 6, [WOOD_DARK] * 4, [(0, 0)] * 4)
    lathe(s, [(0.1, 0.0), (0.12, 0.02), (0.125, 0.09), (0.118, 0.09), (0.11, 0.02), (0.0, 0.015)], 16, IRON, at=(-0.36, 1.038, 0.0))
    lathe(s, [(0.116, 0.071), (0.0, 0.071)], 16, hexc('#d98a3d'), at=(-0.36, 1.038, 0.0))
    # basin and jug
    lathe(s, [(0.1, 0.0), (0.17, 0.05), (0.2, 0.09), (0.19, 0.09), (0.15, 0.045), (0.0, 0.02)], 20, LINEN, at=(0.2, 0.91, 0.0))
    lathe(s, [(0.176, 0.071), (0.0, 0.071)], 20, hexc('#7fc4cc'), at=(0.2, 0.91, 0.0))
    lathe(s, [(0.05, 0.0), (0.075, 0.05), (0.07, 0.13), (0.04, 0.18), (0.05, 0.22), (0.04, 0.22)], 14, hexc('#5c8fa0'), at=(0.5, 0.91, -0.1))
    torus(s, (0.57, 1.04, -0.1), 0.04, 0.008, hexc('#5c8fa0'), 12, 5, M=rot_x(math.pi / 2))
    box(w, v3(0.66, 0.92, 0.08), (0.14, 0.01, 0.1), shade(WARM, 0.9), M=rot_y(0.15), ch=0.004)      # board, bread and knife
    cushion(s, (0.65, 0.965, 0.07), (0.09, 0.038, 0.05), hexc('#c98a4b'), M=rot_y(0.3), puff=0.8)
    # splash board, rail with pans and a towel
    box(w, v3(0, 1.17, -0.275), (0.9, 0.26, 0.014), shade(WARM, 0.8), ch=0.006)
    box(w, v3(0, 1.45, -0.2), (0.92, 0.014, 0.1), BEAM, ch=0.006)
    cylinder(s, v3(-0.84, 1.36, -0.235), v3(0.84, 1.36, -0.235), 0.007, 0.007, 6, IRON)
    for x, r, c in ((-0.12, 0.085, '#b4683a'), (0.1, 0.07, '#b4683a'), (0.3, 0.06, '#3b3d40')):
        cylinder(s, v3(x, 1.36, -0.235), v3(x, 1.27, -0.24), 0.006, 0.008, 5, IRON)
        lathe(s, [(0.0, 0.0), (r * 0.85, 0.002), (r, 0.03), (r * 0.94, 0.03), (0.0, 0.012)], 16, hexc(c), at=(x, 1.27 - r, -0.25), M=rot_x(math.pi / 2))
    for fl in (False, True):
        sheet(s, lambda u, v: v3(0.55 + 0.16 * u, 1.365 - 0.32 * v, -0.222 + 0.008 * math.sin(u * 9) - (0.003 if fl else 0)), 8, 5, lambda u, v: hexc('#c8553d') if 0.75 < v < 0.85 else LINEN, flip=not fl)
    for i, (x, c) in enumerate(((-0.72, '#d9b66a'), (-0.57, '#8c3b32'), (-0.42, '#e7dcc4'), (0.42, '#4b6b46'), (0.6, '#d98a3d'), (0.75, '#6fa3a0'))):
        lathe(s, [(0.045, 0.0), (0.052, 0.015), (0.052, 0.1), (0.04, 0.115)], 12, hexc(c), at=(x, 1.464, -0.2))
        lathe(s, [(0.044, 0.113), (0.044, 0.135)], 12, WOOD_DARK, at=(x, 1.464, -0.2), cap=True)
    out(emit, 'bKitchen', tri_planks=w, solid=s, paint=p, glow=g)


def rug(emit):
    """Round woven rug, 2 m across."""
    p, s = MB(), MB()
    rings = [(0.0, 0), (0.16, 0), (0.17, 1), (0.3, 1), (0.31, 0), (0.44, 0), (0.45, 2), (0.6, 2), (0.61, 0), (0.7, 0), (0.71, 1), (0.8, 1), (0.81, 0), (0.93, 0)]
    pal = [LINEN, PAINT_WHITE, shade(PAINT_WHITE, 0.7)]
    n = 48
    for (r0, k0), (r1, k1) in zip(rings, rings[1:]):
        if k0 != k1:
            continue
        tgt = s if k0 == 0 else p
        lathe(tgt, [(r1, 0.012), (r0, 0.013)], n, pal[k0])
    lathe(s, [(0.95, 0.0), (0.95, 0.008), (0.925, 0.0125)], n, shade(LINEN, 0.85))
    for i in range(72):
        a = i * math.tau / 72
        d = v3(math.cos(a), 0, math.sin(a))
        t = v3(-d[2], 0, d[0]) * 0.012
        ids = [s.add(q, UP, shade(LINEN, 0.9)) for q in (d * 0.945 - t + UP * 0.006, d * 0.945 + t + UP * 0.006, d * 1.0 + t * 1.5 + UP * 0.004, d * 1.0 - t * 1.5 + UP * 0.004)]
        s.quad(*ids[::-1])
    out(emit, 'bRug', paint=p, solid=s)


def lamp(emit):
    """Standing lantern, 1.55 m: a bent cane with a paper globe."""
    w, s, g = MB(), MB(), MB()
    lathe(w, [(0.15, 0.0), (0.16, 0.02), (0.13, 0.045), (0.04, 0.06)], 16, BEAM, cap=True)
    pts = [v3(0, 0.05, 0), v3(-0.02, 0.6, 0), v3(-0.02, 1.15, 0), v3(0.03, 1.5, 0), v3(0.15, 1.66, 0), v3(0.27, 1.62, 0)]
    tube(w, pts, [0.018, 0.017, 0.016, 0.014, 0.012, 0.009], 8, [shade(BEAM, 1.2)] * 6, [(0, 0)] * 6)
    cylinder(s, v3(0.27, 1.62, 0), v3(0.27, 1.5, 0), 0.004, 0.004, 4, ROPE)
    prof = [(0.05, 1.12), (0.12, 1.15), (0.165, 1.22), (0.175, 1.3), (0.165, 1.38), (0.12, 1.46), (0.05, 1.5)]
    lathe(g, prof, 18, hexc('#ffe2a8'), at=(0.27, 0, 0), cols=[hexc('#ffcf85'), hexc('#ffdf9f'), hexc('#fff0c8'), hexc('#fff4d6'), hexc('#fff0c8'), hexc('#ffdf9f'), hexc('#ffcf85')])
    for r, y in prof:
        torus(s, (0.27, y, 0), r + 0.002, 0.004, shade(ROPE, 0.8), 18, 4)
    for y in (1.12, 1.5):
        lathe(w, [(0.055, -0.012), (0.055, 0.012)], 12, BEAM, at=(0.27, y, 0), cap=True)
    out(emit, 'bLamp', tri_planks=w, solid=s, glow=g)


def plant(emit):
    """A broad-leaved plant in a clay pot, 1.2 m."""
    s = MB()
    rng = random.Random(3)
    lathe(s, [(0.13, 0.0), (0.17, 0.15), (0.2, 0.3), (0.215, 0.305), (0.215, 0.35), (0.19, 0.35), (0.175, 0.3), (0.0, 0.29)], 20, CLAY, cols=[shade(CLAY, 0.85), CLAY, CLAY, shade(CLAY, 1.1), shade(CLAY, 1.1), CLAY, hexc('#3c2c20'), hexc('#3c2c20')])
    for i in range(17):
        a = i * 2.399
        t = i / 16
        r, h = 0.42 - 0.22 * t, 0.55 + 0.62 * t
        stem = v3(math.cos(a) * r * 0.5, 0.3 + (h - 0.3) * 0.72, math.sin(a) * r * 0.5)
        root = v3(math.cos(a) * 0.05, 0.29, math.sin(a) * 0.05)
        tube(s, [root, (root + stem) / 2 + UP * 0.05, stem], [0.009, 0.007, 0.005], 5, [LEAF] * 3, [(0, 0)] * 3)
        d = v3(math.cos(a), 0, math.sin(a))
        leaf(s, stem, stem + d * (0.3 + 0.08 * rng.random()) + UP * (0.02 + 0.12 * t - 0.06), 0.085, mix(LEAF, LEAF2, rng.random()), 0.3, 6)
    out(emit, 'bPlant', solid=s)


def bench(emit):
    """The builder's bench on the plot: a plan held down by a mallet, a saw, planks and a barrel of nails. 1.9 wide, top at 0.86."""
    w, s = MB(), MB()
    for i in range(4):
        box(w, v3(0, 0.835, -0.27 + i * 0.18), (0.95, 0.025, 0.087), shade(WARM, 0.85 + 0.05 * (i % 2)), top_col=shade(WHITE, 0.92), ch=0.007)
    for x in (-0.8, 0.8):
        for z in (-0.28, 0.28):
            box(w, v3(x, 0.4, z * 1.1), (0.045, 0.41, 0.045), BEAM, M=rot_x(0.07 * (1 if z < 0 else -1)), ch=0.01)
        box(w, v3(x, 0.2, 0), (0.03, 0.04, 0.3), BEAM, ch=0.008)
    box(w, v3(0, 0.22, 0), (0.8, 0.018, 0.24), shade(WARM, 0.75), ch=0.006)
    sheet(s, lambda u, v: v3(-0.55 + 0.72 * u, 0.863 + 0.03 * max(0, u - 0.86) * 6 * (u - 0.86) * 10 + 0.02 * max(0, 0.12 - u) * 8, -0.22 + 0.5 * v), 14, 3, hexc('#3d6f9c'))
    for (x0, z0, x1, z1) in ((0.2, 0.75, 0.8, 0.75), (0.2, 0.75, 0.2, 0.4), (0.8, 0.75, 0.8, 0.4), (0.12, 0.42, 0.5, 0.12), (0.5, 0.12, 0.88, 0.42), (0.12, 0.42, 0.88, 0.42), (0.44, 0.75, 0.44, 0.55), (0.56, 0.75, 0.56, 0.55), (0.44, 0.55, 0.56, 0.55)):
        a, b = v3(-0.55 + 0.72 * x0, 0.8665, -0.22 + 0.5 * z0), v3(-0.55 + 0.72 * x1, 0.8665, -0.22 + 0.5 * z1)
        cylinder(s, a, b, 0.0032, 0.0032, 4, WHITE)
    box(w, v3(0.02, 0.9, -0.12), (0.035, 0.035, 0.07), shade(BEAM, 1.2), M=rot_y(0.5), ch=0.01)      # mallet
    cylinder(w, v3(0.02, 0.9, -0.12), v3(0.21, 0.885, 0.23), 0.012, 0.014, 7, WARM)
    M = rot_y(-0.35)                                                        # saw
    blade = [(-0.24, 0.0), (0.2, -0.035), (0.2, 0.055), (-0.24, 0.028)]
    ids = [s.add(M @ v3(x, 0, z) + v3(0.62, 0.868, 0.02), UP, hexc('#c3c9cc')) for x, z in blade]
    s.quad(*ids[::-1])
    box(w, M @ v3(0.27, 0.008, 0.01) + v3(0.62, 0.868, 0.02), (0.065, 0.012, 0.045), shade(BEAM, 1.1), M=M, ch=0.006)
    rng = random.Random(2)
    for i in range(9):                                                     # planks beside it
        lvl, k = divmod(i, 3)
        box(w, v3(1.55 + 0.23 * k + rng.uniform(-0.02, 0.02), 0.05 + lvl * 0.065, rng.uniform(-0.08, 0.08)), (0.105, 0.028, 1.15), shade(WARM, rng.uniform(0.8, 1.0)), top_col=shade(WHITE, 0.95), M=rot_y(rng.uniform(-0.03, 0.03)), ch=0.007)
    lathe(w, [(0.17, 0.0), (0.205, 0.12), (0.21, 0.24), (0.2, 0.36), (0.17, 0.46), (0.15, 0.46), (0.16, 0.4), (0.0, 0.4)], 14, shade(WARM, 0.85), at=(-1.35, 0, 0.1))
    for y in (0.1, 0.34):
        torus(s, (-1.35, y, 0.1), 0.206, 0.009, IRON, 18, 5)
    for i in range(26):
        a, r = rng.uniform(0, 6.28), rng.uniform(0, 0.13)
        p0 = v3(-1.35 + r * math.cos(a), 0.41, 0.1 + r * math.sin(a))
        cylinder(s, p0, p0 + v3(rng.uniform(-0.05, 0.05), rng.uniform(0.0, 0.03), rng.uniform(-0.05, 0.05)), 0.004, 0.002, 4, hexc('#9aa1a5'))
    out(emit, 'bBench', tri_planks=w, solid=s)


def build_kit(emit):
    floor(emit); posts(emit); stairs(emit); walls(emit); roofs(emit)
    for f in (bed, table, chair, armchair, shelf, dresser, kitchen, rug, lamp, plant, bench):
        f(emit)
    from trade_items import build_trade
    build_trade(emit, out)
