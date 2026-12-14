<template>
  <nav aria-label="Settings">
    <MenuList as="div" :items="pages" active="home" :ui="{ indicator: 'my-current' }" />
  </nav>
</template>

<script setup lang="ts" vapor>
import { MenuList } from 'vael-ui/vapor'

const pages = [
  { label: 'Home', value: 'home' },
  { label: 'Reports', value: 'reports' },
]
</script>
