<template>
  <Select :items="items" variant="ghost" disabled aria-label="Status" />
</template>

<script setup lang="ts" vapor>
import { Select } from 'vael-ui/vapor'

const items = [
  { label: 'Open', value: 'open' },
  { label: 'Done', value: 'done' },
]
</script>
