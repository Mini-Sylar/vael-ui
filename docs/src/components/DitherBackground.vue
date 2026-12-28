<template>
  <canvas ref="canvasEl" class="dither-canvas" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef } from 'vue'

// `still`: drawn once (and on resize), never drifting, for a texture behind every page.
const props = defineProps<{ still?: boolean }>()

// Classic 4x4 ordered (Bayer) dither matrix, normalized to 0..1 — turns a
// smooth noise field into a stable, print-like pattern of on/off pixels
// instead of a muddy gray blend.
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((row) => row.map((v) => (v + 0.5) / 16))

// px per dither cell: coarse enough to read as texture, not noise. The host
// can override it with --dither-cell.
let cell = 8

const canvasEl = useTemplateRef<HTMLCanvasElement>('canvasEl')
let ctx: CanvasRenderingContext2D | null = null
let intervalId: ReturnType<typeof setInterval> | undefined
let cols = 0
let rows = 0
let t = 0
// It drifts for about 20 s each time it comes on screen, slowing over the last few, then rests.
const TICKS = 140
const SLOWING = 30

// Sized to the canvas's own containing block, not the viewport — this fills
// whatever section hosts it (e.g. the 404 page's content column) without
// bleeding under the sidebar, which sits in a sibling flex column.
function resize() {
  const canvas = canvasEl.value
  const parent = canvas?.parentElement
  if (!canvas || !parent) return
  const { width, height } = parent.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.ceil(width * dpr)
  canvas.height = Math.ceil(height * dpr)
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  cell = Number.parseFloat(getComputedStyle(canvas).getPropertyValue('--dither-cell')) || 8
  cols = Math.ceil(width / cell)
  rows = Math.ceil(height / cell)
}

// Two offset sine fields instead of true random noise: cheap, and its slow
// drift reads as a living texture rather than static TV static.
// index.html draws the prerendered canvases' first frame (t = 0) the same way: keep them in step.
function noiseAt(x: number, y: number): number {
  const v = 0.5 + 0.25 * Math.sin(x * 0.09 + t) + 0.25 * Math.sin(y * 0.07 - t * 0.7 + x * 0.02)
  return v
}

function draw() {
  const canvas = canvasEl.value
  if (!canvas || !ctx) return
  // The host can tint it: --dither-color and --dither-alpha, falling back to
  // a faint text-colored texture.
  const style = getComputedStyle(canvas)
  const color =
    style.getPropertyValue('--dither-color').trim() ||
    style.getPropertyValue('--ui-text').trim() ||
    '#000'
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = color
  ctx.globalAlpha = Number.parseFloat(style.getPropertyValue('--dither-alpha')) || 0.05
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const threshold = BAYER_4X4[y % 4]![x % 4]!
      if (noiseAt(x, y) > threshold) {
        ctx.fillRect(x * cell, y * cell, cell - 1, cell - 1)
      }
    }
  }
}

let resizeObserver: ResizeObserver | undefined
// The colour comes from the theme: a scheme or theme change redraws it.
let themeObserver: MutationObserver | undefined
const schemeQuery =
  typeof window === 'undefined' ? null : window.matchMedia('(prefers-color-scheme: dark)')
let visibilityObserver: IntersectionObserver | undefined
let onScreen = false

// Only while it's on screen in a visible tab; the canvas keeps its last frame otherwise.
function syncAnimation() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const run = !props.still && onScreen && document.visibilityState === 'visible' && !reduceMotion
  if (run && !intervalId) {
    let left = TICKS
    intervalId = setInterval(() => {
      t += 0.06 * Math.min(1, left / SLOWING)
      draw()
      if (--left > 0) return
      clearInterval(intervalId)
      intervalId = undefined
    }, 140)
  } else if (!run && intervalId) {
    clearInterval(intervalId)
    intervalId = undefined
  }
}

onMounted(() => {
  const canvas = canvasEl.value
  if (!canvas) return
  ctx = canvas.getContext('2d')
  resize()
  draw()

  visibilityObserver = new IntersectionObserver(([entry]) => {
    onScreen = !!entry?.isIntersecting
    syncAnimation()
  })
  visibilityObserver.observe(canvas)
  themeObserver = new MutationObserver(() => draw())
  themeObserver.observe(document.documentElement, { attributes: true })
  schemeQuery?.addEventListener('change', draw)
  document.addEventListener('visibilitychange', syncAnimation)

  if (canvas.parentElement) {
    resizeObserver = new ResizeObserver(() => {
      resize()
      draw()
    })
    resizeObserver.observe(canvas.parentElement)
  }
})

onUnmounted(() => {
  clearInterval(intervalId)
  resizeObserver?.disconnect()
  visibilityObserver?.disconnect()
  themeObserver?.disconnect()
  schemeQuery?.removeEventListener('change', draw)
  document.removeEventListener('visibilitychange', syncAnimation)
})
</script>

<style scoped>
.dither-canvas {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
  z-index: 0;
}
</style>
