<template>
  <DatePicker v-model="due" aria-label="Due">
    <template #start><span data-testid="start">S</span></template>
    <template #end><span data-testid="end">E</span></template>
    <template #display="{ value, selected }">
      <b class="shown" :data-day="selected instanceof Date ? selected.getDate() : ''">{{
        value
      }}</b>
    </template>
  </DatePicker>
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { DatePicker } from 'vael-ui/vapor'

const due = shallowRef<Date | null>(new Date(2024, 5, 15))
</script>
