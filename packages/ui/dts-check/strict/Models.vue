<template>
  <!-- v-model under strict templates: each ref takes everything its component can write back. -->
  <Accordion v-model:value="section" />
  <ButtonGroup v-model="view" />
  <Calendar v-model="day" />
  <Checkbox v-model="agreed" />
  <Checkbox v-model="tags" value="docs" />
  <ColorPicker v-model="color" />
  <Combobox v-model="city" :items="cities" />
  <DatePicker v-model="day" />
  <Dial v-model="level" />
  <Dialog v-model:open="open" />
  <Editable v-model="text" />
  <Input v-model="text" />
  <InputNumber v-model="count" />
  <Knob v-model="level" />
  <OtpInput v-model="text" />
  <Pagination v-model:page="page" :total="40" />
  <PasswordInput v-model="text" />
  <RadioGroup v-model="plan" />
  <Rating v-model="level" />
  <Select v-model="city" :items="cities" />
  <SelectButton v-model="city" :items="cities" />
  <Slider v-model="volume" />
  <Stepper v-model="level" :items="[]" />
  <Switch v-model="agreed" />
  <Tabs v-model:active="tab" :items="['one', 'two']" />
  <Textarea v-model="text" />
  <TreeSelect v-model="city" :items="[]" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { CalendarRange } from 'vael-ui'
import {
  Accordion,
  ButtonGroup,
  Calendar,
  Checkbox,
  ColorPicker,
  Combobox,
  DatePicker,
  Dial,
  Dialog,
  Editable,
  Input,
  InputNumber,
  Knob,
  OtpInput,
  Pagination,
  PasswordInput,
  RadioGroup,
  Rating,
  Select,
  SelectButton,
  Slider,
  Stepper,
  Switch,
  Tabs,
  Textarea,
  TreeSelect,
} from 'vael-ui'

const cities = [{ label: 'Lisbon', value: 'lisbon' }]
const section = ref<string | null>('one')
const view = ref<string | number | readonly (string | number)[] | null | undefined>('list')
const day = ref<Date | CalendarRange | null>(null)
const agreed = ref(false)
const tags = ref<string[]>([])
const color = ref('#1e88e5')
const city = ref<string | number | (string | number)[] | null>(null)
const level = ref(3)
const open = ref(false)
const text = ref('')
const count = ref<number | null>(null)
const page = ref(1)
const plan = ref('free')
const volume = ref<number | [number, number]>(50)
const tab = ref<'one' | 'two'>('one')
</script>
