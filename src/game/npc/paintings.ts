import * as THREE from 'three';

/** A seascape in short, thick strokes: the lagoon as the painter by it sees it. `mood` 0 is a bright morning, 1 an evening; `fine`: pixels to a unit. */
export function seascape(mood: 0 | 1, w = 512, h = 380, fine = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w * fine; c.height = h * fine;
  const g = c.getContext('2d')!;
  g.scale(fine, fine);
  let seed = 7 + mood * 31;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t))).getHexString();
  const dab = (x: number, y: number, len: number, wide: number, angle: number, color: string) => {
    const k = 0.9 + rnd() * 0.2, col = new THREE.Color(color).multiplyScalar(k);
    g.strokeStyle = `#${col.getHexString()}`; g.lineWidth = wide; g.lineCap = 'round'; g.globalAlpha = 0.85;
    g.beginPath(); g.moveTo(x - Math.cos(angle) * len / 2, y - Math.sin(angle) * len / 2);
    g.quadraticCurveTo(x, y + (rnd() - 0.5) * 4, x + Math.cos(angle) * len / 2, y + Math.sin(angle) * len / 2); g.stroke();
    g.globalAlpha = 1;
  };
  const sky = mood ? ['#6f6fb8', '#f08a6a', '#ffd48a'] : ['#5fb2e0', '#bfe3ee', '#ffeebf'], sea = mood ? ['#e39a72', '#4a5f9c', '#33507f'] : ['#4fc3c4', '#2f9db8', '#8fe0cf'];
  const hor = h * 0.5, sun = { x: w * (mood ? 0.32 : 0.7), y: h * (mood ? 0.4 : 0.2) };
  g.fillStyle = '#f3e8d2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) {                                   // sky
    const x = rnd() * w, y = rnd() * hor, t = y / hor;
    let col = t < 0.6 ? mix(sky[0], sky[1], t / 0.6) : mix(sky[1], sky[2], (t - 0.6) / 0.4);
    col = mix('#fff6d2', col, (Math.hypot(x - sun.x, y - sun.y) - 14) / 70);
    dab(x, y, 26, 7, -0.12 + 0.3 * rnd(), col);
  }
  for (let k = 0; k < 5; k++) { const cx = rnd() * w, cy = h * (0.08 + 0.2 * rnd()); for (let i = 0; i < 26; i++) dab(cx + (rnd() - 0.5) * 90, cy + (rnd() - 0.5) * 16, 16, 8, 0, mood ? '#ffc6a0' : '#ffffff'); }
  g.fillStyle = '#fff7da'; g.beginPath(); g.arc(sun.x, sun.y, 13, 0, 7); g.fill();
  for (let x = 0; x < w; x += 5) for (let i = 0; i < 4; i++) {          // the far shore
    const top = 20 * Math.max(0, Math.sin(x / w * 3.4 + 0.3)) + 6 * Math.sin(x * 0.06);
    dab(x, hor - rnd() * Math.max(3, top), 9, 6, 1.2, mix('#4d7f73', mood ? '#7a5f86' : '#9cc7a6', rnd()));
  }
  for (let i = 0; i < 1500; i++) {                                   // water
    const y = hor + 2 + rnd() * h * 0.36, t = (y - hor) / (h * 0.36), x = rnd() * w;
    let col = t < 0.55 ? mix(sea[1], sea[0], t / 0.55) : mix(sea[0], sea[2], (t - 0.55) / 0.45);
    if (Math.abs(x - sun.x) < 12 + 40 * t && rnd() < 0.55) col = mood ? '#ffd9a0' : '#fdfbe6';
    dab(x, y, 14 + 26 * t, 3 + 4 * t, 0, col);
  }
  for (let i = 0; i < 620; i++) {                                    // sand
    const x = rnd() * w, edge = h * (0.86 - 0.05 * Math.sin(x / w * 4 + 0.4)), y = edge + rnd() * (h - edge);
    dab(x, y, 24, 7, -0.05, y < edge + 5 ? '#fffdf2' : mix('#f2dcab', '#d9b77c', rnd()));
  }
  const px = w * 0.13, tip = { x: px + 46, y: h * 0.17 };              // a palm leaning in from the left
  for (let t = 0; t < 1; t += 0.03) dab(px + 46 * t ** 1.7, h * 0.92 - (h * 0.75) * t, 14, 9 - 4 * t, -1.35, mix('#5a3e2b', '#9a7450', rnd()));
  for (let k = 0; k < 9; k++) {
    const a = -0.4 + k * 0.72;
    for (let t = 0.05; t < 1; t += 0.05) dab(tip.x + Math.cos(a) * 88 * t, tip.y + Math.sin(a) * 44 * t + 46 * t * t, 15, 5, a + 1.2 + t, mix('#2f6b43', '#9ac95c', rnd() * 0.8 + t * 0.2));
  }
  const bx = w * 0.55, by = hor + h * 0.12;                            // the little boat
  for (let i = 0; i < 9; i++) dab(bx + (rnd() - 0.5) * 30, by + rnd() * 5, 16, 5, 0, '#a5452f');
  g.fillStyle = '#fdf4e2'; g.beginPath(); g.moveTo(bx - 2, by - 3); g.lineTo(bx - 2, by - 52); g.lineTo(bx + 24, by - 6); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

/** The pictures on the easel and leaning against it (the models have blank canvases, see tools/blender/scenery_npc.py). */
export function hangPictures(group: THREE.Group, easel: { x: number; z: number; yaw: number }, at: (x: number, z: number) => number, onEasel: THREE.Texture): void {
  const picture = (mood: 0 | 1, w: number, h: number, x: number, z: number, yaw: number, cy: number, cz: number, lean: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: mood ? seascape(mood) : onEasel, roughness: 0.75 }));
    const holder = new THREE.Group();
    m.position.set(0, cy, cz); m.rotation.x = -lean;
    holder.position.set(x, at(x, z), z); holder.rotation.y = yaw;
    m.receiveShadow = true;
    holder.add(m); group.add(holder);
  };
  // the same numbers as easel() in scenery_npc.py: a canvas of 0.62 x 0.46 standing on the tray, leaning back 0.2
  const lean = 0.2, mid = 0.915 + 0.23;
  picture(0, 0.608, 0.448, easel.x, easel.z, easel.yaw, 0.915 + 0.23 * Math.cos(lean) + 0.0004, 0.075 - Math.tan(lean) * (mid - 0.9) + 0.012 + 0.0022, lean);
  const s = Math.sin(easel.yaw + Math.PI), c = Math.cos(easel.yaw + Math.PI);
  picture(1, 0.518, 0.378, easel.x + s * 0.1 + c * 1.05, easel.z + c * 0.1 - s * 1.05, easel.yaw - 0.5, 0.2 * Math.cos(0.3) + 0.0125 * Math.sin(0.3), -0.2 * Math.sin(0.3) + 0.0125 * Math.cos(0.3), 0.3);
}
