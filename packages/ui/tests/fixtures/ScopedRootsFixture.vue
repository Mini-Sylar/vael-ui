<template>
  <Select :items="items" aria-label="Status" :ui="{ trigger: 'my-select-trigger' }" />
  <TreeSelect :items="items" aria-label="Folder" :ui="{ trigger: 'my-tree-trigger' }" />
  <Combobox :items="items" aria-label="Fruit" :ui="{ root: 'my-combobox' }" />
  <Combobox :items="items" aria-label="Fruit" class="my-combobox-class" />
  <DatePicker aria-label="Due" class="my-date" />
  <PasswordInput aria-label="Password" class="my-password" />
  <Menu :items="items">
    <template #trigger><Button>Menu</Button></template>
  </Menu>
  <Popover open-on-trigger-click>
    <template #trigger><Button>Popover</Button></template>
    Body
  </Popover>
  <ContextMenu :items="items" aria-label="Actions"><span>Area</span></ContextMenu>
  <ConfigProvider class="my-provider"><span>Inside</span></ConfigProvider>
</template>

<script setup lang="ts">
import Button from '../../src/components/Button/Button.vue'
import Combobox from '../../src/components/Combobox/Combobox.vue'
import ConfigProvider from '../../src/components/ConfigProvider/ConfigProvider.vue'
import ContextMenu from '../../src/components/ContextMenu/ContextMenu.vue'
import DatePicker from '../../src/components/DatePicker/DatePicker.vue'
import Menu from '../../src/components/Menu/Menu.vue'
import PasswordInput from '../../src/components/PasswordInput/PasswordInput.vue'
import Popover from '../../src/components/Popover/Popover.vue'
import Select from '../../src/components/Select/Select.vue'
import TreeSelect from '../../src/components/TreeSelect/TreeSelect.vue'

const items = [
  { label: 'Open', value: 'open' },
  { label: 'Done', value: 'done' },
]
</script>

<style scoped>
.my-select-trigger,
.my-tree-trigger,
.my-combobox,
.my-combobox-class,
.my-date,
.my-password,
.ui-menu-trigger,
.ui-popover-trigger,
.ui-context-menu-trigger,
.my-provider {
  outline: 3px solid rgb(1, 2, 3);
}
</style>
