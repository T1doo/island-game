"""Pack the animation clips the game uses: python tools/characters/make_anims.py   (needs numpy)

Reads the CC0 Quaternius Universal Animation Library 1 + 2 (see fetch_sources.py), keeps the clips listed below,
resamples them to a fixed rate and writes public/models/characters/anims.bin:
  uint32 header length, JSON header, then int16 quaternions (and float32 pelvis positions).
Bone rotations only (plus the pelvis position), so the clips fit any body with the same bone names.
"""
import os, sys, json, struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.environ.get('CHAR_SRC', os.path.join(HERE, '.cache')), 'ual')
OUT = os.path.join(HERE, '..', '..', 'public', 'models', 'characters', 'anims.bin')
FPS = 30

CLIPS = {
    'UAL1_Standard.glb': {
        'Idle_Loop': 'idle', 'Walk_Loop': 'walk', 'Jog_Fwd_Loop': 'jog', 'Sprint_Loop': 'sprint',
        'Jump_Start': 'jumpStart', 'Jump_Loop': 'jumpLoop', 'Jump_Land': 'jumpLand',
        'Swim_Fwd_Loop': 'swim', 'Swim_Idle_Loop': 'tread',
        'Sitting_Enter': 'chairSit', 'Sitting_Idle_Loop': 'chairIdle', 'Sitting_Exit': 'chairStand', 'Sitting_Talking_Loop': 'chairTalk',
        'Dance_Loop': 'dance', 'PickUp_Table': 'take', 'Interact': 'interact', 'Idle_Talking_Loop': 'talk',
        'Crouch_Idle_Loop': 'crouch', 'Crouch_Fwd_Loop': 'crouchWalk', 'Push_Loop': 'push', 'Roll': 'roll',
        'Fixing_Kneeling': 'kneel', 'Driving_Loop': 'drive', 'Idle_Torch_Loop': 'torch',
    },
    'UAL2_Standard.glb': {
        'ClimbUp_1m': 'climbUp', 'Consume': 'eat', 'Farm_Harvest': 'harvest', 'Farm_PlantSeed': 'plant', 'Farm_Watering': 'water',
        'Idle_FoldArms_Loop': 'foldArms', 'LayToIdle': 'getUp', 'OverhandThrow': 'throw', 'TreeChopping_Loop': 'chop',
        'Walk_Carry_Loop': 'carry', 'Yes': 'yes', 'Idle_No_Loop': 'no', 'Idle_Rail_Loop': 'lean', 'Idle_Rail_Call': 'call',
        'Chest_Open': 'open', 'Idle_Lantern_Loop': 'lantern',
    },
}


def read_glb(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + n])
    return g, b[20 + n + 8:]


def accessor(g, bin_, i):
    a = g['accessors'][i]
    bv = g['bufferViews'][a['bufferView']]
    comps = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', comps * 4)
    assert a['componentType'] == 5126 and stride == comps * 4
    return np.frombuffer(bin_, np.float32, a['count'] * comps, off).reshape(a['count'], comps).copy()


def resample(times, vals, t, quat, interp):
    if interp == 'CUBICSPLINE':
        vals = vals.reshape(len(times), 3, -1)[:, 1]
    idx = np.clip(np.searchsorted(times, t, side='right') - 1, 0, len(times) - 1)
    nxt = np.minimum(idx + 1, len(times) - 1)
    span = np.maximum(times[nxt] - times[idx], 1e-9)
    f = np.clip((t - times[idx]) / span, 0, 1)[:, None]
    if interp == 'STEP':
        f = f * 0
    a, b = vals[idx], vals[nxt]
    if quat:
        b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b)
    out = a * (1 - f) + b * f
    if quat:
        out /= np.linalg.norm(out, axis=1, keepdims=True)
    return out


def main():
    header = {'fps': FPS, 'bones': [], 'clips': []}
    blobs, offset = [], 0
    def push(arr):
        nonlocal offset
        raw = arr.tobytes()
        pad = (-len(raw)) % 4
        blobs.append(raw + b'\0' * pad)
        o = offset
        offset += len(raw) + pad
        return o
    for file, wanted in CLIPS.items():
        g, bin_ = read_glb(os.path.join(SRC, file))
        names = [n.get('name', '') for n in g['nodes']]
        if 'pelvisRest' not in header:
            p = next(n for n in g['nodes'] if n.get('name') == 'pelvis')
            header['pelvisRest'] = p['translation']
        for anim in g['animations']:
            if anim['name'] not in wanted:
                continue
            dur = max(float(accessor(g, bin_, s['input']).max()) for s in anim['samplers'])
            frames = max(2, int(round(dur * FPS)) + 1)
            t = np.linspace(0, dur, frames).astype(np.float32)
            tracks = []
            for ch in anim['channels']:
                bone, path = names[ch['target']['node']], ch['target']['path']
                if 'leaf' in bone or path == 'scale' or (path == 'translation' and bone != 'pelvis'):
                    continue
                smp = anim['samplers'][ch['sampler']]
                times, vals = accessor(g, bin_, smp['input'])[:, 0], accessor(g, bin_, smp['output'])
                v = resample(times, vals, t, path == 'rotation', smp.get('interpolation', 'LINEAR'))
                if bone not in header['bones']:
                    header['bones'].append(bone)
                bi = header['bones'].index(bone)
                if path == 'rotation':
                    for i in range(1, len(v)):          # keep neighbouring keys in the same hemisphere
                        if (v[i] * v[i - 1]).sum() < 0:
                            v[i] = -v[i]
                    const = np.abs(v - v[0]).max() < 2e-4
                    q = np.round((v[:1] if const else v) * 32767).astype('<i2')
                    tracks.append([bi, 0, push(q), len(q)])
                else:
                    tracks.append([bi, 1, push(v.astype('<f4')), len(v)])
            header['clips'].append({'name': wanted[anim['name']], 'duration': round(dur, 4), 'frames': frames, 'tracks': tracks})
        missing = set(wanted) - {a['name'] for a in g['animations']}
        if missing:
            print('MISSING', missing)
    js = json.dumps(header, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    with open(OUT, 'wb') as f:
        f.write(struct.pack('<I', len(js)))
        f.write(js)
        for b in blobs:
            f.write(b)
    print(len(header['clips']), 'clips,', len(header['bones']), 'bones,', os.path.getsize(OUT) // 1024, 'KB')
    print(' '.join(f"{c['name']}({c['duration']})" for c in header['clips']))


if __name__ == '__main__':
    main()
