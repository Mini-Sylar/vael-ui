<template>
  <button data-testid="before">before</button>
  <div :ref="setBox" data-testid="container" class="box" :style="{ paddingTop: `${padding}px` }">
    <div class="header-a" :style="{ blockSize: `${headerA}px` }">A</div>
    <div :ref="setListA" :style="a.listStyle.value" data-testid="list-a">
      <div
        v-for="row in a.items.value"
        :key="row.index"
        :data-virtual-index="row.index"
        :style="row.style"
        class="row-a"
      >
        <button :data-testid="`a-${row.index}`">A {{ row.index }}</button>
      </div>
    </div>
    <section>
      <h3 class="header-b">B</h3>
      <div :ref="setListB" :style="b.listStyle.value" data-testid="list-b">
        <div
          v-for="row in b.items.value"
          :key="row.index"
          :data-virtual-index="row.index"
          :style="row.style"
          class="row-b"
        >
          <button :data-testid="`b-${row.index}`">B {{ row.index }}</button>
        </div>
      </div>
    </section>
  </div>
  <button data-testid="after">after</button>
</template>

<script setup lang="ts" vapor>
// useVirtualizer in Vapor: two lists in one scroll box, each scoped to its own `listEl`.
import { reactive, shallowRef } from 'vue'
import type { ComponentPublicInstance, Ref } from 'vue'
import { useVirtualizer } from 'vael-ui/vapor'
import type { VirtualRow } from 'vael-ui/vapor'

type El = Element | ComponentPublicInstance | null
interface List {
  listStyle: Ref<Record<string, string>>
  items: Readonly<Ref<VirtualRow[]>>
  measuredSize: Readonly<Ref<number | null>>
  scrollToIndex: (index: number, align?: 'start') => void
}
const box = shallowRef<HTMLElement | null>(null)
const listA = shallowRef<HTMLElement | null>(null)
const listB = shallowRef<HTMLElement | null>(null)
const setBox = (el: El) => (box.value = el as HTMLElement | null)
const setListA = (el: El) => (listA.value = el as HTMLElement | null)
const setListB = (el: El) => (listB.value = el as HTMLElement | null)
const headerA = shallowRef(50)
const padding = shallowRef(0)
const virtualize = useVirtualizer as unknown as (options: Record<string, unknown>) => List
const a = virtualize({ containerEl: box, listEl: listA, count: 20, keepFocused: true })
const b = virtualize({ containerEl: box, listEl: listB, count: 1000, keepFocused: true })
// Reactive, so the test reads each list's refs unwrapped, as it does the top-level ones.
defineExpose({ a: reactive(a), b: reactive(b), headerA, padding })
</script>

<style>
.box {
  block-size: 200px;
  overflow-y: auto;
}
.row-a {
  block-size: 30px;
}
.header-b {
  block-size: 100px;
  margin: 0;
}
.row-b {
  block-size: 40px;
}
</style>
