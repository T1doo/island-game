"""Kit items of the football hall (villa_foot.py). They are packed into their own file (foot_kit.glb), see build_kit.py."""
import math

from kit import item, variant
from make_foot_art import uv


def pic(k, x0, y0, x1, y1, z, name, crop=(0, 0, 1, 1), mat='foot_art'):
    """A picture from the football atlas on an upright quad facing +z."""
    u0, v0, u1, v1 = uv(name)
    w, h = u1 - u0, v1 - v0
    a, b, c, d = u0 + w * crop[0], v0 + h * crop[1], u0 + w * crop[2], v0 + h * crop[3]
    k.quad((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), mat, uv=[(a, b), (c, b), (c, d), (a, d)])


def football(k, x, y, z, r=0.13, spin=0.0, seg=18, mat='foot_ball'):
    rows = []
    for i in range(seg // 2 + 1):
        p = -math.pi / 2 + math.pi * i / (seg // 2)
        c = max(math.cos(p), 1e-4)
        rows.append([(x + r * c * math.sin(t), y + r * math.sin(p), z + r * c * math.cos(t)) for t in (spin + 2 * math.pi * j / seg for j in range(seg + 1))])
    k.strip(rows, mat, uv=True)


@item('foot_goal', w=4.0, h=2.2, d=1.1)
def goal(k, w, h, d):
    """Goal frame, mouth towards +z on z = 0. The net is the game's: it bulges when the ball hits it."""
    r, p = 0.05, w / 2 + 0.05
    k.tube([(-p, 0, 0), (-p, h + r - 0.03, 0), (-p + 0.03, h + r, 0), (p - 0.03, h + r, 0), (p, h + r - 0.03, 0), (p, 0, 0)], r, 'white', seg=14)
    for s in (-1, 1):
        k.cyl(s * p, 0, 0, 0.085, 0.02, 'steel', seg=16, bev=0.005)
        k.tube([(s * p, h - 0.02, -0.02), (s * p, h - 0.08, -0.62), (s * p, 1.5, -d), (s * p, 0.03, -d - 0.02)], 0.022, 'white', seg=8)
        k.tube([(s * p, 0.03, 0), (s * p, 0.03, -d - 0.02)], 0.022, 'white', seg=8)
        k.col(s * p - 0.15, 0, -d - 0.1, s * p + 0.15, h, 0.02)
        for i in range(5):                                 # net clips
            k.box(s * p - 0.012, 0.3 + i * 0.4, -0.065, s * p + 0.012, 0.33 + i * 0.4, -0.035, 'black')
    k.tube([(-p, 0.03, -d - 0.02), (p, 0.03, -d - 0.02)], 0.022, 'white', seg=8)
    k.tube([(-p, 1.5, -d), (p, 1.5, -d)], 0.014, 'white', seg=6)
    k.col(-p, 0, -d - 0.25, p, h, -d + 0.05)


@item('foot_seat', mat='seat_teal')
def seat(k, mat):
    """Moulded stand seat, 0.5 wide, bolted to the tier (back of the tread at z = -0.36)."""
    # profile of the shell from the front lip over the seat and up the back
    prof = [(0.2, 0.40), (0.19, 0.425), (0.1, 0.42), (0.0, 0.405), (-0.1, 0.41), (-0.17, 0.45), (-0.215, 0.56), (-0.24, 0.68), (-0.262, 0.79), (-0.275, 0.80)]
    cols = 6
    top, under = [], []
    for i, (z, y) in enumerate(prof):
        ra, rb = [], []
        hw = 0.225 if i < 6 else 0.225 - 0.035 * ((i - 5) / 4) ** 2
        for j in range(cols + 1):
            u = j / cols * 2 - 1
            lift = 0.028 * u * u
            dz, dy = (0, lift) if i < 5 else (lift * 1.3, 0)
            ra.append((u * hw, y + dy, z + dz))
            t = 0.0 if i in (0, len(prof) - 1) or j in (0, cols) else 0.014
            rb.append((u * hw, y + dy - (t if i < 6 else 0), z + dz - (t if i >= 5 else 0)))
        top.append(ra)
        under.append(rb[::-1])
    k.strip(top, mat)
    k.strip(under, mat)
    k.box(-0.18, 0.33, -0.16, 0.18, 0.395, -0.1, 'black_metal')
    k.box(-0.03, 0.0, -0.17, 0.03, 0.34, -0.09, 'black_metal')
    k.box(-0.07, 0.0, -0.19, 0.07, 0.012, -0.05, 'black_metal')
    k.seat('chair', 0, 0.42, 0.2, 0, label='坐下看球')
    k.col(-0.24, 0, -0.27, 0.24, 0.42, 0.18)


variant('foot_seat_coral', 'foot_seat', mat='seat_coral')
variant('foot_seat_cream', 'foot_seat', mat='seat_cream')


@item('foot_light', drop=3.0)
def light(k, drop):
    """Hall lamp: a slim aluminium panel on four wires (origin on the ceiling)."""
    y, w, d = -drop, 0.95, 0.42
    k.box(-w, y, -d / 2, w, y + 0.05, d / 2, 'steel', r=0.012)
    k.box(-w + 0.04, y - 0.006, -d / 2 + 0.04, w - 0.04, y + 0.002, d / 2 - 0.04, 'led_panel')
    for i in range(9):
        x = -w + 0.2 + i * (2 * w - 0.4) / 8
        k.box(x - 0.006, y + 0.05, -d / 2 + 0.05, x + 0.006, y + 0.1, d / 2 - 0.05, 'steel')
    for sx in (-1, 1):
        k.tube([(sx * 0.7, y + 0.05, 0), (sx * 0.7, 0, 0)], 0.005, 'black_metal', seg=5, cap=False)
    k.tube([(0.1, y + 0.05, 0), (0.12, y / 2, 0), (0.1, 0, 0)], 0.006, 'black', seg=5, cap=False)
    k.lamp(0, y - 0.25, 0, power=250, color=(1.0, 0.94, 0.84), radius=0.45)


variant('foot_light_b', 'foot_light', drop=2.2)
variant('foot_light_c', 'foot_light', drop=1.6)


@item('foot_scoreboard', w=4.4, h=1.5)
def scoreboard(k, w, h):
    """Frame of the LED wall (back on z = 0, origin at its centre); the picture is drawn by the game just in front."""
    k.box(-w / 2 - 0.09, -h / 2 - 0.09, 0, w / 2 + 0.09, h / 2 + 0.09, 0.12, 'black_metal', r=0.02)
    k.box(-w / 2, -h / 2, 0.12, w / 2, h / 2, 0.124, 'black')
    for sx in (-1, 1):
        k.box(sx * (w / 2 + 0.17) - 0.07, -h / 2 + 0.05, 0.0, sx * (w / 2 + 0.17) + 0.07, h / 2 - 0.05, 0.16, 'black_metal', r=0.02)      # loudspeakers
        for i in range(4):
            k.cyl(sx * (w / 2 + 0.17), -h / 2 + 0.25 + i * (h - 0.5) / 3, 0.16, 0.052, 0.008, 'steel', seg=16, axis='z')
            k.cyl(sx * (w / 2 + 0.17), -h / 2 + 0.25 + i * (h - 0.5) / 3, 0.165, 0.036, 0.008, 'black', seg=14, axis='z')


# ---------------------------------------------------------------- changing room
@item('foot_lockers', n=5, seed=0)
def lockers(k, n, seed):
    """Bank of tall steel lockers (back on z = 0): vents, latches, number plates, bags on top."""
    w, h, d = 0.4, 1.86, 0.48
    W = n * w
    cols = ['paint_teal', 'paint_cream', 'paint_coral', 'paint_teal', 'paint_cream']
    k.box(-W / 2, 0, 0.02, W / 2, 0.08, d - 0.05, 'black_metal')
    k.box(-W / 2, 0.08, 0, W / 2, h, d - 0.02, 'steel', r=0.004)
    k.box(-W / 2 - 0.01, h, 0, W / 2 + 0.01, h + 0.03, d + 0.01, 'oak', r=0.006)
    for i in range(n):
        x0 = -W / 2 + i * w + 0.008
        x1 = x0 + w - 0.016
        m = cols[(i + seed) % 5]
        ajar = (i * 7 + seed * 3) % 11 == 4
        k.push(x0, 0, d - 0.02, yaw=-24 if ajar else 0)
        W1 = x1 - x0
        k.box(0, 0.1, 0, W1, h - 0.02, 0.02, m, r=0.005)
        for y in (0.28, 0.32, 0.36, 1.52, 1.56, 1.6):
            k.box(0.08, y, 0.02, W1 - 0.08, y + 0.014, 0.026, 'black_metal')
        k.box(W1 - 0.05, 0.92, 0.02, W1 - 0.025, 1.06, 0.045, 'brass', r=0.006)
        k.box(W1 / 2 - 0.045, 1.7, 0.02, W1 / 2 + 0.045, 1.76, 0.026, 'brass', r=0.004)
        k.pop()
        if ajar:
            k.box(x0 + 0.02, 0.12, d - 0.06, x1 - 0.02, h - 0.04, d - 0.018, 'black')
    if seed % 2 == 0:
        k.box(-W / 2 + 0.2, h + 0.03, 0.08, -W / 2 + 0.85, h + 0.3, 0.4, 'navy', r=0.1, seg=4)
        k.tube([(-W / 2 + 0.36, h + 0.29, 0.24), (-W / 2 + 0.42, h + 0.4, 0.24), (-W / 2 + 0.62, h + 0.4, 0.24), (-W / 2 + 0.68, h + 0.29, 0.24)], 0.011, 'leather_tan', seg=6)
    else:
        football(k, W / 2 - 0.4, h + 0.03 + 0.13, 0.25, spin=1.0)
    k.col(-W / 2, 0, 0, W / 2, h, d)


variant('foot_lockers_b', 'foot_lockers', seed=1)
variant('foot_lockers_c', 'foot_lockers', seed=2, n=4)

SEG = {'1': 'bc', '7': 'abc', '9': 'abcdfg', '10': None, '8': 'abcdefg', '3': 'abgcd', '5': 'afgcd', '2': 'abged', '4': 'fgbc'}


def digit(k, ch, x, y, s, z, mat):
    """Seven-bar numeral, s high."""
    t, w = s * 0.17, s * 0.55
    B = dict(a=(0, s - t, w, s), g=(0, s / 2 - t / 2, w, s / 2 + t / 2), d=(0, 0, w, t), f=(0, s / 2, t, s), b=(w - t, s / 2, w, s), e=(0, 0, t, s / 2), c=(w - t, 0, w, s / 2))
    for q in ('abcdef' if ch == '0' else SEG[ch]):
        a = B[q]
        k.box(x + a[0], y + a[1], z, x + a[2], y + a[3], z + 0.003, mat)


@item('foot_jersey', mat='coral_fabric', num='7', trim='linen_white')
def jersey(k, mat, num, trim):
    """Football shirt on a hanger (hook at the origin, shirt hangs below, front towards +z)."""
    k.tube([(0, 0, 0.03), (0.02, 0.02, 0.03), (0.02, -0.02, 0.03), (0, -0.06, 0.03)], 0.004, 'steel', seg=6)
    k.tube([(-0.2, -0.13, 0.03), (0, -0.06, 0.03), (0.2, -0.13, 0.03)], 0.012, 'oak', seg=8)
    # body: rows from the hem up, front and back panels with soft folds
    ys = [-0.78, -0.62, -0.45, -0.3, -0.2, -0.1]
    hw = [0.25, 0.245, 0.24, 0.245, 0.25, 0.1]
    for side in (1, -1):
        rows = []
        for y, w in zip(ys, hw):
            row = []
            for j in range(11):
                u = j / 10 * 2 - 1
                bulge = 0.05 * math.sqrt(max(0.0, 1 - u * u)) + 0.006 * math.sin(j * 2.4 + 1) * (1 if y < -0.25 else 0.2)
                row.append((u * w, y - (0.03 * u * u if y > -0.15 else 0), 0.03 + side * max(0.0, bulge)))
            rows.append(row if side > 0 else row[::-1])
        k.strip(rows, mat)
    for s in (-1, 1):                                       # sleeves
        k.push(s * 0.235, -0.15, 0.03, roll=s * 52)
        k.box(-0.085, -0.24, -0.028, 0.085, 0.02, 0.028, mat, r=0.026, seg=3)
        k.box(-0.087, -0.245, -0.03, 0.087, -0.215, 0.03, trim, r=0.02)
        k.pop()
    k.tube([(math.cos(a) * 0.09, -0.1 - 0.025 * (1 + math.sin(a)) * 0.6, 0.03 + math.sin(a) * 0.045) for a in (i * math.pi / 6 for i in range(13))], 0.01, trim, seg=6)
    s = 0.24
    w = s * 0.55
    x = -(len(num) * w + (len(num) - 1) * 0.05) / 2
    for ch in num:
        digit(k, ch, x, -0.58, s, 0.082, trim)
        x += w + 0.05


variant('foot_jersey_9', 'foot_jersey', mat='teal_fabric', num='9')
variant('foot_jersey_10', 'foot_jersey', mat='coral_fabric', num='10')
variant('foot_jersey_1', 'foot_jersey', mat='sand_fabric', num='1', trim='navy')
variant('foot_jersey_8', 'foot_jersey', mat='teal_fabric', num='8')
variant('foot_jersey_3', 'foot_jersey', mat='navy', num='3')


@item('foot_rail', w=3.4)
def rail(k, w):
    """Oak peg rail (back on z = 0, origin at its centre) with a shelf above it."""
    k.box(-w / 2, -0.05, 0, w / 2, 0.05, 0.025, 'oak', r=0.006)
    k.box(-w / 2, 0.16, 0, w / 2, 0.19, 0.26, 'oak', r=0.006)
    n = round(w / 0.62)
    for i in range(n + 1):
        x = -w / 2 + 0.15 + i * (w - 0.3) / n
        k.tube([(x, 0.0, 0.02), (x, 0.0, 0.07), (x, 0.03, 0.085)], 0.008, 'brass', seg=6)
        if i % 2 == 0:
            k.tube([(x, 0.16, 0.22), (x, 0.06, 0.03)], 0.006, 'black_metal', seg=5)


@item('foot_boots', seed=0)
def boots(k, seed):
    """Two pairs of football boots."""
    for j, (x, m) in enumerate(((-0.17, 'paint_coral'), (0.17, 'paint_teal'))):
        for s in (-1, 1):
            with k.push(x + s * 0.055, 0, 0, yaw=s * 4 + (j * 2 - 1) * 6):
                k.box(-0.042, 0.012, -0.12, 0.042, 0.03, 0.15, 'black', r=0.01)
                k.ball(0, 0.045, 0.07, 0.046, m, sy=0.75, sz=1.9, seg=14)
                k.lathe([(0.042, 0.02), (0.045, 0.06), (0.036, 0.1), (0.034, 0.12), (0.027, 0.12), (0.025, 0.06)], m, z=-0.07, seg=14, close=False, sz=1.25)
                for q in (-0.09, 0.02, 0.07, 0.12):
                    for e in (-0.022, 0.022):
                        k.cyl(e, 0, q, 0.007, 0.014, 'steel', seg=6)
                for q in range(4):
                    k.box(-0.018, 0.076 - q * 0.004, 0.0 + q * 0.026, 0.018, 0.082 - q * 0.004, 0.007 + q * 0.026, 'white')


@item('foot_bench', w=2.4)
def cbench(k, w):
    """Changing-room bench: five oak slats on steel legs, a towel and a bottle left on it."""
    for i in range(4):
        z = -0.17 + i * 0.113
        k.box(-w / 2, 0.42, z - 0.047, w / 2, 0.45, z + 0.047, 'oak', r=0.008)
    for s in (-1, 1):
        x = s * (w / 2 - 0.25)
        k.tube([(x, 0.41, -0.17), (x, 0.02, -0.17), (x, 0.02, 0.17), (x, 0.41, 0.17)], 0.018, 'black_metal', seg=8)
        k.box(x - 0.02, 0.4, -0.2, x + 0.02, 0.42, 0.2, 'black_metal')
    k.box(w / 2 - 0.75, 0.45, -0.13, w / 2 - 0.4, 0.5, 0.13, 'linen_white', r=0.02, seg=3)
    k.lathe([(0.033, 0), (0.035, 0.02), (0.035, 0.15), (0.02, 0.18), (0.02, 0.2), (0.012, 0.215), (0, 0.215)], 'paint_coral', x=-w / 2 + 0.35, y=0.45, seg=14)
    k.seat('chair', -0.35, 0.45, 0.21, 0)
    k.seat('chair', 0.35, 0.45, 0.21, 0)
    k.col(-w / 2, 0, -0.22, w / 2, 0.45, 0.22)


@item('foot_tactics')
def tactics(k):
    """Tactics board (back on z = 0, origin at its centre)."""
    w, h = 1.6, 1.1
    k.box(-w / 2 - 0.04, -h / 2 - 0.04, 0, w / 2 + 0.04, h / 2 + 0.04, 0.03, 'oak', r=0.006)
    pic(k, -w / 2, -h / 2, w / 2, h / 2, 0.032, 'tactics')
    k.box(-0.5, -h / 2 - 0.05, 0.03, 0.5, -h / 2 - 0.03, 0.09, 'oak', r=0.004)
    for i, m in enumerate(('paint_teal', 'paint_coral', 'black')):
        k.cyl(-0.3 + i * 0.16, -h / 2 - 0.02, 0.06, 0.009, 0.12, m, seg=8, axis='x')


@item('foot_rules')
def rules(k):
    """House rules (back on z = 0, origin at its centre)."""
    k.box(-0.84, -0.59, 0, 0.84, 0.59, 0.03, 'walnut', r=0.006)
    pic(k, -0.8, -0.55, 0.8, 0.55, 0.032, 'rules')


@item('foot_mural', w=4.0)
def mural(k, w):
    """The painted wave (back on z = 0, origin at its centre)."""
    h = w * 704 / 1216
    k.box(-w / 2 - 0.05, -h / 2 - 0.05, 0, w / 2 + 0.05, h / 2 + 0.05, 0.03, 'oak', r=0.006)
    pic(k, -w / 2, -h / 2, w / 2, h / 2, 0.032, 'mural')


@item('foot_crest', r=0.55)
def crest(k, r):
    """Round club badge (back on z = 0, origin at its centre)."""
    k.cyl(0, 0, 0, r + 0.03, 0.04, 'brass', seg=48, axis='z', bev=0.01)
    u0, v0, u1, v1 = uv('crest')
    n = 40
    ring = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(0, n - 2, 1):
        a, b, c = ring[0], ring[i + 1], ring[(i + 2) % n]
        k.quad(*[(p[0] * r, p[1] * r, 0.042) for p in (a, b, c)], (a[0] * r, a[1] * r - 1e-5, 0.042), 'foot_art',
               uv=[(u0 + (u1 - u0) * (p[0] * 0.98 + 1) / 2, v0 + (v1 - v0) * (p[1] * 0.98 + 1) / 2) for p in (a, b, c, a)])


variant('foot_crest_big', 'foot_crest', r=1.15)


# ---------------------------------------------------------------- lobby
@item('foot_vending')
def vending(k):
    """Drinks machine: lit glass front with rows of cans, keypad, hatch."""
    w, h, d = 0.92, 1.88, 0.76
    k.box(-w / 2, 0.06, -d / 2, w / 2, h, d / 2 - 0.03, 'paint_teal', r=0.02, seg=3)
    k.box(-w / 2 + 0.05, 0, -d / 2 + 0.05, w / 2 - 0.05, 0.06, d / 2 - 0.08, 'black')
    z = d / 2 - 0.03
    x1 = w / 2 - 0.24
    k.box(-w / 2 + 0.05, 0.5, z - 0.004, x1, h - 0.1, z + 0.004, 'black')
    cols = ('paint_coral', 'paint_cream', 'paint_teal', 'brass', 'white', 'seat_coral')
    for r in range(5):
        y = 0.56 + r * 0.24
        k.box(-w / 2 + 0.07, y - 0.015, z, x1 - 0.02, y, z + 0.05, 'steel')
        for i in range(6):
            x = -w / 2 + 0.13 + i * 0.093
            k.lathe([(0.026, 0), (0.031, 0.008), (0.031, 0.12), (0.025, 0.135), (0, 0.135)], cols[(i + r * 2) % 6], x=x, z=z + 0.018, y=y, seg=10)
        k.box(-w / 2 + 0.08, y + 0.2, z + 0.002, x1 - 0.03, y + 0.206, z + 0.012, 'led_panel')
    k.box(-w / 2 + 0.04, 0.49, z + 0.052, x1 + 0.01, h - 0.09, z + 0.056, 'glass')
    k.box(-w / 2 + 0.02, 0.46, z, -w / 2 + 0.05, h - 0.06, z + 0.06, 'steel')
    k.box(x1, 0.46, z, x1 + 0.03, h - 0.06, z + 0.06, 'steel')
    k.box(-w / 2 + 0.02, h - 0.09, z, x1 + 0.03, h - 0.06, z + 0.06, 'steel')
    k.box(-w / 2 + 0.02, 0.46, z, x1 + 0.03, 0.49, z + 0.06, 'steel')
    k.box(-w / 2 + 0.1, 0.16, z, x1 - 0.05, 0.38, z + 0.02, 'black_metal', r=0.008)
    k.box(-w / 2 + 0.13, 0.19, z + 0.02, x1 - 0.08, 0.35, z + 0.026, 'black')
    pw = 0.16
    pic(k, x1 + 0.045, 1.42, x1 + 0.045 + pw, 1.42 + pw * 1.2, z + 0.006, 'vend')
    k.box(x1 + 0.05, 1.24, z, x1 + 0.2, 1.34, z + 0.012, 'glow_cool')
    for r in range(4):
        for c in range(3):
            k.box(x1 + 0.055 + c * 0.05, 1.18 - r * 0.05, z, x1 + 0.09 + c * 0.05, 1.215 - r * 0.05, z + 0.012, 'steel', r=0.003)
    k.box(x1 + 0.08, 0.9, z, x1 + 0.17, 0.95, z + 0.012, 'chrome')
    k.col(-w / 2, 0, -d / 2, w / 2, h, d / 2 + 0.03)


def cup(k, x, y, z, s, mat='brass', ball=False):
    k.box(x - 0.055 * s, y, z - 0.055 * s, x + 0.055 * s, y + 0.05 * s, z + 0.055 * s, 'marble_black', r=0.004)
    y += 0.05 * s
    if ball:
        k.lathe([(0.03 * s, 0), (0.014 * s, 0.03 * s), (0.012 * s, 0.1 * s), (0.03 * s, 0.13 * s), (0, 0.13 * s)], mat, x=x, z=z, y=y, seg=14)
        k.ball(x, y + 0.19 * s, z, 0.07 * s, mat, seg=16)
        return
    k.lathe([(0.035 * s, 0), (0.014 * s, 0.02 * s), (0.013 * s, 0.07 * s), (0.04 * s, 0.1 * s), (0.068 * s, 0.17 * s), (0.075 * s, 0.25 * s), (0.068 * s, 0.25 * s), (0.055 * s, 0.17 * s), (0, 0.12 * s)], mat, x=x, z=z, y=y, seg=18, close=False)
    for e in (-1, 1):
        k.tube([(x + e * 0.07 * s, y + 0.23 * s, z), (x + e * 0.115 * s, y + 0.22 * s, z), (x + e * 0.11 * s, y + 0.15 * s, z), (x + e * 0.045 * s, y + 0.115 * s, z)], 0.007 * s, mat, seg=6)


@item('foot_trophies', w=1.5)
def trophies(k, w):
    """Glass-fronted trophy cabinet (back on z = 0)."""
    h, d = 2.05, 0.4
    k.box(-w / 2, 0, 0, w / 2, 0.5, d, 'walnut', r=0.006)
    for s in (-1, 1):
        k.box(s * w / 4 - w / 4 + 0.015, 0.06, d, s * w / 4 + w / 4 - 0.015, 0.48, d + 0.016, 'walnut', r=0.004)
        k.ball(s * 0.05, 0.3, d + 0.03, 0.012, 'brass', seg=8)
        k.box(s * (w / 2 - 0.02) - 0.02, 0.5, 0, s * (w / 2 - 0.02) + 0.02, h, d, 'walnut')
    k.box(-w / 2 + 0.04, 0.5, 0, w / 2 - 0.04, h - 0.05, 0.015, 'teal_fabric')
    k.box(-w / 2, h - 0.05, 0, w / 2, h, d, 'walnut', r=0.006)
    k.box(-w / 2 + 0.1, h - 0.06, d - 0.07, w / 2 - 0.1, h - 0.051, d - 0.05, 'glow')
    for y in (1.0, 1.5):
        k.box(-w / 2 + 0.04, y, 0.02, w / 2 - 0.04, y + 0.012, d - 0.03, 'glass')
    k.box(-w / 2 + 0.04, 0.5, d - 0.012, w / 2 - 0.04, h - 0.05, d - 0.006, 'glass')
    k.box(-0.012, 0.5, d - 0.02, 0.012, h - 0.05, d, 'walnut')
    cup(k, 0, 0.5, 0.2, 1.7)
    cup(k, -0.42, 0.5, 0.19, 1.2, 'steel')
    cup(k, 0.42, 0.5, 0.19, 1.2, 'bronze')
    for i, x in enumerate((-0.52, -0.18, 0.18, 0.52)):
        cup(k, x, 1.012, 0.19, 1.15 if i % 2 else 1.3, 'brass' if i % 2 == 0 else 'steel', ball=i % 2 == 0)
    football(k, -0.3, 1.512 + 0.13, 0.19, spin=0.6)
    cup(k, 0.3, 1.512, 0.19, 1.3, 'brass')
    k.lamp(0, h - 0.15, d + 0.2, power=8, radius=0.1)
    k.col(-w / 2, 0, 0, w / 2, h, d)


@item('foot_reception', w=2.8)
def reception(k, w):
    """Front desk: ribbed oak front with a glowing plinth, stone top, till, card stand and a ball on a ring. Front = +z."""
    d = 0.7
    k.box(-w / 2 + 0.05, 0, -d / 2 + 0.05, w / 2 - 0.05, 0.08, d / 2 - 0.07, 'black')
    k.box(-w / 2 + 0.05, 0.05, d / 2 - 0.07, w / 2 - 0.05, 0.065, d / 2 - 0.06, 'glow')
    k.box(-w / 2, 0.08, -d / 2, w / 2, 1.04, d / 2 - 0.03, 'paint_teal')
    n = int(w / 0.07)
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        k.cyl(x, 0.08, d / 2 - 0.03, 0.027, 0.96, 'oak', seg=8, cap=False)
    k.box(-w / 2 - 0.04, 1.04, -d / 2, w / 2 + 0.04, 1.09, d / 2 + 0.05, 'terrazzo', r=0.01)
    with k.push(-0.75, 1.09, -0.05, yaw=180):
        k.box(-0.17, 0, -0.1, 0.17, 0.012, 0.1, 'steel', r=0.004)
        k.box(-0.02, 0.0, -0.05, 0.02, 0.16, -0.03, 'steel')
        with k.push(0, 0.26, -0.03, pitch=-14):
            k.box(-0.22, -0.14, -0.012, 0.22, 0.14, 0.012, 'black', r=0.008)
            k.box(-0.205, -0.125, 0.012, 0.205, 0.125, 0.014, 'glow_cool')
    k.lathe([(0.07, 0), (0.08, 0.02), (0.075, 0.03), (0.07, 0.02)], 'brass', x=0.85, z=0.02, y=1.09, seg=20, close=False)
    football(k, 0.85, 1.09 + 0.145, 0.02, spin=2.0)
    k.box(0.15, 1.09, 0.1, 0.42, 1.1, 0.28, 'paper')
    k.box(0.16, 1.1, 0.11, 0.41, 1.105, 0.27, 'paint_coral')
    k.lathe([(0.03, 0), (0.035, 0.01), (0.035, 0.09), (0.03, 0.09), (0.028, 0.02)], 'ceramic', x=-0.2, z=0.12, y=1.09, seg=14, close=False)
    for i in range(3):
        k.tube([(-0.2, 1.1, 0.12), (-0.215 + i * 0.016, 1.26, 0.11 + i * 0.01)], 0.004, ('black', 'paint_coral', 'paint_teal')[i], seg=5)
    k.col(-w / 2 - 0.04, 0, -d / 2, w / 2 + 0.04, 1.09, d / 2 + 0.05)


@item('foot_ballrack', w=1.4)
def ballrack(k, w):
    """Two-storey steel rack with footballs. Front = +z."""
    d = 0.46
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * w / 2, 0.05, sz * d / 2), (sx * w / 2, 1.0, sz * d / 2)], 0.014, 'black_metal', seg=8)
            k.ball(sx * w / 2, 0.035, sz * d / 2, 0.035, 'black', seg=10)
        k.tube([(sx * w / 2, 1.0, -d / 2), (sx * w / 2, 1.0, d / 2)], 0.014, 'black_metal', seg=8)
    n = 0
    for y in (0.2, 0.62):
        for z in (-0.2, -0.05, 0.05, 0.2):
            k.tube([(-w / 2, y + (0.07 if abs(z) > 0.1 else 0), z), (w / 2, y + (0.07 if abs(z) > 0.1 else 0), z)], 0.009, 'steel', seg=6)
        for i in range(5):
            if (y, i) == (0.62, 3):
                continue
            n += 1
            football(k, -w / 2 + 0.16 + i * 0.27, y + 0.135, 0.0, spin=n * 1.7)
    k.col(-w / 2, 0, -d / 2, w / 2, 1.0, d / 2)


@item('foot_statue')
def statue(k):
    """A great stone ball on a stepped plinth: the landmark by the door."""
    k.box(-0.5, 0, -0.5, 0.5, 0.14, 0.5, 'stone', r=0.02)
    k.box(-0.36, 0.14, -0.36, 0.36, 0.7, 0.36, 'concrete', r=0.02)
    k.box(-0.41, 0.7, -0.41, 0.41, 0.77, 0.41, 'stone', r=0.015)
    pic(k, -0.2, 0.22, 0.2, 0.62, 0.364, 'crest')
    k.lathe([(0.2, 0.77), (0.23, 0.8), (0.21, 0.84), (0.16, 0.84)], 'brass', seg=28, close=False)
    football(k, 0, 0.8 + 0.42, 0, r=0.42, spin=0.5, seg=32)
    k.col(-0.5, 0, -0.5, 0.5, 1.6, 0.5)


# ---------------------------------------------------------------- galleries
@item('foot_ledge', w=2.6)
def ledge(k, w):
    """Narrow standing table for watching the match, with coasters, glasses and a bowl of nuts. Watchers sit at -z."""
    k.box(-w / 2, 1.02, -0.17, w / 2, 1.06, 0.17, 'walnut', r=0.01)
    for s in (-1, 1):
        x = s * (w / 2 - 0.2)
        k.box(x - 0.03, 0, -0.03, x + 0.03, 1.02, 0.03, 'black_metal')
        k.box(x - 0.05, 0, -0.17, x + 0.05, 0.02, 0.17, 'black_metal', r=0.004)
    k.tube([(-w / 2 + 0.2, 0.24, -0.03), (w / 2 - 0.2, 0.24, -0.03)], 0.014, 'brass', seg=8)
    for x in (-w / 3, w / 3 - 0.1):
        k.cyl(x, 1.06, -0.02, 0.05, 0.006, 'leather_tan', seg=16)
        k.lathe([(0.026, 0), (0.036, 0.12), (0.034, 0.12), (0.025, 0.01)], 'glass', x=x, z=-0.02, y=1.066, seg=14, close=False)
        k.lathe([(0.0245, 0.008), (0.031, 0.085), (0, 0.085)], 'paint_coral', x=x, z=-0.02, y=1.066, seg=14)
    k.lathe([(0.03, 0), (0.07, 0.035), (0.066, 0.035), (0, 0.012)], 'ceramic', x=0.05, z=0.03, y=1.06, seg=16, close=False)
    for i in range(9):
        k.ball(0.05 + 0.035 * math.cos(i * 2.4) * (i / 9), 1.085 + 0.006 * (i % 2), 0.03 + 0.035 * math.sin(i * 2.4) * (i / 9), 0.011, 'terracotta', seg=6)
    k.col(-w / 2, 0, -0.17, w / 2, 1.06, 0.17)


@item('foot_foosball')
def foosball(k):
    """Table football: eight rods with handles, twenty-two men, bead counters."""
    L, W, h = 1.4, 0.74, 0.88
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box(sx * (L / 2 - 0.1) - 0.045, 0.03, sz * (W / 2 - 0.08) - 0.045, sx * (L / 2 - 0.1) + 0.045, h - 0.2, sz * (W / 2 - 0.08) + 0.045, 'walnut', r=0.012)
            k.cyl(sx * (L / 2 - 0.1), 0, sz * (W / 2 - 0.08), 0.035, 0.03, 'black', seg=12)
        k.box(sx * L / 2 - (0.03 if sx > 0 else 0), h - 0.24, -W / 2, sx * L / 2 + (0.03 if sx < 0 else 0), h, W / 2, 'walnut', r=0.008)
        k.box(sx * (L / 2 - 0.032) - 0.003, h - 0.1, -0.11, sx * (L / 2 - 0.032) + 0.003, h - 0.02, 0.11, 'black')
    for sz in (-1, 1):
        k.box(-L / 2, h - 0.24, sz * W / 2 - (0.03 if sz > 0 else 0), L / 2, h, sz * W / 2 + (0.03 if sz < 0 else 0), 'walnut', r=0.008)
    k.box(-L / 2 + 0.02, h - 0.14, -W / 2 + 0.02, L / 2 - 0.02, h - 0.11, W / 2 - 0.02, 'turf')
    y = h - 0.109
    k.box(-0.004, y, -W / 2 + 0.03, 0.004, y + 0.001, W / 2 - 0.03, 'line_white')
    k.tube([(math.cos(a) * 0.12, y, math.sin(a) * 0.12) for a in (i * math.pi / 12 for i in range(25))], 0.004, 'line_white', seg=4)
    rods = [(1, 1), (2, 1), (3, -1), (5, 1), (5, -1), (3, 1), (2, -1), (1, -1)]
    ry = h - 0.035
    for i, (n, team) in enumerate(rods):
        x = -L / 2 + 0.11 + i * (L - 0.22) / 7
        off = 0.05 * math.sin(i * 2.1)
        k.tube([(x, ry, -W / 2 - 0.22 + off), (x, ry, W / 2 + 0.22 + off)], 0.008, 'chrome', seg=8)
        k.cyl(x, ry, team * (W / 2 + 0.2) + off - 0.05, 0.017, 0.1, 'black', seg=12, axis='z', bev=0.004)
        m = 'paint_coral' if team > 0 else 'paint_teal'
        tilt = 12 * math.sin(i * 1.7)
        for j in range(n):
            z = off + (j - (n - 1) / 2) * (0.115 if n == 5 else 0.18)
            with k.push(x, ry, z, roll=tilt):
                k.box(-0.012, -0.03, -0.019, 0.012, 0.022, 0.019, m, r=0.005)
                k.ball(0, 0.036, 0, 0.014, 'paper', seg=8)
                k.box(-0.008, -0.068, -0.012, 0.01, -0.03, 0.012, 'black')
    k.ball(0.16, y + 0.017, 0.05, 0.017, 'white', seg=10)
    k.col(-L / 2, 0, -W / 2, L / 2, h, W / 2)


@item('foot_bunting', w=4.0)
def bunting(k, w):
    """Garland of pennants between two points `w` apart at the origin's height, sagging in the middle."""
    n = round(w / 0.27)

    def at(t):
        return (-w / 2 + w * t, -0.3 * 4 * t * (1 - t) * (w / 4), 0)
    k.tube([at(i / 16) for i in range(17)], 0.004, 'linen_white', seg=4, cap=False)
    for i in range(n):
        a, b = at((i + 0.12) / n), at((i + 0.88) / n)
        m = ('teal_fabric', 'coral_fabric', 'sand_fabric', 'linen_white')[i % 4]
        c = ((a[0] + b[0]) / 2, min(a[1], b[1]) - 0.24, 0.02 * math.sin(i * 1.9))
        for s in (1, -1):
            z = 0.002 * s
            q = [(a[0], a[1], z), (c[0] - 0.004, c[1], c[2] + z), (c[0] + 0.004, c[1], c[2] + z), (b[0], b[1], z)]
            k.quad(*(q if s > 0 else q[::-1]), m)


@item('foot_cones')
def cones(k):
    """A stack of training cones and a ladder of markers."""
    for i in range(5):
        k.lathe([(0.12, 0), (0.125, 0.008), (0.035, 0.16), (0.03, 0.16), (0.03, 0.15)], 'paint_coral' if i % 2 == 0 else 'paint_cream', y=i * 0.028, seg=18, close=False)
    k.box(-0.13, 0, -0.13, 0.13, 0.008, 0.13, 'paint_coral', r=0.003)


@item('foot_flag')
def flag(k):
    """Beach feather flag on a weighted foot."""
    k.lathe([(0.2, 0), (0.2, 0.05), (0.06, 0.09), (0.03, 0.2), (0, 0.2)], 'stone', seg=20)
    pole = [(0, 0.15, 0), (0, 1.8, 0), (0.03, 2.6, 0), (0.14, 3.1, 0), (0.34, 3.35, 0), (0.52, 3.3, 0)]
    k.tube(pole, 0.016, 'steel', seg=8, r_end=0.006)
    ys = [(0.7, 0.0, 0.42), (1.3, 0.0, 0.5), (1.9, 0.0, 0.53), (2.6, 0.03, 0.54), (3.05, 0.13, 0.53), (3.3, 0.34, 0.5)]
    for s in (1, -1):
        rows = []
        for (y, x0, x1) in ys:
            row = [(x0 + (x1 - x0) * j / 6, y - 0.1 * (j / 6) * (1 if y < 1 else 0), 0.03 * math.sin(j * 1.1 + y * 1.3) + 0.002 * s) for j in range(7)]
            rows.append(row if s > 0 else row[::-1])
        k.strip(rows, 'coral_fabric')
    k.col(-0.15, 0, -0.15, 0.15, 2.4, 0.15)
