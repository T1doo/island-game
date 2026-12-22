import * as THREE from 'three';
import type { Fauna } from '../../fauna/Fauna';
import type { Mood, Mover } from '../../fauna/motion';
import { makeMover } from '../../fauna/species';
import type { World } from '../../world/World';
import type { Npc } from '../npc/Npc';
import type { Store } from '../play/kit';

/** What the camera knows at the moment the shutter goes. Its picture is exactly the frame (`setViewOffset`). */
export interface Shot {
  camera: THREE.PerspectiveCamera;
  /** faces in the picture that nobody may stand in front of */
  faces: THREE.Vector3[];
  /** how far one can see from the lens towards a point, at most `max` */
  clear(to: THREE.Vector3, max: number): number;
}

export interface GuestsHost {
  world: World; fauna: Fauna; store: Store;
  person(id: string): Npc | undefined;
  hour(): number; time(): number;
  /** under the open sky, not in a house, a cave or under water */
  outdoors(): boolean;
}

interface Guest {
  id: string;
  /** metres of it that fill `fill` of the height of the frame */
  size: number; fill: number;
  /** where its face is: from the middle to the edge, and up (1 = top edge) */
  x: number; y: number;
  /** 0: looks straight at the lens … PI/2: comes in from the side */
  turn: number;
  /** hangs head down */
  over?: boolean;
  /** has to have ground under it: the lens may be this high at most */
  low?: number;
  mood?: Partial<Record<keyof Mood, number>>;
}

const GUESTS: Guest[] = [
  { id: 'goat', size: 0.3, fill: 0.5, x: 0.66, y: -0.3, turn: 0.95, low: 2.6, mood: { alert: 0.6 } },
  { id: 'macaw_blue', size: 0.14, fill: 0.3, x: 0.6, y: 0.5, turn: 0.35, over: true },
  { id: 'doudou', size: 0.27, fill: 0.42, x: 0.6, y: -0.36, turn: 0.3, low: 2.6 },
  { id: 'flamingo', size: 0.2, fill: 0.3, x: 0.62, y: 0.05, turn: 0.8, low: 2.6, mood: { alert: 0.8 } },
  { id: 'rabbit', size: 0.17, fill: 0.36, x: 0.5, y: -0.66, turn: 0.25, low: 2.6, mood: { alert: 0.8 } },
  { id: 'rooster', size: 0.17, fill: 0.4, x: 0.64, y: -0.3, turn: 0.9, low: 2.6, mood: { alert: 0.6 } },
];
/** the photo (out of doors, by day) in which it happens for the first time, and how many go by between two later ones */
const FIRST = 3, GAP = [6, 14];
const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, 1);
const P = new THREE.Vector3(), H = new THREE.Vector3(), N = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), WHITE = new THREE.Color(0xffffff);

/**
 * Now and then somebody pushes into the edge of a photo. They are there for the one picture that is saved and gone
 * before the window is drawn again, so the viewfinder never shows them, and nothing says a word about it.
 */
export class Guests {
  /** for checks: the next picture has this one in it */
  force = '';
  private undo: (() => void) | null = null;
  private last = '';
  private movers = new Map<string, Mover>();

  constructor(private host: GuestsHost) {}

  /** Before the photo is drawn. Returns who came. */
  enter(shot: Shot): string {
    this.leave();
    const { store, world } = this.host, cam = shot.camera, at = cam.position, hour = this.host.hour();
    E.setFromQuaternion(cam.quaternion, 'YXZ');
    const pitch = E.x, yaw = E.y;
    if (!this.force) {
      if (!this.host.outdoors() || hour < 6.4 || hour > 18.6 || Math.abs(pitch) > 0.55 || at.y < world.lensWater(at.x, at.y, at.z, this.host.time()) + 0.3) return '';
      if (store.add('guest.photos') < store.get('guest.next', FIRST)) return '';
    }
    const high = at.y - world.lensFloor(at.x, at.y, at.z), first = !store.get('guest.seen');
    let list = GUESTS.filter((g) => (this.force ? g.id === this.force : g.id !== this.last && (!g.low || high < g.low)));
    // the first one is one that nobody can overlook
    list = first ? list : list.map((g) => ({ g, k: Math.random() })).sort((a, b) => a.k - b.k).map((o) => o.g);
    for (const g of list) for (const side of this.sides(shot)) {
      if (!this.spot(g, side, shot)) continue;
      const undo = g.id === 'doudou' ? this.person(g, yaw - side * g.turn, shot.camera) : this.animal(g, yaw - side * g.turn);
      if (!undo) break;
      this.undo = undo; this.last = g.id;
      if (!this.force) { store.add('guest.seen'); store.set('guest.next', store.get('guest.photos') + GAP[0] + Math.floor(Math.random() * (GAP[1] - GAP[0] + 1))); }
      return g.id;
    }
    return '';
  }

  /** After the photo has been drawn, before the window is. */
  leave(): void { this.undo?.(); this.undo = null; }

  /** The side with more room first: 1 = right. */
  private sides(shot: Shot): number[] {
    let right = 1, left = 1;
    for (const f of shot.faces) {
      N.copy(f).project(shot.camera);
      if (Math.abs(N.x) < 1.1 && Math.abs(N.y) < 1.2 && N.z < 1) { right = Math.min(right, 1 - N.x); left = Math.min(left, 1 + N.x); }
    }
    const s = right === left ? (Math.random() < 0.5 ? 1 : -1) : right > left ? 1 : -1;
    return [s, -s];
  }

  /** Puts `P` where the face belongs; false when something is in the way there. */
  private spot(g: Guest, side: number, shot: Shot): boolean {
    const cam = shot.camera, m = cam.projectionMatrix.elements, high = 1 / m[5], wide = 1 / m[0];
    // an upright picture is narrow: whoever leans in must not fill it
    const far = Math.max(0.3, g.size / (g.fill * 2 * Math.min(high, wide * 1.15))), x = g.x * side;
    P.set((x + m[8]) / m[0] * far, (g.y + m[9]) / m[5] * far, -far).applyQuaternion(cam.quaternion).add(cam.position);
    if (this.host.world.lensRoom(P.x, P.y, P.z) < 0.12 || shot.clear(P, far + 0.2) < far + 0.1) return false;
    for (const f of shot.faces) {
      if (f.distanceTo(P) < 0.3) return false;
      N.copy(f).project(cam);
      if (N.z < 1 && Math.abs(N.x - x) < 0.42 && Math.abs(N.y - g.y) < 0.6) return false;
    }
    return true;
  }

  private animal(g: Guest, yaw: number): (() => void) | null {
    const kind = this.host.fauna.kinds.get(g.id);
    if (!kind?.skel) return null;
    let m = this.movers.get(g.id);
    if (!m) this.movers.set(g.id, m = makeMover(g.id, kind.skel, kind.mouth, 0.37));
    const pose = m.pose, head = kind.skel.at('head');
    pose.turn.setFromAxisAngle(UP, yaw); pose.scale = 1;
    if (g.over) pose.turn.multiply(Q.setFromAxisAngle(AHEAD, Math.PI));
    Object.assign(m.want, g.mood);
    pose.place.copy(P);
    // long enough to turn its head to the lens, which it finds by itself (`lens` in motion.ts); then the face goes where it belongs
    for (let i = 0; i < 60; i++) {
      m.update(1 / 30);
      if (i % 12 === 11) { const face = pose.toWorld(pose.point(head, H.copy(kind.mouth).lerp(kind.skel.pos(head), 0.5), H)); pose.place.add(N.copy(P).sub(face)); }
    }
    if (!kind.extra(pose, WHITE)) return null;
    return () => kind.withdraw();
  }

  private person(g: Guest, yaw: number, camera: THREE.Camera): (() => void) | null {
    const n = this.host.person(g.id);
    if (!n?.about || n.asleep || n.talking || n.act.inside) return null;
    // not when the picture shows them where they really are
    n.headAt(N).project(camera);
    if (N.z < 1 && Math.abs(N.x) < 1.3 && Math.abs(N.y) < 1.6) return null;
    const ch = n.character, root = ch.root, was = root.position.clone(), turned = root.rotation.y;
    const back = n.lend();
    root.position.copy(P); root.rotation.set(0, yaw, 0);
    ch.face({ smile: 1, jaw: 0.1, brow: 0.45, blink: 0, lookX: 0, lookY: 0 });
    for (let i = 0; i < 45; i++) ch.update(1 / 30, 'n_vee', 0, 0);
    root.updateMatrixWorld(true);
    ch.neck(H); H.y += 0.1;
    root.position.add(N.copy(P).sub(H));
    root.updateMatrixWorld(true);
    return () => { root.position.copy(was); root.rotation.set(0, turned, 0); back(); root.updateMatrixWorld(true); };
  }
}
