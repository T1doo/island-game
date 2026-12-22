import * as THREE from 'three';
import type { Contact } from '../player/Touch';
import type { Kind } from './Kind';
import type { Pose } from './Pose';

interface Spot { rest: THREE.Vector3; joints: number[]; weights: number[] }
/** Where a hand can go on an animal of one kind, tied to its joints so that it follows every movement. */
export interface Coat { ridge: Spot[]; cheek: Spot | null; /** how far ahead of the feet the stroke begins, how high, and how wide the back is there */ ahead: number; high: number; wide: number }

const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3();
const coats = new Map<string, Coat>();
const STEPS = 12;

/** Finds the line a hand strokes along: over the crown and the nape to between the shoulders; along the back of birds, over the shell of a tortoise. */
export function coatOf(kind: Kind, id: string): Coat | null {
  const known = coats.get(id);
  if (known || !kind.skel) return known ?? null;
  const g = kind.near.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), j = g.getAttribute('aJoint'), w = g.getAttribute('aWeight'), sk = kind.skel;
  const named = (r: RegExp) => new Set(sk.names.flatMap((name, i) => (r.test(name) ? [i] : []))), head = sk.at('head');
  let skip = named(/ear|tail|jaw|wing/i);
  let zMin = 1e9, zMax = -1e9, wide = 0;
  for (let i = 0; i < p.count; i++) { zMin = Math.min(zMin, p.getZ(i)); zMax = Math.max(zMax, p.getZ(i)); }
  const long = zMax - zMin, bird = id === 'hen' || id === 'chick' || id === 'rooster', shell = id === 'tortoise';
  const hz = sk.pos(head).z, hy = sk.pos(head).y;
  // from just over the eyes to between the shoulders
  const from = shell ? zMin + long * 0.62 : bird ? hz - long * 0.08 : hz + (kind.mouth.z - hz) * 0.22, to = shell ? zMin + long * 0.3 : bird ? zMin + long * 0.32 : Math.min(hz - long * 0.16, zMin + long * 0.62);
  const slim = Math.max(0.012, long * (shell ? 0.08 : 0.035));
  const spot = (i: number): Spot => {
    const js: number[] = [], ws: number[] = [];
    for (let k = 0; k < 4; k++) if (w.getComponent(i, k) > 0.02) { js.push(j.getComponent(i, k)); ws.push(w.getComponent(i, k)); }
    const sum = ws.reduce((a, b) => a + b, 0);
    return { rest: new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)), joints: js, weights: ws.map((v) => v / sum) };
  };
  const ridge: Spot[] = [], band = Math.abs(from - to) / STEPS;
  // (a crown may hang on the ears' joints, as the dog's does; horns and ears that stand up are left out where there is a crown without them)
  for (let go = 0; go < 2 && ridge.length < STEPS - 2; go++) { if (go) { ridge.length = 0; skip = named(/tail|jaw|wing/i); } for (let k = 0; k <= STEPS; k++) {
    const z = from + (to - from) * k / STEPS;
    let best = -1, top = -1e9;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < band && Math.abs(p.getX(i)) < slim && n.getY(i) > 0.1 && !skip.has(j.getX(i)) && p.getY(i) - Math.abs(p.getZ(i) - z) * 0.5 > top) { top = p.getY(i) - Math.abs(p.getZ(i) - z) * 0.5; best = i; }
    if (best >= 0) { const s = spot(best); s.rest.x = 0; s.rest.z = z; ridge.push(s); }
  } }
  if (ridge.length < 3) return null;
  // the right cheek, for the other hand
  let cheek = -1, out = 0;
  if (!bird && !shell) for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i), x = -p.getX(i);
    if (j.getX(i) === head && w.getX(i) > 0.7 && Math.abs(y - hy) < long * 0.09 && Math.abs(z - hz) < long * 0.06 && x > out) { out = x; cheek = i; }
  }
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - ridge[0].rest.z) < band * 2 && !skip.has(j.getX(i))) wide = Math.max(wide, Math.abs(p.getX(i)));
  const coat: Coat = { ridge, cheek: cheek >= 0 ? spot(cheek) : null, ahead: ridge[0].rest.z, high: ridge[0].rest.y, wide };
  coats.set(id, coat);
  return coat;
}

function place(s: Spot, pose: Pose, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  s.joints.forEach((j, i) => out.addScaledVector(pose.point(j, s.rest, A), s.weights[i]));
  return pose.toWorld(out);
}

/** A point of the line, `u` 0..1 from the crown back, and the way out of the coat there. `back`: the way the line runs. */
function along(c: Coat, pose: Pose, u: number, at: THREE.Vector3, out: THREE.Vector3, back: THREE.Vector3): void {
  const n = c.ridge.length - 1, f = Math.min(Math.max(u, 0), 1) * n, i = Math.min(Math.floor(f), n - 1), lo = Math.max(0, i - 1), hi = Math.min(n, i + 2);
  place(c.ridge[lo], pose, back); place(c.ridge[hi], pose, B); back.subVectors(B, back).normalize();
  place(c.ridge[i], pose, at); place(c.ridge[i + 1], pose, B); at.lerp(B, f - i);
  S.set(1, 0, 0).applyQuaternion(pose.turn);
  out.crossVectors(S, back).normalize();
  if (out.y < 0) out.negate();
}

const PERIOD = 1.25, ease = (x: number) => x * x * (3 - 2 * x);

/** The stroking hand at `t` seconds: down on the crown, back along the coat with the way the hair lies, lifted, and again. */
export function stroke(c: Coat, pose: Pose, t: number, h: Contact): true {
  const k = (t / PERIOD) % 1, down = k < 0.68, u = down ? ease(k / 0.68) : 1 - ease((k - 0.68) / 0.32), lift = down ? 0 : Math.sin((k - 0.68) / 0.32 * Math.PI) * 0.05;
  along(c, pose, u * 0.92, h.at, N, h.fingers);
  h.into.copy(N).negate();
  const small = Math.max(0, 1 - c.wide * pose.scale / 0.05);          // a chick is stroked with the fingers, not covered by the hand
  h.at.addScaledVector(N, 0.006 + lift).addScaledVector(h.fingers, -0.06 * small);
  h.curl = 0.16 + 0.12 * (1 - small);
  return true;
}

/** The other hand, scratching the cheek. */
export function scratch(c: Coat, pose: Pose, t: number, h: Contact): boolean {
  if (!c.cheek) return false;
  place(c.cheek, pose, h.at);
  h.into.set(1, 0, 0).applyQuaternion(pose.turn);
  h.fingers.set(0, 0.45, -1).applyQuaternion(pose.turn);
  h.at.addScaledVector(h.fingers, 0.012 * Math.sin(t * 9)).addScaledVector(h.into, -0.004);
  h.curl = 0.3 + 0.12 * Math.sin(t * 9 + 1);
  return true;
}

/** The hand that offers something to eat: palm up, right under the mouth. */
export function offerTo(kind: Kind, pose: Pose, ground: number, h: Contact): true {
  const sk = kind.skel!;
  pose.toWorld(pose.point(sk.at('head'), kind.mouth, h.at));
  h.fingers.set(0, 0, -1).applyQuaternion(pose.turn).setY(0);
  h.into.set(0, 1, 0);
  h.at.y = Math.max(h.at.y - 0.035, ground + 0.035);
  h.at.addScaledVector(h.fingers, -0.02);
  h.curl = 0.22;
  return true;
}

/** how far a head goes down to eat out of a hand: birds peck, the others are met half way */
export const fromHand = (id: string): number => (id === 'hen' || id === 'chick' || id === 'rooster' ? 1 : 0.32);
