<template>
  <section class="demo">
    <h3>Filter a table by room</h3>
    <p class="note">
      The Select writes to <code>/view/room</code>, and the table’s query reads that path in its
      <code>where</code>. Pick a room to run the query again, or clear the Select to show every
      room.
    </p>
    <AgentScreen :catalog="catalog" :args="call" :data="{ bookings, settings }" />
  </section>
</template>

<script setup lang="ts">
import { AgentScreen } from 'vael-agent'
import { bookings, ROOMS, settings } from '../data'
import { catalog } from '../catalog'

// What the model sent. In an app, it's the tool call's arguments as they stream in.
const call = {
  surfaceId: 'filters',
  queries: [
    {
      path: '/stays',
      source: 'bookings',
      where: { room: { '@path': '/view/room' } },
      sort: [{ field: 'checkIn', dir: 'asc' }],
    },
  ],
  components: [
    { id: 'root', component: 'Page', title: 'Upcoming stays', children: ['filters', 'table'] },
    { id: 'filters', component: 'Row', children: ['room'] },
    {
      id: 'room',
      component: 'Select',
      placeholder: 'All rooms',
      clearable: true,
      // The model reads these values from describeData's short lists.
      items: ROOMS.map((name) => ({ label: name, value: name })),
      modelValue: { '@path': '/view/room' },
    },
    {
      id: 'table',
      component: 'DataTable',
      data: { '@path': '/stays' },
      rowKey: 'id',
      columns: ['guest', 'roomCol', 'arrives'],
    },
    { id: 'guest', component: 'TableColumn', field: 'guest', label: 'Guest', fill: true },
    { id: 'roomCol', component: 'TableColumn', field: 'room', label: 'Room' },
    {
      id: 'arrives',
      component: 'TableColumn',
      field: 'checkIn',
      label: 'Arrives',
      width: '6rem',
      cellTemplate: 'arrivesText',
    },
    {
      id: 'arrivesText',
      component: 'Text',
      text: {
        '@call': 'formatDate',
        args: { value: { '@path': 'checkIn' }, format: 'MMM d' },
      },
    },
  ],
}
</script>
