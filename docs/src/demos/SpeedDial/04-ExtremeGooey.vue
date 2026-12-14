<template>
  <section class="demo">
    <h3>Extreme: a liquid dial you can throw</h3>
    <p class="note">
      The actions bud off the trigger under a <code>crisp</code> goo filter from
      <code>ConfigProvider</code>, and its <code>states</code> squash the trigger and turn the icon.
      <code>useDrag</code> throws the dial anywhere, and the arc turns by itself toward the side
      with room. Two drops follow on springs as live values in <code>v-animate</code>.
    </p>
    <ConfigProvider :motion="goo">
      <div ref="stage" class="goo-stage">
        <div class="goo-layer">
          <span
            v-for="drop in DROPS"
            :key="drop.size"
            v-animate="{ animate: drop.follow }"
            class="goo-drop"
            :style="{ '--size': drop.size }"
            aria-hidden="true"
          />
          <div ref="box" class="goo-box">
            <SpeedDial
              v-model:open="open"
              aria-label="Quick actions"
              direction="up-left"
              :radius="RADIUS"
              :items="items"
              :motion="actions"
              :ui="{ trigger: 'goo-trigger', action: 'goo-action' }"
            />
          </div>
        </div>
      </div>
    </ConfigProvider>
  </section>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { ConfigProvider, SpeedDial, useDrag } from 'vael-ui'
import type { SpeedDialItem, SpeedDialMotion } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import type { MotionStyle } from 'vael-ui/motion'
import { PhChatCircleDots, PhFilePlus, PhImage, PhLink } from '@phosphor-icons/vue'

const items: SpeedDialItem[] = [
  { label: 'New document', value: 'doc', icon: PhFilePlus },
  { label: 'Upload image', value: 'image', icon: PhImage },
  { label: 'Copy link', value: 'link', icon: PhLink },
  { label: 'Start chat', value: 'chat', icon: PhChatCircleDots },
]

// The shapes merge; `crisp` draws the buttons back on top, so icons and focus rings stay sharp.
const goo: MotionStyle = {
  version: 1,
  filters: { 'speed-dial-goo': { blur: 10, contrast: [22, -10], crisp: true } },
}

const RADIUS = 104
const open = shallowRef(false)

// `--ui-speed-dial-home` is the move from an action's spot back onto the trigger's centre.
const home = 'var(--ui-speed-dial-home)'
const actions: SpeedDialMotion = {
  initial: { action: { translate: home, scale: '0.7', opacity: 1 } },
  exit: {
    action: { translate: { value: home, spring: 'smooth' }, scale: '0.7', opacity: 1 },
  },
  states: {
    open: {
      trigger: { scale: { value: ['1', '1.2 0.82', '0.92 1.08', '1'], duration: 420 } },
      icon: { rotate: 135 },
    },
  },
  spring: { damping: 0.68, response: 0.5 },
  stagger: 0.045,
}

const stage = useTemplateRef<HTMLElement>('stage')
const box = useTemplateRef<HTMLElement>('box')

const PAD = 24
const clamp = (value: number, min: number) => Math.min(0, Math.max(min, value))
const drag = useDrag({
  el: box,
  onRelease({ projected }) {
    const room = stage.value!
    const size = box.value!
    // It rests at the bottom right, and a throw lands inside the stage.
    return {
      x: clamp(projected.x, -(room.clientWidth - size.offsetWidth - PAD * 2)),
      y: clamp(projected.y, -(room.clientHeight - size.offsetHeight - PAD * 2)),
    }
  },
})

// Each drop trails the dial on a looser spring, and the goo joins them into a tail.
const DROPS = [
  { size: '2rem', response: 0.16 },
  { size: '1.5rem', response: 0.25 },
].map(({ size, response }) => {
  const spring = { damping: 0.75, response }
  return {
    size,
    follow: {
      x: { value: () => drag.x.value, spring },
      y: { value: () => drag.y.value, spring },
    },
  }
})
</script>

<style scoped>
.goo-stage {
  position: relative;
  block-size: 22rem;
  overflow: hidden;
}

.goo-layer {
  position: absolute;
  inset: 0;
  filter: url(#speed-dial-goo);
}

/* The box and the drops share one anchor, so at rest the drops hide behind the trigger. */
.goo-box,
.goo-drop {
  position: absolute;
  inset-block-end: 1.5rem;
  inset-inline-end: 1.5rem;
}

.goo-box {
  display: flex;
}

.goo-drop {
  inline-size: var(--size);
  block-size: var(--size);
  margin: calc((2.5rem - var(--size)) / 2);
  border-radius: 50%;
  background: var(--ui-primary);
}

.goo-layer :deep(.goo-action),
.goo-layer :deep(.goo-action:hover) {
  --ui-button-bg: var(--ui-primary);
  --ui-button-border: transparent;
  color: var(--ui-primary-contrast);
  box-shadow: none;
}

.goo-layer :deep(.goo-trigger),
.goo-layer :deep(.goo-trigger:hover) {
  --ui-button-bg: var(--ui-primary);
  touch-action: none;
  box-shadow: none;
}
</style>
