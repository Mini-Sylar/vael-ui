<template>
  <button data-testid="before">before</button>
  <VirtualizerScrollBox ref="box">
    <div data-testid="header" :style="{ blockSize: `${header}px` }">Header</div>
    <div :style="listStyle" data-testid="list">
      <div
        v-for="row in items"
        :key="row.index"
        v-animate="entrance"
        :data-virtual-index="row.index"
        :data-testid="`row-${row.index}`"
        :style="[row.style, { blockSize: '40px' }]"
      >
        <button :data-testid="`button-${row.index}`">Row {{ row.index }}</button>
      </div>
    </div>
  </VirtualizerScrollBox>
  <button data-testid="after">after</button>
  <output data-testid="rendered-indices">{{ items.map((r) => r.index).join(',') }}</output>
  <button data-testid="scroll-to-50" @click="scrollToIndex(50, 'start')">scroll to 50</button>
</template>

<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useVirtualizer } from '../../src/composables/useVirtualizer'
import { vAnimate } from '../../src/motion/vAnimate'
import VirtualizerScrollBox from './VirtualizerScrollBox.vue'

const props = withDefaults(
  defineProps<{
    count?: number
    header?: number
    scrollMargin?: number
    keepFocused?: boolean
    entrance?: Record<string, unknown>
    ready?: boolean
  }>(),
  { count: 1000, header: 0, entrance: () => ({}), ready: true },
)
const emit = defineEmits<{ render: [length: number] }>()

const box = useTemplateRef<{ body: HTMLElement | null }>('box')
const { listStyle, items, scrollToIndex } = useVirtualizer({
  containerEl: computed(() => (props.ready ? (box.value?.body ?? null) : null)),
  count: () => props.count,
  itemSize: 40,
  scrollMargin: () => props.scrollMargin,
  keepFocused: () => props.keepFocused,
})
// Every window the template renders, in order.
watch(items, (rows) => emit('render', rows.length), { flush: 'post', immediate: true })
</script>
