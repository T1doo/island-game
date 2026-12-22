/**
 * Brings the start screen's picture to life: the water ripples, the sun's path on it glitters and the clouds
 * drift. Runs in a worker on its own canvas, so it keeps moving while the page is busy building the island.
 * Only the sea and the sky are drawn; everything else stays transparent over the still picture underneath.
 */
interface Start { canvas: OffscreenCanvas; picture: string; mask: string; width: number; height: number; fps: number; force: boolean }

const VERT = `attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
varying vec2 uv;
uniform sampler2D uPic, uMask;     // mask: red = sea, green = sky, blue = sky well away from the land
uniform float uT;
const float HORIZON = 0.5505;
const vec2 SUN = vec2(0.1467, 0.488);

float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y) - 0.5;
}

vec3 sea(float m) {
  float d = max(uv.y - HORIZON, 0.0) / (1.0 - HORIZON);          // 0 at the horizon, 1 at the bottom
  float far = 1.0 / (d + 0.035);
  vec2 q = vec2((uv.x - 0.5) * far * 7.0, far * 5.0);             // the same wave is smaller further out
  float a = noise(q * vec2(0.8, 1.5) + vec2(uT * 0.18, uT * 0.62));
  float b = noise(q * vec2(2.1, 3.7) + vec2(-uT * 0.35, uT * 1.05) + 17.0);
  float c = noise(q * vec2(5.0, 8.5) + vec2(uT * 0.5, uT * 1.7) + 41.0);
  vec2 off = vec2(a * 0.5 + b * 0.5 + c * 0.25, a * 0.8 + b * 0.6 + c * 0.3) * vec2(0.010, 0.016) * (d + 0.02) * m;
  vec2 at = uv + off;
  at.y = max(at.y, HORIZON + 0.001);
  at = mix(uv, at, smoothstep(0.3, 0.9, texture2D(uMask, at).r));  // never pull the beach into the water
  vec3 col = texture2D(uPic, at).rgb;
  // light runs over the crests, and the sun's path breaks into sparks
  float path = exp(-pow((uv.x - SUN.x) / (0.018 + 0.06 * d), 2.0));
  float crest = (a * 0.9 + b * 0.8 + c * 0.5) * m * smoothstep(0.0, 0.16, d);
  float room = 1.0 - max(col.r, max(col.g, col.b));                // what is bright already must not turn yellow
  col += col * max(crest, 0.0) * (0.35 + 1.6 * path) * room;
  col *= 1.0 + min(crest, 0.0) * vec3(0.18, 0.30, 0.26) * (1.0 + path);
  float spark = smoothstep(0.14, 0.42, b + c * 0.8) * path * smoothstep(0.0, 0.1, d) * smoothstep(0.62, 0.3, d);
  return mix(col, vec3(1.0, 0.90, 0.70), spark * 0.75 * m);
}

vec3 sky() {
  // two copies of the clouds drift the same way and take turns, so the movement never has to jump back
  float near = smoothstep(0.05, 0.24, distance(uv * vec2(1.78, 1.0), SUN * vec2(1.78, 1.0)));
  float k = 0.012 * near * texture2D(uMask, uv).b;
  float p = fract(uT / 26.0), r = fract(p + 0.5);
  vec2 g0 = uv + vec2((p - 0.5) * k, 0.0), g1 = uv + vec2((r - 0.5) * k, 0.0);
  vec3 c0 = texture2D(uPic, g0).rgb, c1 = texture2D(uPic, g1).rgb;
  return mix(c0, c1, abs(p * 2.0 - 1.0));
}

void main() {
  vec4 m = texture2D(uMask, uv);
  float alpha = max(m.r, m.g);
  if (alpha < 0.004) { gl_FragColor = vec4(0.0); return; }
  vec3 col = m.r > m.g ? sea(m.r) : sky();
  col += (hash(gl_FragCoord.xy + fract(uT) * 61.0) - 0.5) / 255.0;                 // keeps the wide gradients free of bands
  gl_FragColor = vec4(col * alpha, alpha);
}`;

async function texture(gl: WebGLRenderingContext, unit: number, url: string): Promise<void> {
  const bmp = await createImageBitmap(await (await fetch(url)).blob());
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bmp);
  bmp.close();
}

self.onmessage = async (e: MessageEvent<Start>) => {
  const { canvas, picture, mask, width, height, fps, force } = e.data;
  canvas.width = width; canvas.height = height;
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !force }) as WebGLRenderingContext | null;
  if (!gl) return;
  // Without a graphics card this would take the processor away from loading: the still picture stays.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (!force && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) return;
  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  try { await Promise.all([texture(gl, 0, picture), texture(gl, 1, mask)]); } catch { return; }
  gl.uniform1i(gl.getUniformLocation(program, 'uPic'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'uMask'), 1);
  gl.viewport(0, 0, width, height);
  const uT = gl.getUniformLocation(program, 'uT');
  const start = performance.now(), gap = 1000 / fps - 3;
  let last = -1e9, first = true;
  const draw = (now: number) => {
    if (gl.isContextLost()) return;
    self.requestAnimationFrame(draw);
    if (now - last < gap) return;
    last = now;
    gl.uniform1f(uT, (performance.now() - start) / 1000 + 20);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (first) { first = false; self.postMessage('moving'); }
  };
  self.requestAnimationFrame(draw);
};
