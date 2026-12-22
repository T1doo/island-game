import * as THREE from 'three';
import type { Dinghies } from './Dinghies';
import { Many } from './materials';
import type { SailCtx } from './ctx';

/** The round-the-buoys course west of the berth: out through the gate, four marks, back through the gate. */
const GATE: [number, number][] = [[4, 292], [-9, 306]];
const MARKS: [number, number][] = [[-78, 336], [-150, 372], [-92, 420], [-48, 372]];
const REACH = 13;

interface Float { mesh: THREE.Object3D; x: number; z: number; many: Many; i: number }

/** A race against the clock for the small boats. */
export class Race {
  private floats: Float[] = [];
  private arrow: THREE.Mesh;
  /** -1 = not racing; otherwise the next mark (MARKS.length = the gate again) */
  next = -1;
  time = 0;
  best: number;
  private side = 0;

  constructor(private ctx: SailCtx, private boats: Dinghies) {
    const add = (name: string, at: [number, number, number][]) => {
      const many = new Many(ctx.props, ctx.mats, name, at.length, { cast: false, tints: at.map((a) => a[2]) });
      ctx.group.add(...many.meshes);
      at.forEach(([x, z], i) => this.floats.push({ mesh: new THREE.Object3D(), x, z, many, i }));
    };
    add('racemark', [...GATE.map(([x, z]): [number, number, number] => [x, z, 0xe8742e]), ...MARKS.map(([x, z]): [number, number, number] => [x, z, 0xf2c230])]);
    // the fairway from the berth to the open sea: red to port, green to starboard coming in
    add('buoy', [[-100, 446, 0xc23b2e], [-66, 392, 0x2f8f5b], [112, 356, 0xc23b2e], [78, 398, 0x2f8f5b]]);
    const g = new THREE.ConeGeometry(0.7, 1.5, 4); g.rotateX(Math.PI);
    this.arrow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd257, fog: false }));
    this.arrow.visible = false;
    ctx.group.add(this.arrow);
    this.best = ctx.store.get('race.best');
    boats.onLeave = () => { if (this.next >= 0) { this.next = -1; ctx.notify('比赛取消了，再次穿过起航线可以重来'); } };
    for (const f of this.floats) ctx.world.addCollider(f.x, f.z, 0.75);
  }

  /** Which side of the start line a point is on, and whether it is between the two buoys. */
  private gate(x: number, z: number): { side: number; within: boolean } {
    const [[ax, az], [bx, bz]] = GATE, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = ((x - ax) * dx + (z - az) * dz) / l;
    return { side: Math.sign((x - ax) * dz - (z - az) * dx), within: t > 0 && t < 1 };
  }

  update(dt: number, time: number): void {
    const { world, notify, synth, player, store } = this.ctx;
    const seen = Math.hypot(player.pos.x + 40, player.pos.z - 360) < 480;
    for (const f of this.floats) {
      f.many.visible = seen;
      if (!seen) continue;
      const at = (x: number, z: number) => { const h = world.waterAt(x, z, time); return h < -1e8 ? 0 : h; };
      f.mesh.position.set(f.x, at(f.x, f.z), f.z);
      f.mesh.rotation.set((at(f.x, f.z + 1) - at(f.x, f.z - 1)) * 0.3 + Math.sin(time * 0.9 + f.x) * 0.04, 0, (at(f.x - 1, f.z) - at(f.x + 1, f.z)) * 0.3 + Math.cos(time * 0.8 + f.z) * 0.04);
      f.mesh.updateMatrixWorld();
      f.many.set(f.i, f.mesh.matrixWorld);
    }
    const b = this.boats.on;
    if (b) {
      const g = this.gate(b.x, b.z), crossed = this.side !== 0 && g.side !== 0 && g.side !== this.side && g.within;
      const ring = (pitch: number) => synth.ding(player.pos.x, player.pos.y + 1.2, player.pos.z, pitch, 1);
      if (this.next < 0 && crossed) { this.next = 0; this.time = 0; ring(1); notify('起航！依次绕过四个黄色浮标，再穿回起航线'); }
      else if (this.next >= 0) {
        this.time += dt;
        if (this.next < MARKS.length) {
          const [mx, mz] = MARKS[this.next];
          if (Math.hypot(b.x - mx, b.z - mz) < REACH) { this.next++; ring(1 + this.next * 0.12); }
        } else if (crossed) {
          const t = this.time, record = !this.best || t < this.best;
          if (record) { this.best = t; store.set('race.best', t); }
          this.next = -1;
          synth.bell(player.pos.x, player.pos.y + 1.5, player.pos.z, 1.5, 0.8);
          notify(record ? `到达终点！${clock(t)}，新纪录` : `到达终点！${clock(t)}，最好成绩 ${clock(this.best)}`);
        }
      }
      if (g.side) this.side = g.side;
    } else this.side = 0;
    this.arrow.visible = this.next >= 0;
    if (this.next >= 0) {
      const [x, z] = this.next < MARKS.length ? MARKS[this.next] : [(GATE[0][0] + GATE[1][0]) / 2, (GATE[0][1] + GATE[1][1]) / 2];
      this.arrow.position.set(x, 5.2 + Math.sin(time * 3) * 0.35, z); this.arrow.rotation.y = time * 1.6;
      const d = Math.hypot(x - player.pos.x, z - player.pos.z); this.arrow.scale.setScalar(1 + d * 0.012);
    }
  }

  get label(): string { return this.next < 0 ? '' : `${clock(this.time)} · ${this.next < MARKS.length ? `浮标 ${this.next + 1}/${MARKS.length}` : '回终点'}`; }
}
export const clock = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
