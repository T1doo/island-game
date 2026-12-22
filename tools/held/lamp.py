"""The hand lantern every player owns: a hurricane lamp in green enamel and brass (atlas `lamp`, public/models/lamp.glb).

It is not held like the other things: it hangs. Origin in the middle of the wooden grip of its bail, the grip along X, the
lamp straight below, its front (the filler cap and the wick wheel) to +Z. The flame itself is drawn by the game at the point `flame`."""
from lib import *
import mats as M

H = 0.318          # from the foot of the lamp up to the middle of the grip


def _tube(r, y0, y1, w=0.0010):
    return lathe([(r - w, y0), (r, y0), (r, y1), (r - w, y1)], 40)


def _ring(r, y, thick, n=48):
    return sweep([v3(math.cos(t) * r, y, math.sin(t) * r) for t in np.arange(n) * TAU / n], thick, 8, closed=True)


def _round(points, n):
    """A profile for `lathe` through a few points, evenly smoothed."""
    return [(max(0.0, q[0]), q[1]) for q in smooth([v3(x, y, 0) for x, y in points], n)]


def lantern():
    it = item('lantern', 'lamp', 1.0, 42); D = T(0, -H, 0)
    enamel, brass, pale, wire = M.paint('#1d5c56', 0.24, 0.45, '#8c6a34'), M.gold('#c8932f', 0.27), M.gold('#edc05a', 0.18), M.gold('#a87a2c', 0.34)
    inside = M.plain('#e9dcc0', 0.55)
    # ---- the tank: a flat drum on a rolled foot, with a pressed bead round its shoulder
    it.add(lathe([(0.0, 0.0030), (0.0480, 0.0030), (0.0510, 0.0), (0.0560, 0.0), (0.0590, 0.0025), (0.0585, 0.0060), (0.0600, 0.0090), (0.0610, 0.0140), (0.0610, 0.0300), (0.0600, 0.0350),
                  (0.0560, 0.0400), (0.0480, 0.0440), (0.0360, 0.0465), (0.0300, 0.0480)], 56), enamel, D)
    it.add(_ring(0.0594, 0.0050, 0.0017), brass, D); it.add(_ring(0.0608, 0.0325, 0.0015), brass, D)
    # filler cap in front on the shoulder, milled round the edge, on a short chain
    C = D @ T(0, 0.0415, 0.0465) @ RX(0.42)
    it.add(lathe([(0.0088, -0.0040), (0.0088, 0.0015), (0.0104, 0.0020), (0.0104, 0.0070), (0.0092, 0.0084), (0.0, 0.0088)], 28), pale, C)
    for k in range(18):
        t = k * TAU / 18; it.add(rbox(0.0012, 0.0044, 0.0014, 0.0004, 1), brass, C @ T(math.sin(t) * 0.0105, 0.0045, math.cos(t) * 0.0105) @ RY(t), 0.6)
    # a maker's plate: a sun over two waves
    P = D @ T(0, 0.0195, 0.0612); it.add(rbox(0.0300, 0.0160, 0.0016, 0.0006, 2), pale, P); it.add(lathe([(0.0, 0.0), (0.0030, 0.0), (0.0024, 0.0008), (0.0, 0.0010)], 20), brass, P @ T(0, 0.0022, 0.0006) @ RX(math.pi / 2))
    for y in (-0.0016, -0.0044): it.add(sweep([v3(x, y + 0.0008 * math.sin(x * 900), 0.0010) for x in np.linspace(-0.0105, 0.0105, 24)], 0.0005, 5), brass, P, 0.6)
    for s in (-1, 1): it.add(sphere(0.0011, 8, 5), brass, P @ T(s * 0.0128, 0, 0.0008), 0.6)
    # ---- the burner: collar, pierced gallery, wick tube and the wheel that turns it
    it.add(lathe([(0.0300, 0.0470), (0.0310, 0.0490), (0.0300, 0.0540), (0.0350, 0.0570), (0.0440, 0.0590), (0.0455, 0.0620), (0.0440, 0.0660), (0.0405, 0.0660)], 48), brass, D)
    for k in range(20):
        t = (k + 0.5) * TAU / 20; it.add(sphere(1, 9, 6).at(S(0.0021, 0.0021, 0.0009)), M.plain('#1a140c', 0.8), D @ T(math.sin(t) * 0.0398, 0.0582, math.cos(t) * 0.0398) @ RY(t) @ RX(-1.1), 0.5)
    it.add(lathe([(0.0400, 0.0655), (0.0250, 0.0670), (0.0180, 0.0720), (0.0130, 0.0790), (0.0100, 0.0800)], 36), pale, D)
    it.add(rbox(0.0130, 0.0100, 0.0042, 0.0008, 2), brass, D @ T(0, 0.0800, 0)); it.add(rbox(0.0106, 0.0040, 0.0024, 0.0006, 2), M.cloth('#2c241c', 0.95, 1500, 0.3), D @ T(0, 0.0862, 0))
    it.add(sweep([v3(0.0, 0.0520, 0.0290), v3(0.0, 0.0520, 0.0520)], 0.0014, 8), wire, D @ RY(0.9)); it.add(drum(0.0066, 0.0026, 0.0006, 22), pale, D @ RY(0.9) @ T(0, 0.0520, 0.0530) @ RX(math.pi / 2))
    # ---- the two side tubes that carry the hood and bring the air down
    for s in (-1, 1):
        Q = smooth([v3(s * 0.0500, 0.0300, 0), v3(s * 0.0640, 0.0330, 0), v3(s * 0.0730, 0.0480, 0), v3(s * 0.0750, 0.0800, 0), v3(s * 0.0750, 0.1450, 0), v3(s * 0.0735, 0.1860, 0), v3(s * 0.0640, 0.2060, 0), v3(s * 0.0440, 0.2130, 0), v3(s * 0.0240, 0.2140, 0)], 46)
        it.add(sweep(Q, 0.0066, 14, squash=(1.0, 0.82), up=(0, 0, 1)), enamel, D)
        for y in (0.0580, 0.1760): it.add(sweep([v3(s * 0.0744, y - 0.0028, 0), v3(s * 0.0746, y + 0.0028, 0)], 0.0080, 14, squash=(1.0, 0.86), up=(0, 0, 1)), brass, D)
        # ears for the bail
        it.add(drum(0.0070, 0.0030, 0.0008, 20), brass, D @ T(s * 0.0808, 0.1900, 0) @ RZ(math.pi / 2)); it.add(sphere(0.0030, 12, 8), pale, D @ T(s * 0.0832, 0.1900, 0))
    # ---- wire guard: two hoops and four bars that bow out over the glass
    for y, r in ((0.0880, 0.0555), (0.1420, 0.0555)): it.add(_ring(r, y, 0.0012), wire, D)
    for k in range(4):
        t = (k + 0.5) * TAU / 4; q = smooth([v3(0.0440, 0.0640, 0), v3(0.0530, 0.0740, 0), v3(0.0560, 0.0880, 0), v3(0.0580, 0.1150, 0), v3(0.0560, 0.1420, 0), v3(0.0500, 0.1590, 0), v3(0.0400, 0.1690, 0)], 30)
        it.add(sweep(q, 0.0013, 7), wire, D @ RY(t))
    # ---- the hood: plate over the glass, pierced chimney, cap and its loop
    it.add(lathe([(0.0300, 0.1630), (0.0400, 0.1630), (0.0440, 0.1650), (0.0445, 0.1680), (0.0400, 0.1720), (0.0320, 0.1750), (0.0285, 0.1800)], 48), brass, D)
    it.add(lathe([(0.0275, 0.1640), (0.0275, 0.2050)], 36), inside, D); it.add(lathe([(0.0285, 0.1780), (0.0285, 0.2060), (0.0300, 0.2075)], 48), enamel, D)
    for k in range(14):
        t = (k + 0.5) * TAU / 14; it.add(sphere(1, 9, 7).at(S(0.0026, 0.0060, 0.0007)), M.plain('#140f0a', 0.85), D @ T(math.sin(t) * 0.0286, 0.1905, math.cos(t) * 0.0286) @ RY(t), 0.5)
    it.add(lathe(_round([(0.0250, 0.2060), (0.0400, 0.2050), (0.0465, 0.2070), (0.0440, 0.2130), (0.0330, 0.2230), (0.0200, 0.2310), (0.0110, 0.2345), (0.0, 0.2352)], 34), 56), enamel, D); it.add(_ring(0.0462, 0.2068, 0.0016), brass, D)
    it.add(lathe([(0.0, 0.2340), (0.0085, 0.2345), (0.0090, 0.2370), (0.0060, 0.2395), (0.0, 0.2400)], 24), pale, D); it.add(torus(0.0072, 0.0014, 24, 8), wire, D @ T(0, 0.2455, 0))
    # ---- the bail, and the turned grip that lies in the fist
    side = [v3(0.0838, 0.1900, 0), v3(0.0850, 0.2150, 0), v3(0.0800, 0.2560, 0), v3(0.0680, 0.2900, 0), v3(0.0540, 0.3100, 0), v3(0.0430, H, 0)]
    B = smooth(side + [v3(0.0200, H, 0), v3(-0.0200, H, 0)] + [q * (-1, 1, 1) for q in side[::-1]], 84); it.add(sweep(B, 0.0020, 9), wire, D)
    grip = _round([(0.0, -0.0440), (0.0066, -0.0436), (0.0080, -0.0400), (0.0070, -0.0360), (0.0092, -0.0260), (0.0104, 0.0), (0.0092, 0.0260), (0.0070, 0.0360), (0.0080, 0.0400), (0.0066, 0.0436), (0.0, 0.0440)], 44)
    it.add(lathe(grip, 28), M.wood('#5a2f16', '#a5652f', 0.32, 1), RZ(math.pi / 2))
    for s in (-1, 1): it.add(lathe([(0.0068, -0.0016), (0.0086, -0.0010), (0.0086, 0.0010), (0.0068, 0.0016)], 24), brass, T(s * 0.0375, 0, 0) @ RZ(math.pi / 2))
    # ---- the globe, drawn by the game in clear glass
    globe = [(0.0385, 0.0660), (0.0400, 0.0720), (0.0465, 0.0880), (0.0495, 0.1080), (0.0480, 0.1280), (0.0410, 0.1480), (0.0350, 0.1580), (0.0345, 0.1650)]
    it.child('lantern__glass', D, 'glass').add(lathe(_round(globe, 26), 48), M.plain('#ffffff', 0.05))
    it.dot('flame', 0, 0.1020 - H, 0)


def build():
    lantern()
