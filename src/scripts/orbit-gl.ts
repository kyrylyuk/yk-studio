// Work orbit in WebGL: cards bent along the ring (a slice of a cylinder),
// edges that break up into blue pixels, and blue specks drifting off the edges.
// No libraries: one canvas, two small shader programs.

export interface OrbitCard { name: string; tag: string; url: string; img?: string }
export interface OrbitState { angle: number; show: number } // angle in degrees, show 0..1

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(v, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

// Shared vertex placement: a point (u,v) of card i on the tilted ring.
const PLACE = /* glsl */ `
uniform mat4 uProj;
uniform mat3 uTilt;
uniform float uR, uD, uArc, uH, uTheta, uLift;
vec3 place(vec2 uv, float out_) {
  float th = uTheta + (uv.x - 0.5) * uArc;
  float r = uR + out_;
  // small extra curl at the top and bottom edges, like a page that bends
  float curl = pow(abs(uv.y - 0.5) * 2.0, 2.0) * 0.035 * uR;
  vec3 p = vec3(sin(th) * (r - curl), (0.5 - uv.y) * uH + uLift, cos(th) * (r - curl));
  return uTilt * p + vec3(0.0, 0.0, -uD);
}
`;

const CARD_VS = /* glsl */ `
attribute vec2 aUv;
varying vec2 vUv;
${PLACE}
void main() {
  vUv = aUv;
  gl_Position = uProj * vec4(place(aUv, 0.0), 1.0);
}
`;

const CARD_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uFace, uAspect, uDissolve, uSeed, uTime;
uniform vec3 uAccent;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed * 17.0) * 43758.5453); }
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

void main() {
  // card space: x in [-aspect/2, aspect/2], y in [-0.5, 0.5]
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float d = sdRound(p, vec2(uAspect * 0.5, 0.5), 0.045);
  if (d > 0.0) discard;

  // pixel grid used for the dissolve
  vec2 cells = vec2(96.0 * uAspect, 96.0);
  vec2 cell = floor(vUv * cells);
  vec2 f = fract(vUv * cells);
  float h = hash(cell);
  float flick = hash(cell + floor(uTime * 6.0));

  float band = mix(0.018, 0.34, uDissolve);       // how deep the edge breaks up
  float k = clamp(-d / band, 0.0, 1.0);            // 0 at the edge, 1 inside
  vec4 col = texture2D(uTex, vUv);
  if (h > k + 0.12) discard;                       // gone
  if (h > k) {                                     // breaking: blue pixel
    if (max(abs(f.x - 0.5), abs(f.y - 0.5)) > 0.36) discard;
    col = vec4(uAccent, 0.55 + 0.45 * flick);
  }
  gl_FragColor = vec4(col.rgb, col.a * uFace);
}
`;

const SPECK_VS = /* glsl */ `
attribute vec2 aSeed; // x: place on the edge 0..1, y: random
varying float vA;
uniform float uTime, uFace, uAspect, uPx, uDissolve;
${PLACE}
void main() {
  float s = aSeed.x * 4.0;
  vec2 uv; vec2 n;
  if (s < 1.0)      { uv = vec2(s, 0.0);        n = vec2(0.0, -1.0); }
  else if (s < 2.0) { uv = vec2(1.0, s - 1.0);  n = vec2(1.0, 0.0); }
  else if (s < 3.0) { uv = vec2(3.0 - s, 1.0);  n = vec2(0.0, 1.0); }
  else              { uv = vec2(0.0, 4.0 - s);  n = vec2(-1.0, 0.0); }
  float life = fract(uTime * (0.08 + aSeed.y * 0.12) + aSeed.y * 7.0);
  float reach = (0.01 + life * (0.05 + 0.14 * uDissolve)) * (0.5 + aSeed.y);
  uv += n * reach / vec2(uAspect, 1.0);
  uv.x += (aSeed.y - 0.5) * 0.04;
  vec3 pos = place(uv, 0.002);
  gl_Position = uProj * vec4(pos, 1.0);
  gl_PointSize = uPx * (aSeed.y > 0.7 ? 3.0 : 2.0);
  vA = uFace * (1.0 - life) * (0.35 + 0.65 * uDissolve);
}
`;

const SPECK_FS = /* glsl */ `
precision mediump float;
varying float vA;
uniform vec3 uAccent;
void main() { gl_FragColor = vec4(uAccent, vA); }
`;

function compile(gl: WebGLRenderingContext, vs: string, fs: string) {
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
  return prog;
}

// Placeholder face for a project until real screenshots arrive.
function drawFace(card: OrbitCard, i: number, total: number): HTMLCanvasElement {
  const W = 1280, H = 800;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const panel = css('--panel'), void_ = css('--void'), line = css('--panel-line');
  const ink = css('--on-dark'), muted = css('--on-dark-muted'), accent = css('--accent'), soft = css('--accent-soft');
  const font = css('--display');

  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, panel); g.addColorStop(1, void_);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // dot grid
  x.fillStyle = line;
  for (let yy = 20; yy < H; yy += 28) for (let xx = 20; xx < W; xx += 28) x.fillRect(xx, yy, 2, 2);
  // blue glow
  const r = x.createRadialGradient(W * 0.78, H * 0.95, 0, W * 0.78, H * 0.95, W * 0.6);
  r.addColorStop(0, accent + 'aa'); r.addColorStop(1, accent + '00');
  x.fillStyle = r; x.fillRect(0, 0, W, H);

  // fake browser bar
  x.fillStyle = 'rgba(255,255,255,0.06)';
  x.beginPath(); x.roundRect(48, 40, W - 96, 64, 32); x.fill();
  x.fillStyle = muted; x.font = `500 26px ${font}`; x.textBaseline = 'middle';
  x.fillText(card.url.replace(/^https?:\/\//, ''), 84, 72);
  x.textAlign = 'right';
  x.fillText(`${String(i + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, W - 84, 72);
  x.textAlign = 'left';

  // name + tag
  x.fillStyle = ink; x.textBaseline = 'alphabetic';
  let size = 150;
  x.font = `600 ${size}px ${font}`;
  while (x.measureText(card.name).width > W - 160 && size > 60) { size -= 6; x.font = `600 ${size}px ${font}`; }
  x.fillText(card.name, 80, H * 0.56);
  x.fillStyle = soft; x.font = `500 38px ${font}`;
  x.fillText(card.tag, 82, H * 0.56 + 70);
  x.fillStyle = muted; x.font = `500 24px ${font}`;
  x.fillText('[СКРИНШОТ]', 82, H - 56);
  return c;
}

export function initOrbitGL(stage: HTMLElement, cards: OrbitCard[], state: () => OrbitState): boolean {
  const canvas = document.createElement('canvas');
  canvas.className = 'orbit__gl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: false, alpha: true });
  if (!gl) return false;
  let cardProg: WebGLProgram, speckProg: WebGLProgram;
  try {
    cardProg = compile(gl, CARD_VS, CARD_FS);
    speckProg = compile(gl, SPECK_VS, SPECK_FS);
  } catch (e) { console.warn('orbit gl', e); return false; }
  stage.appendChild(canvas);

  // card grid mesh
  const SX = 48, SY = 12;
  const uvs: number[] = [], idx: number[] = [];
  for (let y = 0; y <= SY; y++) for (let x = 0; x <= SX; x++) uvs.push(x / SX, y / SY);
  for (let y = 0; y < SY; y++) for (let x = 0; x < SX; x++) {
    const a = y * (SX + 1) + x, b = a + 1, c = a + SX + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const uvBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
  const idxBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  const SPECKS = 220;
  const seeds = new Float32Array(SPECKS * 2);
  for (let i = 0; i < SPECKS; i++) { seeds[i * 2] = Math.random(); seeds[i * 2 + 1] = Math.random(); }
  const seedBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf); gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

  // textures
  const textures = cards.map((card, i) => {
    const t = gl.createTexture()!;
    const upload = (src: TexImageSource) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    upload(drawFace(card, i, cards.length));
    document.fonts?.ready.then(() => upload(drawFace(card, i, cards.length)));
    if (card.img) { const im = new Image(); im.onload = () => upload(im); im.src = card.img; }
    return t;
  });

  const loc = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n);
  const accent = hexToRgb(css('--accent') || '#013dfc');

  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  };
  resize();
  addEventListener('resize', resize);

  // perspective matrix
  const proj = (fovY: number, aspect: number, near: number, far: number) => {
    const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  };
  // ring tilt: lean back a little and roll, like the original
  const tilt = (rx: number, rz: number) => {
    const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
    // Rz * Rx, column-major
    return new Float32Array([cz, sz, 0, -sz * cx, cz * cx, sx, sz * sx, -cz * sx, cx]);
  };

  const ASPECT = 1.6;
  let shown = 0, cur = state().angle, visible = false, t0 = performance.now(), last = t0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(stage);

  const frame = (now: number) => {
    const s = state();
    // ease toward the scroll position: the ring has a bit of weight
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    cur += (s.angle - cur) * (1 - Math.pow(0.88, dt * 60));
    shown += (s.show - shown) * (1 - Math.pow(0.85, dt * 60));
    const time = (now - t0) / 1000;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (shown < 0.005) return;

    const aspect = W / H;
    // keep the front card about the same share of the screen on any width
    const R = 1, arc = 0.7, cardW = 2 * R * Math.sin(arc / 2), cardH = cardW / ASPECT;
    const fov = 0.62;
    const want = aspect > 1.3 ? 0.48 : aspect > 0.9 ? 0.6 : 0.86; // share of the width
    const dist = cardW / (want * 2 * Math.tan(fov / 2) * aspect);
    const D = R + Math.max(dist, cardH / (0.62 * 2 * Math.tan(fov / 2)));
    const P = proj(fov, aspect, 0.05, 20);
    const T = tilt(0.1, -0.07 + (1 - shown) * -0.1);

    const n = cards.length, step = 360 / n;
    const order = cards.map((_, i) => {
      let a = ((i * step - cur) % 360 + 360) % 360; if (a > 180) a -= 360;
      return { i, a, f: Math.cos((a * Math.PI) / 180) };
    }).sort((p, q) => p.f - q.f); // far first

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    for (const { i, a, f } of order) {
      const face = Math.min(1, Math.max(0, (f + 0.12) / 0.5)) * shown;
      if (face < 0.01) continue;
      const theta = (a * Math.PI) / 180;
      // cards break up as they turn away from the front
      const dissolve = Math.min(1, Math.max(0, (0.5 - f) / 0.6)) * 0.95 + (1 - shown) * 0.6;
      const lift = 0.03 + (1 - shown) * -0.25;

      for (const prog of [cardProg, speckProg]) {
        gl.useProgram(prog);
        gl.uniformMatrix4fv(loc(prog, 'uProj'), false, P);
        gl.uniformMatrix3fv(loc(prog, 'uTilt'), false, T);
        gl.uniform1f(loc(prog, 'uR'), R);
        gl.uniform1f(loc(prog, 'uD'), D);
        gl.uniform1f(loc(prog, 'uArc'), arc);
        gl.uniform1f(loc(prog, 'uH'), cardH);
        gl.uniform1f(loc(prog, 'uTheta'), theta);
        gl.uniform1f(loc(prog, 'uLift'), lift);
        gl.uniform1f(loc(prog, 'uFace'), face);
        gl.uniform1f(loc(prog, 'uAspect'), ASPECT);
        gl.uniform1f(loc(prog, 'uDissolve'), dissolve);
        gl.uniform1f(loc(prog, 'uTime'), time);
        gl.uniform3fv(loc(prog, 'uAccent'), accent);
      }

      // card
      gl.useProgram(cardProg);
      gl.uniform1f(loc(cardProg, 'uSeed'), i * 1.37);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.uniform1i(loc(cardProg, 'uTex'), 0);
      const aUv = gl.getAttribLocation(cardProg, 'aUv');
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(aUv);

      // specks drifting off the edges
      gl.useProgram(speckProg);
      gl.uniform1f(loc(speckProg, 'uPx'), dpr);
      const aSeed = gl.getAttribLocation(speckProg, 'aSeed');
      gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
      gl.enableVertexAttribArray(aSeed);
      gl.vertexAttribPointer(aSeed, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.POINTS, 0, SPECKS);
      gl.disableVertexAttribArray(aSeed);
    }
  };

  let raf = 0;
  const loop = () => {
    cancelAnimationFrame(raf);
    const tick = (now: number) => {
      if (!visible) return;
      frame(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  return true;
}
