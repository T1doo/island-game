import * as THREE from 'three';
import { MIRRORED } from '../../world/mirror/Mirror';
import { FLAT } from '../../world/mirror/plan';
import { whale, WHALE } from '../../sea/whaleModel';
import { mulberry, smooth } from '../play/kit';

const POINTS = 5200, LONG = 75;

/**
 * A whale of starlight that is nowhere in the sky: it is on the layer of the mirror only, so whoever looks up sees stars, and
 * whoever looks down sees it swim through them.
 */
export class StarWhale {
  readonly mesh: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** seconds since it came, -1: it is not here */
  private t = -1;
  private from = new THREE.Vector3(); private yaw = 0;

  constructor() {
    // points strewn over its skin, closer along the back and the fins, each with its own size and twinkle
    const g = whale(), pos = g.attributes.position, index = g.index, n = index ? index.count : pos.count, area: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), rnd = mulberry(77);
    let sum = 0;
    const corner = (i: number, v: THREE.Vector3) => v.fromBufferAttribute(pos, index ? index.getX(i) : i);
    for (let i = 0; i < n; i += 3) { corner(i, a); corner(i + 1, b); corner(i + 2, c); b.sub(a); c.sub(a); sum += b.cross(c).length(); area.push(sum); }
    const p = new Float32Array(POINTS * 3), s = new Float32Array(POINTS * 2);
    for (let k = 0; k < POINTS; k++) {
      const want = rnd() * sum;
      let lo = 0, hi = area.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < want) lo = m + 1; else hi = m; }
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      corner(lo * 3, a); corner(lo * 3 + 1, b); corner(lo * 3 + 2, c);
      p.set([a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.y + (b.y - a.y) * u + (c.y - a.y) * v, a.z + (b.z - a.z) * u + (c.z - a.z) * v], k * 3);
      s.set([rnd() ** 7, rnd() * 6.283], k * 2);
    }
    g.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aStar', new THREE.BufferAttribute(s, 2));
    const mat = new THREE.ShaderMaterial({
      name: 'star-whale', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uT: { value: 0 }, uShow: { value: 0 }, uPx: { value: 500 } },
      vertexShader: /* glsl */ `
        attribute vec2 aStar; uniform float uT, uPx; varying float vB; varying float vZ;
        void main() {
          vec3 p = position;
          // the stroke of the tail runs back through the body
          float back = max(0.0, -p.z - 4.0) / ${(WHALE.fluke - 4).toFixed(1)};
          p.y += sin(uT * 1.15 - back * 2.2) * 1.5 * back * back;
          p.y += sin(uT * 0.9 + 0.5) * 0.12 * abs(p.x);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vB = (0.35 + 1.9 * aStar.x) * (0.7 + 0.3 * sin(uT * (1.5 + aStar.x * 3.0) + aStar.y)); vZ = p.z;
          gl_PointSize = clamp((0.055 + 0.15 * aStar.x) * uPx / -mv.z, 1.2, 9.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uShow, uT; varying float vB; varying float vZ;
        void main() {
          float d = clamp(1.0 - length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
          float come = smoothstep(0.0, 0.35, uShow * 1.35 - (0.5 - vZ / 24.0) * 1.0);           // it lights up from the nose to the tail
          gl_FragColor = vec4(mix(vec3(0.35, 0.65, 1.3), vec3(1.1, 1.15, 1.3), clamp(vB - 0.6, 0.0, 1.0)) * vB * d * d * come * 1.6, 1.0);
        }`,
    });
    this.mesh = new THREE.Points(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.set(MIRRORED); this.mesh.renderOrder = 20;
  }

  get here(): boolean { return this.t >= 0; }

  /** It passes before somebody at (x, z) who looks along `yaw`. */
  come(x: number, z: number, yaw: number): void {
    this.t = 0; this.yaw = yaw + Math.PI / 2;
    // out over the water, from left to right
    this.from.set(x + Math.sin(yaw) * 19 - Math.sin(this.yaw) * 34, 9.5, z + Math.cos(yaw) * 19 - Math.cos(this.yaw) * 34);
    this.mesh.visible = true;
  }

  update(dt: number, viewHeight: number, dark: boolean): void {
    if (this.t < 0) return;
    this.t += dt * (dark ? 1 : 6);
    const k = this.t / LONG, m = this.mesh, u = m.material.uniforms;
    if (k >= 1) { this.t = -1; m.visible = false; return; }
    const way = 68 * k, bend = 0.5 * Math.sin(k * Math.PI * 1.5);
    m.position.set(this.from.x + Math.sin(this.yaw) * way, this.from.y + 1.3 * Math.sin(this.t * 0.33), this.from.z + Math.cos(this.yaw) * way);
    m.position.x = Math.max(FLAT.x - 70, m.position.x);
    m.rotation.set(-0.09 * Math.cos(this.t * 0.33), this.yaw + bend * 0.35, 0.16 * Math.sin(this.t * 0.21), 'YXZ'); m.scale.setScalar(0.85);
    u.uT.value = this.t; u.uPx.value = viewHeight; u.uShow.value = smooth(0, 0.1, k) * (1 - smooth(0.88, 1, k));
  }
}
