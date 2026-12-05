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
