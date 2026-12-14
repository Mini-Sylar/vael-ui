<template>
  <section class="demo">
    <h3>Stays and nights per week</h3>
    <p class="note">
      Two measures from the same grouped rows, one line each. <code>names</code> labels them for the
      legend and the tooltip.
    </p>
    <AgentScreen :catalog="catalog" :args="call" :data="sources" />
  </section>
</template>

<script setup lang="ts">
import { AgentScreen } from 'vael-agent'
import { sources } from '../data'
import { catalog } from '../catalog'

// What the model sent for "How are stays and nights trending, week by week?"
const call = {
  surfaceId: 'trend',
  queries: [
    {
      path: '/byWeek',
      source: 'stays',
      groupBy: 'checkIn:week',
      measures: [
        { op: 'count', as: 'stays' },
        { op: 'sum', field: 'nights', as: 'nights' },
      ],
      sort: [{ field: 'checkIn' }],
    },
  ],
  components: [
    { id: 'root', component: 'Page', title: 'Stays and nights per week', children: ['card'] },
    { id: 'card', component: 'Card', children: ['chart'] },
    {
      id: 'chart',
      component: 'Chart',
      type: 'line',
      data: { '@path': '/byWeek' },
      x: 'checkIn',
      y: ['stays', 'nights'],
      names: { stays: 'Stays', nights: 'Nights' },
      label: 'Stays and nights per week',
    },
  ],
}
</script>
