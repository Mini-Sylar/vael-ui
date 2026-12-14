<template>
  <div class="wheel">
    <div
      ref="el"
      class="wheel-track"
      role="spinbutton"
      tabindex="0"
      :aria-label="t('home.bento.wheelLabel')"
      :aria-valuenow="index"
      :aria-valuetext="WORDS[index]"
      @keydown="wheel.onKeydown"
      @pointerdown="touched = true"
      @wheel.passive="touched = true"
    >
      <span
        v-for="(word, i) in WORDS"
        :key="word"
        v-animate="{ animate: LOOK, progress: () => wheel.progressOf(i) }"
        class="wheel-item"
      >
        {{ word }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useWheel } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import { useLiveCard, useTicker } from '../useLiveCard'

const { t } = useI18n()
const WORDS = ['spring', 'tween', 'layout', 'gesture', 'scroll', 'stagger', 'sequence']
// Three items above the middle to three below: they tilt away and fade like a drum.
const LOOK = {
  rotateX: [64, 44, 22, 0, -22, -44, -64],
  opacity: [0, 0.3, 0.6, 1, 0.6, 0.3, 0],
}
const index = shallowRef(0)
const el = useTemplateRef<HTMLElement>('el')
const wheel = useWheel(index, { el, count: WORDS.length, size: 34, loop: true })

// It turns on its own while on screen, until someone takes it.
const touched = shallowRef(false)
const { active } = useLiveCard(el)
useTicker(
  () => active.value && !touched.value,
  1800,
  () => wheel.step(1),
)
</script>

<style scoped>
.wheel {
  display: grid;
  place-items: center;
}

.wheel-track {
  position: relative;
  inline-size: 11rem;
  block-size: 11rem;
  overflow: hidden;
  perspective: 26rem;
  cursor: grab;
  touch-action: none;
  border-radius: var(--ui-radius-surface);
}

/* The band the wheel rests on. */
.wheel-track::before {
  content: '';
  position: absolute;
  inset-inline: 0.5rem;
  inset-block-start: calc(50% - 17px);
  block-size: 34px;
  border-radius: calc(var(--ui-radius) + 2px);
  background: var(--ui-muted);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.wheel-track:focus-visible {
  outline: 2px solid var(--ui-text);
  outline-offset: 2px;
}

.wheel-item {
  position: absolute;
  inset-inline: 0;
  inset-block-start: calc(50% - 17px);
  display: grid;
  place-items: center;
  block-size: 34px;
  translate: 0 var(--ui-wheel-distance, 200vh);
  font-family: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.875rem;
  user-select: none;
}
</style>
