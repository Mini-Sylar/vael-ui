// The energy field, drawn by one WebGL shader in the way Google's AI-era identity draws it: a
// horizon of light rising from the bottom, three translucent layers whose overlaps make a third
// hue, a lit edge that ripples with a voice, and the light round the prompt bar.

export type Energy = {
  /** Seconds, for the waves. */
  time: number
  /** How high the horizon stands, as a share of the frame's height. */
  level: number
  /** How much the edge undulates at rest. */
  wave: number
  /** The voice's level, 0 to 1: the edge ripples and rises with it. */
  voice: number
  /** 1 sends a highlight gliding along the edge. */
  think: number
  /** How much the edge takes the four brand colours instead of blue. */
  flow: number
  alpha: number
  /** Where the horizon's crown sits, 0 to 1 across. */
  peak: number
  /** The prompt bar, in CSS px from the frame's top left, and how lit its edge is. */
  bar: [number, number, number, number]
  rim: number
  /** 1 for Deep: farther horizons rise behind the near ones. */
  deep: number
  dark: boolean
  /** The page colour under the field, 0 to 1 per channel. */
  bg: [number, number, number]
  /** CSS px per canvas px. */
  scale: number
}

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uTime, uLevel, uWave, uVoice, uThink, uFlow, uAlpha, uDark, uPeak, uRim, uScale, uDeep;
uniform vec4 uBar;
uniform vec3 uBg;
uniform vec3 uBlue, uPeri, uPink, uLight, uRed, uYellow, uGreen, uCyan, uViolet, uIndigo;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// The brand's four colours as one loop, for the edge while it listens or thinks.
vec3 brand(float k) {
  k = fract(k) * 4.0;
  if (k < 1.0) return mix(uBlue, uGreen, k);
  if (k < 2.0) return mix(uGreen, uYellow, k - 1.0);
  if (k < 3.0) return mix(uYellow, uRed, k - 2.0);
  return mix(uRed, uBlue, k - 3.0);
}
// Height of one layer's edge at x, from the bottom; near = 1 leans fully toward the pointer.
float edgeAt(float x, float lift, float ph, float t, float near) {
  float crown = -0.22 * pow(x - (0.5 + (uPeak - 0.5) * near), 2.0);
  float calm = uWave * (0.6 * sin(x * 3.1 + t * 0.35 + ph) + 0.4 * sin(x * 5.3 - t * 0.27 + ph * 2.0));
  float speak = uVoice * 0.07 * (0.55 * sin(x * 11.0 - t * 6.0 + ph) + 0.45 * sin(x * 17.0 + t * 4.3));
  float breath = 0.012 * sin(t * 0.9) * (1.0 - uThink);
  return uLevel + lift + crown + calm + speak + breath;
}
float edge(float x, float lift, float ph, float t) {
  return edgeAt(x, lift, ph, t, 1.0);
}
float sdPill(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  float x = uv.x;
  float up = uv.y;
  float t = uTime;
  bool dark = uDark > 0.5;

  vec3 col = uBg;
  // Deep: farther horizons rise behind, violet and hazy, leaning less toward the pointer.
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    float far = 1.0 - fj * 0.5;
    float e = edgeAt(x, (0.2 - fj * 0.08) * uDeep, 5.1 + fj * 2.3, t * 0.7, 0.25 + fj * 0.25);
    float d = up - e;
    vec3 tint = mix(uViolet, uIndigo, fj);
    float k = uDeep * uAlpha * (dark ? 0.32 + fj * 0.12 : 0.22 + fj * 0.1);
    col = mix(col, mix(tint, uBg, 0.35 * far), smoothstep(0.06, -0.06, d) * k);
    float rim = exp(-pow(d / 0.012, 2.0)) * uDeep * uAlpha * (dark ? 0.3 : 0.18);
    col = dark ? col + tint * rim : mix(col, tint, rim);
  }
  // Back to front: periwinkle, pink, blue. Each is translucent, so where two overlap a third hue shows.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float e = edge(x, -fi * 0.045, fi * 1.9, t);
    float d = up - e;
    vec3 top = i == 0 ? uPeri : (i == 1 ? uPink : uBlue);
    vec3 deep = i == 0 ? uBlue : (i == 1 ? uLight : uCyan);
    // While it listens or thinks, the edge carries the brand's four colours, flowing along it.
    top = mix(top, brand(x * 0.8 - t * 0.12 + fi * 0.3), uFlow * (i == 2 ? 0.9 : 0.5));
    float below = clamp(-d / max(e, 0.05), 0.0, 1.0);
    vec3 fill = mix(top, deep, smoothstep(0.0, 1.0, below));
    // Only the front layer keeps a crisp lit edge; the ones behind stay soft, like haze.
    float front = i == 2 ? 1.0 : 0.0;
    float soft = dark ? mix(0.035, 0.01, front) : mix(0.07, 0.035, front);
    float body = smoothstep(soft, -soft, d) * (dark ? 0.62 - fi * 0.04 : 0.5 - fi * 0.06);
    // A highlight glides along the edge while it thinks.
    float sweep = exp(-pow((x - fract(t * 0.32 + fi * 0.33) * 1.4 + 0.2) / 0.14, 2.0)) * uThink;
    float rimW = dark ? mix(0.02, 0.005, front) : 0.03;
    float rimK = dark ? mix(0.12, 0.6, front) : mix(0.0, 0.12, front);
    float rim = exp(-pow(d / rimW, 2.0)) * rimK * (1.0 + sweep * 2.0 + uVoice * 0.8);
    float halo = exp(-max(d, 0.0) / 0.08) * smoothstep(-0.02, 0.0, d) * (dark ? 0.18 : 0.22) * (1.0 + sweep);
    vec3 rimCol = dark ? mix(top, vec3(1.0), 0.35) : mix(top, vec3(1.0), 0.3);
    col = mix(col, fill, body * uAlpha);
    col = mix(col, top, halo * uAlpha);
    col = dark ? col + rimCol * rim * uAlpha : mix(col, rimCol, clamp(rim * uAlpha, 0.0, 1.0));
  }

  float aspect = uRes.x / uRes.y;

  // Rays of light rising off the front edge, shimmering like an aurora; taller while it speaks.
  float e2 = edge(x, -0.09, 3.8, t);
  float dd = up - e2;
  float rays = 0.6 * noise(vec2(x * 26.0 + sin(t * 0.21) * 2.0, t * 0.3)) + 0.4 * noise(vec2(x * 63.0 - t * 0.5, t * 0.6));
  rays = rays * rays;
  float reach = 0.1 + 0.12 * uVoice + 0.05 * uThink + 0.1 * uDeep;
  float curtain = exp(-max(dd, 0.0) / reach) * smoothstep(-0.004, 0.012, dd) * rays;
  vec3 rayCol = mix(uPeri, brand(x * 0.7 - t * 0.06), 0.3 + 0.5 * uFlow);
  col = dark
    ? col + rayCol * curtain * 0.55 * uAlpha * (1.0 + uVoice)
    : mix(col, rayCol, clamp(curtain * 0.4 * uAlpha, 0.0, 1.0));

  // The prompt bar's light: a glow hugging its edge, its colours turning round it.
  vec2 css = vec2(px.x, uRes.y - px.y) * uScale;
  vec2 c = uBar.xy + uBar.zw * 0.5;
  float sd = sdPill(css - c, uBar.zw * 0.5, uBar.w * 0.5);
  float ang = atan((css.y - c.y) * 4.0, css.x - c.x) / 6.2831;
  float lumps = 0.65 + 0.35 * sin(ang * 6.2831 * 3.0 - t * 1.3) * sin(ang * 6.2831 * 2.0 + t * 0.7);
  float glow = exp(-max(sd, 0.0) / 14.0) * smoothstep(-2.0, 1.0, sd) * uRim * lumps;
  vec3 gcol = brand(ang + t * 0.15);
  col = dark ? col + gcol * glow * 0.75 : mix(col, gcol, clamp(glow * 0.55, 0.0, 1.0));

  // Dither half a step, so long soft gradients never band.
  col += (hash(px + fract(t) * 91.0) - 0.5) / 255.0 * 1.5;
  gl_FragColor = vec4(col, 1.0);
}
`

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const
}

/** The colours, sampled from design.google's own images; cyan is the one estimate. */
export const ENERGY_COLORS = {
  blue: '#3a90fd',
  peri: '#85b0fd',
  pink: '#ff639f',
  light: '#ffb5e8',
  red: '#fc413f',
  yellow: '#fec701',
  green: '#0cbb5e',
  cyan: '#3fd0e5',
  // Deep's far horizons, estimates toward Gemini's violet.
  violet: '#8f6bff',
  indigo: '#4f5bd5',
}

export function createEnergy(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false })
  if (!gl) return null
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const program = gl.createProgram()!
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)

  const u = (name: string) => gl.getUniformLocation(program, name)
  for (const [key, hex] of Object.entries(ENERGY_COLORS)) {
    gl.uniform3f(u(`u${key[0]!.toUpperCase()}${key.slice(1)}`), ...rgb(hex))
  }
  const loc = (n: string) => u(`u${n}`)
  const at = {
    res: loc('Res'),
    time: loc('Time'),
    level: loc('Level'),
    wave: loc('Wave'),
    voice: loc('Voice'),
    think: loc('Think'),
    flow: loc('Flow'),
    alpha: loc('Alpha'),
    dark: loc('Dark'),
    peak: loc('Peak'),
    rim: loc('Rim'),
    deep: loc('Deep'),
    scale: loc('Scale'),
    bar: loc('Bar'),
    bg: loc('Bg'),
  }

  return {
    draw(e: Energy) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(at.res, canvas.width, canvas.height)
      gl.uniform1f(at.time, e.time)
      gl.uniform1f(at.level, e.level)
      gl.uniform1f(at.wave, e.wave)
      gl.uniform1f(at.voice, e.voice)
      gl.uniform1f(at.think, e.think)
      gl.uniform1f(at.flow, e.flow)
      gl.uniform1f(at.alpha, e.alpha)
      gl.uniform1f(at.dark, e.dark ? 1 : 0)
      gl.uniform1f(at.peak, e.peak)
      gl.uniform1f(at.rim, e.rim)
      gl.uniform1f(at.deep, e.deep)
      gl.uniform1f(at.scale, e.scale)
      gl.uniform4f(at.bar, ...e.bar)
      gl.uniform3f(at.bg, ...e.bg)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
