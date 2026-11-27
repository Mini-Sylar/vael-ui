<template>
  <Dialog
    v-model:open="dialogOpen"
    title="Scoped"
    :motion="false"
    :ui="{ panel: 'my-dialog', body: 'my-dialog-body' }"
    >Dialog body</Dialog
  >
  <Popover
    v-model:open="popoverOpen"
    :motion="false"
    :ui="{ panel: 'my-popover', body: 'my-popover-body' }"
  >
    <template #trigger><Button>Popover</Button></template>
    Popover body
  </Popover>
  <Select
    v-model:open="selectOpen"
    :items="items"
    aria-label="Status"
    :motion="false"
    :ui="{ panel: 'my-select', option: 'my-select-option' }"
  />
  <Tooltip v-model:open="tooltipOpen" :motion="false" :ui="{ panel: 'my-tip' }">
    <template #trigger="{ setTriggerEl }"><Button :ref="setTriggerEl">Tip</Button></template>
    <span class="my-tip-text">Tip text</span>
  </Tooltip>
  <Sortable :items="items" item-key="value" preview-mode="clone" :ui="{ item: 'my-card' }" />
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import Button from '../../src/components/Button/Button.vue'
import Dialog from '../../src/components/Dialog/Dialog.vue'
import Popover from '../../src/components/Popover/Popover.vue'
import Select from '../../src/components/Select/Select.vue'
import Sortable from '../../src/components/Sortable/Sortable.vue'
import Tooltip from '../../src/components/Tooltip/Tooltip.vue'

const props = defineProps<{ show?: 'dialog' | 'popover' | 'select' | 'tooltip' }>()
const dialogOpen = shallowRef(props.show === 'dialog')
const popoverOpen = shallowRef(props.show === 'popover')
const selectOpen = shallowRef(props.show === 'select')
const tooltipOpen = shallowRef(props.show === 'tooltip')
const items = [
  { label: 'Open', value: 'open' },
  { label: 'Done', value: 'done' },
]
</script>

<style scoped>
.my-dialog,
.my-popover,
.my-select,
.my-tip {
  outline: 3px solid rgb(1, 2, 3);
}
:deep(.my-dialog-body),
:deep(.my-popover-body),
:deep(.my-tip-text),
:deep(.my-select-option),
:deep(.my-card) {
  outline: 3px solid rgb(4, 5, 6);
}
</style>
