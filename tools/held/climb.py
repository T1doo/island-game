"""Climbing gear: piton with its carabiner, hammer, grapnel hook, rope gun."""
from lib import *
import mats as M


def dee(w, h, n=44):
    """Offset-D outline of a carabiner, spine on -X, in XY."""
    return smooth([(-w * .5, -h * .32, 0), (-w * .5, h * .30, 0), (-w * .34, h * .46, 0), (-w * .02, h * .5, 0), (w * .33, h * .40, 0), (w * .5, h * .22, 0), (w * .42, -h * .30, 0), (w * .22, -h * .46, 0), (-w * .1, -h * .5, 0), (-w * .38, -h * .45, 0)], n, True)


def carabiner(node, M4, col='#e8742c', w=0.056, h=0.100, r=0.0052):
    P = dee(w, h, 60); k = [i for i, p in enumerate(P) if p[0] > w * .30 and -h * .27 < p[1] < h * .25]; keep = [p for p in np.roll(P, -(k[-1]), axis=0)][:len(P) - len(k) + 2]
    node.add(sweep(keep, r, 14, squash=(1.0, 0.86), up=(0, 0, 1)), M.anodised(col), M4)
    a, b = keep[-1], keep[0]; a, b = (a, b) if a[1] < b[1] else (b, a); d = b - a
    node.add(sweep([a + d * t for t in (0.0, 0.5, 0.97)], r * 0.80, 12), M.steel('#c4cacf', 0.2), M4); node.add(sweep([a + d * t for t in (0.36, 0.38, 0.66, 0.68)], [r * 1.0, r * 1.22, r * 1.22, r * 1.0], 16), M.anodised('#2f3b46'), M4)
    for j in range(6): node.add(sweep([a + d * (0.41 + 0.045 * j), a + d * (0.42 + 0.045 * j)], r * 1.29, 16), M.anodised('#2f3b46'), M4, 0.6)
    for p, s_ in ((a, 1), (b, 1)): node.add(drum(r * 0.34, r * 2.1, 0.0004, 10), M.steel(), M4 @ T(*(p + d * (0.05 if p is a else -0.02))) @ RX(math.pi / 2))


def piton():
    it = item('piton', 'gear', 1.5)
    # angle blade: a V of forged steel driven along -Z; the head and its eye stay outside
    n = 14; rings = []
    for z, w, h in ((0.034, 0.0135, 0.0175), (0.022, 0.0135, 0.0175), (0.006, 0.0120, 0.0165), (-0.03, 0.0100, 0.0135), (-0.07, 0.0070, 0.0090), (-0.10, 0.0036, 0.0042), (-0.113, 0.0012, 0.0014)):
        V = [(-w, h * .45), (-w * .55, h * .62), (0, -h * .10), (w * .55, h * .62), (w, h * .45), (w * .75, 0), (w * .18, -h * .62), (-w * .18, -h * .62), (-w * .75, 0)]; rings.append(np.array([(x, y, z) for x, y in V]))
    g = grid(rings, cap0=True, cap1=True); it.add(g, M.forged()); it.add(rbox(0.040, 0.032, 0.013, 0.0035, 3, lambda p: p * (1 - 0.10 * (p[2] > 0), 1 - 0.10 * (p[2] > 0), 1)), M.forged('#7d858b', 0.36), T(0, -0.001, 0.036))
    it.add(sphere(1, 18, 8).at(S(0.0145, 0.0125, 0.0022)), M.steel('#c4cacf', 0.35), T(0, -0.001, 0.0425))       # peened face
    # eye plate under the head, with a steel ring
    eye = [(0.013 * math.cos(a) * (1.25 if math.sin(a) > 0 else 1), 0.017 * math.sin(a)) for a in np.arange(26) * TAU / 26]; it.add(sweep(np.array([(x, y, 0) for x, y in eye]), 0.0047, 10, closed=True, up=(0, 0, 1), squash=(0.8, 1.15)), M.forged(), T(0, -0.030, 0.031))
    it.add(torus(0.0190, 0.0034, 30, 10), M.steel('#b9c0c5', 0.25, rust=0.25), T(0, -0.054, 0.034) @ RY(math.pi / 2 - 0.18))
    carabiner(it, T(0.002, -0.114, 0.037) @ RZ(0.10) @ RY(0.35)); it.dot('clip', 0.0, -0.156, 0.037).dot('head', 0, 0, 0.044).dot('tip', 0, 0, -0.113)


def hammer():
    it = item('hammer', 'gear', 0.95); pts = [v3(0, y, 0) for y in np.linspace(-0.085, 0.195, 18)]; r = curve([-0.085, -0.075, -0.04, 0.02, 0.09, 0.195], [0.0125, 0.0165, 0.0150, 0.0158, 0.0118, 0.0112], [p[1] for p in pts]); it.add(sweep(pts, r, 16, squash=(1.25, 0.86), up=(0, 0, 1)), M.wood('#7a4a26', '#c08a50', 0.38))
    it.add(sweep([v3(0, y, 0) for y in np.linspace(-0.066, 0.052, 30)], 0.0166 + 0.0006 * np.cos(np.arange(30) * math.pi), 16, squash=(1.2, 0.86), up=(0, 0, 1)), M.webbing('#2b3238', '#e8742c', False, 420))
    H = T(0, 0.212, 0); it.add(rbox(0.030, 0.036, 0.044, 0.005, 3), M.forged('#767d83', 0.4), H); it.add(sweep([v3(0, 0, 0.020), v3(0, 0, 0.034), v3(0, 0, 0.044), v3(0, 0, 0.060)], [0.0135, 0.0125, 0.0165, 0.0168], 20), M.forged('#767d83', 0.4), H); it.add(drum(0.0168, 0.006, 0.0018, 24), M.steel('#c4cacf', 0.3), H @ T(0, 0, 0.0615) @ RX(math.pi / 2))
    rings = [np.array([(x * w, y * h + dy, z) for x, y in ((1, -.6), (1, .6), (.6, 1), (-.6, 1), (-1, .6), (-1, -.6), (-.6, -1), (.6, -1))]) for z, w, h, dy in ((-0.018, 0.0130, 0.0150, 0), (-0.045, 0.0110, 0.0100, -0.002), (-0.085, 0.0095, 0.0058, -0.010), (-0.118, 0.0060, 0.0024, -0.022), (-0.128, 0.0036, 0.0008, -0.027))]; it.add(grid(rings, cap0=True, cap1=True), M.forged('#767d83', 0.4), H)
    it.add(drum(0.0125, 0.044, 0.002, 20), M.steel('#9aa2a8', 0.3), H @ S(1, 1, 0.75)); it.add(torus(0.0085, 0.0022, 20, 8), M.steel(), T(0, -0.094, 0) @ RY(math.pi / 2)); it.add(sweep(smooth([v3(0, -0.100, 0.002), v3(0.02, -0.135, 0.012), v3(0.004, -0.180, 0.004), v3(-0.020, -0.140, -0.010), v3(0, -0.100, -0.002)], 40), 0.0024, 8), M.rope('#e8742c', '#a34a16', 190, 3, 0.001), density=0.8); it.dot('face', 0, 0.212, 0.066)


def grapnel(name='hook', k=1.0):
    """Three-armed grapnel: shaft along +Z, arms sweep back; the rope is tied to the ring at the tail (node `tail`)."""
    it = item(name, 'gear', 1.1); hook_parts(it, S(k)); it.dot('tail', 0, 0, -0.122 * k); return it


def hook_parts(it, M4):
    it.add(sweep([v3(0, 0, z) for z in (-0.108, -0.09, -0.03, 0.03, 0.052)], [0.0075, 0.0085, 0.0080, 0.0095, 0.0105], 16), M.forged('#7d858b', 0.36), M4); it.add(sweep([v3(0, 0, 0.050), v3(0, 0, 0.062), v3(0, 0, 0.090)], [0.0125, 0.0115, 0.0006], 16), M.steel('#c9ced2', 0.22), M4); it.add(sweep([v3(0, 0, 0.026), v3(0, 0, 0.030), v3(0, 0, 0.046), v3(0, 0, 0.050)], [0.0105, 0.0150, 0.0150, 0.0110], 20), M.anodised('#e8742c'), M4)
    for z in (-0.058, -0.066, -0.074): it.add(torus(0.0088, 0.0016, 20, 6), M.anodised('#e8742c'), M4 @ T(0, 0, z), 0.8)
    for j in range(3):
        A = M4 @ RZ(j * TAU / 3); P = smooth([v3(0, 0.008, 0.040), v3(0, 0.030, 0.050), v3(0, 0.056, 0.034), v3(0, 0.066, 0.000), v3(0, 0.060, -0.036)], 22); it.add(sweep(P, np.r_[np.linspace(0.0064, 0.0052, 16), np.linspace(0.0050, 0.0006, 6)], 10, squash=(1.25, 0.72), up=(0, 1, 0)), M.forged('#8b9399', 0.32), A)
        it.add(plate([(-0.0008, 0.0), (0.0008, 0.0), (0.0008, 0.018), (-0.0008, 0.013)][::1], 0.010, 0.0004, 1), M.steel('#c9ced2', 0.22), A @ T(0, 0.052, -0.012) @ RX(0.7)); it.add(plate([(0.0, 0.007), (0.036, 0.013), (0.022, 0.021), (0.006, 0.030)], 0.0034, 0.0008, 1), M.forged('#6f767c'), A @ T(0, 0, 0.012) @ RY(-math.pi / 2)); it.add(drum(0.0036, 0.014, 0.0008, 12), M.steel(), A @ T(0, 0.0125, 0.0395) @ RZ(math.pi / 2))
    it.add(torus(0.0110, 0.0026, 22, 8), M.steel(), M4 @ T(0, 0, -0.114) @ RX(math.pi / 2))


def ropegun():
    """Compressed-air rope launcher. Origin in the pistol grip, barrel along +Z 0.085 m above it; `hook` is the loaded grapnel."""
    it = item('ropegun', 'gear', 0.80); by = 0.085; B = T(0, by, 0) @ RX(math.pi / 2)            # B: +Y of a shape becomes +Z along the barrel
    it.add(lathe([(0.0215, 0.02), (0.0215, 0.18), (0.0205, 0.19)], 28), M.steel('#59636b', 0.3), B); it.add(lathe([(0.0205, 0.186), (0.0268, 0.190), (0.0282, 0.196), (0.0282, 0.222), (0.0262, 0.228), (0.0200, 0.230), (0.0182, 0.226), (0.0182, 0.15)], 28), M.anodised('#e8742c'), B)
    for k in range(6): a = k * TAU / 6; it.add(rbox(0.004, 0.020, 0.004, 0.0012, 2), M.plastic('#15181b'), B @ RY(a) @ T(0.0275, 0.209, 0))
    it.add(sweep([v3(0, y, 0) for y in np.linspace(0.105, 0.172, 26)], 0.0232 + 0.0012 * np.cos(np.arange(26) * math.pi), 24), M.plastic('#22282d'), B)                       # ribbed handguard
    # receiver: two rounded side plates over a core, vents, screws, an ejection cover
    it.add(rbox(0.038, 0.060, 0.150, 0.006, 3, lambda p: p * (1, 1, 1) + (0, 0.004 * (p[2] < 0), 0)), M.paint('#2c3b46', 0.32, 1.0), T(0, by - 0.012, -0.012))
    out = [(-0.080, 0.022), (-0.084, -0.010), (-0.060, -0.034), (0.030, -0.036), (0.058, -0.022), (0.064, 0.006), (0.052, 0.026)]
    for s in (-1, 1):
        it.add(plate(out, 0.006, 0.0018), M.paint('#f1ead9', 0.3, 1.0), T(s * 0.0205, by - 0.008, -0.004) @ RY(-math.pi / 2)); it.add(plate([(-0.050, 0.004), (-0.044, -0.004), (0.016, -0.004), (0.024, 0.004), (0.016, 0.009), (-0.044, 0.009)], 0.007, 0.0012), M.anodised('#e8742c'), T(s * 0.0210, by - 0.004, -0.004) @ RY(-math.pi / 2))
        for z, y in ((-0.072, 0.014), (-0.056, -0.026), (0.026, -0.028), (0.050, 0.016)): it.add(bolt(0.0040, 0.0026), M.steel(), T(s * 0.0232, by - 0.008 + y, -0.004 + z) @ RZ(-s * math.pi / 2)) 
        for k in range(4): it.add(rbox(0.0074, 0.0100, 0.0030, 0.0008, 1), M.plastic('#15181b'), T(s * 0.0206, by - 0.028, -0.040 + 0.0085 * k) @ RX(0.35), 0.6)
    # grip, trigger, guard
    gp = [v3(0, y, z) for y, z in ((0.050, 0.004), (0.030, 0.004), (0.0, 0.0), (-0.030, -0.007), (-0.052, -0.014))]; it.add(sweep(smooth(gp, 18), curve([0, .3, .6, .9, 1], [0.0200, 0.0185, 0.0205, 0.0215, 0.0200], np.linspace(0, 1, 18)), 18, squash=(0.82, 1.18), up=(1, 0, 0)), M.wood('#5a2c18', '#a35f34', 0.32)); it.add(rbox(0.036, 0.007, 0.052, 0.003, 2), M.anodised('#e8742c'), T(0, -0.056, -0.015) @ RX(0.24))
    for s in (-1, 1): it.add(drum(0.0062, 0.003, 0.001, 18), M.gold(), T(s * 0.0168, 0.004, 0.0) @ RZ(math.pi / 2))
    it.add(sweep(smooth([v3(0, 0.044, 0.018), v3(0, 0.030, 0.021), v3(0, 0.016, 0.028)], 9), np.linspace(0.0042, 0.0030, 9), 10, squash=(1.2, 0.7), up=(1, 0, 0)), M.steel('#c4cacf', 0.2)); it.add(sweep(smooth([v3(0, 0.044, 0.056), v3(0, 0.020, 0.056), v3(0, 0.005, 0.044), v3(0, 0.002, 0.020)], 18), 0.0034, 10, squash=(1.7, 0.7), up=(1, 0, 0)), M.steel('#59636b', 0.3))
    # front hold under the barrel
    it.add(rbox(0.030, 0.020, 0.056, 0.005, 2), M.plastic('#22282d'), T(0, by - 0.030, 0.145)); it.add(sweep([v3(0, by - 0.036 - 0.062 * t, 0.147 - 0.006 * t) for t in np.linspace(0, 1, 16)], 0.0128 + 0.0008 * np.cos(np.arange(16) * math.pi) + 0.002 * np.linspace(0, 1, 16), 16), M.rubber('#26282b')); it.dot('gripL', 0, by - 0.066, 0.144)
    # rope drum on the left with its winding, crank plate and guide
    D = T(0.050, by - 0.012, -0.006) @ RZ(-math.pi / 2)
    for y in (-0.0185, 0.0185): it.add(lathe([(0.0, y - 0.0022), (0.046, y - 0.0022), (0.0485, y), (0.046, y + 0.0022), (0.0, y + 0.0022)], 36), M.steel('#b9c0c5', 0.28), D)
    for k in range(6):
        a = k * TAU / 6; it.add(drum(0.0075, 0.0008, 0.0002, 14), M.plastic('#15181b'), D @ T(math.cos(a) * 0.032, 0.0208, math.sin(a) * 0.032), 0.7)
    coil = [v3(math.cos(a) * 0.039, -0.0145 + 0.029 * a / (TAU * 6), math.sin(a) * 0.039) for a in np.linspace(0, TAU * 6, 150)]; it.add(sweep(coil, 0.0030, 7), M.rope('#e6cf9a', '#9a7440', 150, 3, 0.0012), D, 0.8); it.add(drum(0.0375, 0.033, 0.001, 30), M.rope('#c9ae76', '#8c6c3c', 0, 3), D, 0.5); it.add(drum(0.011, 0.050, 0.002, 20), M.anodised('#e8742c'), D); it.add(bolt(0.0058, 0.004), M.steel(), D @ T(0, 0.0250, 0))
    it.add(sweep(smooth([v3(0.050, by + 0.026, -0.004), v3(0.046, by + 0.024, 0.05), v3(0.028, by + 0.010, 0.10), v3(0.016, by + 0.004, 0.16), v3(0.008, by, 0.222)], 30), 0.0030, 7), M.rope('#e6cf9a', '#9a7440', 150, 3, 0.0012)); it.add(torus(0.0056, 0.0016, 16, 7), M.steel(), T(0.027, by + 0.009, 0.103) @ RY(0.35))
    # air bottle behind, gauge on top, hose, sights
    it.add(lathe([(0.004, -0.155), (0.012, -0.152), (0.0200, -0.142), (0.0218, -0.128), (0.0218, -0.098), (0.0185, -0.084), (0.0095, -0.078), (0.0095, -0.070)], 26, cap0=True), M.paint('#2f8f96', 0.22, 0.8), B); it.add(lathe([(0.0221, -0.120), (0.0224, -0.119), (0.0224, -0.108), (0.0221, -0.107)], 26), M.plain('#f1ead9', 0.3), B); it.add(lathe([(0.0125, -0.082), (0.0125, -0.070)], 20, cap0=True, cap1=True), M.gold(), B)
    G = T(0, by + 0.036, -0.045) @ RX(-0.55); it.add(drum(0.0135, 0.012, 0.0022, 26), M.gold(), G); it.add(lathe([(0.0, 0.0), (0.0115, 0.0)][::-1], 26), M.painted('gauge', rough=0.12), G @ T(0, 0.0063, 0)); it.parts[-1][0].src = [[(0.5 + g_[0] / 0.023, 0.5 + g_[1] / 0.023) for g_ in ((it.parts[-1][0].v @ np.linalg.inv((G @ T(0, 0.0063, 0))[:3, :3]).T - (np.linalg.inv((G @ T(0, 0.0063, 0))[:3, :3]) @ (G @ T(0, 0.0063, 0))[:3, 3]))[i][[0, 2]] for i in q)] for q in it.parts[-1][0].f]
    it.add(sweep([v3(0, by + 0.016, -0.040), v3(0, by + 0.030, -0.043)], 0.005, 12), M.gold()); it.add(sweep(smooth([v3(-0.010, by + 0.030, -0.050), v3(-0.024, by + 0.034, -0.072), v3(-0.020, by + 0.022, -0.090), v3(-0.006, by + 0.018, -0.092)], 22), 0.0030 + 0.00025 * np.cos(np.arange(22) * math.pi), 9), M.rubber('#26282b'))
    it.add(plate([(-0.006, 0), (0.006, 0), (0.002, 0.012), (-0.002, 0.012)], 0.003, 0.0008), M.anodised('#e8742c'), T(0, by + 0.027, 0.208)); 
    for s in (-1, 1): it.add(rbox(0.0032, 0.011, 0.007, 0.001, 1), M.plastic('#15181b'), T(s * 0.0058, by + 0.024, -0.010))
    it.dot('muzzle', 0, by, 0.232); h = it.child('ropegun__hook', T(0, by, 0.262)); hook_parts(h, S(0.86))


def pictures():
    y, x = (np.mgrid[0:256, 0:256] + 0.5) / 128 - 1; r = np.hypot(x, y); a = np.arctan2(x, -y); c = np.ones((256, 256, 3)) * hexc('#f7f2e2'); tick = (np.abs(((a / TAU * 24) % 1) - 0.5) > 0.40) & (r > 0.68) & (r < 0.86) & (np.abs(a) < 2.4)
    c[(r > 0.74) & (r < 0.86) & (a > 1.2) & (a < 2.4)] = hexc('#e2352b'); c[(r > 0.74) & (r < 0.86) & (a > -0.6) & (a < 1.2)] = hexc('#58a05a'); c[tick] = hexc('#20262b'); d = np.array([math.sin(0.7), -math.cos(0.7)]); u = x * d[0] + y * d[1]; w = np.abs(x * d[1] - y * d[0]); c[(u > -0.15) & (u < 0.72) & (w < 0.05 * (1 - u))] = hexc('#e2352b'); c[r < 0.10] = hexc('#20262b'); picture('gauge', c)


def build():
    pictures(); piton(); hammer(); grapnel(); ropegun()
