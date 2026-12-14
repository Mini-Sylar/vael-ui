<template>
  <section class="demo">
    <h3>Groups under a label</h3>
    <p class="note">
      A <code>{ type: 'group', label, items }</code> entry puts its rows under a heading. Screen
      readers read the heading as the group's name, and the arrow keys and typeahead pass over it.
      <code>icon</code> goes before the label, and <code>#group-label</code> replaces it.
    </p>
    <div class="row">
      <Menu :items="items">
        <template #trigger>
          <Button variant="secondary">Alex Morgan</Button>
        </template>
      </Menu>
    </div>
  </section>
</template>

<script setup lang="ts">
import { PhFlask, PhGear, PhPencilSimple, PhSignOut, PhUser, PhUsers } from '@phosphor-icons/vue'
import { Button, Menu } from 'vael-ui'
import type { MenuEntry } from 'vael-ui'

const items: MenuEntry[] = [
  { label: 'Profile', value: 'profile', icon: PhUser },
  { label: 'Settings', value: 'settings', icon: PhGear },
  {
    type: 'group',
    label: 'Workspaces',
    items: [
      { label: 'Design', value: 'design', icon: PhUsers },
      { label: 'Engineering', value: 'engineering', icon: PhUsers },
    ],
  },
  {
    type: 'group',
    label: 'Experimental',
    icon: PhFlask,
    items: [{ label: 'New editor', value: 'editor', icon: PhPencilSimple }],
  },
  { type: 'separator' },
  { label: 'Sign out', value: 'sign-out', icon: PhSignOut },
]
</script>

<style scoped>
.row {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
</style>
