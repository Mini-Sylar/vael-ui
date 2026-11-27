<template>
  <Tabs v-model:active="tab" :items="tabs" indicator="underline" aria-label="Sections" />
  <Breadcrumb :items="crumbs" trailing-separator>
    <template #separator>/</template>
  </Breadcrumb>
  <nav aria-label="Settings">
    <MenuList as="div" :items="pages" active="home" :ui="{ indicator: 'my-current' }" />
  </nav>
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { Breadcrumb, MenuList, Tabs } from 'vael-ui/vapor'

type Tab = 'one' | 'two'
const tabs: Tab[] = ['one', 'two']
const tab = shallowRef<Tab>('one')
const crumbs = [
  { label: 'Home', attrs: { href: '#home' } },
  { label: 'Docs', attrs: { href: '#docs' }, current: false },
]
const pages = [
  { label: 'Home', value: 'home' },
  { label: 'Reports', value: 'reports' },
]
</script>
