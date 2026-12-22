import * as THREE from 'three';

export type GiftId = 'shell' | 'feather';
const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/** A macaw's flight feather, 24 cm long: blue at the tip, then green and gold, red towards the quill, with a downy foot and a few places where the vane has parted. */
function feather(): THREE.Mesh {
  const W = 256, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!, stops: [number, number, number, number][] = [[0, 232, 226, 214], [0.10, 226, 186, 170], [0.20, 196, 34, 30], [0.46, 214, 44, 26], [0.58, 238, 158, 32], [0.66, 74, 158, 92], [0.76, 22, 116, 190], [1, 18, 58, 140]];
  const at = (s: number) => { let i = 0; while (i < stops.length - 2 && stops[i + 1][0] < s) i++; const a = stops[i], b = stops[i + 1], u = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * u); };
  // barbs: fine hairs that leave the shaft at a slant; the colours run along them
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineCap = 'round';
  for (let n = 0; n < 5200; n++) {
    const s = 0.03 + 0.97 * (n / 5200), side = n % 2 ? 1 : -1, y = (1 - s) * H, down = s < 0.16, long = down ? 0.55 + rnd() * 0.4 : 1, col = at(Math.min(1, s + 0.03)), k = 0.78 + rnd() * 0.42;
    g.strokeStyle = `rgba(${col.map((v) => Math.min(255, v * k) | 0).join()},${down ? 0.55 : 0.95})`; g.lineWidth = down ? 1.1 : 1.9;
    const x = W / 2 + side * W * 0.5 * long, rise = 74 + (down ? (rnd() - 0.5) * 110 : 0);
    g.beginPath(); g.moveTo(W / 2, y); g.quadraticCurveTo(W / 2 + side * W * 0.22, y - rise * 0.30, x, y - rise); g.stroke();
  }
  const shaft = g.createLinearGradient(0, H, 0, 0); shaft.addColorStop(0, '#f4ead2'); shaft.addColorStop(0.5, '#8a4a2a'); shaft.addColorStop(1, '#141c3a');
  g.fillStyle = shaft; g.beginPath(); g.moveTo(W / 2 - 7, H); g.lineTo(W / 2 + 7, H); g.lineTo(W / 2 + 1.5, 20); g.lineTo(W / 2 - 1.5, 20); g.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;

  const len = 0.24, m = 72, k = 8, P: number[] = [], U: number[] = [], I: number[] = [];
  // where the vane has parted: a notch on one side, seen from the shaft
  const notch: [number, number, number][] = [[0.43, 1, 0.5], [0.62, -1, 0.62], [0.30, -1, 0.35]];
  for (let i = 0; i <= m; i++) {
    const s = i / m, z = len * (s - 0.5), bow = 0.020 * Math.sin(s * Math.PI) - 0.004, aside = 0.012 * s * s;
    const tip = Math.sqrt(Math.max(0, 1 - ((Math.max(s, 0.8) - 0.8) / 0.2) ** 2)), full = smooth(0.03, 0.22, s) * tip;
    for (let j = -k; j <= k; j++) {
      const u = j / k, wide = (u > 0 ? 0.0145 : 0.0215) * full;         // one vane is narrower than the other, as on a wing
      let cut = 1; for (const [a, sd, deep] of notch) if (u * sd > 0) cut = Math.min(cut, 1 - deep * Math.max(0, 1 - Math.abs(s - a) / 0.02));
      const x = u * wide * cut;
      P.push(x + aside, bow - 5.5 * x * x + 0.0009 * Math.sin(s * 60 + u * 3) * Math.abs(u), z + Math.abs(x) * 0.5); U.push(0.5 + u * 0.5 * cut, s);
      if (i < m && j < k) { const a = i * (2 * k + 1) + j + k, b = a + 2 * k + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); blade.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); blade.setIndex(I); blade.computeVertexNormals();
  const mesh = new THREE.Mesh(blade, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.52, alphaTest: 0.35 }));
  // the quill, round and pale, a little longer than the vane
  const line = new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => { const s = -0.09 + i / 13 * 1.0; return new THREE.Vector3(0.012 * Math.max(0, s) ** 2, 0.020 * Math.sin(Math.max(-0.05, s) * Math.PI) - 0.0032, len * (s - 0.5)); }));
  const quill = new THREE.TubeGeometry(line, 40, 0.00125, 7), q = quill.getAttribute('position');
  for (let i = 0; i < q.count; i++) { const s = Math.floor(i / 8) / 40, o = line.getPointAt(s); q.setXYZ(i, o.x + (q.getX(i) - o.x) * (1 - 0.75 * s), o.y + (q.getY(i) - o.y) * (1 - 0.75 * s), q.getZ(i)); }
  mesh.add(new THREE.Mesh(quill, new THREE.MeshStandardMaterial({ color: 0xeadfc6, roughness: 0.35 })));
  return mesh;
}

/** A scallop, 9 cm across: ribs that run out from the hinge into a fluted rim, growth rings from cream to coral. */
function shell(): THREE.Mesh {
  const nu = 144, nv = 36, P: number[] = [], C: number[] = [], I: number[] = [], ribs = 17, half = 1.18, col = new THREE.Color();
  const rings = [0xfbeedd, 0xf6c9a4, 0xf3a183, 0xf8d9bd, 0xe9836b, 0xf5bd9b, 0xd96f5e].map((h) => new THREE.Color(h));
  for (const skin of [0, 1]) for (let i = 0; i <= nu; i++) {
    const a = i / nu * 2 - 1, phi = a * half, rib = Math.cos(a * ribs * Math.PI), edge = Math.pow(Math.max(0, 1 - Math.abs(a) ** 7), 0.35);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, r = 0.082 * v * (0.86 + 0.14 * edge) * (1 + 0.016 * rib * smooth(0.75, 1, v)), dome = 0.027 * Math.pow(Math.sin(Math.min(1, v * 0.96 + 0.04) * Math.PI), 0.62) * (1 - 0.55 * a * a) * (1 - 0.25 * v);
      const y = dome + 0.0017 * rib * smooth(0.05, 0.6, v) * (1 - 0.3 * Math.abs(a)) + 0.0005 * Math.sin(v * 46) * v, thin = skin ? 0.0016 * (1 - smooth(0.93, 1, v)) : 0;
      P.push(Math.sin(phi) * r * 0.98, y - thin, Math.cos(phi) * r - 0.040);
      const t = Math.min(5.999, (v + 0.02 * Math.sin(a * 9) + 0.012 * rib) * 6), n = Math.max(0, Math.floor(t));
      if (skin) col.set(0xfdf1e8).lerp(rings[2], 0.35 * smooth(0.6, 1, v)); else col.copy(rings[n]).lerp(rings[n + 1], smooth(0.35, 0.65, t - n)).multiplyScalar(0.90 + 0.10 * rib);
      C.push(col.r, col.g, col.b);
      if (i < nu && j < nv) { const o = skin * (nu + 1) * (nv + 1), p = o + i * (nv + 1) + j, q = p + nv + 1; if (skin) I.push(p, q, p + 1, p + 1, q, q + 1); else I.push(p, p + 1, q, p + 1, q + 1, q); }
    }
  }
  // the two ears at the hinge
  for (const s of [-1, 1]) for (const face of [0, 1]) {
    const o = P.length / 3;
    for (const [x, y, z] of [[0, 0.0065, -0.042], [0.021, 0.0035, -0.041], [0.0235, 0.0040, -0.028], [0.018, 0.0070, -0.024], [0, 0.0105, -0.030]]) { P.push(s * x, y - face * 0.0015, z); col.copy(rings[face ? 0 : 3]).multiplyScalar(0.94); C.push(col.r, col.g, col.b); }
    for (let k = 1; k < 4; k++) if ((s > 0) === !face) I.push(o, o + k + 1, o + k); else I.push(o, o + k, o + k + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }));
}

/** What the player's dog and cat have put down beside them. Both are there from the start, out of sight. */
export class Gifts {
  readonly group = new THREE.Group();
  private things: Record<GiftId, THREE.Mesh>;
  id: GiftId | null = null;
  readonly at = new THREE.Vector3();
  /** seconds since it was picked up */
  private gone = -1;

  constructor() {
    this.things = { shell: shell(), feather: feather() };
    for (const [n, m] of Object.entries(this.things)) { m.name = `gift-${n}`; m.traverse((o) => { o.castShadow = o.receiveShadow = true; }); m.visible = false; this.group.add(m); }
  }

  put(id: GiftId, x: number, y: number, z: number, yaw: number): void {
    this.clear(); this.id = id; this.at.set(x, y, z);
    const m = this.things[id]; m.position.copy(this.at); m.rotation.set(0, yaw, 0); m.scale.setScalar(1); m.visible = true;
  }

  clear(): void { this.id = null; this.gone = -1; for (const m of Object.values(this.things)) m.visible = false; }

  get taken(): boolean { return this.gone >= 0; }
  take(): GiftId | null { const id = this.id; if (!id || this.gone >= 0) return null; this.gone = 0; return id; }

  /** `hand`: where the player's hand is about to be. */
  update(dt: number, hand: THREE.Vector3): void {
    if (!this.id) return;
    const m = this.things[this.id];
    if (this.gone < 0) { if (hand.distanceToSquared(this.at) > 90 * 90) this.clear(); return; }
    // lies still until the hand is there, then goes up with it
    this.gone += dt; const u = smooth(0.35, 0.85, this.gone);
    m.position.lerpVectors(this.at, hand, u); m.scale.setScalar(1 - 0.999 * smooth(0.65, 0.9, this.gone));
    if (this.gone > 0.95) this.clear();
  }
}
