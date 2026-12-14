<template>
  <Breadcrumb :items="crumbs" trailing-separator>
    <template #separator>/</template>
  </Breadcrumb>
</template>

<script setup lang="ts" vapor>
import { Breadcrumb } from 'vael-ui/vapor'

const crumbs = [
  { label: 'Home', attrs: { href: '#home' } },
  { label: 'Docs', attrs: { href: '#docs' }, current: false },
]
</script>
