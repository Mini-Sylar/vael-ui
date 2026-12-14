<template>
  <section class="demo">
    <h3>Nights booked per week</h3>
    <p class="note">
      One grouped query (<code>checkIn:week</code>, a sum of <code>nights</code>) and one Chart.
      Hover a column for its figure, or use the arrow keys.
    </p>
    <AgentScreen :catalog="catalog" :args="call" :data="sources" />
  </section>
</template>

<script setup lang="ts">
import { AgentScreen } from 'vael-agent'
import { sources } from '../data'
import { catalog } from '../catalog'

// What the model sent for "How many nights did we sell each week?"
const call = {
  surfaceId: 'nights',
  queries: [
    {
      path: '/byWeek',
      source: 'stays',
      groupBy: 'checkIn:week',
      measures: [{ op: 'sum', field: 'nights', as: 'nights' }],
      sort: [{ field: 'checkIn' }],
    },
  ],
  components: [
    { id: 'root', component: 'Page', title: 'Nights booked per week', children: ['card'] },
    { id: 'card', component: 'Card', children: ['chart'] },
    {
      id: 'chart',
      component: 'Chart',
      type: 'bar',
      data: { '@path': '/byWeek' },
      x: 'checkIn',
      y: 'nights',
      names: { nights: 'Nights' },
      label: 'Nights booked per week',
    },
  ],
}
</script>
