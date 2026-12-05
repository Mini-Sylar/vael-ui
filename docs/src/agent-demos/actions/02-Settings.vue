<template>
  <section class="demo">
    <h3>Save each setting as it changes</h3>
    <p class="note">
      Each Switch runs the <code>setNotifications</code> action from its <code>onChange</code>, with
      the new value. The page saves the value, and the toast offers Undo.
    </p>
    <AgentScreen :catalog="catalog" :args="call" :data="{ bookings, settings }" @action="save" />
  </section>
</template>

<script setup lang="ts">
import { toast } from 'vael-ui'
import { AgentScreen } from 'vael-agent'
import { bookings, settings } from '../data'
import { catalog } from '../catalog'

function save(name: string, values: Record<string, any>) {
  if (name !== 'setNotifications') return
  const before = { ...settings[0] }
  Object.assign(settings[0]!, values)
  toast('Notifications updated', {
    action: { label: 'Undo', onClick: () => Object.assign(settings[0]!, before) },
  })
}

// One Switch per setting; each sends only its own value.
const toggle = (field: string, label: string) => ({
  id: field,
  component: 'Switch',
  label,
  modelValue: { '@path': `/prefs/0/${field}` },
  onChange: { event: { name: 'setNotifications', context: { [field]: { '@path': '/event' } } } },
})

const call = {
  surfaceId: 'settings',
  queries: [{ path: '/prefs', source: 'settings' }],
  components: [
    {
      id: 'root',
      component: 'Page',
      title: 'Notifications',
      description: 'What we email you about.',
      width: 'narrow',
      children: ['card'],
    },
    { id: 'card', component: 'Card', children: ['list'] },
    { id: 'list', component: 'Column', children: ['bookings', 'cancellations', 'weekly'] },
    toggle('bookings', 'New bookings'),
    toggle('cancellations', 'Cancellations'),
    toggle('weekly', 'Weekly report'),
  ],
}
</script>
