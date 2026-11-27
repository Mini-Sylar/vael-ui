<template>
  <span data-testid="state">{{ isOpen }} {{ isModalOpen }} {{ count }}</span>
  <button data-testid="select" @click="select = !select">Select</button>
  <button data-testid="dialog" @click="dialog = !dialog">Dialog</button>
  <Dialog v-model:open="dialog" aria-label="Dialog"><p>Body</p></Dialog>
  <Select v-model:open="select" :items="items" aria-label="Status" />
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { Dialog, Select, useOverlayState } from 'vael-ui/vapor'

const { isOpen, isModalOpen, count } = useOverlayState()
const dialog = shallowRef(false)
const select = shallowRef(false)
const items = [{ label: 'Open', value: 'open' }]
</script>
