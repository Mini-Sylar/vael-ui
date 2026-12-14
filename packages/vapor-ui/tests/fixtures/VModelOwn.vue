<template>
  <span class="value">{{ value }}</span>
</template>

<script setup lang="ts" vapor>
import { useModelProp } from '../../../ui/src/composables/useModelProp'

const props = defineProps<{
  modelValue?: string
  'onUpdate:modelValue'?: (value: string) => void
  title?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const value = useModelProp<string>(
  props,
  'modelValue',
  (v) => emit('update:modelValue', v),
  () => 'start',
)
defineExpose({ set: (v: string) => (value.value = v), get: () => value.value })
</script>
