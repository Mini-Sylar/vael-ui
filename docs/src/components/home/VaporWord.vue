<template>
  <!-- Real text, so search and selection still read it. It burns when it comes on screen: a flame in the theme
       colour rises through the letters, a heat haze bends them, and a canvas throws pixel vapor. -->
  <span ref="root" class="vapor-word" @pointerenter="light(POKE)" @click="light(POKE)">
    <span
      ref="word"
      class="vapor-word-text"
      :style="{ filter: `url(#${filterId}) var(--vapor-glow)` }"
      >{{ text }}</span
    >
    <canvas ref="canvas" class="vapor-word-canvas" aria-hidden="true" />
    <svg class="vapor-word-defs" aria-hidden="true" focusable="false">
      <filter :id="filterId" x="-10%" y="-40%" width="120%" height="180%">
        <!-- Noise stretched tall, like rising heat, bends the letters a little. -->
        <feTurbulence
          ref="noise"
          type="fractalNoise"
          baseFrequency="0.01 0.06"
          numOctaves="2"
          seed="3"
        />
        <feDisplacementMap
          ref="haze"
          in="SourceGraphic"
          scale="0"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  </span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import { primaryColor } from '../../preferences'

const props = defineProps<{ text: string }>()

const filterId = `vapor-${useId()}`
const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const word = useTemplateRef<HTMLElement>('word')
const noise = useTemplateRef<SVGFETurbulenceElement>('noise')
const haze = useTemplateRef<SVGFEDisplacementMapElement>('haze')

// A 4×4 Bayer matrix: a puff shows fewer of its cells as it thins out.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

let cell = 3
let cols = 0
let rows = 0
let ctx: CanvasRenderingContext2D | null = null
// The top edge of the letters in each column, in cells: where vapor leaves from.
let tops: number[] = []
let colors = ['#ffd2a8', '#ff9a52']

function measure() {
  const el = word.value
  const cv = canvas.value
  if (!el || !cv) return
  const style = getComputedStyle(el)
  const size = parseFloat(style.fontSize)
  cell = size >= 56 ? 3 : 2
  const box = el.getBoundingClientRect()
  // The baseline: a zero-size inline box sits on it.
  const probe = document.createElement('span')
  probe.style.cssText = 'display:inline-block;inline-size:0;block-size:0'
  el.append(probe)
  const baseline = probe.getBoundingClientRect().bottom - box.top
  probe.remove()

  // The canvas reaches above the word for the vapor.
  const rise = Math.round(size * 1.1)
  const w = Math.ceil(box.width)
  const h = Math.ceil(box.height) + rise
  cv.style.top = `${-rise}px`
  cv.style.width = `${w}px`
  cv.style.height = `${h}px`
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  cv.width = Math.round(w * dpr)
  cv.height = Math.round(h * dpr)
  ctx = cv.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  cols = Math.ceil(w / cell)
  rows = Math.ceil(h / cell)

  // The letters' tops, from the word drawn offscreen in the same font.
  const off = document.createElement('canvas')
  off.width = w
  off.height = h
  const o = off.getContext('2d', { willReadFrequently: true })
  if (!o) return
  o.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  if ('letterSpacing' in o) (o as { letterSpacing: string }).letterSpacing = style.letterSpacing
  o.fillText(props.text, 0, rise + baseline)
  const pixels = o.getImageData(0, 0, w, h).data
  tops = Array.from({ length: cols }, (_, cx) => {
    const x = Math.min(w - 1, Math.round((cx + 0.5) * cell))
    for (let y = 0; y < h; y++) if (pixels[(y * w + x) * 4 + 3]! > 120) return y / cell
    return -1
  })
  recolor()
}

// The vapor's two shades, resolved through a probe so color-mix() arrives as a plain colour.
function recolor() {
  const host = root.value
  if (!host) return
  const probe = document.createElement('span')
  host.append(probe)
  colors = ['--flame-3', '--flame-2'].map((name) => {
    probe.style.color = `var(${name})`
    return getComputedStyle(probe).color
  })
  probe.remove()
}

// ---- The vapor: pixel puffs off the letters' tops, rising, curling and thinning out ----
interface Puff {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  age: number
  seed: number
  size: number
}
let puffs: Puff[] = []
let emit = 0

function draw(time: number, dt: number) {
  if (!ctx) return
  ctx.clearRect(0, 0, cols * cell, rows * cell)
  const t = time / 1000
  // Bursts: the rate swells and falls, so it shoots rather than drizzles.
  emit += dt * heat * cols * (0.8 + 1.4 * Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 0.9 + 1)))
  while (emit >= 1) {
    emit--
    const cx = Math.floor(Math.random() * cols)
    const top = tops[cx]
    if (top === undefined || top < 0) continue
    puffs.push({
      x: cx,
      y: top - 0.5,
      vx: (Math.random() - 0.5) * 3,
      vy: -(9 + Math.random() * 12),
      life: 0.6 + Math.random() * 0.9,
      age: 0,
      seed: Math.random() * 10,
      size: Math.random() < 0.25 ? 2 : 1,
    })
  }
  for (const p of puffs) {
    p.age += dt
    p.vx += Math.sin(p.y * 0.35 + t * 3 + p.seed) * 12 * dt
    p.vy *= 1 - 0.6 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    const k = p.age / p.life
    const cx = Math.round(p.x)
    const cy = Math.round(p.y)
    if ((1 - k) * 0.95 <= BAYER[(((cy % 4) + 4) % 4) * 4 + (((cx % 4) + 4) % 4)]!) continue
    // Young puffs are hot and pale, older ones take the flame's colour.
    ctx.fillStyle = colors[k < 0.35 ? 0 : 1]!
    ctx.fillRect(cx * cell, cy * cell, cell * p.size, cell * p.size)
  }
  puffs = puffs.filter((p) => p.age < p.life && p.y > 0)
}

// ---- Time: it catches when it comes on screen, burns for a while and dies down, so an open page
// rests. A pointer or a tap lights it again; reduced motion keeps the look, still. ----
const BURN = 10_000
const POKE = 4000
// 30 frames a second: pixels this size look the same, for half the work.
const STEP = 1000 / 30
let frame = 0
let last = 0
let until = 0
// 0 out, 1 burning: every part of the fire scales with it, so it catches rather than starts.
let heat = 0
let rise = 0

function loop(now: number) {
  frame = requestAnimationFrame(loop)
  // A little early counts, or a 60 Hz screen would skip two frames in three.
  if (now - last < STEP - 4) return
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  const lit = now < until
  heat += ((lit ? 1 : 0) - heat) * (1 - Math.exp(-dt / (lit ? 0.2 : 0.5)))
  // The fill repeats every two heights of the word, so the bands rise without a seam.
  rise = (rise + (dt * heat * 100) / 2.4) % 200
  if (word.value) word.value.style.backgroundPositionY = `${rise}%`
  const t = now / 1000
  const swell = Math.sin(t * 1.3) * heat
  noise.value?.setAttribute('baseFrequency', `${0.012 + swell * 0.002} ${0.075 + swell * 0.015}`)
  haze.value?.setAttribute('scale', `${heat * (4.5 + 1.5 * Math.sin(t * 2.1))}`)
  draw(now, dt)
  if (!lit && heat < 0.01 && !puffs.length) out()
}
function light(ms: number) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  until = Math.max(until, performance.now() + ms)
  if (frame) return
  last = performance.now()
  frame = requestAnimationFrame(loop)
}
function out() {
  cancelAnimationFrame(frame)
  frame = 0
  until = 0
  heat = 0
  puffs = []
  haze.value?.setAttribute('scale', '0')
  ctx?.clearRect(0, 0, cols * cell, rows * cell)
}

// The theme menu's colour is set on the app shell, not <html>: follow the preference itself.
watch(primaryColor, () => requestAnimationFrame(recolor), { flush: 'post' })
watch(
  () => props.text,
  () => measure(),
  { flush: 'post' },
)

let observer: IntersectionObserver | undefined
let sizes: ResizeObserver | undefined
let scheme: MutationObserver | undefined
onMounted(async () => {
  // Measured once the web font is in, or the letters' tops are wrong.
  await document.fonts?.ready
  measure()
  observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) light(BURN)
    else out()
  })
  observer.observe(root.value!)
  sizes = new ResizeObserver(() => measure())
  sizes.observe(root.value!)
  scheme = new MutationObserver(() => requestAnimationFrame(recolor))
  scheme.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
  sizes?.disconnect()
  scheme?.disconnect()
})
</script>

<style scoped>
.vapor-word {
  /* The flame takes the colour picked in the theme menu; orange, like a fire, until one is. */
  --flame: var(--docs-accent, #ff6a1f);
  --flame-1: color-mix(in oklch, var(--flame) 70%, black);
  --flame-2: var(--flame);
  /* The hottest part leans to the text colour: near white in dark, near black in light. */
  --flame-3: color-mix(in oklch, var(--flame) 40%, var(--ui-text));
  --vapor-glow: drop-shadow(0 0 0.18em color-mix(in oklch, var(--flame) 55%, transparent));
  position: relative;
  display: inline-block;
  /* Condenses out of vapor once, on load. */
  animation: vapor-condense 900ms var(--ui-ease-out) 150ms both;
}

@keyframes vapor-condense {
  from {
    opacity: 0;
    filter: blur(8px);
    translate: 0 0.12em;
  }
}

/* Hot and pale at the base, the flame's colour through the middle, darker at the tips. The bands
   rise through the letters while it burns; both ends match, so they repeat without a seam. */
.vapor-word-text {
  display: inline-block;
  color: transparent;
  background-image: linear-gradient(
    to top,
    var(--flame-1) 0%,
    var(--flame-2) 16%,
    var(--flame-3) 34%,
    var(--flame-2) 50%,
    var(--flame-3) 66%,
    var(--flame-2) 84%,
    var(--flame-1) 100%
  );
  background-size: 100% 200%;
  background-clip: text;
  -webkit-background-clip: text;
}

.vapor-word-canvas {
  position: absolute;
  left: 0;
  pointer-events: none;
  image-rendering: pixelated;
}

.vapor-word-defs {
  position: absolute;
  inline-size: 0;
  block-size: 0;
  overflow: hidden;
}

@media (prefers-reduced-motion: reduce) {
  .vapor-word {
    animation: none;
  }
}
</style>
