<template>
  <section class="demo">
    <h3>A registered component on a screen</h3>
    <p class="note">
      <code>RoomCard</code> stands in for a component from your app.
      <code>defineCatalog</code> describes it to the model, and the page passes the Vue component to
      <code>AgentScreen</code>.
    </p>
    <AgentScreen
      :catalog="catalog"
      :args="call"
      :data="{ bookings, settings }"
      :components="{ RoomCard }"
    />
  </section>
</template>

<script setup lang="ts">
import { AgentScreen } from 'vael-agent'
import RoomCard from '../parts/RoomCard.vue'
import { bookings, settings } from '../data'
import { catalog } from '../catalog'

const call = {
  surfaceId: 'rooms',
  components: [
    { id: 'root', component: 'Page', title: 'Rooms', children: ['row'] },
    { id: 'row', component: 'Row', children: ['garden', 'sea'] },
    { id: 'garden', component: 'Card', weight: 1, children: ['gardenCard'] },
    { id: 'gardenCard', component: 'RoomCard', room: 'Garden 1' },
    { id: 'sea', component: 'Card', weight: 1, children: ['seaCard'] },
    { id: 'seaCard', component: 'RoomCard', room: 'Sea view' },
  ],
}
</script>
