// Sample rows for the Agent UI demos: a small hotel's bookings. In your app, these are the rows your
// page already loads from your API. They're reactive, so a screen shows each change.
import { reactive } from 'vue'

const day = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

export const ROOMS = ['Garden 1', 'Garden 2', 'Sea view', 'Loft']

export const bookings = reactive([
  {
    id: 'b1',
    guest: 'Alex Morgan',
    room: 'Garden 1',
    status: 'checked-in',
    checkIn: day(-2),
    checkOut: day(2),
  },
  {
    id: 'b2',
    guest: 'Sam Taylor',
    room: 'Sea view',
    status: 'confirmed',
    checkIn: day(0),
    checkOut: day(4),
  },
  {
    id: 'b3',
    guest: 'Jordan Lee',
    room: 'Loft',
    status: 'pending',
    checkIn: day(1),
    checkOut: day(3),
  },
  {
    id: 'b4',
    guest: 'Riley Chen',
    room: 'Garden 2',
    status: 'confirmed',
    checkIn: day(2),
    checkOut: day(7),
  },
  {
    id: 'b5',
    guest: 'Casey Brooks',
    room: 'Garden 1',
    status: 'pending',
    checkIn: day(3),
    checkOut: day(5),
  },
  {
    id: 'b6',
    guest: 'Morgan Diaz',
    room: 'Sea view',
    status: 'pending',
    checkIn: day(5),
    checkOut: day(9),
  },
  {
    id: 'b7',
    guest: 'Jamie Cole',
    room: 'Loft',
    status: 'confirmed',
    checkIn: day(4),
    checkOut: day(6),
  },
])

export const settings = reactive([{ bookings: true, cancellations: true, weekly: false }])

const RATES: Record<string, number> = {
  'Garden 1': 140,
  'Garden 2': 140,
  'Sea view': 220,
  Loft: 180,
}

// Twelve weeks of past stays, the same on every load: what a report or chart reads.
// A small mixing hash (mulberry32's step): a different, steady number per input.
const noise = (n: number) => {
  let t = (n + 0x6d2b79f5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const stays = Array.from({ length: 140 }, (_, i) => {
  const room = ROOMS[Math.floor(noise(i * 3) * ROOMS.length)]!
  const nights = 1 + Math.floor(noise(i * 3 + 1) * 5)
  // Busier towards now, like a season starting.
  const daysAgo = Math.floor(84 * (1 - Math.sqrt(noise(i * 3 + 2))))
  return { id: `s${i + 1}`, room, checkIn: day(-daysAgo - 1), nights, total: nights * RATES[room]! }
})

/** Every source the demo catalog lists: a screen gets them all, and its queries pick what they read. */
export const sources = { bookings, stays, settings }
