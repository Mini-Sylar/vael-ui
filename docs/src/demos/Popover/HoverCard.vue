<template>
  <Popover
    v-model:open="open"
    open-on-trigger-hover
    :open-delay="warm() ? 150 : 500"
    :side="side"
    :align="align"
    :panel-width="panelWidth"
    :motion="motion"
  >
    <template #trigger><slot name="trigger" /></template>
    <slot />
  </Popover>
</template>

<script lang="ts">
import { shallowRef } from 'vue'

// Shared by every HoverCard on the page: one shows at a time, and the next glides over from it.
interface Card {
  giveWay: () => void
}
const shown = shallowRef<Card | null>(null)
let closedAt = Number.NEGATIVE_INFINITY
// The card giving way: where its panel is, and how to let it go once the next one is in place.
let handing: { box: DOMRect; done: () => void } | null = null
</script>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { Popover } from 'vael-ui'
import type { PopoverAlign, PopoverMotion, PopoverSide } from 'vael-ui'
import { animate } from 'vael-ui/motion'

withDefaults(defineProps<{ side?: PopoverSide; align?: PopoverAlign; panelWidth?: string }>(), {
  side: 'top',
  align: 'start',
  panelWidth: undefined,
})

const open = ref(false)
let givingWay = false
const card: Card = {
  giveWay: () => {
    givingWay = true
    open.value = false
  },
}

watch(open, (now) => {
  if (now) {
    if (shown.value && shown.value !== card) shown.value.giveWay()
    shown.value = card
  } else if (shown.value === card) {
    shown.value = null
    closedAt = performance.now()
  }
})

// While a card shows, or one just closed, the next opens after a short pause instead of the full
// wait: long enough to pass triggers on the way somewhere, short enough that a sweep stays connected.
const warm = () => !!shown.value || performance.now() - closedAt < 300

const motion: PopoverMotion = {
  enter: ({ panel }) => {
    const from = handing
    handing = null
    if (!from) return animate(panel, { opacity: [0, 1], scale: ['0.97', 1] }, { duration: 'enter' })
    // Taking over: this one starts where the last card was and glides home; the last card goes a
    // frame later, once this one shows.
    requestAnimationFrame(() => from.done())
    const to = panel.getBoundingClientRect()
    const offset = `${from.box.left - to.left}px ${from.box.top - to.top}px`
    // The new person's content comes up as it travels, from part-way (never an empty card), so
    // the old text never jumps to the new.
    const content = panel.firstElementChild
    if (content) animate(content, { opacity: [0.35, 1], blur: [2, 0] }, { duration: 'enter' })
    return animate(panel, { translate: [offset, '0px 0px'] }, { spring: 'snappy' })
  },
  leave: ({ panel }) => {
    if (!givingWay) return animate(panel, { opacity: 0, scale: '0.99' }, { duration: 'exit' })
    givingWay = false
    // Held as it is until the next card shows (300 ms at most), so there's never a frame with neither.
    const hold = panel.animate({ opacity: [1, 1] }, { duration: 300 })
    handing = { box: panel.getBoundingClientRect(), done: () => hold.finish() }
    return hold
  },
}
</script>
