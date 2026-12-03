<template>
  <!-- One panorama: a title drifting slower than the sections that snap under it. -->
  <div
    ref="pano"
    class="pano"
    role="region"
    :aria-label="title"
    tabindex="0"
    @scroll.passive="x = pano?.scrollLeft ?? 0"
    @wheel="onWheel"
  >
    <h2 v-animate="{ animate: { x: () => x * 0.58 } }" class="title" aria-hidden="true">
      {{ title }}
    </h2>
    <div class="track">
      <section
        v-for="s in sections"
        :key="s.name"
        class="panel"
        :style="{ inlineSize: `${s.width ?? WIDTH}px` }"
        :aria-label="s.label ?? s.name"
      >
        <h3 class="pivot">{{ s.label ?? s.name }}</h3>
        <slot :name="s.name" />
      </section>
      <span class="tail" aria-hidden="true" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { vAnimate } from 'vael-ui/motion'

const props = defineProps<{
  title: string
  sections: { name: string; label?: string; width?: number }[]
}>()

const WIDTH = 420
const GAP = 56
const pano = useTemplateRef<HTMLElement>('pano')
const x = shallowRef(0)

// Sections have set widths, so where each starts is the sum of those before it.
function left(name: string) {
  let at = 0
  for (const s of props.sections) {
    if (s.name === name) return at
    at += (s.width ?? WIDTH) + GAP
  }
  return 0
}
function go(name: string) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  pano.value?.scrollTo({ left: left(name), behavior: reduce ? 'auto' : 'smooth' })
}

// A vertical wheel turns the page sideways, one section a turn.
let turned = 0
function onWheel(event: WheelEvent) {
  if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
  event.preventDefault()
  if (performance.now() - turned < 450) return
  turned = performance.now()
  const names = props.sections.map((s) => s.name)
  const here = names.reduce((best, n) =>
    Math.abs(left(n) - x.value) < Math.abs(left(best) - x.value) ? n : best,
  )
  const next = names.indexOf(here) + Math.sign(event.deltaY)
  go(names[Math.max(0, Math.min(names.length - 1, next))]!)
}

defineExpose({ go, focus: () => pano.value?.focus({ preventScroll: true }) })
</script>

<style scoped>
.pano {
  position: relative;
  block-size: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  outline: none;
}
.pano:focus-visible {
  box-shadow: inset 0 0 0 2px var(--ui-text);
}
.title {
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 24px;
  margin: 0;
  font-size: 116px;
  font-weight: 200;
  line-height: 1;
  letter-spacing: -0.045em;
  white-space: nowrap;
  pointer-events: none;
}
.track {
  display: flex;
  gap: 56px;
  box-sizing: border-box;
  block-size: 100%;
  inline-size: max-content;
  padding: 128px 32px 0;
}
.panel {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 14px;
  min-block-size: 0;
  padding-block-end: 20px;
  scroll-margin-inline-start: 32px;
  scroll-snap-align: start;
}
.pivot {
  margin: 0;
  font-size: 38px;
  font-weight: 300;
  line-height: 1.1;
  letter-spacing: -0.02em;
}
.tail {
  flex: none;
  inline-size: 140px;
}
</style>
