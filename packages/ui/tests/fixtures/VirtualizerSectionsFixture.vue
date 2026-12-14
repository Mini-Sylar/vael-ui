<template>
  <button data-testid="before">before</button>
  <div
    ref="box"
    data-testid="container"
    :style="{ blockSize: '200px', overflowY: 'auto', paddingTop: `${padding}px` }"
  >
    <div data-testid="header-a" :style="{ blockSize: `${headerA}px` }">A</div>
    <div ref="listA" :style="a.listStyle.value" data-testid="list-a">
      <div
        v-for="row in a.items.value"
        :key="row.index"
        :data-virtual-index="row.index"
        :style="[row.style, { blockSize: '30px' }]"
      >
        <button :data-testid="`a-${row.index}`">A {{ row.index }}</button>
      </div>
    </div>
    <section>
      <h3 :style="{ blockSize: '100px', margin: 0 }">B</h3>
      <div ref="listB" :style="b.listStyle.value" data-testid="list-b">
        <div
          v-for="row in b.items.value"
          :key="row.index"
          :data-virtual-index="row.index"
          :style="[row.style, { blockSize: '40px' }]"
        >
          <button :data-testid="`b-${row.index}`">B {{ row.index }}</button>
        </div>
      </div>
    </section>
  </div>
  <button data-testid="after">after</button>
  <output data-testid="a-indices">{{ a.items.value.map((r) => r.index).join(',') }}</output>
  <output data-testid="b-indices">{{ b.items.value.map((r) => r.index).join(',') }}</output>
  <output data-testid="sizes">{{ a.measuredSize.value }},{{ b.measuredSize.value }}</output>
  <button data-testid="b-to-50" @click="b.scrollToIndex(50, 'start')">B to 50</button>
</template>

<script setup lang="ts">
// Two virtual lists in one scroll box, each under content of its own, as page sections are.
import { useTemplateRef } from 'vue'
import { useVirtualizer } from '../../src/composables/useVirtualizer'

withDefaults(defineProps<{ headerA?: number; padding?: number }>(), { headerA: 50, padding: 0 })

const box = useTemplateRef<HTMLElement>('box')
const listA = useTemplateRef<HTMLElement>('listA')
const listB = useTemplateRef<HTMLElement>('listB')
const a = useVirtualizer({ containerEl: box, listEl: listA, count: 20, keepFocused: true })
const b = useVirtualizer({ containerEl: box, listEl: listB, count: 1000, keepFocused: true })
</script>
