<template>
  <Toaster name="icons">
    <template #icon="{ entry }">
      <component :is="entry.icon" v-if="entry.icon" />
      <ToastIconVapor v-else :name="entry.variant" />
    </template>
  </Toaster>
</template>

<script setup lang="ts" vapor>
import { Toaster } from 'vael-ui/vapor'
import ToastIconVapor from './ToastIconVapor.vue'
</script>
