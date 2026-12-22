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
    const tip = Math.sqrt(Math.max(0, 1 - ((Math.max(s, 0.72) - 0.72) / 0.28) ** 2.4)), full = smooth(0.03, 0.22, s) * tip;
    for (let j = -k; j <= k; j++) {
      const u = j / k, wide = (u > 0 ? 0.0145 : 0.0215) * full;         // one vane is narrower than the other, as on a wing
      let cut = 1; for (const [a, sd, deep] of notch) if (u * sd > 0) cut = Math.min(cut, 1 - deep * Math.max(0, 1 - Math.abs(s - a) / 0.02));
      const x = u * wide * cut;
      P.push(x + aside, bow - 5.5 * x * x + 0.0009 * Math.sin(s * 60 + u * 3) * Math.abs(u), z + Math.abs(x) * 0.5 * (1 - smooth(0.74, 0.97, s))); U.push(0.5 + u * 0.5 * cut, s);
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

/** A scallop, 8 cm across: ribs that run out from the hinge into a fluted, round rim, growth rings from cream to coral. */
function shell(): THREE.Mesh {
  const nu = 160, nv = 44, P: number[] = [], C: number[] = [], I: number[] = [], ribs = 19, half = 1.16, D = 0.0430, R = 0.0408, col = new THREE.Color();
  const cream = new THREE.Color(0xfff1dd), peach = new THREE.Color(0xf7b98f), coral = new THREE.Color(0xe2745c), inside = new THREE.Color(0xfbe3da);
  for (const skin of [0, 1]) for (let i = 0; i <= nu; i++) {
    const a = i / nu * 2 - 1, phi = a * half, rib = Math.cos(a * ribs * Math.PI), rim = D * Math.cos(phi) + Math.sqrt(R * R - (D * Math.sin(phi)) ** 2);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, r = rim * v * (1 + 0.013 * rib * smooth(0.8, 1, v)), x = Math.sin(phi) * r, z = Math.cos(phi) * r, off = Math.min(1, Math.hypot(x / R, (z - D) / (R * 1.04)));
      // highest a third of the way from the hinge, then round and down to the rim
      const dome = 0.0215 * Math.pow(1 - off * off, 0.52) * (0.78 + 0.34 * (1 - z / 0.084)) + 0.0035 * (1 - v), groove = 0.0013 * rib * smooth(0.04, 0.5, v) * (0.35 + 0.65 * (1 - off ** 8)), ring = 0.00035 * Math.sin(v * v * 58) * v;
      P.push(x, dome + groove + ring - skin * 0.0014 * (1 - smooth(0.95, 1, v)), z - D);
      const t = v + 0.010 * rib + 0.008 * Math.sin(a * 7), band = 0.5 + 0.5 * Math.sin(t * 25 + 3.2 * t * t);
      if (skin) col.copy(inside); else col.copy(cream).lerp(peach, smooth(0.10, 0.55, t) * (0.45 + 0.55 * band)).lerp(coral, smooth(0.35, 1.0, t) * (0.25 + 0.75 * band * band)).multiplyScalar(0.86 + 0.14 * smooth(-0.9, 0.5, rib));
      C.push(col.r, col.g, col.b);
      if (i < nu && j < nv) { const o = skin * (nu + 1) * (nv + 1), p = o + i * (nv + 1) + j, q = p + nv + 1; if (skin) I.push(p, q, p + 1, p + 1, q, q + 1); else I.push(p, p + 1, q, p + 1, q + 1, q); }
    }
  }
  // the two ears at the hinge, ribbed like the rest
  for (const s of [-1, 1]) for (const face of [0, 1]) {
    const o = P.length / 3, n = 8;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= 6; j++) {
      const u = i / n, v = j / 6, x = u * (0.0225 - 0.004 * v), z = -0.0022 + v * (0.0045 + 0.0135 * u);
      P.push(s * x, 0.0052 + 0.0030 * (1 - u) * v + 0.0006 * Math.cos(v * 12) * u - face * 0.0013, z - D);
      col.copy(cream).lerp(peach, 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(u * 13))).multiplyScalar(face ? 0.95 : 1); C.push(col.r, col.g, col.b);
      if (i < n && j < 6) { const p = o + i * 7 + j, q = p + 7; if ((s > 0) === !face) I.push(p, p + 1, q, p + 1, q + 1, q); else I.push(p, q, p + 1, p + 1, q, q + 1); }
    }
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
