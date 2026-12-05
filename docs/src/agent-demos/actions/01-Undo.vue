<template>
  <section class="demo">
    <h3>Confirm a booking and undo it</h3>
    <p class="note">
      Confirm saves the change immediately, and the table’s query runs again without the row. Select
      Undo in the toast to restore it.
    </p>
    <AgentScreen :catalog="catalog" :args="call" :data="{ bookings, settings }" @action="confirm" />
  </section>
</template>

<script setup lang="ts">
import { toast } from 'vael-ui'
import { AgentScreen } from 'vael-agent'
import { bookings, settings } from '../data'
import { catalog } from '../catalog'

// Your app's own save. The screen shows the change because the rows changed.
function confirm(name: string, values: Record<string, any>) {
  const booking = bookings.find((b) => b.id === values.id)
  if (name !== 'confirmBooking' || !booking) return
  booking.status = 'confirmed'
  toast(`Confirmed ${booking.guest}`, {
    action: { label: 'Undo', onClick: () => (booking.status = 'pending') },
  })
}

const call = {
  surfaceId: 'pending',
  queries: [
    {
      path: '/pending',
      source: 'bookings',
      where: { status: 'pending' },
      sort: [{ field: 'checkIn', dir: 'asc' }],
    },
  ],
  components: [
    { id: 'root', component: 'Page', title: 'Pending bookings', children: ['table'] },
    {
      id: 'table',
      component: 'DataTable',
      data: { '@path': '/pending' },
      rowKey: 'id',
      columns: ['guest', 'room', 'actions'],
    },
    { id: 'guest', component: 'TableColumn', field: 'guest', label: 'Guest', fill: true },
    { id: 'room', component: 'TableColumn', field: 'room', label: 'Room' },
    { id: 'actions', component: 'TableColumn', field: 'id', label: '', cellTemplate: 'confirm' },
    {
      id: 'confirm',
      component: 'Button',
      variant: 'ghost',
      size: 'sm',
      text: 'Confirm',
      onClick: { event: { name: 'confirmBooking', context: { id: { '@path': 'id' } } } },
    },
  ],
}
</script>
