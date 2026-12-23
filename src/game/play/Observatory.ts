import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { StarGaze } from '../../ui/stars/StarGaze';
import type { Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

/** As modelled in tools/villa/star_items.py: the middle of the sphere and its axis, which points at the pole star (+z, up). */
const MIDDLE = 1.72, TILT = 38 * Math.PI / 180;
interface Host { persist: boolean; touch: boolean; freeMouse: () => void; takeMouse: () => void }
interface Place { at: THREE.Matrix4; back: THREE.Matrix4 }
interface Sphere extends Place { rings: THREE.Object3D[]; speed: number[] }
const V = new THREE.Vector3();

/** 观星台: E at the great telescope (`great_scope`) opens the sky, E at the armillary sphere (`armillary`) sets its rings going. */
export class Observatory implements Toy {
  private villas: Villas | null = null;
  private known = new Set<Villa>();
  private scopes: Place[] = [];
  private spheres: Sphere[] = [];
  private gaze: StarGaze | null = null;
  private asked = false;
  private wait = 0;
  onKeep: ((picture: HTMLCanvasElement) => void) | null = null;

  constructor(private ctx: PlayCtx, private host: Host) {}
  attach(villas: Villas): void { this.villas = villas; }
  get open(): boolean { return !!this.gaze?.isOpen; }

  offer(player: Player): Offer | null {
    if (this.open) return null;
    for (const s of this.scopes) {
      V.copy(player.pos).applyMatrix4(s.back);
      if (Math.abs(V.y) < 0.6 && Math.abs(V.x) < 0.8 && V.z > -2.1 && V.z < -0.3) return {
        text: '用大望远镜看星空', act: () => {
          V.set(0, 0, -1.42).applyMatrix4(s.at);
          player.startPose('idle', { x: V.x, z: V.z, yaw: Math.atan2(s.at.elements[8], s.at.elements[10]) });
          void this.look();
        },
      };
    }
    for (const s of this.spheres) {
      V.copy(player.pos).applyMatrix4(s.back);
      if (Math.abs(V.y) < 0.8 && Math.hypot(V.x, V.z) < 2.15) return { text: '拨动浑天仪', act: () => { const e = s.at.elements; player.yaw = Math.atan2(e[12] - player.pos.x, e[14] - player.pos.z); player.gesture('push', 0.8); this.ctx.audio.play('click', { rate: 0.4, volume: 0.6 }); s.speed.forEach((v, i) => { s.speed[i] = Math.min(4, Math.abs(v) + 1.5 + i * 0.5) * (i % 2 ? -1 : 1); }); } };
    }
    return null;
  }

  private async look(): Promise<void> {
    if (this.asked) return;
    if (!this.gaze) {
      this.asked = true;
      const { StarGaze } = await import('../../ui/stars/StarGaze').finally(() => { this.asked = false; });
      const g = this.gaze = new StarGaze(this.host.touch, this.host.persist);
      g.onOpen = this.host.freeMouse; g.onClose = this.host.takeMouse;
      g.onKeep = this.onKeep;
      g.onFind = (all) => { const p = this.ctx.player.pos; [1, 1.26, 1.5, ...(all ? [2, 2.52] : [])].forEach((k, i) => this.ctx.synth.later(i * 0.11, () => this.ctx.synth.ding(p.x, p.y + 1.5, p.z, k, 0.5))); if (all) this.ctx.notify('十二样都找到了，你是今晚的观星人'); };
      g.rabbit.onKnock = (n) => { const p = this.ctx.player.pos; this.ctx.synth.clack(p.x, p.y + 1.5, p.z, 0.55 + n * 0.05, 0.3); };
      g.rabbit.onSeen = () => { this.ctx.store.add('moon.rabbit'); };
    }
    this.gaze.rabbit.willing = this.ctx.store.get('moon.rabbit') === 0 || Math.random() < 0.3;
    const h = this.ctx.hour(), up = (a: number, b: number) => Math.min(1, Math.max(0, (h - a) / (b - a)));
    this.gaze.open(h > 12 ? up(18.2, 19.8) : 1 - up(4.6, 6));
  }

  // ---------------------------------------------------------------- the sphere's moving rings
  private find(): void {
    for (const v of this.villas?.villas ?? []) {
      if (!v.ready || this.known.has(v)) continue;
      this.known.add(v);
      for (const it of v.data?.items ?? []) {
        if (it.n !== 'great_scope' && it.n !== 'armillary') continue;
        const local = new THREE.Matrix4().compose(V.set(it.p[0], it.p[1], it.p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.r), new THREE.Vector3(1, 1, 1));
        const at = v.group.matrixWorld.clone().multiply(local), place = { at, back: at.clone().invert() };
        if (it.n === 'great_scope') { this.scopes.push(place); continue; }
        const rings = this.rings(), axis = new THREE.Group();
        axis.applyMatrix4(local); axis.translateY(MIDDLE); axis.rotateX(Math.PI / 2 - TILT); axis.add(rings[0]);
        v.add(axis);
        this.spheres.push({ ...place, rings, speed: rings.map(() => 0) });
      }
    }
  }
  /** Two cages, one in the other: the sky's equator, tropics and colures; inside it the ring with the sighting tube. Both turn about y, the axis. */
  private rings(): THREE.Object3D[] {
    const brass = new THREE.MeshStandardMaterial({ color: 0x9c7434, metalness: 0.9, roughness: 0.42 });
    const hoop = (r: number, w: number, y = 0): THREE.BufferGeometry => { const g = new THREE.TorusGeometry(r, w, 6, 56); g.rotateX(Math.PI / 2); g.scale(1, 1.7, 1); g.translate(0, y, 0); return g; };
    const upright = (r: number, w: number, turn: number): THREE.BufferGeometry => { const g = new THREE.TorusGeometry(r, w, 6, 56); g.rotateY(turn); return g; };
    const R = 0.9, d = 23.4 * Math.PI / 180, slope = hoop(R - 0.03, 0.013); slope.rotateX(d);
    const outer = new THREE.Mesh(mergeGeometries([hoop(R, 0.015), hoop(R * Math.cos(d), 0.012, R * Math.sin(d)), hoop(R * Math.cos(d), 0.012, -R * Math.sin(d)), slope, upright(R, 0.014, 0), upright(R, 0.014, Math.PI / 2)]), brass);
    const r = 0.72, tube = new THREE.CylinderGeometry(0.028, 0.028, r * 1.9, 14); tube.rotateX(0.7);
    const rod = new THREE.CylinderGeometry(0.012, 0.012, r * 2 + 0.36, 8), ball = new THREE.SphereGeometry(0.07, 18, 12);
    const inner = new THREE.Mesh(mergeGeometries([upright(r, 0.015, Math.PI / 2), tube, rod, ball]), brass);
    for (const m of [outer, inner]) { m.castShadow = m.receiveShadow = true; }
    const whole = new THREE.Group(); whole.add(outer, inner); outer.rotation.y = 0.5; inner.rotation.y = 1.2;
    return [whole, outer, inner];
  }

  update(dt: number, _time: number, _input: Input | null): void {
    if ((this.wait -= dt) <= 0) { this.wait = 0.5; this.find(); }
    const drag = Math.exp(-dt * 0.32);
    for (const s of this.spheres) for (let i = 1; i < s.rings.length; i++) {
      if (Math.abs(s.speed[i]) < 0.004) continue;
      s.rings[i].rotation.y += s.speed[i] * dt; s.speed[i] *= drag;
    }
  }
}
