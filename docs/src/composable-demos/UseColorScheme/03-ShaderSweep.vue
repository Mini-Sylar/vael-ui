<template>
  <section class="demo">
    <h3>Your own code: a lens and a dither ring</h3>
    <p class="note">
      The page sinks in under the button, then springs back as the new scheme spreads from it
      through a dithered ring of light. <code>motion.enter</code> bends the page with an SVG filter,
      grows a round mask on the new page from the click, and draws the ring in WebGL into
      <code>layer</code>, which shows above both.
    </p>
    <div class="row">
      <Button
        v-for="option in options"
        :key="option"
        size="sm"
        :variant="mode === option ? 'primary' : 'secondary'"
        :aria-pressed="mode === option"
        @click="(event: MouseEvent) => switchTo(option, event)"
      >
        {{ option[0]!.toUpperCase() + option.slice(1) }}
      </Button>
    </div>
    <p class="demo-status">Showing {{ resolvedMode }}.</p>
  </section>
</template>

<script setup lang="ts">
import { Button, useColorScheme } from 'vael-ui'
import type { ColorSchemeMode, ColorSchemeMotion } from 'vael-ui'

const options: ColorSchemeMode[] = ['light', 'dark', 'system']
const { mode, resolvedMode, setMode } = useColorScheme()

// How long the page sinks in, is struck deeper, and how long the ring takes to cross, in ms.
const LEAN = 240
const STRIKE = 110
const RING = 1100
// The lens's radius, the dithered edge's width and one dither cell, in CSS px.
const LENS = 360
const BAND = 140
const CELL = 2

// Safari stalls on the filter and bakes it into the switch's pictures in the wrong place when
// the page is scrolled, so it gets the ring alone.
const bends = !(
  /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent)
)

// A round dimple as a displacement map: red and green say how far each pixel looks outward.
let dimple: string | undefined
function dimpleMap() {
  if (dimple) return dimple
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const image = context.createImageData(size, size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = ((x + 0.5) / size) * 2 - 1
      const dy = ((y + 0.5) / size) * 2 - 1
      const r = Math.hypot(dx, dy)
      // Nothing at the centre or the rim, the most a third of the way out.
      const pull = r > 0 && r < 1 ? (Math.sin(Math.PI * r) * (1 - r) * 1.7) / r : 0
      const i = (y * size + x) * 4
      image.data[i] = 127.5 + 127.5 * dx * pull
      image.data[i + 1] = 127.5 + 127.5 * dy * pull
      image.data[i + 3] = 255
    }
  context.putImageData(image, 0, 0)
  return (dimple = canvas.toDataURL())
}

// The lens: a filter on the page that bends what's under it, the switch's snapshots included.
// Only its own box is bent and laid back over the rest, which keeps it cheap on a big screen.
function lens(from: { x: number; y: number }) {
  if (!bends) return { set: (_depth: number) => {}, remove: () => {} }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.style.cssText = 'position: fixed; inline-size: 0; block-size: 0'
  const box = `x="${from.x - LENS}" width="${LENS * 2}" height="${LENS * 2}"`
  svg.innerHTML = `<filter id="demo-lens" x="0" width="${innerWidth}" height="${innerHeight}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${dimpleMap()}" ${box} preserveAspectRatio="none" result="dimple"/><feDisplacementMap in="SourceGraphic" in2="dimple" ${box} scale="0" xChannelSelector="R" yChannelSelector="G" result="bent"/><feFlood ${box} result="hole"/><feComposite in="SourceGraphic" in2="hole" operator="out" result="rest"/><feMerge><feMergeNode in="rest"/><feMergeNode in="bent"/></feMerge></filter>`
  const filter = svg.firstElementChild!
  const bend = svg.querySelector('feDisplacementMap')!
  // The filter is placed on the document, so it follows the scroll.
  const place = () => {
    filter.setAttribute('y', String(scrollY))
    for (const part of filter.querySelectorAll('feImage, feDisplacementMap, feFlood'))
      part.setAttribute('y', String(scrollY + from.y - LENS))
  }
  place()
  addEventListener('scroll', place)
  document.body.append(svg)
  const html = document.documentElement
  html.style.filter = 'url(#demo-lens)'
  return {
    set: (depth: number) => bend.setAttribute('scale', depth.toFixed(2)),
    remove() {
      removeEventListener('scroll', place)
      html.style.filter = ''
      svg.remove()
    },
  }
}

// How deep the lens is as it sinks, then is struck deeper, `elapsed` ms after the press.
function sink(elapsed: number) {
  if (elapsed < LEAN) return 45 * (1 - (1 - elapsed / LEAN) ** 3)
  const struck = Math.min(1, (elapsed - LEAN) / STRIKE)
  return 45 + 35 * struck * struck
}

// And as it springs back out past flat and settles, `elapsed` ms after it's let go.
function spring(elapsed: number) {
  return 80 * Math.exp(-elapsed / 220) * Math.cos(elapsed / 95) * (1 - (elapsed / RING) ** 3)
}

// The new page's mask: a circle growing from the click until it covers the furthest corner.
function ringMask(from: { x: number; y: number }, reach: number) {
  const held = (value: string) => [value, value]
  return document.documentElement.animate(
    {
      maskImage: held('radial-gradient(circle closest-side, #000 99.5%, transparent)'),
      maskRepeat: held('no-repeat'),
      maskSize: ['0px 0px', `${reach * 2}px ${reach * 2}px`],
      maskPosition: [`${from.x}px ${from.y}px`, `${from.x - reach}px ${from.y - reach}px`],
    },
    {
      duration: RING,
      easing: 'cubic-bezier(0.33, 0.4, 0.3, 1)',
      fill: 'both',
      pseudoElement: '::view-transition-new(root)',
    },
  )
}

// The ring: just inside its edge the old colour dithers away, under a thin line of drifting light.
const SHADER = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 origin;
uniform vec3 old;
uniform float radius;
uniform float band;
uniform float cell;
uniform float fade;
uniform float time;
out vec4 color;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
vec3 hue(float x) {
  x = fract(x);
  vec3 blue = vec3(0.36, 0.56, 1.0), violet = vec3(0.64, 0.44, 1.0), pink = vec3(1.0, 0.5, 0.76);
  return x < 0.33 ? mix(blue, violet, x * 3.0) : x < 0.66 ? mix(violet, pink, x * 3.0 - 1.0) : mix(pink, blue, x * 3.0 - 2.0);
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 away = px - origin;
  // How far inside the ring's edge, in bands: 0 at the edge, 1 where the new page is clear.
  float inside = (radius - length(away)) / band;
  float left = 1.0 - clamp(inside, 0.0, 1.0);
  left = left * left * (3.0 - 2.0 * left);
  float cover = inside > 0.0 && left > bayer8(px / cell) + 0.008 ? 1.0 : 0.0;
  float line = exp(-inside * inside * 700.0) * 0.6;
  float bloom = exp(-inside * inside * 9.0) * 0.32;
  float glow = (line + bloom) * fade;
  vec3 tint = mix(hue(atan(away.y, away.x) / 6.2832 + time * 0.08), vec3(1.0), line * 0.7);
  color = vec4(tint * glow + old * cover * (1.0 - glow), glow + cover * (1.0 - glow));
}`

function ring(layer: HTMLElement, from: { x: number; y: number }, old: number[]) {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'inline-size: 100%; block-size: 100%'
  const scale = Math.min(devicePixelRatio, 2)
  canvas.width = innerWidth * scale
  canvas.height = innerHeight * scale
  layer.append(canvas)
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true })
  if (!gl) return () => {}
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;\nvoid main() { gl_Position = vec4(p, 0, 1); }'],
    [gl.FRAGMENT_SHADER, SHADER],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.viewport(0, 0, canvas.width, canvas.height)
  const at = (name: string) => gl.getUniformLocation(program, name)
  gl.uniform2f(at('size'), canvas.width, canvas.height)
  gl.uniform2f(at('origin'), from.x * scale, from.y * scale)
  gl.uniform3f(at('old'), old[0]! / 255, old[1]! / 255, old[2]! / 255)
  gl.uniform1f(at('band'), BAND * scale)
  gl.uniform1f(at('cell'), CELL * scale)
  const radius = at('radius')
  const fade = at('fade')
  const time = at('time')
  return (reach: number, progress: number) => {
    gl.uniform1f(radius, reach * progress * scale)
    // In over the first twentieth, out over the last fifth.
    gl.uniform1f(fade, Math.min(1, progress * 20, (1 - progress) * 5))
    gl.uniform1f(time, performance.now() / 1000)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

// The old page's colour as red, green and blue, whatever notation the page wrote it in.
function rgb(colour: string) {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  context.fillStyle = colour
  context.fillRect(0, 0, 1, 1)
  return [...context.getImageData(0, 0, 1, 1).data]
}

// The press in flight: its lens and where it is.
let press: { glass: ReturnType<typeof lens>; at: { x: number; y: number } } | undefined
let old = [0, 0, 0]

function switchTo(option: ColorSchemeMode, event: MouseEvent) {
  if (press) return
  const dark = matchMedia('(prefers-color-scheme: dark)').matches
  const next = option === 'system' ? (dark ? 'dark' : 'light') : option
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (next === resolvedMode.value || still || !document.startViewTransition) return setMode(option)
  // A keyboard press has no point, so it uses the button's centre.
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const at = event.detail
    ? { x: event.clientX, y: event.clientY }
    : { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  old = rgb(getComputedStyle(document.body).backgroundColor)
  const glass = lens(at)
  let began = 0
  press = { glass, at }
  // The live page sinks in first: each snapshot keeps the bend the page had when it was taken.
  const frame = () => {
    const elapsed = performance.now() - began
    glass.set(sink(elapsed))
    if (elapsed < (bends ? LEAN + STRIKE : 0)) requestAnimationFrame(frame)
    else
      setMode(option, { from: at, motion: sweep }).finished.then(() => {
        glass.remove()
        press = undefined
      })
  }
  // The clock starts once the filter is up, so a slow first frame doesn't eat the sinking.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      began = performance.now()
      frame()
    }),
  )
}

const sweep: ColorSchemeMotion = {
  duration: RING,
  async enter({ layer, signal }) {
    const { glass, at } = press!
    const reach =
      Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y)) + BAND
    const mask = ringMask(at, reach)
    const draw = ring(layer, at, old)
    const began = performance.now()
    let frame = 0
    // The new page is live, so it springs back inside the ring while the old one holds its dent.
    const tick = () => {
      glass.set(spring(performance.now() - began))
      draw(reach, Number(mask.effect!.getComputedTiming().progress ?? 1))
      frame = requestAnimationFrame(tick)
    }
    tick()
    signal.addEventListener('abort', () => mask.cancel())
    await mask.finished.catch(() => {})
    cancelAnimationFrame(frame)
  },
}
</script>

<style scoped>
.row {
  display: flex;
  gap: 0.5rem;
}
</style>
