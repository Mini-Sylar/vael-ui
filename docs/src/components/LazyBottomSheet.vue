<template>
  <BottomSheet v-bind="$attrs">
    <template v-for="(_, name) in $slots" #[name]="scope">
      <slot :name="name" v-bind="scope ?? {}" />
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
// Loaded only once the sheet first opens: App.vue keeps it out of the shell's first paint.
import { BottomSheet } from 'vael-ui'
</script>
