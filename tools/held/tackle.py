"""Fishing tackle: rod with its reel, float, hook, the stand by the water, and the junk that comes up instead of a fish."""
from lib import *
import mats as M


def reel_seat(it):
    # blank, straight here: the game bends it (setBend). Tip at +Y, guides and reel on +Z
    y0, y1 = 0.115, 2.32; ys = np.concatenate([[y0], np.linspace(0.14, y1, 40)]); r = lambda y: 0.0074 - 0.0060 * ((np.asarray(y) - y0) / (y1 - y0)) ** 0.8
    it.add(sweep([v3(0, y, 0) for y in ys], r(ys), 12), M.carbon(), density=0.30)
    # butt: rubber cap, cork, a decorated foregrip
    it.add(lathe([(0.0105, -0.385), (0.0150, -0.380), (0.0165, -0.365), (0.0165, -0.335), (0.0150, -0.330)], 22, cap0=True), M.rubber('#2a2c2f', 160))
    it.add(lathe([(0.0150, -0.331), (0.0158, -0.28), (0.0140, -0.18), (0.0132, -0.12), (0.0142, -0.066), (0.0142, -0.062)], 22), M.cork(), density=0.8)
    it.add(lathe([(0.0146, -0.064), (0.0150, -0.061), (0.0150, -0.055), (0.0132, -0.052)], 22), M.gold())
    it.add(lathe([(0.0132, -0.054), (0.0128, -0.02), (0.0126, 0.03), (0.0130, 0.052)], 20), M.wood('#4a1f14', '#8a3f22', 0.22))
    it.add(lathe([(0.0126, 0.038), (0.0152, 0.040), (0.0154, 0.062), (0.0136, 0.066)], 22), M.anodised('#c8972e'))
    for k in range(22): a = k * TAU / 22; it.add(rbox(0.0013, 0.017, 0.0012, 0.0003, 1), M.anodised('#c8972e'), RY(a) @ T(0, 0.051, 0.0156), 0.6)
    it.add(lathe([(0.0136, 0.066), (0.0128, 0.10), (0.0112, 0.145), (0.0092, 0.165)], 22), M.cork(), density=0.8)
    it.add(lathe([(0.0098, 0.163), (0.0096, 0.170), (0.0078, 0.178)], 20), M.gold())
    for y, l, c in ((0.182, 0.016, '#b5232b'), (0.200, 0.004, '#e2b33c'), (0.206, 0.010, '#b5232b'), (0.30, 0.003, '#e2b33c'), (0.305, 0.012, '#1f7f86')): it.add(sweep([v3(0, y, 0), v3(0, y + l, 0)], 0.0084, 14), M.thread(c), density=1.0)
    # line guides: each a ring on two legs, tied down with thread
    for i, (y, R) in enumerate(((0.62, 0.0150), (0.98, 0.0108), (1.31, 0.0080), (1.60, 0.0062), (1.85, 0.0050), (2.06, 0.0042), (2.21, 0.0036))):
        rb = float(r(y)); c = v3(0, y, rb + R * 1.55); W = 0.0011 + 0.0007 * (R / 0.015)
        it.add(torus(R, W * 1.25, 22, 8), M.steel('#c9ced2', 0.18), T(*c) @ RX(math.pi / 2 - 0.25)); it.add(torus(R - W * 0.9, W * 0.8, 22, 8), M.plastic('#1b2c44', 0.12), T(*c) @ RX(math.pi / 2 - 0.25))
        for s in (-1, 1): it.add(sweep(smooth([v3(s * R * 0.8, y - R * 0.1, c[2] - R * 0.45), v3(s * R * 0.42, y + R * 0.5, rb + R * 0.35), v3(0, y + R * 1.6, rb + W), v3(0, y + R * 2.6, rb + W * 0.6)], 9), W * 0.8, 6), M.steel('#c9ced2', 0.18), density=0.6)
        it.add(sweep(smooth([v3(0, y + R * 0.1, c[2] - R * 1.0), v3(0, y - R * 0.6, rb + R * 0.2), v3(0, y - R * 1.7, rb + W * 0.6)], 8), W * 0.8, 6), M.steel('#c9ced2', 0.18), density=0.6)
        for a, b in ((y + R * 1.5, y + R * 2.9), (y - R * 1.9, y - R * 0.8)): it.add(sweep([v3(0, a - 0.002, 0), v3(0, a, 0), v3(0, b, 0), v3(0, b + 0.002, 0)], [rb + 0.0002, rb + W * 1.3, rb + W * 1.3, rb + 0.0002], 12), M.thread('#b5232b' if i % 2 == 0 else '#e2b33c'), density=0.8)
    it.add(torus(0.0032, 0.0008, 16, 6), M.steel('#c9ced2', 0.18), T(0, y1 + 0.004, 0.0016) @ RX(0.9)); it.add(sweep([v3(0, y1 - 0.012, 0), v3(0, y1 + 0.001, 0)], 0.0019, 10), M.gold())


def rod():
    it = item('rod', 'gear', 1.15); reel_seat(it)
    it.dot('foregrip', 0, 0.25, 0).dot('butt', 0, -0.38, 0).dot('tip', 0, 2.325, 0.002).dot('spool', 0, 0.075, 0.066)
    # spinning reel hanging on +Z: foot and stem, gearbox, spool towards the tip, rotor with its bail
    st = smooth([v3(0, -0.006, 0.0125), v3(0, -0.004, 0.030), v3(0, -0.010, 0.050), v3(0, -0.014, 0.060)], 10); it.add(sweep(st, np.linspace(0.0064, 0.0082, 10), 12, squash=(1.35, 0.75), up=(0, 1, 0)), M.paint('#1f2d38', 0.25))
    foot = smooth([v3(0, -0.046, 0.0128), v3(0, -0.018, 0.0150), v3(0, 0.012, 0.0150), v3(0, 0.044, 0.0128)], 12); it.add(sweep(foot, [0.0022, .0042, .005, .0055, .006, .006, .006, .006, .0055, .005, .0042, .0022], 10, squash=(0.42, 1.0), up=(0, 0, 1)), M.paint('#1f2d38', 0.25))
    box = lambda p: p * np.stack([1 + 0 * p[:, 0], np.ones(len(p)), np.ones(len(p))], 1)
    it.add(sphere(1, 26, 16).at(S(0.0165, 0.027, 0.023)), M.paint('#1f2d38', 0.25), T(0, -0.022, 0.070)); it.add(drum(0.0185, 0.004, 0.0012, 28), M.anodised('#c8972e'), T(0.0155, -0.022, 0.070) @ RZ(math.pi / 2)); it.add(drum(0.0165, 0.003, 0.001, 28), M.steel('#8d969d'), T(-0.0160, -0.022, 0.070) @ RZ(math.pi / 2))
    for k in range(4): a = k * TAU / 4 + 0.5; it.add(bolt(0.0018, 0.0012, False), M.steel(), T(-0.0172, -0.022 + math.cos(a) * 0.012, 0.070 + math.sin(a) * 0.012) @ RZ(math.pi / 2))
    ax = T(0, 0, 0.070)
    rot = it.child('rod__rotor', ax); rot.add(lathe([(0.010, -0.002), (0.0225, 0.000), (0.0245, 0.006), (0.0245, 0.024), (0.0232, 0.026)], 30, cap0=True), M.paint('#24333f', 0.28)); rot.add(lathe([(0.0232, 0.026), (0.0222, 0.024), (0.0222, 0.008)], 30), M.plastic('#15181b'))
    for s in (-1, 1): rot.add(rbox(0.004, 0.040, 0.014, 0.0018, 2), M.paint('#24333f', 0.28), T(s * 0.0268, 0.028, 0)); rot.add(drum(0.0052, 0.004, 0.001, 14), M.anodised('#c8972e'), T(s * 0.0290, 0.044, 0) @ RZ(math.pi / 2))
    arc = [v3(math.cos(a) * 0.0285, 0.046 + 0.010 * math.sin(a), math.sin(a) * 0.034) for a in np.linspace(0, math.pi, 22)]; rot.add(sweep(arc, 0.0010, 7), M.steel('#dfe4e8', 0.12)); rot.add(drum(0.0032, 0.006, 0.001, 12), M.gold(), T(0.0285, 0.047, 0.003) @ RX(1.2))
    sp = it.child('rod__spool', ax); sp.add(lathe([(0.0215, 0.010), (0.0215, 0.020), (0.0175, 0.022)], 30, cap0=True), M.anodised('#b9c1c7', 0.2)); sp.add(lathe([(0.0175, 0.022), (0.0190, 0.026), (0.0190, 0.040), (0.0178, 0.044)], 30), M.thread('#7fc3a8', 1500, 0.35)); sp.add(lathe([(0.0172, 0.0435), (0.0218, 0.0455), (0.0222, 0.0475), (0.0195, 0.0495), (0.0120, 0.0500)], 30), M.anodised('#c8972e')); sp.add(lathe([(0.0120, 0.0495), (0.0118, 0.0555), (0.0100, 0.0575)], 18, cap1=True), M.plastic('#20262b'))
    for k in range(10): a = k * TAU / 10; sp.add(sphere(0.0022, 8, 6).at(S(1, 2.2, 1)), M.plastic('#20262b'), T(math.cos(a) * 0.0118, 0.0525, math.sin(a) * 0.0118), 0.6)
    # crank on the left (+X)
    ck = it.child('rod__crank', T(0.0180, -0.022, 0.070)); ck.add(sweep([v3(0, 0, 0), v3(0.012, 0, 0)], [0.0045, 0.0036], 12), M.steel()); ck.add(sweep(smooth([v3(0.011, 0.012, 0), v3(0.013, 0, 0), v3(0.016, -0.024, 0), v3(0.017, -0.044, 0)], 12), np.linspace(0.0030, 0.0038, 12), 10, squash=(0.6, 1.2), up=(1, 0, 0)), M.steel('#c9ced2', 0.2)); ck.add(drum(0.0050, 0.004, 0.001, 16), M.anodised('#c8972e'), T(0.0125, 0, 0) @ RZ(math.pi / 2))
    ck.add(lathe([(0.0030, 0.0), (0.0062, 0.002), (0.0088, 0.009), (0.0086, 0.016), (0.0060, 0.0215), (0.0025, 0.023)], 18, cap1=True), M.wood('#3b1a10', '#7a3a20', 0.2), T(0.019, -0.044, 0) @ RZ(-math.pi / 2)); ck.add(sweep([v3(0.0165, -0.044, 0), v3(0.021, -0.044, 0)], 0.0022, 8), M.steel()); ck.dot('gripL', 0.031, -0.044, 0)


def bobber():
    it = item('bobber', 'gear', 1.4); p = smooth(np.array([(0.004, -0.050, 0), (0.016, -0.040, 0), (0.0262, -0.014, 0), (0.0270, 0.006, 0), (0.0205, 0.028, 0), (0.0085, 0.042, 0), (0.0050, 0.047, 0)]), 26); split = 13
    prof = [tuple(q[:2]) for q in p]; it.add(lathe(prof[:split + 1], 26, cap0=True), M.paint('#f6f1e6', 0.16, 0.5, '#c79a62')); it.add(lathe(prof[split:], 26), M.paint('#e2352b', 0.16, 0.5, '#c79a62'))
    it.add(lathe([(prof[split][0] + 0.0001, prof[split][1] - 0.0022), (prof[split][0] + 0.0007, prof[split][1] - 0.0012), (prof[split][0] + 0.0007, prof[split][1] + 0.0012), (prof[split][0] + 0.0001, prof[split][1] + 0.0022)], 26), M.plain('#1c2430', 0.25))
    it.add(sweep([v3(0, 0.046, 0), v3(0, 0.135, 0)], [0.0030, 0.0021], 10), M.paint('#fff3d0', 0.2, 0.2)); 
    for y, c in ((0.088, '#1c2430'), (0.108, '#e2352b')): it.add(sweep([v3(0, y, 0), v3(0, y + 0.012, 0)], 0.0029, 10), M.plain(c, 0.25))
    it.add(sphere(0.0062, 14, 10), M.plain('#ff6a1f', 0.2), T(0, 0.139, 0)); it.add(sweep([v3(0, -0.048, 0), v3(0, -0.082, 0)], [0.0024, 0.0017], 8), M.steel()); it.add(torus(0.0040, 0.0009, 14, 6), M.steel(), T(0, -0.086, 0)); it.dot('line', 0, 0.05, 0).dot('hook', 0, -0.09, 0)


def fishhook():
    it = item('fishhook', 'gear', 2.0); P = smooth([v3(0, 0, 0), v3(0, -0.022, 0), v3(0.001, -0.034, 0), v3(0.007, -0.0415, 0), v3(0.0135, -0.036, 0), v3(0.0145, -0.025, 0)], 30); it.add(sweep(P, np.r_[np.full(24, 0.0010), np.linspace(0.0010, 0.0001, 6)], 8), M.steel('#c9ced2', 0.15)); it.add(sweep([v3(0.0142, -0.029, 0), v3(0.0112, -0.0315, 0)], [0.0008, 0.0001], 5), M.steel('#c9ced2', 0.15)); it.add(torus(0.0020, 0.0007, 12, 6), M.steel('#c9ced2', 0.15), T(0, 0.002, 0)); it.dot('point', 0.0145, -0.025, 0)
    q = smooth([v3(0.0005, -0.036, 0.001), v3(0.006, -0.043, 0.0015), v3(0.013, -0.040, -0.001), v3(0.016, -0.046, 0.002), v3(0.012, -0.053, -0.002)], 18); it.add(sweep(q, 0.0021 + 0.0003 * np.cos(np.arange(18) * 2.2), 9), M.plain('#d98a7a', 0.28, 0.0006, 500))


def stand():
    """Marks a fishing spot: forked driftwood, a creel, a tin of bait, a landing net. The rod that leans in it is the `rod` itself (node `rest`)."""
    it = item('rodStand', 'gear', 0.34)
    it.add(sweep(smooth([v3(0.01, -0.30, 0), v3(-0.006, 0.05, 0.005), v3(0.008, 0.34, -0.004), v3(0, 0.60, 0)], 16), np.linspace(0.026, 0.020, 16) * (1 + 0.06 * np.sin(np.arange(16) * 2.3)), 12), M.wood('#6a4a30', '#a98a66', 0.75, grain=5))
    for s in (-1, 1): it.add(sweep(smooth([v3(0, 0.575, 0), v3(s * 0.045, 0.665, 0), v3(s * 0.070, 0.78, 0.01 * s)], 10), np.linspace(0.0175, 0.0115, 10), 10), M.wood('#6a4a30', '#a98a66', 0.75, grain=5))
    it.add(sweep([v3(math.cos(a) * 0.0235, 0.53 + 0.0065 * a / TAU, math.sin(a) * 0.0235) for a in np.linspace(0, TAU * 7, 90)], 0.0032, 6), M.rope('#d8c08c', turns=160))
    it.add(sphere(0.012, 10, 8).at(S(1, 0.7, 1)), M.wood('#5a3d26', '#8f6d48', 0.75, grain=5), T(0.016, 0.31, 0.014)); it.dot('rest', 0, 0.115, -0.36, RX(1.02))
    # creel: a woven basket with a lid, straps and a loop of leather
    B = T(0.50, 0.0, -0.16) @ RY(-0.35); el = lambda a, k: 1.0 / math.sqrt((math.cos(a)) ** 2 + (math.sin(a) / 0.72) ** 2) * (1 - 0.05 * max(0, -math.sin(a)))
    it.add(lathe([(0.150, 0.004), (0.176, 0.05), (0.186, 0.12), (0.178, 0.19), (0.158, 0.232)], 40, cap0=True, wobble=el), M.wicker(nx=22, ny=52), B); it.add(lathe([(0.158, 0.232), (0.151, 0.232), (0.150, 0.16)], 40, wobble=el), M.wicker('#5d3f22', '#9a7443', 22, 52), B)
    rim = [v3(math.cos(a) * 0.158 * el(a, 0), 0.234, -math.sin(a) * 0.158 * el(a, 0)) for a in np.arange(40) * TAU / 40]; it.add(sweep(rim, 0.0085, 8, closed=True), M.rope('#c79a5c', '#7b5128', 34, 2), B)
    lid = B @ T(0, 0.246, -0.0) @ RX(-0.06); it.add(lathe([(0.166, 0.0), (0.160, 0.013), (0.120, 0.026), (0.060, 0.033), (0.0, 0.035)], 40, wobble=el), M.wicker(nx=22, ny=64), lid); rim2 = [v3(math.cos(a) * 0.166 * el(a, 0), 0.0, -math.sin(a) * 0.166 * el(a, 0)) for a in np.arange(40) * TAU / 40]; it.add(sweep(rim2, 0.0075, 8, closed=True), M.rope('#c79a5c', '#7b5128', 34, 2), lid)
    for x in (-0.07, 0.07): it.add(strip(smooth([v3(x, 0.286, 0.0), v3(x, 0.272, 0.080), v3(x, 0.240, 0.126), v3(x, 0.18, 0.139), v3(x, 0.10, 0.142)], 18), 0.022, 0.0035, (0, 1, 0.3)), M.leather(), B); it.add(torus(0.0105, 0.0020, 4, 6), M.gold(), B @ T(x, 0.165, 0.1430) @ RZ(math.pi / 4))
    it.add(strip(smooth([v3(-0.176, 0.19, 0.0), v3(-0.215, 0.10, 0.03), v3(-0.22, 0.012, 0.10), v3(-0.12, 0.006, 0.20), v3(0.04, 0.006, 0.215), v3(0.17, 0.010, 0.13), v3(0.205, 0.09, 0.03), v3(0.178, 0.19, 0.0)], 44), 0.026, 0.0035, (-1, 0, 0)), M.webbing('#7a5c36', '#c9a15a'), B)
    # bait tin with a lid leaning on it, and worms' earth
    C = T(-0.36, 0.0, 0.02); it.add(lathe([(0.050, 0.0), (0.052, 0.003), (0.050, 0.006), (0.050, 0.066), (0.0525, 0.069), (0.0500, 0.071)], 30, cap0=True), M.paint('#2f7f8f', 0.35, 1.2), C); it.add(lathe([(0.050, 0.071), (0.0482, 0.069), (0.0482, 0.05), (0.0, 0.054)], 30), M.plain('#3a2718', 0.95, 0.008, 120), C); it.add(sweep([v3(0.0503 * math.cos(a), 0.024, 0.0503 * math.sin(a)) for a in np.arange(30) * TAU / 30], 0.0016, 6, closed=True), M.paint('#f0c04a', 0.35, 1.2), C)
    it.add(lathe([(0.0, 0.004), (0.048, 0.004), (0.0530, 0.003), (0.0540, 0.0), (0.0540, -0.010), (0.0525, -0.010), (0.0520, 0.0), (0.0, 0.0015)][::-1], 30), M.paint('#2f7f8f', 0.35, 1.2), T(-0.300, 0.047, 0.055) @ RZ(-1.15) @ RY(0.4))
    for k in range(3): p = smooth([v3(-0.02 + 0.02 * k, 0.054, 0.01 * k), v3(-0.01 + 0.012 * k, 0.062, 0.014), v3(0.004, 0.056, 0.02 - 0.014 * k), v3(0.018, 0.061, 0.004 * k)], 12); it.add(sweep(p, 0.0026, 7), M.plain('#c8776a', 0.35, 0.0006, 500), C, 1.5)


def junk():
    # an old boot, dripping: mouth of the hook at the top of the shaft
    it = item('junkBoot', 'gear', 0.55); n = 40; ys = [-0.318, -0.306, -0.285, -0.265, -0.245, -0.225, -0.200, -0.165, -0.12, -0.06, 0.0]
    back = lambda y: curve(ys, [-0.050, -0.056, -0.058, -0.058, -0.057, -0.055, -0.053, -0.053, -0.055, -0.058, -0.061], y); front = lambda y: curve(ys, [0.186, 0.200, 0.198, 0.182, 0.150, 0.115, 0.087, 0.067, 0.058, 0.057, 0.059], y); wide = lambda y: curve(ys, [0.043, 0.048, 0.048, 0.046, 0.044, 0.042, 0.041, 0.042, 0.044, 0.048, 0.052], y)
    def slice_(y, k=1.0, sag=1.0):
        """Outline of the boot at one height: a foot low down (broad at the ball, narrow at the waist), an oval higher up."""
        t = np.arange(n) * TAU / n; zb, zf = float(back(y)), float(front(y)); u = np.cos(t); foot = max(0, min(1, (-0.215 - y) / 0.05)); w = float(wide(y)) * (1 - foot * (0.20 * np.exp(-((u + 0.15) / 0.35) ** 2) + 0.12 * np.clip(-u, 0, 1)))
        crease = sag * 0.0026 * math.sin(y * 210) * np.exp(-((y + 0.175) / 0.05) ** 2) * (0.6 + 0.4 * np.cos(t * 2)); lean = 0.004 * np.sin(t * 2 + 1) * max(0, y / 0.06 + 1) * sag
        return np.stack([np.sin(t) * (w + crease) * k, np.full(n, y) + lean, (zb + zf) / 2 + u * ((zf - zb) / 2 + crease) * k], 1)
    hs = np.concatenate([np.linspace(-0.318, -0.23, 14), np.linspace(-0.222, -0.13, 16), np.linspace(-0.115, 0, 7)]); R_ = [slice_(y) for y in hs]; tall = M.leather('#5a3a22', 0.38, 2.2); it.add(grid(R_, cap0=True), tall)
    it.add(sweep(slice_(-0.0015, 1.02), 0.0032, 8, closed=True), M.leather('#3b2616', 0.45)); it.add(grid([slice_(y, 0.95) for y in (0.0, -0.05, -0.11)]), M.leather('#2a1b10', 0.6)); it.add(grid([slice_(-0.112, 0.95), slice_(-0.113, 0.3)], cap1=True), M.leather('#2a1b10', 0.6))
    # welt, sole and stacked heel, all cut to the foot
    out = slice_(-0.306, 1.0, 0); flat = lambda k, cut=None: [(p[0] * k, (p[2] - 0.07) * (1 + (k - 1) * 0.5) + 0.07) for p in out[::-1] if cut is None or p[2] < cut]
    it.add(plate(flat(1.09), 0.006, 0.0018), M.leather('#8a5f38', 0.55), T(0, -0.319, 0) @ RX(-math.pi / 2) @ S(1, -1, 1)); it.add(plate(flat(1.07), 0.009, 0.0025), M.rubber('#1f1c1a'), T(0, -0.3265, 0) @ RX(-math.pi / 2) @ S(1, -1, 1)); it.add(plate(flat(1.05, 0.022), 0.022, 0.003), M.rubber('#1f1c1a'), T(0, -0.3415, 0) @ RX(-math.pi / 2) @ S(1, -1, 1))
    for q_ in slice_(-0.306, 1.055, 0)[::1]: it.add(rbox(0.0010, 0.0012, 0.0040, 0.0003, 1), M.thread('#d8c49a'), T(q_[0], -0.3158, q_[2]) @ RY(math.atan2(q_[0], (q_[2] - 0.07) * 0.35)), 0.4)
    on = lambda x, y, off=0.0: (lambda zb, zf, w: v3(x, y, (zb + zf) / 2 + (zf - zb) / 2 * math.sqrt(max(0, 1 - (x / w) ** 2)) + off))(float(back(y)), float(front(y)), float(wide(y)))
    rows = [-0.045, -0.078, -0.111, -0.144, -0.175, -0.203]
    for k, y in enumerate(rows):
        slope = math.atan2(float(front(y - 0.006)) - float(front(y + 0.006)), 0.012)
        for s in (-1, 1): it.add(torus(0.0042, 0.0014, 14, 6), M.gold('#a8864a', 0.4), T(*on(s * 0.019, y, 0.0006)) @ RY(s * 0.42) @ RX(-slope))
        if k: a_, b_ = on(-0.019, rows[k - 1], 0.002), on(0.019, y, 0.002); it.add(sweep(smooth([a_, (a_ + b_) / 2 + v3(0, 0, 0.005), b_], 10), 0.0019, 6), M.rope('#8a7850', turns=300, deep=0.001)); a_, b_ = on(0.019, rows[k - 1], 0.002), on(-0.019, y, 0.002); it.add(sweep(smooth([a_, (a_ + b_) / 2 + v3(0, 0, 0.0085), b_], 10), 0.0019, 6), M.rope('#8a7850', turns=300, deep=0.001))
    it.add(strip([on(0, y, 0.0002) for y in np.linspace(0.012, -0.215, 18)], 0.026, 0.0022, (0, 0, 1)), M.leather('#6b4a2e', 0.5))
    for k, (side, y, z) in enumerate(((1, -0.26, 0.14), (-1, -0.285, 0.10), (1, -0.29, 0.02))):          # barnacles, sitting on the outline of the foot
        ring = slice_(y); x, y, z = min((r for r in ring if r[0] * side > 0), key=lambda r: abs(r[2] - z)); it.add(lathe([(0.0085 - 0.001 * k, 0.0), (0.0066, 0.005), (0.0036, 0.0085), (0.0028, 0.0075)], 12, wobble=lambda a, i: 1 + 0.07 * math.cos(6 * a)), M.shell_('#e8dccb', '#b9a58c', 3), aim(v3(x, 0.02, (z - 0.07) * 0.3), (x * 0.97, y, z)))
    it.add(strip(smooth([v3(0, -0.05, -0.056), v3(0, 0.0, -0.060), v3(0, 0.008, -0.054), v3(0, -0.04, -0.050)], 12), 0.016, 0.0025, (0, 0, -1)), M.leather('#5a3a22')); 
    for k in range(4): a = k * 1.7; it.add(sweep(smooth([v3(math.cos(a) * 0.046, -0.02, math.sin(a) * 0.05), v3(math.cos(a) * 0.058, -0.10, math.sin(a) * 0.066), v3(math.cos(a + 0.3) * 0.060, -0.20 - 0.03 * k, math.sin(a + 0.3) * 0.075)], 14), np.linspace(0.006, 0.0015, 14), 6, squash=(0.25, 1)), M.scaly('#5f7a2c', '#a8b24a', '#33451a'))
    # a tangle of weed
    it = item('junkWeed', 'gear', 0.7); q = np.random.default_rng(4)
    for k in range(17):
        a = q.uniform(0, TAU); l = q.uniform(0.16, 0.36); r0 = q.uniform(0.02, 0.07); m = 22; pts = [v3(math.cos(a + t * 1.3) * r0 * (t * 1.6) ** 0.7 + 0.008 * math.sin(t * 9 + k), -l * t, math.sin(a + t * 1.3) * r0 * (t * 1.6) ** 0.7 + 0.008 * math.cos(t * 8 + k)) for t in np.linspace(0, 1, m)]
        w = np.array([0.011 * math.sin(math.pi * min(1, t * 0.9 + 0.08)) ** 0.6 * (1 + 0.25 * math.sin(t * 40)) for t in np.linspace(0, 1, m)]) + 0.0008; it.add(sweep(pts, w, 6, squash=(0.14, 1.0), twist=0.12), M.scaly('#5f7a2c', '#b8b84a', '#2f4218') if k % 3 else M.scaly('#7a5a2a', '#c49a4a', '#4a3014'))
        if k % 2 == 0:
            for j in (8, 13, 17): it.add(sphere(0.0062, 10, 7), M.scaly('#8a8a36', '#d8cc6a', '#4e5220'), T(*(pts[j] + v3(0.008, 0, 0.004))))
    # an old rope grown over with shells
    it = item('junkRope', 'gear', 0.7); P = smooth([v3(0, 0, 0), v3(0.03, -0.08, 0.02), v3(-0.05, -0.16, 0.03), v3(0.05, -0.22, -0.03), v3(-0.03, -0.27, -0.04), v3(0.02, -0.18, 0.05), v3(0.06, -0.30, 0.02), v3(0.0, -0.40, 0.0), v3(-0.02, -0.46, 0.01)], 70); it.add(sweep(P, 0.0125, 14), M.rope('#a3946a', '#4f4a2e', 26, 3, 0.006))
    for k in range(9): it.add(sweep(smooth([P[-1], P[-1] + v3(0.012 * math.cos(k * 0.7), -0.03, 0.012 * math.sin(k * 0.7)), P[-1] + v3(0.028 * math.cos(k * 0.7), -0.055 - 0.004 * (k % 3), 0.028 * math.sin(k * 0.7))], 7), np.linspace(0.0034, 0.0014, 7), 5), M.rope('#a3946a', '#4f4a2e', 90, 2, 0.002))
    for k, i in enumerate((8, 15, 22, 30, 36, 44, 52, 60)):
        o = norm(v3(math.cos(k * 2.1), 0.3, math.sin(k * 2.1))); s_ = 0.013 + 0.005 * (k % 3); fan = lambda p: p * (1 + 0.07 * np.cos(np.arctan2(p[:, 2], p[:, 0]) * 14))[:, None]
        it.add(lathe([(1.0, 0.0), (0.93, 0.18), (0.72, 0.36), (0.40, 0.50), (0.0, 0.56)], 42).bend(lambda p: fan(p) * (1, 1, 0.86)).at(S(s_)), M.shell_(['#f0d9c0', '#e8b8a0', '#d9d4cc'][k % 3], ['#c98a6a', '#a8604a', '#8f8a96'][k % 3], 14), aim(o, P[i] + o * 0.008))


def build():
    rod(); bobber(); fishhook(); stand(); junk()
