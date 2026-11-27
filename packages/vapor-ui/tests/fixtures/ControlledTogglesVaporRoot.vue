<template>
  <Checkbox
    data-testid="box"
    :model-value="on"
    indeterminate
    label="Box"
    @update:model-value="() => {}"
  />
  <Switch data-testid="switch" :model-value="on" label="Switch" @update:model-value="() => {}" />
  <RadioGroup :model-value="pick" aria-label="Pick" @update:model-value="() => {}">
    <Radio value="a" label="A" />
    <Radio value="b" label="B" />
  </RadioGroup>
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { Checkbox, Radio, RadioGroup, Switch } from 'vael-ui/vapor'

const on = shallowRef(false)
const pick = shallowRef('a')
</script>
