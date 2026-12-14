<template>
  <Child ref="child" v-bind="state.props" />
</template>

<script setup lang="ts" vapor>
import { useTemplateRef } from 'vue'
import Child from './VModelOwn.vue'

defineProps<{ state: { props: Record<string, unknown> } }>()
const child = useTemplateRef<{ set: (v: string) => void; get: () => string }>('child')
defineExpose({ child: () => child.value! })
</script>
