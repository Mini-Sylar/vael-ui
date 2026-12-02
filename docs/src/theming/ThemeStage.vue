<template>
  <div class="stage-ui" :style="paint">
    <div class="front">
      <Button>Primary</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="danger">Delete</Button>
      <Button disabled>Disabled</Button>
    </div>

    <div class="grid">
      <Card title="Sign in" description="Fields, a primary action and a link.">
        <div class="stack">
          <Input v-model="email" placeholder="Email" aria-label="Email" />
          <Input v-model="password" type="password" placeholder="Password" aria-label="Password" />
          <Button block>Continue</Button>
          <Button variant="ghost" block>Forgot password?</Button>
        </div>
      </Card>
      <Card title="Plan" description="A segmented choice, tabs, a switch and sizes.">
        <div class="stack">
          <SelectButton v-model="plan" :items="plans" :allow-empty="false" aria-label="Plan" />
          <Tabs v-model:active="period" :items="['Day', 'Week', 'Month']" aria-label="Period" />
          <Switch v-model="updates" label="Email me updates" />
          <Checkbox v-model="remember" label="Remember this device" />
          <div class="row">
            <Button size="sm" variant="secondary">Small</Button>
            <Button variant="secondary">Medium</Button>
            <Button size="lg" variant="secondary">Large</Button>
          </div>
          <Button variant="outline" @click="open = true">Open dialog</Button>
        </div>
      </Card>
      <Card title="Pickers" description="A select and a popover menu.">
        <div class="stack">
          <Select v-model="fruit" :items="fruits" placeholder="Pick a fruit" aria-label="Fruit" />
          <Popover v-model:open="menu" open-on-trigger-click>
            <template #trigger>
              <Button variant="secondary" block>Share…</Button>
            </template>
            <MenuList :items="shares" @select="menu = false" />
          </Popover>
        </div>
      </Card>
    </div>

    <Dialog
      v-model:open="open"
      title="Delete project?"
      description="This removes the project and its 14 files."
    >
      <p class="note">You can restore it from the trash for 30 days.</p>
      <template #footer="{ close }">
        <Button variant="ghost" @click="close()">Cancel</Button>
        <Button variant="danger" @click="close()">Delete</Button>
      </template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import {
  Button,
  Card,
  Checkbox,
  Dialog,
  Input,
  MenuList,
  Popover,
  Select,
  SelectButton,
  Switch,
  Tabs,
} from 'vael-ui'

// Painted by the page: a token set to a loud colour, to show what it touches.
defineProps<{ paint?: Record<string, string> }>()

const email = shallowRef('')
const password = shallowRef('')
const plan = shallowRef('pro')
const plans = [
  { label: 'Free', value: 'free' },
  { label: 'Pro', value: 'pro' },
  { label: 'Team', value: 'team' },
]
const period = shallowRef('Week')
const updates = shallowRef(true)
const remember = shallowRef(false)
const fruit = shallowRef<string | null>(null)
const fruits = [
  { label: 'Apple', value: 'apple' },
  { label: 'Mango', value: 'mango' },
  { label: 'Pear', value: 'pear' },
]
const menu = shallowRef(false)
const shares = [
  { label: 'Copy link', value: 'link' },
  { label: 'Email', value: 'email' },
  { label: 'Embed', value: 'embed' },
]
const open = shallowRef(false)
</script>

<style scoped>
.stage-ui {
  display: grid;
  gap: 2rem;
  padding: 1.75rem;
  color: var(--ui-text);
}
.front {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.75rem;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
  gap: 1.25rem;
  align-items: start;
}
.stack {
  display: grid;
  gap: 0.75rem;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.note {
  margin: 0;
}
</style>
