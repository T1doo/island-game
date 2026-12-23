(function(){async function e(e,t,n){let r=await createImageBitmap(await(await fetch(n)).blob());e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,e.createTexture());for(let[t,n]of[[e.TEXTURE_MIN_FILTER,e.LINEAR],[e.TEXTURE_MAG_FILTER,e.LINEAR],[e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE],[e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE]])e.texParameteri(e.TEXTURE_2D,t,n);e.texImage2D(e.TEXTURE_2D,0,e.RGB,e.RGB,e.UNSIGNED_BYTE,r),r.close()}self.onmessage=async t=>{let{canvas:n,picture:r,mask:i,width:a,height:o,fps:s,force:c}=t.data;n.width=a,n.height=o;let l=n.getContext(`webgl`,{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,powerPreference:`low-power`,failIfMajorPerformanceCaveat:!c});if(!l)return;let u=l.getExtension(`WEBGL_debug_renderer_info`);if(!c&&/swiftshader|llvmpipe|software|basic render/i.test(String(l.getParameter(u?u.UNMASKED_RENDERER_WEBGL:l.RENDERER))))return;let d=l.createProgram();for(let[e,t]of[[l.VERTEX_SHADER,`attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`],[l.FRAGMENT_SHADER,`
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
}`]]){let n=l.createShader(e);l.shaderSource(n,t),l.compileShader(n),l.attachShader(d,n)}if(l.linkProgram(d),!l.getProgramParameter(d,l.LINK_STATUS))return;l.useProgram(d),l.bindBuffer(l.ARRAY_BUFFER,l.createBuffer()),l.bufferData(l.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),l.STATIC_DRAW);let f=l.getAttribLocation(d,`p`);l.enableVertexAttribArray(f),l.vertexAttribPointer(f,2,l.FLOAT,!1,0,0);try{await Promise.all([e(l,0,r),e(l,1,i)])}catch{return}l.uniform1i(l.getUniformLocation(d,`uPic`),0),l.uniform1i(l.getUniformLocation(d,`uMask`),1),l.viewport(0,0,a,o);let p=l.getUniformLocation(d,`uT`),m=performance.now(),h=1e3/s-3,g=-1e9,_=!0,v=e=>{l.isContextLost()||(self.requestAnimationFrame(v),e-g<h||(g=e,l.uniform1f(p,(performance.now()-m)/1e3+20),l.drawArrays(l.TRIANGLE_STRIP,0,4),_&&(_=!1,self.postMessage(`moving`))))};self.requestAnimationFrame(v)}})();