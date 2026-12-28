<template>
  <figure
    ref="root"
    class="sf"
    :data-build="build"
    :aria-label="t('home.bento.stillLabel')"
    @pointerdown="touched = true"
    @keydown="touched = true"
  >
    <div class="sf-bar">
      <span class="sf-fig">Fig. 7</span>
      <SelectButton
        v-model="build"
        size="sm"
        :items="BUILDS"
        :allow-empty="false"
        :aria-label="t('home.bento.anatomyTitle')"
      />
    </div>

    <div ref="stage" class="sf-stage">
      <svg
        class="iso-svg sf-svg"
        :viewBox="`0 0 ${STILL.width} ${STILL.height}`"
        aria-hidden="true"
      >
        <g v-html="STILL.back" />
        <!-- The flame: the one lit part, between the burner and the gauze. -->
        <path ref="flameOuter" class="sf-flame" />
        <path ref="flameInner" class="sf-flame sf-flame--core" />
        <g v-html="STILL.over" />
        <g v-html="STILL.mid" />
        <path ref="liquid" class="sf-liquid" />
        <path ref="liquidTop" class="sf-liquid-top" />
        <g class="sf-bubbles">
          <circle v-for="i in BUBBLES" :key="i" ref="bubbleEl" r="0" />
        </g>
        <path ref="stream" class="sf-stream" />
        <g v-html="STILL.tube" />
        <g v-html="STILL.front" />
        <g v-html="build === 'vapor' ? STILL.cock.shut : STILL.cock.open" />
        <path
          class="iso-line"
          data-tone="lit"
          :d="build === 'vapor' ? STILL.knob.on : STILL.knob.off"
        />
      </svg>
      <canvas ref="canvas" class="sf-canvas" aria-hidden="true" />
    </div>

    <div class="sf-foot">
      <AnimatedText
        class="sf-caption"
        :value="build === 'vapor' ? t('home.bento.stillVapor') : t('home.bento.stillVdom')"
      />
      <span class="sf-readout">
        <code>vnodes</code>
        <AnimatedNumber :value="shown" />
      </span>
    </div>
  </figure>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AnimatedNumber, AnimatedText, SelectButton } from 'vael-ui'
import { useLiveCard } from '../useLiveCard'
import { STILL } from './stillArt'
import './still.css'

// `revealed` is false while the home grid still hides this card, so the fill starts in view.
const props = withDefaults(defineProps<{ revealed?: boolean }>(), { revealed: true })
const { t } = useI18n()
const BUILDS = [
  { label: 'vael-ui', value: 'vdom' },
  { label: 'vael-ui/vapor', value: 'vapor' },
] as const
type Build = (typeof BUILDS)[number]['value']
type Vec = readonly [number, number, number]

const BUBBLES = 14
// Measured on a vael-ui Button counter: 13 vnodes in vael-ui, none in vael-ui/vapor.
const FULL: number = STILL.vnodes

// vael-ui first: the flask fills the moment it comes into view.
const build = shallowRef<Build>('vdom')
const shown = shallowRef(0)
const touched = shallowRef(false)

const root = useTemplateRef<HTMLElement>('root')
const stage = useTemplateRef<HTMLElement>('stage')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const liquid = useTemplateRef<SVGPathElement>('liquid')
const liquidTop = useTemplateRef<SVGPathElement>('liquidTop')
const stream = useTemplateRef<SVGPathElement>('stream')
const flameOuter = useTemplateRef<SVGPathElement>('flameOuter')
const flameInner = useTemplateRef<SVGPathElement>('flameInner')
const bubbleEls = useTemplateRef<SVGCircleElement[]>('bubbleEl')
const live = useLiveCard(root)
const reduced = live.reduced
const active = computed(() => live.active.value && props.revealed)

// On screen it runs itself once: filled, lit, boiled dry, refilled. Then it rests until it is
// switched or comes back into view.
// Each end rests this long before the other build takes over.
const REST = 2.5

// ---- Projection: world units to the SVG's pixels. ----
const [ox, oy] = STILL.origin
const [exx, exy] = STILL.ex
const [eyx, eyy] = STILL.ey
const [ezx, ezy] = STILL.ez
const screen = (x: number, y: number, z: number): [number, number] => [
  ox + exx * x + eyx * y + ezx * z,
  oy + exy * x + eyy * y + ezy * z,
]
const [ax, ay, az] = STILL.axis as Vec
const ellipse = (s: number, r: number, n = 40) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return screen(ax + Math.cos(a) * r, ay + Math.sin(a) * r, az + s)
  })
const hull = (points: [number, number][]) => {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: number[], a: number[], b: number[]) =>
    (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!)
  const lo: [number, number][] = []
  const hi: [number, number][] = []
  for (const q of p) {
    while (lo.length > 1 && cross(lo.at(-2)!, lo.at(-1)!, q) <= 0) lo.pop()
    lo.push(q)
  }
  for (const q of p.reverse()) {
    while (hi.length > 1 && cross(hi.at(-2)!, hi.at(-1)!, q) <= 0) hi.pop()
    hi.push(q)
  }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)]
}
const pathOf = (pts: [number, number][]) =>
  `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`

// The liquid line for a number of vnodes, from the graduations the build measured.
function surfaceAt(vnodes: number): [number, number] {
  const f = (Math.max(0, Math.min(FULL, vnodes)) / FULL) * STILL.steps
  const i = Math.min(STILL.steps - 1, Math.floor(f))
  const [s0, r0] = STILL.surfaces[i]!
  const [s1, r1] = STILL.surfaces[i + 1]!
  const k = f - i
  return [s0 + (s1 - s0) * k, r0 + (r1 - r0) * k]
}

// ---- The state the picture draws. ----
let level = 0
let rested = 0
let played = false
let heat = 0
let time = 0
let wobble = 0

interface Bubble {
  a: number
  r: number
  s: number
  v: number
  size: number
}
const bubbles: (Bubble | null)[] = Array.from({ length: BUBBLES }, () => null)

interface Puff {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  age: number
  seed: number
}
let puffs: Puff[] = []

function drawLiquid() {
  const el = liquid.value
  const top = liquidTop.value
  if (!el || !top) return
  const [s, r] = surfaceAt(level)
  if (s < 0.3) {
    el.setAttribute('d', '')
    top.setAttribute('d', '')
    return
  }
  const sections = STILL.heel.filter(([hs]) => hs <= s)
  // A boil rocks the surface in one slow wave round the rim.
  const n = 40
  const lip = ellipse(s, r, n).map(
    ([x, y], i) => [x, y + Math.sin((i / n) * Math.PI * 4 + time * 9) * wobble] as [number, number],
  )
  el.setAttribute('d', pathOf(hull([...sections.flatMap(([hs, hr]) => ellipse(hs, hr)), ...lip])))
  top.setAttribute('d', pathOf(lip))
}

function drawBubbles() {
  const els = bubbleEls.value ?? []
  const [s] = surfaceAt(level)
  bubbles.forEach((b, i) => {
    const el = els[i]
    if (!el) return
    if (!b || b.s >= s) {
      el.setAttribute('r', '0')
      return
    }
    const [x, y] = screen(ax + Math.cos(b.a) * b.r, ay + Math.sin(b.a) * b.r, az + b.s)
    el.setAttribute('cx', x.toFixed(1))
    el.setAttribute('cy', y.toFixed(1))
    el.setAttribute('r', b.size.toFixed(2))
  })
}

// The refill: a thin stream from the delivery tube's tip to the liquid line.
function drawStream(on: boolean) {
  const el = stream.value
  if (!el) return
  if (!on) {
    el.setAttribute('d', '')
    return
  }
  const [x, y, z] = STILL.world.stem as Vec
  const [s] = surfaceAt(level)
  const [x1, y1] = screen(x, y, z - 1)
  const [x2, y2] = screen(x, y, az + Math.max(s, 0.5))
  el.setAttribute('d', `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`)
}

// The flame: an outer cone up to the gauze and a short inner cone, as a Bunsen burner burns.
const unit = Math.hypot(exx, exy)
function flameShape(height: number, radius: number, sway: number) {
  const [bx, by, bz] = STILL.world.burner as Vec
  const left: [number, number][] = []
  const right: [number, number][] = []
  for (let i = 0; i <= 12; i++) {
    const u = i / 12
    const w = radius * Math.pow(Math.sin(Math.PI * (0.18 + 0.82 * u)), 0.7) * (1 - u * 0.35) * unit
    const [x, y] = screen(bx, by, bz + u * height)
    const dx = sway * u * u
    left.push([x + dx - w, y])
    right.unshift([x + dx + w, y])
  }
  return pathOf([...left, ...right])
}
function drawFlame() {
  const outer = flameOuter.value
  const inner = flameInner.value
  if (!outer || !inner) return
  if (heat < 0.02) {
    outer.setAttribute('d', '')
    inner.setAttribute('d', '')
    return
  }
  const reach = STILL.world.gauze - (STILL.world.burner as Vec)[2]
  const flick = Math.sin(time * 23) * 0.05 + Math.sin(time * 9.7) * 0.06
  outer.setAttribute(
    'd',
    flameShape(reach * heat * (0.95 + flick), 7.5 * heat, Math.sin(time * 5) * 1.2),
  )
  inner.setAttribute('d', flameShape(reach * 0.45 * heat * (1 + flick * 0.5), 4.2 * heat, 0))
}

// ---- The dither canvas: the steam. ----
const CELL = 3
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((row) => row.map((v) => (v + 0.5) / 16))
let ctx: CanvasRenderingContext2D | null = null
let width = 0
let height = 0
let scale = 1
let cols = 0
let rows = 0
let steam = new Float32Array(0)
let colors = { steam: '#888' }

function measure() {
  const box = stage.value
  const cv = canvas.value
  if (!box || !cv) return
  const rect = box.getBoundingClientRect()
  width = rect.width
  height = rect.height
  scale = width / STILL.width
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  cv.width = Math.ceil(width * dpr)
  cv.height = Math.ceil(height * dpr)
  ctx = cv.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  cols = Math.ceil(width / CELL)
  rows = Math.ceil(height / CELL)
  steam = new Float32Array(cols * rows)
  const style = getComputedStyle(box)
  colors = { steam: style.getPropertyValue('--sf-steam').trim() || '#888' }
}

// Adds a soft round blob to a field, in SVG pixels.
function splat(field: Float32Array, sx: number, sy: number, radius: number, amount: number) {
  const px = sx * scale
  const py = sy * scale
  const rr = Math.max(radius * scale, CELL)
  const x0 = Math.max(0, Math.floor((px - rr) / CELL))
  const x1 = Math.min(cols - 1, Math.ceil((px + rr) / CELL))
  const y0 = Math.max(0, Math.floor((py - rr) / CELL))
  const y1 = Math.min(rows - 1, Math.ceil((py + rr) / CELL))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x * CELL + CELL / 2 - px, y * CELL + CELL / 2 - py) / rr
      if (d < 1) field[y * cols + x]! += amount * (1 - d * d)
    }
  }
}

function drawCanvas() {
  if (!ctx) return
  steam.fill(0)
  for (const p of puffs) {
    const [x, y] = screen(p.x, p.y, p.z)
    const k = p.age / p.life
    // Thick at the neck, thinning to nothing as it spreads.
    splat(steam, x, y, 4 + k * 20, Math.sin(Math.PI * Math.min(1, k * 3)) * (1 - k) * 0.5)
  }
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = colors.steam
  for (let y = 0; y < rows; y++) {
    const row = BAYER[y % 4]!
    for (let x = 0; x < cols; x++) {
      const v = steam[y * cols + x]!
      if (v > 0 && v > row[x % 4]!) ctx.fillRect(x * CELL, y * CELL, CELL - 1, CELL - 1)
    }
  }
}

// ---- Time ----
let frame = 0
let last = 0
let emit = 0

function step(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  time += dt
  const lit = build.value === 'vapor'
  heat += ((lit ? 1 : 0) - heat) * (1 - Math.exp(-dt / (lit ? 0.35 : 0.2)))
  const boiling = lit && heat > 0.6 && level > 0
  const filling = !lit && level < FULL
  // Boiled dry in about five seconds; refilled in about three.
  if (boiling) level = Math.max(0, level - 2.6 * dt)
  if (filling && heat < 0.3) level = Math.min(FULL, level + 4.4 * dt)
  wobble += ((boiling ? 0.9 : filling ? 0.5 : 0) - wobble) * (1 - Math.exp(-dt / 0.3))
  const next = Math.max(0, Math.ceil(level - 1e-6))
  if (next !== shown.value) shown.value = next
  const settled = lit ? level <= 0 : level >= FULL
  rested = settled ? rested + dt : 0
  const done = rested >= REST && (touched.value || (played && !lit))
  if (rested >= REST && !done) {
    rested = 0
    played = true
    build.value = lit ? 'vdom' : 'vapor'
  }

  // Bubbles rise from the bottom while it boils.
  const [surface, radius] = surfaceAt(level)
  for (let i = 0; i < BUBBLES; i++) {
    const b = bubbles[i]
    if (b) {
      b.v += 60 * dt
      b.s += b.v * dt
      b.a += Math.sin(time * 6 + i) * dt
      if (b.s >= surface) bubbles[i] = null
    } else if (boiling && Math.random() < dt * 5) {
      bubbles[i] = {
        a: Math.random() * Math.PI * 2,
        r: Math.sqrt(Math.random()) * radius * 0.8,
        s: 1,
        v: 4 + Math.random() * 6,
        size: 0.7 + Math.random() * 0.9,
      }
    }
  }

  // Steam out of the neck: each vnode that boils off leaves as a few puffs.
  const [mx, my] = STILL.axis as Vec
  emit += (boiling ? 22 : 0) * dt
  while (emit >= 1) {
    emit--
    const a = Math.random() * Math.PI * 2
    const r = Math.random() * STILL.world.neck
    puffs.push({
      x: mx + Math.cos(a) * r,
      y: my + Math.sin(a) * r,
      z: STILL.world.mouth,
      vx: (Math.random() - 0.5) * 16,
      vy: (Math.random() - 0.5) * 16,
      vz: 44 + Math.random() * 20,
      life: 2.6 + Math.random() * 1.4,
      age: 0,
      seed: Math.random() * 10,
    })
  }
  for (const p of puffs) {
    p.age += dt
    // Curls sideways as it climbs, and spreads.
    p.vx += Math.sin(p.z * 0.06 + time * 1.3 + p.seed) * 30 * dt
    p.vy += Math.cos(p.z * 0.05 + time * 1.1 + p.seed) * 18 * dt
    p.vz *= 1 - 0.35 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.z += p.vz * dt
  }
  puffs = puffs.filter((p) => p.age < p.life)

  drawLiquid()
  drawBubbles()
  drawStream(filling && heat < 0.3)
  drawFlame()
  drawCanvas()
  frame = done && !puffs.length ? 0 : requestAnimationFrame(step)
}

// Not running (offscreen or reduced motion): show where the build ends up, without motion.
function still() {
  const lit = build.value === 'vapor'
  level = lit ? 0 : FULL
  heat = lit ? 1 : 0
  wobble = 0
  puffs = []
  bubbles.fill(null)
  shown.value = lit ? 0 : FULL
  drawLiquid()
  drawBubbles()
  drawStream(false)
  drawFlame()
  drawCanvas()
}

function start() {
  rested = 0
  last = performance.now()
  if (!frame) frame = requestAnimationFrame(step)
}

watch(build, () => (active.value ? start() : still()))

watch(active, (on) => {
  if (on) {
    played = false
    start()
    return
  }
  cancelAnimationFrame(frame)
  frame = 0
  still()
})

let sizes: ResizeObserver | undefined
let scheme: MutationObserver | undefined
onMounted(() => {
  measure()
  // Empty until it first runs; with reduced motion, straight to where the build ends up.
  if (reduced.value) still()
  else drawLiquid()
  sizes = new ResizeObserver(() => {
    measure()
    if (!frame) drawCanvas()
  })
  sizes.observe(stage.value!)
  // A scheme change recolours the dither.
  scheme = new MutationObserver(() => {
    measure()
    if (!frame) drawCanvas()
  })
  scheme.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'style'],
  })
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  sizes?.disconnect()
  scheme?.disconnect()
})
</script>

<style scoped>
.sf {
  /* The vnodes in the flask and the vapor they boil into are one substance, in the theme colour. */
  --sf-steam: var(--ui-primary);
  display: grid;
  gap: 0.75rem;
  inline-size: 100%;
  margin: 0;
}

.sf-bar,
.sf-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.sf-fig,
.sf-readout {
  font-family: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}

.sf-readout {
  display: inline-flex;
  gap: 0.5rem;
  flex-shrink: 0;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.sf-readout :deep(.ui-animated-number) {
  min-inline-size: 2ch;
  text-align: end;
  color: var(--ui-text);
}

.sf-stage {
  position: relative;
}

.sf-canvas {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
}

.sf-liquid {
  fill: var(--ui-primary);
  opacity: 0.45;
}

.sf-liquid-top {
  fill: var(--ui-primary);
  opacity: 0.75;
}

.sf-bubbles circle {
  fill: none;
  stroke: var(--anatomy-hi);
  stroke-width: 0.5;
}

.sf-flame {
  fill: var(--anatomy-lit);
  fill-opacity: 0.12;
  stroke: var(--anatomy-lit);
  stroke-width: 0.6;
  stroke-linejoin: round;
}

.sf-flame--core {
  fill-opacity: 0.35;
}

.sf-stream {
  fill: none;
  stroke: var(--ui-primary);
  stroke-width: 1.2;
  stroke-linecap: round;
  opacity: 0.6;
}

.sf-caption {
  flex: 1;
  min-inline-size: 0;
  min-block-size: 1.5em;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
</style>
