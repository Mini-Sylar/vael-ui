<template>
  <div style="inline-size: 240px">
    <MenuList
      :items="[{ label: 'Home', value: 'home' }]"
      :active="page"
      indicator-group="side"
      @select="page = 'home'"
    />
    <Tree
      v-model="project"
      :items="[
        { label: 'Clients', value: 'folder' },
        { label: 'Website', value: 'website' },
      ]"
      indicator-group="side"
      @select="(node) => node.value !== 'folder' && (page = String(node.value))"
    />
  </div>
</template>

<script setup vapor lang="ts">
import { computed, ref, watch } from 'vue'
import { MenuList, Tree } from 'vael-ui/vapor'

const page = ref('home')
// The page picks the row; a click on a folder is refused.
const project = computed({
  get: () => (page.value === 'home' ? null : page.value),
  set: () => {},
})
// A page that takes a while to mount.
watch(
  page,
  () => {
    const end = performance.now() + 150
    while (performance.now() < end);
  },
  { flush: 'post' },
)
</script>
