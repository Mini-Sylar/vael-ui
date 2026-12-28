<template>
  <section class="demo">
    <h3>Icons of your own</h3>
    <p class="note">
      <code>#increment</code> and <code>#decrement</code> replace the icon in each stepper button.
      The button around it keeps its size, label and press-and-hold.
    </p>
    <div class="row">
      <Field label="Zoom">
        <InputNumber
          v-model="zoom"
          stepper-position="split"
          mode="percent"
          :step="0.1"
          :min="0.1"
          :max="4"
        >
          <template #increment><PhMagnifyingGlassPlus /></template>
          <template #decrement><PhMagnifyingGlassMinus /></template>
        </InputNumber>
      </Field>
      <Field label="Row">
        <InputNumber v-model="row" :min="1" :max="100">
          <template #increment><PhCaretUp weight="fill" /></template>
          <template #decrement><PhCaretDown weight="fill" /></template>
        </InputNumber>
      </Field>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import {
  PhCaretDown,
  PhCaretUp,
  PhMagnifyingGlassMinus,
  PhMagnifyingGlassPlus,
} from '@phosphor-icons/vue'
import { Field, InputNumber } from 'vael-ui'

const zoom = shallowRef<number | null>(1)
const row = shallowRef<number | null>(12)
</script>
