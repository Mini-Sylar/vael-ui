<template>
  <div class="screen">
    <h3>Settings</h3>
    <Tabs v-model:active="tab" :items="tabs" aria-label="Settings">
      <template #tab="{ item }">{{ labels[item] }}</template>
    </Tabs>

    <div v-if="tab === 'profile'" class="panel">
      <div class="who">
        <Avatar name="Alex Morgan" size="lg" />
        <div>
          <p class="title">Alex Morgan</p>
          <p class="muted">Studio manager</p>
        </div>
      </div>
      <Field label="Email" description="Where booking confirmations go.">
        <Input v-model="email" type="email" />
      </Field>
      <Field label="Studio name" error="Use at least 3 characters." required>
        <Input v-model="studio" />
      </Field>
      <Textarea v-model="about" :rows="2" aria-label="About" />
    </div>

    <div v-else-if="tab === 'notifications'" class="panel">
      <Switch v-model="emailMe" label="Email me about new bookings" />
      <Switch v-model="sms" label="Text me before a session" />
      <Slider v-model="notice" :min="0" :max="120" :step="15" aria-label="Minutes of notice" />
      <p class="muted">{{ notice }} minutes of notice</p>
    </div>

    <div v-else class="panel">
      <RadioGroup v-model="plan" aria-label="Plan">
        <Radio value="solo" label="Solo" description="One room, $29 a month." />
        <Radio value="studio" label="Studio" description="All rooms, $79 a month." />
      </RadioGroup>
      <Stepper v-model="step" :items="steps" />
      <Accordion v-model:value="faq">
        <AccordionItem value="seats" title="Can I change plans?">
          Yes, any time. We prorate the change.
        </AccordionItem>
      </Accordion>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import {
  Accordion,
  AccordionItem,
  Avatar,
  Field,
  Input,
  Radio,
  RadioGroup,
  Slider,
  Stepper,
  Switch,
  Tabs,
  Textarea,
} from 'vael-ui'

type Tab = 'profile' | 'notifications' | 'billing'
const tabs: Tab[] = ['profile', 'notifications', 'billing']
const labels: Record<Tab, string> = {
  profile: 'Profile',
  notifications: 'Notifications',
  billing: 'Billing',
}
const tab = shallowRef<Tab>('profile')
const email = shallowRef('alex@example.com')
const studio = shallowRef('No')
const about = shallowRef('Two live rooms and a vocal booth.')
const emailMe = shallowRef(true)
const sms = shallowRef(false)
const notice = shallowRef(30)
const plan = shallowRef('studio')
const step = shallowRef(1)
const steps = [{ label: 'Account' }, { label: 'Plan' }, { label: 'Payment' }]
const faq = shallowRef<string | null>('seats')
</script>

<style scoped>
.screen {
  display: grid;
  gap: 1rem;
  max-inline-size: 34rem;
}
h3 {
  margin: 0;
  font-size: 1.5rem;
  text-wrap: balance;
}
p {
  margin: 0;
}
.panel {
  display: grid;
  gap: 1rem;
}
.who {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.title {
  font-size: 0.9375rem;
  font-weight: 500;
}
.muted {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
</style>
