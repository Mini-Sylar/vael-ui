<template>
  <section class="demo">
    <h3>Screens in a chat</h3>
    <p class="note">
      Each <code>render_a2ui</code> call shows as a card under its message. The latest card is open,
      and earlier cards fold and unmount until you open them. Expand opens a card full screen.
    </p>
    <div class="chat">
      <template v-for="(turn, i) in turns" :key="i">
        <p class="chat-ask">{{ turn.ask }}</p>
        <ScreenCard :input="turn.view" :latest="i === turns.length - 1" />
      </template>
      <Button v-if="turns.length < 2" variant="secondary" size="sm" class="chat-next" @click="next">
        Ask: “Who’s staying in the Sea view room?”
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button } from 'vael-ui'
import ScreenCard from '../parts/ScreenCard.vue'

const column = (id: string, field: string, label: string, fill = false) => ({
  id,
  component: 'TableColumn',
  field,
  label,
  fill,
})
const table = (title: string, room: string) => ({
  surfaceId: room.toLowerCase().replace(/\W+/g, '-'),
  queries: [{ path: '/stays', source: 'bookings', where: { room }, sort: [{ field: 'checkIn' }] }],
  components: [
    { id: 'root', component: 'Page', title, children: ['table'] },
    {
      id: 'table',
      component: 'DataTable',
      data: { '@path': '/stays' },
      rowKey: 'id',
      columns: ['g', 'a'],
    },
    column('g', 'guest', 'Guest', true),
    column('a', 'checkIn', 'Arrives'),
  ],
})

const turns = shallowRef([
  { ask: 'Show the Garden 1 bookings', view: table('Garden 1 stays', 'Garden 1') },
])
const next = () =>
  (turns.value = [
    ...turns.value,
    { ask: 'Who’s staying in the Sea view room?', view: table('Sea view stays', 'Sea view') },
  ])
</script>

<style scoped>
.chat {
  display: grid;
  gap: 0.75rem;
  max-inline-size: 30rem;
}
.chat-ask {
  justify-self: end;
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 1rem;
  background: var(--ui-muted);
}
.chat-next {
  justify-self: start;
}
</style>
