<template>
  <ul v-hover-indicator="'.row'" style="inline-size: 200px; margin: 0; padding: 0">
    <li
      v-for="n in 3"
      :id="`r${n}`"
      :key="n"
      class="row"
      style="block-size: 32px"
      @contextmenu="open"
    >
      Row {{ n }}
    </li>
  </ul>
  <ContextMenu ref="menu" v-model:open="shown" :items="[{ label: 'Copy', value: 'copy' }]" />
</template>

<script setup lang="ts" vapor>
import { ref, useTemplateRef } from 'vue'
import { ContextMenu, vHoverIndicator } from 'vael-ui/vapor'

const menu = useTemplateRef('menu')
const shown = ref(false)
function open(event: MouseEvent) {
  event.preventDefault()
  void menu.value?.openAt(300, 40, event.target as Element)
}
</script>
