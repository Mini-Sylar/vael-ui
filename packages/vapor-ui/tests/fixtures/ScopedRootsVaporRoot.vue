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

<script setup lang="ts" vapor>
import {
  Button,
  Combobox,
  ConfigProvider,
  ContextMenu,
  DatePicker,
  Menu,
  PasswordInput,
  Popover,
  Select,
  TreeSelect,
} from 'vael-ui/vapor'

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
