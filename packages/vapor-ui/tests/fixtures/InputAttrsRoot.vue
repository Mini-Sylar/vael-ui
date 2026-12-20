<template>
  <Input v-model="text" v-bind="extra" />
</template>

<script setup lang="ts" vapor>
import { ref, shallowRef } from 'vue'
import { Input } from 'vael-ui/vapor'

const props = defineProps<{
  log: (event: string) => void
  control: { set?: (next: Record<string, unknown>) => void }
}>()
const text = ref('a')
// Starts with your id and an owned key, then gains and loses attrs.
const extra = shallowRef<Record<string, unknown>>({
  id: 'mine',
  name: 'q',
  'aria-invalid': 'true',
  onKeydown: () => props.log('keydown'),
})
props.control.set = (next) => (extra.value = next)
</script>
