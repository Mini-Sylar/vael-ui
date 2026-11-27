<template>
  <Sortable :items="items" :ui="{ content: 'row-content' }" />
</template>

<script setup lang="ts" vapor>
import { Sortable } from 'vael-ui/vapor'

const items = [
  { label: 'Open', value: 'open' },
  { label: 'Done', value: 'done' },
]
</script>
