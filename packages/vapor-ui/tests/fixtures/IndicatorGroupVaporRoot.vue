<template>
  <div style="width: 240px">
    <MenuList :items="pages" :active="current" indicator-group="side" />
    <Tree :items="projects" :model-value="inTree" indicator-group="side" />
  </div>
</template>

<script setup lang="ts" vapor>
import { computed } from 'vue'
import { MenuList, Tree } from 'vael-ui/vapor'
import { current } from './indicatorGroupState'

const pages = [
  { label: 'Home', value: 'home' },
  { label: 'Inbox', value: 'inbox' },
]
const projects = [
  { label: 'Alpha', value: 'p1' },
  { label: 'Beta', value: 'p2' },
]
const inTree = computed(() => (current.value.startsWith('p') ? current.value : null))
</script>
