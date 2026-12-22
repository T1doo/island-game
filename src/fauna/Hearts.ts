import * as THREE from 'three';

/** Little hearts that rise from an animal that is pleased. All of them exist from the start, so nothing is compiled during play. */
export class Hearts {
  readonly group = new THREE.Group();
  private list: { s: THREE.Sprite; age: number; v: THREE.Vector3; size: number }[] = [];

  constructor(n = 14) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.translate(32, 34);
    g.beginPath(); g.moveTo(0, 22); g.bezierCurveTo(-34, -2, -20, -28, 0, -12); g.bezierCurveTo(20, -28, 34, -2, 0, 22); g.closePath();
    const f = g.createLinearGradient(0, -22, 0, 22); f.addColorStop(0, '#ff8d9c'); f.addColorStop(1, '#ee4d68');
    g.fillStyle = f; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
      s.visible = false; s.scale.setScalar(0.001); this.group.add(s);
      this.list.push({ s, age: 9, v: new THREE.Vector3(), size: 1 });
    }
  }

  burst(x: number, y: number, z: number, n: number, spread: number): void {
    for (const h of this.list) {
      if (n <= 0) break;
      if (h.age < 1.6) continue;
      n--; h.age = -n * 0.16; h.size = 0.07 + Math.random() * 0.05;
      h.s.position.set(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread);
      h.v.set((Math.random() - 0.5) * 0.25, 0.42 + Math.random() * 0.2, (Math.random() - 0.5) * 0.25);
    }
  }

  update(dt: number): void {
    for (const h of this.list) {
      if (h.age >= 1.6) { h.s.visible = false; continue; }
      h.age += dt; h.s.visible = h.age > 0;
      if (h.age <= 0) continue;
      h.s.position.addScaledVector(h.v, dt); h.s.position.x += Math.sin(h.age * 7 + h.size * 90) * dt * 0.12;
      h.s.scale.setScalar(h.size * Math.min(1, h.age * 6)); (h.s.material as THREE.SpriteMaterial).opacity = Math.min(1, (1.6 - h.age) * 2);
    }
  }
}
