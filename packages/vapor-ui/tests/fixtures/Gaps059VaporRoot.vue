<template>
  <ConfigProvider :theme="theme">
    <Button data-testid="row" block :motion="false" :ui="{ inner: 'row-inner', root: 'local' }"
      >Settings</Button
    >
    <Button data-testid="link" as="a" href="#x">Home</Button>
  </ConfigProvider>
  <Select :items="items" variant="ghost" disabled aria-label="Status" />
  <Sortable :items="items" :ui="{ content: 'row-content' }" />
</template>

<script setup lang="ts" vapor>
import { Button, ConfigProvider, Select, Sortable } from 'vael-ui/vapor'

const theme = { button: { ui: { root: 'themed' } } }
const items = [
  { label: 'Open', value: 'open' },
  { label: 'Done', value: 'done' },
]
</script>
