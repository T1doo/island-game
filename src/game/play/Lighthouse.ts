import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

export interface LighthouseSpot { x: number; y: number; z: number; yaw: number }

/** Heights and places in the tower's own space, and the same angles from +Z towards +X, as in tools/blender/scenery_lighthouse.py. */
export const LIGHTHOUSE = { floor: 1.0, gallery: 13.6, lens: 15.45, desk: 265, horn: 0, scope: 150,
  /** lamps on the wall of the stair: [angle, height] */
  stairLamps: [[154.3, 4.67], [344.8, 7.37], [175.3, 10.07], [5.8, 12.77]] } as const;
/** Radians a second the lens turns at full speed; two beams, so one passes every five seconds. */
const TURN = 0.62, LENGTH = 420, DEG = Math.PI / 180;

/** The keeper's book on the desk, a page for every look. */
const BOOK = [
  '值班日志：「雾大的夜里先拉雾号，三长。灯油每晚加满，天亮再熄灯。」',
  '值班日志：「西边沙嘴外头有暗礁。灯转一圈，船上的人就知道该往哪边绕。」',
  '值班日志：「北边小湾里那条破船又被浪推高了些。船舱里也许还有东西，改天去看看。」',
  '值班日志：「晴夜里从长廊往东望，山顶上有一盏小灯，像一颗低低的星。」',
  '值班日志最后一页：「我要去山上住一阵。灯交给你了，开关就在大透镜底下。」',
];
/** A line in the same hand that was not there before: it turns up once the far lamp has answered (FarLamp.ts). */
const REPLY = '值班日志，添了新的一行，墨还没干透：「三长，收到。灯守得很好。」';

/**
 * The lighthouse on the lagoon spit. At dusk its lens starts to turn and two beams sweep over the sea; whoever climbs
 * the winding stair can switch it by hand, sound the fog horn on the gallery and read the keeper's book downstairs.
 * The beams are drawn as light only (added to the picture): no lamp of the renderer is involved.
 */
export class Lighthouse implements Toy {
  /** lit by hand (true), put out by hand (false), or left to the clock (null); the hand's choice lasts until the next dusk or dawn */
  private hand: boolean | null = null;
  private wasNight = false;
  private lens: THREE.Group;
  private beams = new THREE.Group();
  private power = { value: 0 };
  private flare: THREE.Points;
  private flareScale = { value: 600 };
  private angle = 0;
  private speed = 0;
  /** seconds left of the horn's call */
  private blowing = 0;
  /** the horn has been pulled */
  onHorn: (() => void) | null = null;

  constructor(private ctx: PlayCtx, private at: LighthouseSpot) {
    const y = at.y + LIGHTHOUSE.lens;
    this.lens = ctx.models.spawn('lensTurn');
    this.lens.position.set(at.x, y, at.z);
    this.beams.position.copy(this.lens.position);
    this.beams.add(this.beam());
    this.flare = this.glare();
    this.flare.position.copy(this.lens.position);
    ctx.group.add(this.lens, this.beams, this.flare);
  }

  /** Two long cones of light, one out of each side of the lens: brightest near the lamp, soft towards the edge, gone at the end. */
  private beam(): THREE.Mesh {
    const SIDES = 24, STEPS = [0.35, 4, 14, 40, 110, 230, LENGTH], pos: number[] = [], nor: number[] = [], along: number[] = [], index: number[] = [];
    const spread = Math.tan(1.5 * DEG);
    for (const dir of [1, -1]) {
      const base = pos.length / 3;
      for (const d of STEPS) for (let s = 0; s < SIDES; s++) {
        const a = s / SIDES * Math.PI * 2, r = 0.3 + d * spread;
        pos.push(Math.cos(a) * r, Math.sin(a) * r - d * 0.006, dir * d); nor.push(Math.cos(a), Math.sin(a), 0); along.push(d);
      }
      for (let k = 0; k < STEPS.length - 1; k++) for (let s = 0; s < SIDES; s++) {
        const a = base + k * SIDES + s, b = base + k * SIDES + (s + 1) % SIDES;
        index.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
    g.setIndex(index);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPower: this.power },
      vertexShader: /* glsl */ `
        attribute float aAlong; varying float vAlong; varying vec3 vN; varying vec3 vP; varying vec3 vAxis;
        void main() {
          vAlong = aAlong;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vP = p.xyz; vN = normalMatrix * normal; vAxis = normalMatrix * vec3(0.0, 0.0, 1.0);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uPower; varying float vAlong; varying vec3 vN; varying vec3 vP; varying vec3 vAxis;
        void main() {
          // across the beam: how squarely the skin faces the eye, with the direction of the beam itself left out
          vec3 ax = normalize(vAxis), v = -normalize(vP);
          v -= ax * dot(v, ax);
          float side = abs(dot(normalize(vN), v / max(length(v), 1e-3)));
          float far = 1.0 - smoothstep(${(LENGTH * 0.12).toFixed(1)}, ${LENGTH.toFixed(1)}, vAlong);
          float near = 1.0 / (1.0 + vAlong * 0.035);
          float eye = smoothstep(0.6, 7.0, length(vP));                 // no wall of light in the face of someone standing at the lens
          gl_FragColor = vec4(vec3(1.0, 0.8, 0.47) * uPower * side * side * side * far * (0.05 + 0.3 * near) * eye, 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 5; m.frustumCulled = false;
    return m;
  }

  /** The flash when a beam sweeps over whoever is looking. */
  private glare(): THREE.Points {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPower: this.power, uScale: this.flareScale, uDir: { value: new THREE.Vector3(0, 0, 1) } },
      vertexShader: /* glsl */ `
        uniform float uScale; uniform vec3 uDir; varying float vHit;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec3 to = cameraPosition - w.xyz; float d = length(to);
          float c = abs(dot(to / max(d, 0.01), uDir));
          vHit = (0.22 + 1.5 * pow(c, 160.0)) * smoothstep(1.5, 9.0, d);
          // drawn a little in front of the lens, so that its brass rings do not cut into the light
          w.xyz += to / max(d, 0.01) * min(0.8, d * 0.5);
          gl_Position = projectionMatrix * viewMatrix * w;
          gl_PointSize = clamp((2.2 + 5.0 * pow(c, 160.0)) * uScale / max(1.0, d), 5.0, 260.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uPower; varying float vHit;
        void main() {
          float d = clamp(1.0 - length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
          gl_FragColor = vec4(vec3(1.0, 0.88, 0.62) * (d * d * d * 0.7 + pow(d, 14.0)) * vHit * uPower, 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    });
    const p = new THREE.Points(g, mat);
    p.renderOrder = 6; p.frustumCulled = false;
    return p;
  }

  private spot(deg: number, r: number): [number, number] {
    const a = this.at.yaw + deg * DEG;
    return [this.at.x + Math.sin(a) * r, this.at.z + Math.cos(a) * r];
  }

  private get night(): boolean { const h = this.ctx.hour(); return h >= 18.2 || h < 5.9; }
  get lit(): boolean { return this.hand ?? this.night; }

  offer(player: Player): Offer | null {
    const p = player.pos, c = this.at, dx = p.x - c.x, dz = p.z - c.z, r = Math.hypot(dx, dz);
    if (r > 4.2) return null;
    const up = p.y - c.y;
    if (Math.abs(up - LIGHTHOUSE.gallery) < 0.6) {
      const [hx, hz] = this.spot(LIGHTHOUSE.horn, 2.95), horn = this.spot(LIGHTHOUSE.horn, 3.4);
      if (r > 2.1 && Math.hypot(p.x - hx, p.z - hz) < 1 && this.blowing <= 0) return {
        text: '拉响雾号', knob: true, at: { x: horn[0], y: c.y + LIGHTHOUSE.gallery + 1.12, z: horn[1] }, act: () => {
          player.startPose('interact', { yaw: this.at.yaw + LIGHTHOUSE.horn * DEG, duration: 1.4 });
          this.blowing = 5.6;
          const [mx, mz] = this.spot(LIGHTHOUSE.horn, 3.9);
          this.ctx.synth.horn(mx, c.y + LIGHTHOUSE.gallery + 1.3, mz);
          this.onHorn?.();
          if (this.ctx.store.add('lighthouse.horn') === 1) this.ctx.notify('低沉的雾号声，海上的船都听得见');
        },
      };
      if (r < 1.7) return {
        text: this.lit ? '关掉灯塔的灯' : '点亮灯塔', at: { x: c.x, y: p.y + 1.15, z: c.z }, act: () => {
          this.hand = !this.lit;
          player.startPose('interact', { yaw: Math.atan2(-dx, -dz), duration: 0.9 });
          this.ctx.synth.clack(c.x, p.y + 1, c.z, 1.3, 0.8);
          this.ctx.notify(this.hand ? (this.night ? '灯亮了，两道光柱扫过海面' : '灯亮了。等天黑下来，光柱会扫过整片海') : '大透镜慢慢停了下来');
        },
      };
      return null;
    }
    const [bx, bz] = this.spot(LIGHTHOUSE.desk, 1.65);
    if (Math.abs(up - LIGHTHOUSE.floor) < 0.4 && Math.hypot(p.x - bx, p.z - bz) < 0.9) return {
      text: '翻看值班日志', act: () => {
        const s = this.ctx.store, answered = s.get('lamp.answered') > 0, pages = answered ? [...BOOK, REPLY] : BOOK, fresh = answered && !s.get('lighthouse.reply');
        const page = fresh ? BOOK.length : s.get('lighthouse.book') % pages.length;
        s.set('lighthouse.book', (page + 1) % pages.length);
        if (fresh) s.set('lighthouse.reply', 1);
        player.startPose('interact', { yaw: this.at.yaw + LIGHTHOUSE.desk * DEG, duration: 1.2 });
        this.ctx.notify(pages[page]);
      },
    };
    return null;
  }

  update(dt: number): void {
    const night = this.night;
    if (night !== this.wasNight) { this.wasNight = night; this.hand = null; }
    this.blowing = Math.max(0, this.blowing - dt);
    const on = this.lit, h = this.ctx.hour();
    this.speed += ((on ? TURN : 0) - this.speed) * Math.min(1, dt * 0.8);
    if (!on && this.speed < 0.003) this.speed = 0;
    this.angle = (this.angle + this.speed * dt) % (Math.PI * 2);
    this.lens.rotation.y = this.beams.rotation.y = this.angle;
    // by day the light hardly shows against the sky
    const dark = THREE.MathUtils.clamp(Math.max((h - 17.8) / 1.4, (6.3 - h) / 1.2), 0, 1);
    this.power.value += ((on ? 0.05 + 0.95 * dark : 0) - this.power.value) * Math.min(1, dt * 1.6);
    if (this.power.value < 0.002 && !on) this.power.value = 0;
    this.beams.visible = this.flare.visible = this.power.value > 0;
    const m = this.flare.material as THREE.ShaderMaterial;
    (m.uniforms.uDir.value as THREE.Vector3).set(Math.sin(this.angle), -0.006, Math.cos(this.angle));
    this.flareScale.value = this.ctx.viewHeight() / (2 * Math.tan(THREE.MathUtils.degToRad(this.ctx.camera.fov) / 2));
  }
}
