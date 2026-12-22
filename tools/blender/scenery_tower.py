"""Measures of the watchtower (its model is in wood_tower.py; src/world/Tower.ts repeats what the game needs), and the squared beam and
the balustrade that other set pieces are built with."""
import math
import random

import numpy as np
from kit import MB, UP, box, cylinder, hexc, norm, rot_y, rot_z, shade, v3
from scenery_beach import HARD, out
from skit import DARK, IRON, PAINT_WHITE, RED, ROPE, WARM, WHITE, lathe, rope, sheet, sphere

LEG = 2.6                 # the four corner posts stand at (±LEG, ±LEG)
IN, OUT = 1.42, 2.45      # the stairs run between these two distances from the middle
FLIGHT, FLIGHTS = 1.6, 6  # rise of one flight, how many
DECK = FLIGHT * FLIGHTS
HALF = 3.0                # half the top deck
BASE = 3.2                # half the foot platform
CORNERS = [(-1, -1), (-1, 1), (1, 1), (1, -1)]
GOLD = hexc('#c99a3f')


def beam(mb, a, b, hw, hh, col, ch=None):
    """Squared timber from a to b: hw half its width (level), hh half its depth."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    d = b - a
    L = float(np.linalg.norm(d))
    d = d / L
    side = v3(1, 0, 0) if abs(d[1]) > 0.95 else norm(np.cross(UP, d))
    up = np.cross(d, side)
    box(mb, (a + b) / 2, (hw, hh, L / 2), col, M=np.column_stack([side, up, d]), ch=ch)


def balustrade(mb, a, b, col=WARM, posts=(True, True), step=0.2, h=0.98):
    """Handrail, bottom rail and square pickets along a line that may climb. a, b: points on the floor."""
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    L = float(np.linalg.norm((b - a) * v3(1, 0, 1)))
    beam(mb, a + UP * h, b + UP * h, 0.05, 0.03, col)
    beam(mb, a + UP * (h - 0.1), b + UP * (h - 0.1), 0.022, 0.035, shade(col, 0.82), ch=0)
    beam(mb, a + UP * 0.14, b + UP * 0.14, 0.022, 0.035, shade(col, 0.82), ch=0)
    n = max(2, round(L / step))
    for i in range(1, n):
        p = a + (b - a) * i / n
        box(mb, p + UP * (0.14 + h - 0.1) / 2, (0.014, (h - 0.26) / 2 + 0.01, 0.014), shade(col, 0.9 + 0.12 * ((i * 7) % 3) / 2), ch=0)
    for end, on in ((a, posts[0]), (b, posts[1])):
        if on:
            box(mb, end + UP * 0.53, (0.05, 0.58, 0.05), shade(DARK, 1.25))
            box(mb, end + UP * 1.13, (0.065, 0.02, 0.065), col, ch=0)
