"""Lays out the roller coaster of the amusement park and writes src/world/park/track.gen.ts.

The fast part is made the way real ones are: not by drawing a curve, but by saying what the riders feel (how many g press them into
the seat, how fast they roll) and letting the train fly the path that follows. Whoever sits in it is never pushed sideways. The
curve is that of the riders' hearts; the rails lie HEART below it. Each element has a few numbers that are solved for so
that it ends at the height, pitch and heading it should. The rest (helix, brakes, station, lift) is drawn with arcs, leans as the forces
ask for, and closes the ring.

Run:  python tools/park/coaster.py [--plot out.png] [--ground heights.npy]
(heights.npy: 1025 x 1025 heights of the island, 1.5625 m apart from -800, to check the way against; both are only for looking.)
"""
import base64
import math
import os
import sys

import numpy as np
from scipy.optimize import least_squares

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../src/world/park/track.gen.ts')
CREST = (-283, 44.5, 345)                # where the first drop begins, heading north
LIFT_X, STATION_Z = -264, 272
RADIUS, BRAKES_Y = 12.5, 7.0              # of the helix, and how high it lets go
STATION_Y = 3.45                         # the riders' hearts while the train stands: rails 2.4
TOP = 46.0
CHAIN, BRAKED, CREEP = 4.6, 4.0, 2.6     # m/s up the lift, out of the brakes, off the platform
CENTRE = (-244, 25, 285)                 # the table counts from here
FINE = 400                               # steps of the table in a metre
G = 9.81
HEART = 1.05
DRAG, ROLLING = 0.00042, 0.011           # what the air and the wheels take: per metre of way, times v^2, and in g
DT = 0.02
Y = np.array([0.0, 1.0, 0.0])


def unit(v):
    return v / np.linalg.norm(v)


def heading(deg):
    """0 = north (-z), 90 = east (+x)."""
    a = math.radians(deg)
    return np.array([math.sin(a), 0, -math.cos(a)])


class Car:
    def __init__(self, P, T, U, v):
        self.P, self.T, self.U, self.v = map(np.array, (P, T, U, v))
        self.v = float(v)
        self.fn = float(U @ Y)
        self.w = 0.0

    def copy(self):
        c = Car(self.P, self.T, self.U, self.v)
        c.fn = self.fn
        return c

    def step(self, fn, w, dt=DT):
        R = np.cross(self.T, self.U)
        a = G * (fn * self.U - Y)
        a = a - (a @ self.T) * self.T
        T = unit(self.T + a / self.v * dt)
        P = self.P + (self.T + T) / 2 * self.v * dt
        U = self.U + w * R * dt
        U = unit(U - (U @ T) * T)
        v2 = self.v ** 2 - 2 * G * (P[1] - self.P[1]) - 2 * (DRAG * self.v ** 2 + ROLLING * G * abs(fn)) * self.v * dt
        self.P, self.T, self.U, self.v, self.fn = P, T, U, math.sqrt(max(v2, 1.0)), fn

    # what an element is judged by
    @property
    def pitch(self):
        return math.degrees(math.asin(np.clip(self.T[1], -1, 1)))

    @property
    def head(self):
        return math.degrees(math.atan2(self.T[0], -self.T[2]))

    @property
    def roll(self):
        """Lean to the right against level, degrees."""
        R0 = np.cross(self.T, Y)
        if np.linalg.norm(R0) < 1e-6:
            return 0.0
        R0 = unit(R0)
        U0 = np.cross(R0, self.T)
        return math.degrees(math.atan2(self.U @ R0, self.U @ U0))


def fly(car, moves, log=None):
    """moves: (seconds, g at the end, degrees rolled meanwhile, share of the time the change of g takes)."""
    for sec, g1, roll, *ease in moves:
        n = max(2, int(round(abs(sec) / DT)))
        dt = abs(sec) / n
        g0 = car.fn
        e = ease[0] if ease else 1.0
        for i in range(n):
            t = (i + 0.5) / n
            k = min(1.0, t / e)
            k = k * k * (3 - 2 * k)
            car.step(g0 + (g1 - g0) * k, math.radians(roll) * (1 - math.cos(math.tau * t)) / (sec if sec else 1), dt)
            if log is not None:
                log.append((car.P, car.T, car.U, car.v, car.fn))
    return car


def solve(car, make, x0, aim, log, name, lo=None, hi=None):
    """Find the numbers of an element (`make(x)` gives its moves) for which `aim(end, path)` is all zeros, fly it for good."""
    def miss(x):
        path = []
        try:
            end = fly(car.copy(), make(x), path)
        except Exception:
            return np.full(len(aim(car, [(car.P, car.T, car.U, car.v, car.fn)])), 1e3)
        return np.array(aim(end, path), float)
    lo = [0.32 if k is None else k for k in (lo or [None] * len(x0))]           # (no change of force is quicker than that)
    hi = hi or [np.inf] * len(x0)
    rng, r = np.random.default_rng(5), None
    for k in range(9):                   # from a few beginnings: the first that gets there will do
        x = np.array(x0, float) * (1 + (0.25 * rng.normal(size=len(x0)) if k else 0))
        x = np.clip(x, np.array(lo) + 1e-3, np.array(hi) - 1e-3)
        q = least_squares(miss, x, bounds=(lo, hi), x_scale=np.maximum(np.abs(x0), 0.1), diff_step=3e-3, max_nfev=60)
        if r is None or q.cost < r.cost:
            r = q
        if r.cost < 1e-3:
            break
    n0 = len(log)
    fly(car, make(r.x), log)
    part = log[n0:]
    ys = [p[0][1] for p in part]
    fs = [p[4] for p in part]
    print(f'{name:14s} x={np.round(r.x, 2)} miss={np.abs(r.fun).max():.2f}  P={np.round(car.P, 1)} head={car.head:.0f} pitch={car.pitch:.0f} roll={car.roll:.0f} v={car.v * 3.6:.0f} km/h  y {min(ys):.1f}..{max(ys):.1f}  g {min(fs):.1f}..{max(fs):.1f}  {len(part)and sum(np.linalg.norm(b[0]-a[0]) for a,b in zip(part,part[1:])):.0f} m')
    return car


def turned(path):
    """Degrees turned to the right over a path, counted on past a full turn."""
    h = np.unwrap([math.atan2(p[1][0], -p[1][2]) for p in path])
    return math.degrees(h[-1] - h[0])


def wrap(a):
    return (a + 180) % 360 - 180


def low(path):
    return min(p[0][1] for p in path)


def high(path):
    return max(p[0][1] for p in path)


def over(path, y):
    """How far a path dips below y."""
    return max(0.0, y - low(path))


def fast():
    """The part that is flown, from the crest to the last roll."""
    N, I = -np.inf, np.inf
    log = []
    c = Car(CREST, heading(0), Y, 6.5)

    def straight_down(e, p):
        return [(min(math.degrees(math.asin(q[1][1])) for q in p) + 84) / 5, e.pitch / 3, e.P[1] - 4.2]
    solve(c, lambda x: [(x[0], -.35, 0, .5), (x[1], .15, 0, 1), (x[2], 4.4, 0, .35), (x[3], 3.6, 0, 1)], [.9, .9, 1, .5],
          straight_down, log, 'drop')

    def round_once(e, p):
        up = math.degrees(np.unwrap([math.atan2(q[1][1], -q[1][2]) for q in p])[-1])
        return [(up - 360) / 5, e.P[1] - 5, e.P[0] + 290, wrap(e.head) / 5, wrap(e.roll) / 5]
    solve(c, lambda x: [(.5, x[6], 0), (x[0], 3.6, x[3], 1), (x[1], 2.4, x[4], 1), (x[1], 2.4, -x[4], 1), (x[2], 3.6, x[5], 1)],
          [.8, 1, 1.4, -3, -6, 0, 3.6], round_once, log, 'loop', [None, None, None, N, N, N, 2])

    def to_the_east(e, p):
        return [(turned(p) - 88) / 3, max(0, e.P[1] - 17.5) + min(0, e.P[1] - 14), (e.pitch - 2) / 4, wrap(e.roll) / 3, over(p, 4.5)]
    solve(c, lambda x: [(x[0], 3.5, 0, .6), (.7, x[3], x[1], 1), (x[2], x[3], 0, 1), (x[4], .9, -x[5], 1)], [.4, 90, .5, 2.8, 1, 115],
          to_the_east, log, 'climbing turn', [.35, 20, .32, 1.5, .7, 20], [2, 110, 4, 4.4, 2, 170])
    solve(c, lambda x: [(x[0], -.5, 0, .5), (x[1], 3.2, 0, .6), (.32, 3.2, 0), (x[2], -.6, 0, .6), (x[3], .8, 0, .8)], [.8, .5, .6, .8],
          lambda e, p: [low(p) - 10.5, e.P[1] - 13.5, (e.pitch + 3) / 3], log, 'hops', [.4] * 4, [2] * 4)
    solve(c, lambda x: [(.8, x[4], x[1], 1), (x[2], x[5], 0, 1), (x[3], 2.6, -x[0], 1)], [65, 85, .7, 1, 2, 2.7],
          lambda e, p: [(turned(p) - 90) / 3, e.P[1] - 4, (e.pitch - 4) / 3, wrap(e.roll) / 3, over(p, 3.6) * 2], log, 'diving turn',
          [30, 30, .32, .7, .8, 1.5], [160, 140, 4, 2, 4.4, 4.4])
    solve(c, lambda x: [(x[0], 3.6, 0, .6), (.4, .05, 0, 1), (x[1], .05, 360, 1), (x[2], x[3], 0, .7)], [.45, 2, .5, 1.6],
          lambda e, p: [max(0, high(p) - 17), e.P[1] - 14.5, (e.pitch + 3) / 3, over(p, 3.6)], log, 'weightless roll',
          [.3, 1.4, .32, .8], [1, 2.4, 1.5, 3.4])
    return log


def bend(length, angle, share=.35, step=.1):
    """A turn that begins and ends gently, on the flat: headings (radians) along it."""
    s = np.arange(0, length, step)
    t = s / length
    k = np.clip(np.minimum(t, 1 - t) / share, 0, 1)
    k = k * k * (3 - 2 * k)
    h = np.cumsum(k)
    return h / h[-1] * angle


def walk(x, z, h, step=.1):
    return x + np.cumsum(np.sin(h)) * step, z - np.cumsum(np.cos(h)) * step


def hermite(t, a, b, da, db):
    return a * (2 * t**3 - 3 * t**2 + 1) + b * (3 * t**2 - 2 * t**3) + da * (t**3 - 2 * t**2 + t) + db * (t**3 - t**2)


def slow(start):
    """Helix, brakes, turn, station, turn, lift and the turn at the top: way, up and speed, every 10 cm on the flat."""
    P, T, U, v0, _ = start
    h0 = math.atan2(T[0], -T[2])
    step = .1
    circle = h0 + bend(3 * math.pi * RADIUS + 15, 3 * math.pi - (h0 - math.pi), .12)
    first = bend(26, -math.pi / 2)
    x0, z0 = (w[-1] for w in walk(P[0], P[2], circle))
    brake = np.zeros(int((z0 + walk(0, 0, first)[1][-1] - STATION_Z) / step))
    circle -= 2 * math.pi * 2                                 # north is 0 again after it
    x1, z1 = walk(P[0], P[2], np.concatenate([circle, brake, first]))
    second = -math.pi / 2 + bend(24, -math.pi / 2)
    dx, dz = (w[-1] for w in walk(0, 0, second))
    platform = np.full(int((x1[-1] + dx - LIFT_X) / step), -math.pi / 2)
    lift = np.full(int((CREST[2] - z1[-1] - dz) / step), -math.pi)
    # the turn at the top is as long as makes it end beside the lift at the right distance
    lo, hi_ = 10.0, 80.0
    for _ in range(40):
        mid = (lo + hi_) / 2
        w = walk(0, 0, -math.pi + bend(mid, math.pi))[0][-1]
        lo, hi_ = (mid, hi_) if abs(w) < LIFT_X - CREST[0] else (lo, mid)
    last = -math.pi + bend(lo, math.pi)
    parts = [circle, brake, first, platform, second, lift, last]
    h = np.concatenate(parts)
    ends = np.cumsum([len(p) for p in parts])
    x, z = walk(P[0], P[2], h)
    # what is left over by rounding is spread over the whole way
    t = np.linspace(0, 1, len(x)) ** 2 * (3 - 2 * np.linspace(0, 1, len(x)))
    print('closing error', x[-1] - CREST[0], z[-1] - CREST[2])
    x, z = x - (x[-1] - CREST[0]) * t, z - (z[-1] - CREST[2]) * t

    y = np.full(len(x), STATION_Y)
    n, m = ends[0], ends[2]
    q = np.arange(n) / n
    y[:n] = hermite(q, P[1], BRAKES_Y, T[1] / math.hypot(T[0], T[2]) * n * step, -.06 * n * step)
    q = np.arange(m - n) / (m - n)
    y[n:m] = hermite(q, BRAKES_Y, STATION_Y, -.06 * (m - n) * step, 0)
    # the lift: up into 42 degrees and out of it again
    a, b = ends[4], ends[5]
    rise, slope = TOP - STATION_Y, math.tan(math.radians(42))
    into, out = 11.0, 8.0                                      # metres on the flat of the two bends
    even = (rise - slope * (into + out) / 2) / slope
    d = (np.arange(b - a) + .5) * step
    lead = (b - a) * step - into - even - out
    print(f'lift: {lead:.1f} m level before it, {even:.1f} m straight, turn at the top {lo:.1f} m')
    k = slope * (np.clip((d - lead) / into, 0, 1) - np.clip((d - lead - into - even) / out, 0, 1))
    y[a:b] = STATION_Y + np.cumsum(k) * step
    m = len(y) - b
    q = np.arange(1, m + 1) / m
    y[b:] = TOP + (CREST[1] - TOP) * (q * q * (3 - 2 * q))

    P3 = np.stack([x, y, z], 1)
    T3 = np.gradient(P3, axis=0)
    T3 /= np.linalg.norm(T3, axis=1)[:, None]
    way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P3, axis=0), axis=1))])

    # speed: falling round the helix, hard brakes, creep, stand, creep, chain, and over the top it gathers way by itself
    stop = way[n]
    stand = way[ends[2] + len(platform) // 2 + 60]             # where the middle of the train stops
    v = np.sqrt(np.maximum(1, v0**2 - 2 * G * (y - y[0]) - 2 * 1.0 * way))
    v[n:] = np.sqrt(np.maximum(BRAKED**2, v[n] ** 2 - 2 * 7.5 * (way[n:] - stop)))
    before = np.sqrt(2 * .9 * np.maximum(stand - way, 0))
    after = np.minimum(CREEP, np.sqrt(2 * .7 * np.maximum(way - stand, 0)))
    chain = np.minimum(CHAIN, np.sqrt(CREEP**2 + 2 * .5 * np.maximum(way - way[a], 0)))
    v = np.where(way < stand, np.minimum(v, before), np.where(way < way[a], after, chain))
    q = np.arange(1, len(y) - b + 1) / (len(y) - b)
    v[b:] = np.sqrt(CHAIN**2 + (6.5**2 - CHAIN**2) * (q * q * (3 - 2 * q)))
    v = np.maximum(v, .15)

    # up is where the force on the riders comes from; it follows a little smoothed
    pull = np.gradient(T3, way, axis=0) * np.where(np.arange(len(v)) < m, np.maximum(v, 4), v)[:, None] ** 2 / G + Y
    w = np.hanning(61)
    pull = np.stack([np.convolve(np.pad(pull[:, k], 30, mode='edge'), w / w.sum(), 'valid') for k in range(3)], 1)
    fade = np.clip(np.arange(len(h)) / 90, 0, 1)[:, None]
    fade = fade * fade * (3 - 2 * fade)
    end = np.clip((len(h) - 1 - np.arange(len(h))) / 60, 0, 1)[:, None]
    U3 = pull / np.linalg.norm(pull, axis=1)[:, None] * fade + U * (1 - fade)
    U3 = U3 * end + Y * (1 - end)
    U3 -= (U3 * T3).sum(1)[:, None] * T3
    U3 /= np.linalg.norm(U3, axis=1)[:, None]
    marks = dict(helix=0, brakes=stop, station=stand, lift=way[a] + lead, top=way[b], drop=way[-1])
    return P3, U3, v, marks


def main():
    log = fast()
    flown = np.array([q[0] for q in log])
    P2, U2, v2, marks = slow(log[-1])
    P = np.concatenate([[CREST], flown, P2[:-1]])
    U = np.concatenate([[Y], [q[2] for q in log], U2[:-1]])
    v = np.concatenate([[6.5], [q[3] for q in log], v2[:-1]])
    way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    whole = way[-1] + np.linalg.norm(P[-1] - P[0])
    begin = way[len(flown)]                                    # where the slow part begins
    marks = {k: (begin + s) % whole for k, s in marks.items()}
    marks['drop'] = 0.0
    # a table with one row a metre (nearly), a closed ring
    n = round(whole)
    at = np.arange(n) * whole / n
    ring = lambda a: np.stack([np.interp(at, np.append(way, whole), np.append(a[:, k], a[0, k])) for k in range(a.shape[1])], 1)
    p, u, s = ring(P), ring(U), ring(v[:, None])[:, 0]
    u /= np.linalg.norm(u, axis=1)[:, None]
    check(p, u, s, whole / n)
    rows = np.concatenate([np.round((p - CENTRE) * FINE), np.round(u * 32000), np.round(s * 500)[:, None]], 1)
    assert np.abs(rows).max() < 32767
    text = base64.b64encode(rows.astype('<i2').tobytes()).decode()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        f.write('// Written by tools/park/coaster.py. Do not edit.\n')
        f.write(f'export const LENGTH = {whole:.4f};\nexport const ROWS = {n};\nexport const HEART = {HEART};\n')
        f.write(f'export const CENTRE = [{", ".join(map(str, CENTRE))}] as const;\nexport const FINE = {FINE};\n')
        f.write('/** Metres from the crest at which each part begins (`station`: where the middle of the train stands). */\n')
        f.write('export const MARKS = { ' + ', '.join(f'{k}: {m:.2f}' for k, m in marks.items()) + ' } as const;\n')
        f.write('/** Rows of seven Int16: the riders\' heart x y z (from CENTRE, 1/FINE m), up x y z (1/32000), speed (1/500 m/s). */\n')
        f.write(f"export const TABLE =\n  '{text}';\n")
    print(f'{whole:.0f} m, {n} rows, {marks}')
    if '--plot' in sys.argv:
        plot(p, u, s, sys.argv[sys.argv.index('--plot') + 1])


def check(p, u, v, step):
    """What must hold: room between two parts of the way, and what the riders feel."""
    T = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    bend_ = (np.roll(T, -1, 0) - np.roll(T, 1, 0)) / (2 * step)
    a = bend_ * (v**2)[:, None] / G + Y
    R = np.cross(T, u)
    down, side = (a * u).sum(1), (a * R).sum(1)
    print(f'g into the seat {down.min():.2f}..{down.max():.2f}, sideways {np.abs(side).max():.2f} at row {np.abs(side).argmax()}')
    n, near = len(p), []
    mid = p - u * .5
    for i in range(n):
        d = np.linalg.norm(mid - mid[i], axis=1)
        gap = np.abs(np.arange(n) - i)
        d[np.minimum(gap, n - gap) * step < 14] = 99
        j = d.argmin()
        if d[j] < 4.5 and i < j:
            near.append((round(d[j], 1), i, j, np.round(p[i]).tolist()))
    print('closer than 4.5 m:', sorted(near)[:6], len(near))
    if '--ground' in sys.argv:
        h = np.load(sys.argv[sys.argv.index('--ground') + 1])
        rail = p - u * HEART
        ix, iz = ((rail[:, k] + 800) / 1.5625 for k in (0, 2))
        g = np.maximum(h[iz.round().astype(int), ix.round().astype(int)], 0)
        free = np.minimum(rail, p + u * 1.0)[:, 1] - g
        print('lowest above ground or water', [(int(i), round(free[i], 1), np.round(p[i]).tolist()) for i in np.argsort(free)[:200:25]])


def plot(p, u, v, name):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    f, a = plt.subplots(1, 3, figsize=(24, 9))
    a[0].scatter(p[:, 0], p[:, 2], c=v, s=9, cmap='turbo')
    for i in range(0, len(p), 50):
        a[0].annotate(f'{i}: {p[i, 1]:.0f}', p[i, [0, 2]])
    a[0].invert_yaxis()
    a[1].scatter(-p[:, 2], p[:, 1], c=v, s=9, cmap='turbo')
    a[2].scatter(p[:, 0], p[:, 1], c=v, s=9, cmap='turbo')
    for k in a:
        k.set_aspect('equal')
        k.grid()
    plt.tight_layout()
    plt.savefig(name, dpi=65)


if __name__ == '__main__':
    main()
