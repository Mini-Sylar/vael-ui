<template>
  <section class="demo">
    <h3>A screen a model wrote</h3>
    <p class="note">
      This demo replays a recorded <code>render_a2ui</code> call. The JSON under the demo is what
      the model wrote, and the figures come from the page’s rows. Drag a bar to change a guest’s
      dates.
    </p>
    <div class="replay">
      <div class="replay-bar">
        <span class="replay-prompt"
          >“Show the next two weeks of stays, and what’s still pending”</span
        >
        <Button size="sm" variant="outline" :disabled="playing" @click="play">Replay</Button>
      </div>
      <div class="replay-screen">
        <AgentScreen
          :catalog="catalog"
          :args="streamed"
          :data="{ bookings, settings }"
          @action="changeStay"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import { Button, toast } from 'vael-ui'
import { AgentScreen } from 'vael-agent'
import { bookings, settings } from '../data'
import { catalog } from '../catalog'

const active = { status: ['confirmed', 'pending', 'checked-in'] }

// The model's tool call: its queries and a flat list of components, with no rows.
const call = {
  queries: [
    { path: '/kpi', source: 'bookings', where: active, measures: [{ op: 'count', as: 'stays' }] },
    {
      path: '/pending',
      source: 'bookings',
      where: { status: 'pending' },
      measures: [{ op: 'count', as: 'n' }],
    },
    { path: '/plan', source: 'bookings', where: active, sort: [{ field: 'checkIn', dir: 'asc' }] },
  ],
  components: [
    { id: 'root', component: 'Page', title: 'Next two weeks', children: ['kpis', 'card'] },
    { id: 'kpis', component: 'Row', children: ['c1', 'c2'] },
    { id: 'c1', component: 'Card', weight: 1, children: ['stays'] },
    { id: 'stays', component: 'Stat', label: 'Stays', value: { '@path': '/kpi/stays' } },
    { id: 'c2', component: 'Card', weight: 1, children: ['pending'] },
    { id: 'pending', component: 'Stat', label: 'Pending', value: { '@path': '/pending/n' } },
    { id: 'card', component: 'Card', children: ['canvas'] },
    {
      id: 'canvas',
      component: 'Canvas',
      xType: 'time',
      xDomain: {
        '@call': 'span',
        args: { of: { '@path': '/plan' }, fields: ['checkIn', 'checkOut'], pad: 1 },
      },
      today: true,
      children: { componentId: 'bar', path: '/plan' },
    },
    {
      id: 'bar',
      component: 'Bar',
      x: { '@path': 'checkIn' },
      x2: { '@path': 'checkOut' },
      text: { '@path': 'guest' },
      tooltip: {
        '@call': 'formatString',
        args: { value: '${guest} · ${room}' },
      },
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

// Your app's own save, then a toast that can undo it.
function changeStay(name: string, values: Record<string, any>) {
  const booking = bookings.find((b) => b.id === values.id)
  if (name !== 'changeStay' || !booking) return
  const before = { checkIn: booking.checkIn, checkOut: booking.checkOut }
  Object.assign(booking, { checkIn: values.checkIn, checkOut: values.checkOut })
  toast('Stay dates changed', {
    action: { label: 'Undo', onClick: () => Object.assign(booking, before) },
  })
}

// The call's JSON arrives a few characters at a time, as it did from the model.
const streamed = shallowRef('')
const playing = shallowRef(false)
let take = 0
function play() {
  playing.value = true
  const json = JSON.stringify({ surfaceId: `replay-${++take}`, ...call })
  let n = 0
  const tick = () => {
    n = Math.min(json.length, n + 60)
    streamed.value = json.slice(0, n)
    if (n === json.length) return void (playing.value = false)
    setTimeout(tick, 30)
  }
  tick()
}
onMounted(play)
</script>

<style scoped>
.replay {
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) + 0.5rem);
  overflow: hidden;
}
.replay-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem 0.5rem 0.5rem 1rem;
  border-block-end: 1px solid var(--ui-border);
  background: var(--ui-muted);
}
.replay-prompt {
  overflow: hidden;
  color: var(--ui-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.replay-screen {
  min-block-size: 24rem;
  padding: 1.25rem;
}
</style>
