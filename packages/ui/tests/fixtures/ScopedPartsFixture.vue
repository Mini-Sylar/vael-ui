<template>
  <button id="parts-tour-target" type="button">Target</button>
  <Dialog
    v-if="show === 'dialog'"
    :open="true"
    title="Scoped"
    :motion="false"
    :ui="{ header: 'p-header', title: 'p-title', body: 'p-body', footer: 'p-footer' }"
  >
    <Button>Inside</Button>
    <template #footer>Footer</template>
  </Dialog>
  <Drawer v-else-if="show === 'drawer'" :open="true" :motion="false" :ui="{ body: 'p-body' }"
    >Body</Drawer
  >
  <BottomSheet
    v-else-if="show === 'sheet'"
    :open="true"
    title="Sheet"
    :motion="false"
    :ui="{ handle: 'p-handle', content: 'p-content' }"
    >Body</BottomSheet
  >
  <Popover v-else-if="show === 'popover'" :open="true" :motion="false" :ui="{ body: 'p-body' }">
    <template #trigger><Button>Popover</Button></template>
    Body
  </Popover>
  <Select
    v-else-if="show === 'select'"
    :open="true"
    :items="items"
    aria-label="Status"
    :motion="false"
    :ui="{ list: 'p-list', option: 'p-option' }"
  />
  <Menu
    v-else-if="show === 'menu'"
    :open="true"
    :items="[{ label: 'Edit', icon: Icon }]"
    :motion="false"
    :ui="{ body: 'p-body', icon: 'p-icon' }"
  >
    <template #trigger><Button>Menu</Button></template>
  </Menu>
  <CommandPalette
    v-else-if="show === 'palette'"
    :open="true"
    :items="[{ id: 1, label: 'Open file' }]"
    :motion="false"
    :ui="{ input: 'p-input', item: 'p-item' }"
  />
  <ColorPicker
    v-else-if="show === 'color'"
    :open="true"
    :presets="['#ff0000']"
    :motion="false"
    :ui="{ presets: 'p-presets' }"
  />
  <Tour
    v-else-if="show === 'tour'"
    :open="true"
    :motion="false"
    :steps="[{ target: '#parts-tour-target', title: 'First' }]"
    :ui="{ panel: 'p-panel' }"
  />
  <template v-else-if="show === 'toaster'">
    <Toaster :ui="{ title: 'p-title' }" />
  </template>
</template>

<script setup lang="ts">
import { defineComponent, h } from 'vue'
import BottomSheet from '../../src/components/BottomSheet/BottomSheet.vue'
import Button from '../../src/components/Button/Button.vue'
import ColorPicker from '../../src/components/ColorPicker/ColorPicker.vue'
import CommandPalette from '../../src/components/CommandPalette/CommandPalette.vue'
import Dialog from '../../src/components/Dialog/Dialog.vue'
import Drawer from '../../src/components/Drawer/Drawer.vue'
import Menu from '../../src/components/Menu/Menu.vue'
import Popover from '../../src/components/Popover/Popover.vue'
import Select from '../../src/components/Select/Select.vue'
import Toaster from '../../src/components/Toaster/Toaster.vue'
import Tour from '../../src/components/Tour/Tour.vue'

defineProps<{ show: string }>()
const Icon = defineComponent(() => () => h('svg', { width: 12, height: 12 }))
const items = [
  { label: 'Open', value: 'open' },
  { label: 'Done', value: 'done' },
]
</script>

<style scoped>
.p-header,
.p-title,
.p-body,
.p-footer,
.p-handle,
.p-content,
.p-list,
.p-option,
.p-icon,
.p-input,
.p-item,
.p-presets,
.p-panel {
  outline: 3px solid rgb(1, 2, 3);
}
</style>
