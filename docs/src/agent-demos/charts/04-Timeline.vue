<template>
  <section class="demo">
    <h3>Stays by room</h3>
    <p class="note">
      A time axis draws each date as its whole day, today shaded. One row per room (yType band);
      overlapping stays take a second lane. Drag a stay to move it or pull an end to change it:
      onChange sends the new first and last days to <code>changeStay</code>.
    </p>
    <AgentScreen :catalog="catalog" :args="call" :data="sources" @action="save" />
  </section>
</template>

<script setup lang="ts">
import { AgentScreen } from 'vael-agent'
import { toast } from 'vael-ui'
import { bookings, sources } from '../data'
import { catalog } from '../catalog'

// What the model sent for "Show the rooms' stays on a timeline"
const call = {
  surfaceId: 'stays',
  queries: [{ path: '/stays', source: 'bookings' }],
  components: [
    { id: 'root', component: 'Page', title: 'Stays by room', children: ['card'] },
    { id: 'card', component: 'Card', children: ['plan'] },
    {
      id: 'plan',
      component: 'Canvas',
      xType: 'time',
      yType: 'band',
      today: true,
      children: { componentId: 'stay', path: '/stays' },
    },
    {
      id: 'stay',
      component: 'Bar',
      x: { '@path': 'checkIn' },
      x2: { '@path': 'checkOut' },
      y: { '@path': 'room' },
      text: { '@path': 'guest' },
      onChange: {
        event: {
          name: 'changeStay',
          context: {
            id: { '@path': 'id' },
            checkIn: { '@path': '/event/x' },
            checkOut: { '@path': '/event/x2' },
          },
        },
      },
    },
  ],
}

// Your API call goes here; the demo edits its sample rows.
function save(name: string, values: Record<string, any>) {
  const stay = bookings.find((b) => b.id === values.id)
  if (name !== 'changeStay' || !stay) return
  Object.assign(stay, { checkIn: values.checkIn, checkOut: values.checkOut })
  toast(`${stay.guest}'s stay moved`)
}
</script>
