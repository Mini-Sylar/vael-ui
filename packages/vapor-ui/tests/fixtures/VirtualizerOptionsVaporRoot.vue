<template>
  <button data-testid="before">before</button>
  <div :ref="setBody" data-testid="container" class="box">
    <div class="header">Header</div>
    <div :style="listStyle" data-testid="list">
      <div
        v-for="row in items"
        :key="row.index"
        v-animate="{ initial: { y: 6 }, duration: 2000 }"
        :data-virtual-index="row.index"
        :style="row.style"
        class="row"
      >
        <button :data-testid="`button-${row.index}`">Row {{ row.index }}</button>
      </div>
    </div>
  </div>
  <button data-testid="after">after</button>
</template>

<script setup lang="ts" vapor>
// useVirtualizer in Vapor: a list under a header, rows that rise in, focus kept, a late container.
import { computed, shallowRef } from 'vue'
import type { ComponentPublicInstance, Ref } from 'vue'
import { useVirtualizer } from 'vael-ui/vapor'
import type { VirtualRow } from 'vael-ui/vapor'
import { vAnimateVapor as vAnimate } from 'vael-ui/motion'

const body = shallowRef<HTMLElement | null>(null)
const setBody = (el: Element | ComponentPublicInstance | null) =>
  (body.value = el as HTMLElement | null)
const ready = shallowRef(true)
const { listStyle, items, scrollToIndex } = useVirtualizer({
  containerEl: computed(() => (ready.value ? body.value : null)) as unknown as Parameters<
    typeof useVirtualizer
  >[0]['containerEl'],
  count: 1000,
  itemSize: 40,
  scrollMargin: 400,
  keepFocused: true,
}) as unknown as {
  listStyle: Ref<Record<string, string>>
  items: Readonly<Ref<VirtualRow[]>>
  scrollToIndex: (index: number, align?: 'start') => void
}
defineExpose({ items, ready, scrollToIndex })
</script>

<style>
.box {
  block-size: 200px;
  overflow-y: auto;
}
.header {
  block-size: 400px;
}
.row {
  block-size: 40px;
}
</style>
