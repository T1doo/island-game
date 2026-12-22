"""Flagstones beside the stone trail: flat stones cut to the line of its kerb."""
import math


def beside(pts, line, half, inside):
    """What is left of a flat stone [(x, z), …] on the side of `inside` once it keeps `half` metres from the line: maybe nothing."""
    mx, mz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    best = None
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        dx, dz = bx - ax, bz - az
        t = min(1, max(0, ((mx - ax) * dx + (mz - az) * dz) / (dx * dx + dz * dz)))
        d = math.hypot(ax + dx * t - mx, az + dz * t - mz)
        if best is None or d < best[0]:
            n = math.hypot(dx, dz)
            best = (d, ax, az, dz / n, -dx / n)                      # a point of the line and the direction across it
    _, ax, az, nx, nz = best
    if (inside[0] - ax) * nx + (inside[1] - az) * nz < 0:
        nx, nz = -nx, -nz
    side = lambda p: (p[0] - ax) * nx + (p[1] - az) * nz - half - 0.012      # noqa: E731
    out = []
    for p, q in zip(pts, pts[1:] + pts[:1]):
        a, b = side(p), side(q)
        if a >= 0:
            out.append(p)
        if a * b < 0:
            out.append((p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)))
    area = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(out, out[1:] + out[:1]))) / 2 if len(out) > 2 else 0
    return out if area > 0.012 else []


def flag(v, pts, top, low, mat, line, half, inside):
    """One stone: its top at `top`, its sides down to `low` (in fieldstone)."""
    stone = beside(pts, line, half, inside)
    if not stone:
        return
    v.trim.poly([(x, top, z) for x, z in stone], mat, normal=(0, 1, 0))
    mx, mz = sum(p[0] for p in stone) / len(stone), sum(p[1] for p in stone) / len(stone)
    for p, q in zip(stone, stone[1:] + stone[:1]):
        v.trim.poly([(p[0], top, p[1]), (q[0], top, q[1]), (q[0], low, q[1]), (p[0], low, p[1])], 'fieldstone', normal=((p[0] + q[0]) / 2 - mx, 0, (p[1] + q[1]) / 2 - mz))
