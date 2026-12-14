<template>
  <Tabs v-model:active="tab" :items="tabs" indicator="underline" aria-label="Sections" />
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { Tabs } from 'vael-ui/vapor'

type Tab = 'one' | 'two'
const tabs: Tab[] = ['one', 'two']
const tab = shallowRef<Tab>('one')
</script>
