<template>
  <!-- One row of the canvas: a strip that wraps forever, resting on one item at a time. -->
  <div
    ref="el"
    class="strip"
    aria-roledescription="carousel"
    :aria-label="label"
    :data-active="active || undefined"
  >
    <div
      v-for="(item, i) in items"
      :key="item.id"
      v-animate="{ animate: LOOK, progress: () => wheel.progressOf(i, REACH) }"
      class="slot"
      role="group"
      aria-roledescription="slide"
      :aria-label="`${i + 1} of ${items.length}`"
    >
      <slot :item="item" :current="active && i === index" :choose="() => choose(i)" />
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends { id: string }">
import { useTemplateRef } from 'vue'
import { useWheel } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'

const props = defineProps<{ items: T[]; label: string; active: boolean }>()
const emit = defineEmits<{ open: [item: T] }>()
const index = defineModel<number>('index', { required: true })

const SIZE = 200
const GAP = 16
// Items fade out a few past the resting spot; the ones before it are gone, under the row's label.
const REACH = 5
const LOOK = {
  opacity: [0, 0, 0, 0, 0, 1, 1, 1, 1, 0.7, 0],
}

const wheel = useWheel(index, {
  el: useTemplateRef<HTMLElement>('el'),
  count: () => props.items.length,
  size: SIZE,
  gap: GAP,
  orientation: 'horizontal',
  align: 'start',
  loop: true,
  disabled: () => !props.active,
})

// A click on the item it rests on opens it; on another, it moves there first.
function choose(i: number) {
  if (i === index.value) emit('open', props.items[i]!)
  else wheel.goTo(i)
}

defineExpose({ step: wheel.step, goTo: wheel.goTo })
</script>

<style scoped>
.strip {
  touch-action: pan-y;
}
.slot {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  inline-size: 200px;
  translate: var(--ui-wheel-distance, 200vw) 0;
}
</style>
