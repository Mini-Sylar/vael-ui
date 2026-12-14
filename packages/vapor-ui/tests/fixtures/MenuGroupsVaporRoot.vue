<template>
  <Menu :items="items" :motion="false">
    <template #trigger><button class="trig">Open</button></template>
  </Menu>
</template>

<script setup vapor lang="ts">
import { Menu } from 'vael-ui/vapor'
import type { MenuEntry } from 'vael-ui/vapor'

const items: MenuEntry[] = [
  { label: 'Components', value: 'components' },
  { type: 'group', label: 'Experimental', items: [{ label: 'Agent', value: 'agent' }] },
  { label: 'Settings', value: 'settings' },
]
</script>
