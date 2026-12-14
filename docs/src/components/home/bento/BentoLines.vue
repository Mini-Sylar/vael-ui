<template>
  <svg
    class="bl"
    aria-hidden="true"
    :viewBox="`${-geo.left} -4 ${geo.w + geo.left + geo.right} ${geo.h + 8}`"
    :width="geo.w + geo.left + geo.right"
    :height="geo.h + 8"
    :style="{ left: `${-geo.left}px`, top: '-4px' }"
  >
    <defs>
      <linearGradient id="bl-tail-x" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="var(--bl-glow)" stop-opacity="0" />
        <stop offset="1" stop-color="var(--bl-glow)" />
      </linearGradient>
      <linearGradient id="bl-tail-y" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="var(--bl-glow)" stop-opacity="0" />
        <stop offset="1" stop-color="var(--bl-glow)" />
      </linearGradient>
      <!-- Ordered-dither dots at three densities. Bayer levels nest, so drawing them sparse to dense
           in shrinking ellipses gives one dot field that thins toward its edge. -->
      <pattern
        v-for="level in DITHER"
        :id="`bl-dither-${level.id}`"
        :key="level.id"
        width="12"
        height="12"
        patternUnits="userSpaceOnUse"
      >
        <rect v-for="(d, i) in level.dots" :key="i" :x="d[0]" :y="d[1]" width="2" height="2" />
      </pattern>
    </defs>

    <!-- Rails: down both sides of the grid as far as the reader has scrolled. -->
    <line class="bl-line" :x1="L" :y1="T" :x2="L" :y2="railEnd" />
    <line class="bl-line" :x1="R" :y1="T" :x2="R" :y2="railEnd" />

    <!-- Each row line runs in from both rails, meets in the middle, and reaches out to the page edges. -->
    <g v-for="row in rows" :key="row.y">
      <line class="bl-line" :x1="L" :y1="row.y" :x2="L + row.q * (cx - L)" :y2="row.y" />
      <line class="bl-line" :x1="R" :y1="row.y" :x2="R - row.q * (R - cx)" :y2="row.y" />
      <line class="bl-line" :x1="L" :y1="row.y" :x2="L - row.q * geo.left" :y2="row.y" />
      <line class="bl-line" :x1="R" :y1="row.y" :x2="R + row.q * geo.right" :y2="row.y" />
    </g>

    <!-- Dividers drop from a row's line once its halves have met. -->
    <line
      v-for="(d, i) in dividers"
      :key="`d${i}`"
      class="bl-line"
      :x1="d.x"
      :y1="d.y1"
      :x2="d.x"
      :y2="d.end"
    />

    <!-- The bright heads, only while something is moving. -->
    <g v-if="armed" class="bl-glow">
      <template v-if="railEnd > T && railEnd < B">
        <rect :x="L - 0.75" :y="railEnd - 56" width="1.5" height="56" fill="url(#bl-tail-y)" />
        <rect :x="R - 0.75" :y="railEnd - 56" width="1.5" height="56" fill="url(#bl-tail-y)" />
        <circle class="bl-head" :cx="L" :cy="railEnd" r="2" />
        <circle class="bl-head" :cx="R" :cy="railEnd" r="2" />
      </template>
      <template v-for="row in rows" :key="`g${row.y}`">
        <template v-if="row.q > 0 && row.q < 1">
          <rect
            :x="L + row.q * (cx - L) - 56"
            :y="row.y - 0.75"
            width="56"
            height="1.5"
            fill="url(#bl-tail-x)"
          />
          <rect
            :x="R - row.q * (R - cx)"
            :y="row.y - 0.75"
            width="56"
            height="1.5"
            fill="url(#bl-tail-x)"
            :transform="`rotate(180 ${R - row.q * (R - cx) + 28} ${row.y})`"
          />
          <circle class="bl-head" :cx="L + row.q * (cx - L)" :cy="row.y" r="2" />
          <circle class="bl-head" :cx="R - row.q * (R - cx)" :cy="row.y" r="2" />
        </template>
        <!-- Where the halves meet: a burst of dither that spreads along the line and thins out. -->
        <g v-if="row.bloom > 0 && row.bloom < 1" class="bl-burst" :opacity="row.bloom">
          <ellipse
            v-for="(level, i) in DITHER"
            :key="level.id"
            :cx="cx"
            :cy="row.y"
            :rx="(10 + (1 - row.bloom) * 110) * level.reach"
            :ry="(4 + (1 - row.bloom) * 14) * level.reach"
            :fill="`url(#bl-dither-${level.id})`"
            :data-level="i"
          />
          <circle class="bl-head" :cx="cx" :cy="row.y" :r="2 * row.bloom" />
        </g>
      </template>
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface LinesGeometry {
  w: number
  h: number
  /** How far the row lines reach past the grid, to the page's edges. */
  left: number
  right: number
  /** Every row line, top and bottom included, in px from the grid's top. */
  ys: number[]
  dividers: { x: number; y1: number; y2: number; row: number }[]
}

const props = defineProps<{ geo: LinesGeometry; tip: number; armed: boolean; merge: number }>()

const L = -0.5
const T = -0.5
const R = computed(() => props.geo.w + 0.5)
const B = computed(() => props.geo.h + 0.5)
const cx = computed(() => props.geo.w / 2)
const clamp = (v: number) => Math.min(1, Math.max(0, v))

// A 4×4 Bayer matrix, in 3px cells; each level keeps the cells under its threshold.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const DITHER = [
  { id: 'sparse', below: 3, reach: 1 },
  { id: 'mid', below: 7, reach: 0.62 },
  { id: 'dense', below: 12, reach: 0.3 },
].map((level) => ({
  ...level,
  dots: BAYER.flatMap((v, i) => (v < level.below ? [[(i % 4) * 3, Math.floor(i / 4) * 3]] : [])),
}))
const railEnd = computed(() => Math.min(B.value, props.tip))

const rows = computed(() =>
  props.geo.ys.map((y) => {
    const past = props.tip - y
    return {
      y,
      q: clamp(past / props.merge),
      bloom: past < props.merge ? 0 : 1 - clamp((past - props.merge) / 160),
    }
  }),
)

const dividers = computed(() =>
  props.geo.dividers.map((d) => {
    const opened = props.tip - props.geo.ys[d.row]! - props.merge
    return { ...d, end: d.y1 + clamp(opened / 90) * (d.y2 - d.y1) }
  }),
)
</script>

<style scoped>
.bl {
  --bl-glow: var(--docs-accent, var(--ui-text));
  position: absolute;
  z-index: 1;
  /* Wider than the grid it sits in: no global max-width cap. */
  max-inline-size: none;
  overflow: visible;
  pointer-events: none;
}

.bl-line {
  stroke: var(--ui-border);
  stroke-width: 1;
  shape-rendering: crispEdges;
}

.bl-head {
  fill: var(--bl-glow);
  filter: drop-shadow(0 0 4px var(--bl-glow)) drop-shadow(0 0 10px var(--bl-glow));
}

.bl pattern rect {
  fill: var(--bl-glow);
}
</style>
