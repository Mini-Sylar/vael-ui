<template>
  <svg class="bench-gauge" :width="size" :height="size" viewBox="0 0 32 32" aria-hidden="true">
    <!-- The dial: halftone dots on an arc, small at the slow end, large at the fast end. -->
    <circle
      v-for="dot in dots"
      :key="dot.key"
      :cx="dot.x"
      :cy="dot.y"
      :r="dot.r"
      :class="{ 'bench-gauge-hot': dot.hot }"
    />
    <g class="bench-gauge-needle">
      <line x1="16" y1="21" x2="16" y2="9.5" />
      <circle cx="16" cy="21" r="1.6" />
    </g>
  </svg>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 132 })

// Dots on three rings of a 240° arc, opening downward; the last stretch toward "fast" is the accent.
const CX = 16
const CY = 21
const START = 150
const SWEEP = 240
const dots = [9, 11.5, 14].flatMap((radius, ring) => {
  const count = Math.round((SWEEP / 360) * 2 * Math.PI * radius * 0.55)
  return Array.from({ length: count }, (_, i) => {
    const k = i / (count - 1)
    const angle = ((START + k * SWEEP) * Math.PI) / 180
    return {
      key: `${ring}-${i}`,
      x: +(CX + radius * Math.cos(angle)).toFixed(2),
      y: +(CY + radius * Math.sin(angle)).toFixed(2),
      r: +(0.25 + k * 0.55 + ring * 0.05).toFixed(2),
      hot: k > 0.78,
    }
  })
})
</script>

<style scoped>
.bench-gauge {
  color: var(--ui-text);
  overflow: visible;
}

.bench-gauge circle {
  fill: currentColor;
  opacity: 0.85;
}

.bench-gauge .bench-gauge-hot {
  fill: var(--docs-accent, var(--ui-primary));
  opacity: 1;
}

.bench-gauge-needle line {
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
}

/* Rests pointing at the fast end; swings there once from the slow end as the page opens. */
.bench-gauge-needle {
  transform-origin: 16px 21px;
  rotate: 95deg;
  transition: rotate 900ms cubic-bezier(0.22, 1, 0.36, 1) 200ms;
}

@starting-style {
  .bench-gauge-needle {
    rotate: -115deg;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bench-gauge-needle {
    transition: none;
  }
}
</style>
