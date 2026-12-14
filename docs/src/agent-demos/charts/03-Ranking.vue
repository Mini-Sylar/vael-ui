<template>
  <section class="demo">
    <h3>Revenue by room</h3>
    <p class="note">
      A ranking reads best as bars across: the query sorts the rooms by revenue, and
      <code>horizontal</code> lays the bars along the value axis.
    </p>
    <AgentScreen :catalog="catalog" :args="call" :data="sources" />
  </section>
</template>

<script setup lang="ts">
import { AgentScreen } from 'vael-agent'
import { sources } from '../data'
import { catalog } from '../catalog'

// What the model sent for "Which room earns the most?"
const call = {
  surfaceId: 'revenue',
  queries: [
    {
      path: '/byRoom',
      source: 'stays',
      groupBy: 'room',
      measures: [{ op: 'sum', field: 'total', as: 'total' }],
      sort: [{ field: 'total', dir: 'desc' }],
    },
  ],
  components: [
    { id: 'root', component: 'Page', title: 'Revenue by room', children: ['card'] },
    { id: 'card', component: 'Card', children: ['chart'] },
    {
      id: 'chart',
      component: 'Chart',
      type: 'bar',
      horizontal: true,
      data: { '@path': '/byRoom' },
      x: 'room',
      y: 'total',
      names: { total: 'Revenue' },
      format: 'currency',
      currency: 'EUR',
      label: 'Revenue by room',
    },
  ],
}
</script>
