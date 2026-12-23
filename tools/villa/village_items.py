"""Things made for the residents' village (own kit: `build_kit.py --own village`). Names begin with `v_`."""
import math
import random

from kit import item, variant  # noqa: F401


def bloom(k, x, y, z, r, petal, rnd, n=5, eye='lemon'):
    """A small open flower that looks up and a little to one side."""
    a0, tx, tz = rnd.random() * 6.28, rnd.uniform(-0.5, 0.5), rnd.uniform(-0.1, 0.8)
    for i in range(n):
        a, b, c = a0 + i * 2 * math.pi / n, a0 + (i + 0.42) * 2 * math.pi / n, a0 + (i - 0.42) * 2 * math.pi / n
        P = lambda q, w, up: (x + math.cos(q) * w, y + up - (math.cos(q) * tx + math.sin(q) * tz) * w, z + math.sin(q) * w)      # noqa: E731
        k.quad(P(a, 0.0, 0.0), P(c, r * 0.72, r * 0.2), P(a, r, r * 0.12), P(b, r * 0.72, r * 0.2), petal)
    k.ball(x, y + r * 0.1, z, r * 0.2, eye, seg=5)


def leaf(k, x, y, z, a, lean, L, w, mat='leaf'):
    """A pointed leaf that rises and bends over: two folded quads."""
    dx, dz, sx, sz = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
    P = lambda t, s, up: (x + dx * t * L + sx * s * w, y + up * L, z + dz * t * L + sz * s * w)                                 # noqa: E731
    h1, h2 = lean, lean * 1.15
    k.quad(P(0, 0, 0), P(0.5, -0.5, h1 + 0.08), P(1, 0, h2), P(0.5, 0, h1), mat)
    k.quad(P(0, 0, 0), P(0.5, 0, h1), P(1, 0, h2), P(0.5, 0.5, h1 + 0.08), mat)


@item('v_box_flowers')
def box_flowers(k, seed=1, petals=('petal_pink', 'petal_white', 'wool_red')):
    """What grows in half a metre of window box, some of it hanging over the edge."""
    rnd = random.Random(seed)
    for i in range(17):
        x, z = rnd.uniform(-0.24, 0.24), rnd.uniform(-0.07, 0.08)
        leaf(k, x, 0, z, rnd.random() * 6.28, rnd.uniform(0.5, 1.1), rnd.uniform(0.09, 0.15), 0.055, rnd.choice(('leaf', 'leaf_dark')))
    for i in range(5):                                             # trailing over the front
        x = rnd.uniform(-0.24, 0.24)
        for j in range(4):
            leaf(k, x + rnd.uniform(-0.02, 0.02), 0.02 - j * 0.055, 0.1 + 0.02 * min(j, 2), rnd.uniform(0.6, 2.5), -0.35, 0.075, 0.045, 'leaf')
    for i in range(9):
        front = i % 3 == 0
        bloom(k, rnd.uniform(-0.23, 0.23), rnd.uniform(0.0, 0.05) if front else rnd.uniform(0.1, 0.17), rnd.uniform(0.09, 0.13) if front else rnd.uniform(-0.06, 0.07), rnd.uniform(0.028, 0.04), rnd.choice(petals), rnd)


variant('v_box_flowers_b', 'v_box_flowers', seed=5, petals=('petal_white', 'lemon', 'petal_white'))
variant('v_box_flowers_c', 'v_box_flowers', seed=9, petals=('wool_blue', 'petal_white', 'petal_pink'))
