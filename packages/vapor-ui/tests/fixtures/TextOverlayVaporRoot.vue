<template>
  <div style="font: 16px/24px sans-serif; width: 300px">
    <Textarea v-model="text" data-testid="area" variant="plain" :ui="{ textarea: 'padded' }">
      <template #display="{ value }"><b>{{ value }}</b></template>
    </Textarea>
    <Textarea ref="field" v-model="text" data-testid="grow" auto-grow :rows="1" :max-rows="4">
      <template #display="{ value, placeholder }">
        <span v-if="!value">{{ placeholder }}</span>
        <template v-else>{{ value }}</template>
      </template>
    </Textarea>
    <Input v-model="text" data-testid="input">
      <template #display="{ value }"><b>{{ value }}</b></template>
    </Input>
  </div>
</template>

<script setup lang="ts" vapor>
// Text drawn through #display, over the field's own.
import { shallowRef } from 'vue'
import { Input, Textarea } from 'vael-ui/vapor'

const text = shallowRef('Hello there')
</script>

<style>
.padded {
  padding: 6px 8px;
}
</style>
