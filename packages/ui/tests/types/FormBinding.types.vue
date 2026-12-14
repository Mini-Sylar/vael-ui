<!-- @strictTemplates true -->
<!-- Type test, checked by `pnpm typecheck` with strict templates: each control's `v-model` writes back the bound type. -->
<template>
  <!-- Form fields: unset (`undefined`) or cleared (`null`) until filled. -->
  <Select v-model="role" :items="roles" />
  <Select v-model="role" :items="roles" clearable />
  <Select v-model="topics" :items="roles" multiple clearable />
  <RadioGroup v-model="plan">
    <Radio value="free" label="Free" />
  </RadioGroup>
  <InputNumber v-model="seats" />
  <Checkbox v-model="terms" label="Terms" />
  <Checkbox v-for="t in topicList" :key="t" v-model="topics" :value="t" :label="t" />
  <Checkbox v-model="tiers" :value="2" />

  <!-- Plain refs that can't hold `null`: fine while the control can't clear. -->
  <Select v-model="name" :items="roles" />
  <Select v-model="names" :items="roles" multiple clearable />
  <RadioGroup v-model="name" />
  <Checkbox v-model="agreed" />

  <!-- An action picker: bound to `null` so it resets, it emits what was picked. -->
  <Select :model-value="null" :items="roles" @update:model-value="pick" />

  <!-- @vue-expect-error a clear button writes `null` to a ref that can't hold it -->
  <Select v-model="name" :items="roles" clearable />
  <!-- @vue-expect-error a `null` option writes `null` too -->
  <Select v-model="name" :items="withNone" />
  <!-- @vue-expect-error an emptied InputNumber writes `null` -->
  <InputNumber v-model="count" />
  <!-- @vue-expect-error a string can't go into a number array -->
  <Checkbox v-model="tiers" value="gold" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Checkbox, InputNumber, Radio, RadioGroup, Select } from '../../src'

// How a form library types its fields: a leaf may be unset or cleared.
const role = ref<'designer' | 'engineer' | null | undefined>()
const plan = ref<'free' | 'pro' | null | undefined>()
const seats = ref<number | null | undefined>()
const terms = ref<boolean | null | undefined>()
const topics = ref<string[]>([])
const tiers = ref<number[]>([])

const name = ref('designer')
const names = ref<string[]>([])
const count = ref(1)
const agreed = ref(false)

const roles = [
  { label: 'Designer', value: 'designer' },
  { label: 'Engineer', value: 'engineer' },
]
const pick = (value: string) => value
const withNone = [{ label: 'Nobody', value: null }, ...roles]
const topicList = ['vue', 'css']
</script>
