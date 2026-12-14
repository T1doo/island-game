import * as THREE from 'three';

/** Decoded anims.bin (see tools/characters/make_anims.py): bone rotations at a fixed rate, pelvis position in source units. */
export interface RawTrack { bone: string; quat?: Float32Array; pos?: Float32Array; count: number }
export interface RawClip { name: string; duration: number; frames: number; tracks: RawTrack[] }
export interface AnimLibrary { fps: number; pelvisRest: number[]; clips: Map<string, RawClip> }

export function decodeAnims(buf: ArrayBuffer): AnimLibrary {
  const n = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const data = 4 + n;
  const clips = new Map<string, RawClip>();
  for (const c of header.clips) {
    const tracks: RawTrack[] = [];
    for (const [bi, kind, off, count] of c.tracks as number[][]) {
      const bone = header.bones[bi] as string;
      if (kind === 0) {
        const src = new Int16Array(buf, data + off, count * 4);
        const quat = new Float32Array(count * 4);
        for (let i = 0; i < quat.length; i++) quat[i] = src[i] / 32767;
        tracks.push({ bone, quat, count });
      } else tracks.push({ bone, pos: new Float32Array(buf.slice(data + off, data + off + count * 12)), count });
    }
    clips.set(c.name, { name: c.name, duration: c.duration, frames: c.frames, tracks });
  }
  return { fps: header.fps, pelvisRest: header.pelvisRest, clips };
}

/**
 * Turn a raw clip into a THREE.AnimationClip for one body.
 * posScale fits the pelvis travel to the body's leg length; start/end (seconds) cut out a part of the clip.
 */
export function makeClip(raw: RawClip, posScale: number, name = raw.name, start = 0, end = raw.duration): THREE.AnimationClip {
  const f0 = Math.round((start / raw.duration) * (raw.frames - 1)), f1 = Math.max(f0, Math.round((end / raw.duration) * (raw.frames - 1)));
  const count = f1 - f0 + 1;
  const step = raw.duration / (raw.frames - 1);
  const times = new Float32Array(count);
  for (let i = 0; i < count; i++) times[i] = i * step;
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of raw.tracks) {
    if (t.quat) {
      if (t.count === 1) tracks.push(new THREE.QuaternionKeyframeTrack(`${t.bone}.quaternion`, [0], Array.from(t.quat)));
      else tracks.push(new THREE.QuaternionKeyframeTrack(`${t.bone}.quaternion`, times, t.quat.slice(f0 * 4, (f1 + 1) * 4)));
    } else if (t.pos) {
      const v = t.pos.slice(f0 * 3, (f1 + 1) * 3);
      for (let i = 0; i < v.length; i++) v[i] *= posScale;
      tracks.push(new THREE.VectorKeyframeTrack(`${t.bone}.position`, times, v));
    }
  }
  return new THREE.AnimationClip(name, Math.max(times[count - 1], 1e-3), tracks);
}

/** Bone rotations of one frame of a raw clip (for borrowing hand poses). */
export function frameQuats(raw: RawClip, frame: number, filter: (bone: string) => boolean): Map<string, THREE.Quaternion> {
  const out = new Map<string, THREE.Quaternion>();
  for (const t of raw.tracks) {
    if (!t.quat || !filter(t.bone)) continue;
    const f = Math.min(frame, t.count - 1) * 4;
    out.set(t.bone, new THREE.Quaternion(t.quat[f], t.quat[f + 1], t.quat[f + 2], t.quat[f + 3]));
  }
  return out;
}
