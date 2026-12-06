// What the demos' model may use: the data, the actions and one of the app's own components. In your
// app, the server and the page both import this file.
import { defineCatalog } from 'vael-agent'
import { ROOMS } from './data'

export const catalog = defineCatalog({
  sources: {
    bookings: {
      description: 'One row per stay.',
      fields: {
        id: 'text',
        guest: 'text',
        room: ROOMS,
        status: ['pending', 'confirmed', 'checked-in'],
        checkIn: 'date',
        checkOut: 'date',
      },
    },
    stays: {
      description: 'Past stays, one row each, for reports.',
      fields: { id: 'text', room: ROOMS, checkIn: 'date', nights: 'number', total: 'money' },
    },
    settings: {
      description: 'One row: which emails this person gets.',
      fields: { bookings: 'boolean', cancellations: 'boolean', weekly: 'boolean' },
    },
  },
  actions: {
    changeStay: "Changes a booking's dates. Values: id, checkIn, checkOut.",
    confirmBooking: 'Confirms a pending booking. Values: id.',
    setNotifications: 'Changes email settings. Values: only the settings that changed.',
  },
  components: {
    RoomCard: {
      description: "One room's next two weeks: nights booked and the next arrival.",
      props: { room: 'text' },
      required: ['room'],
    },
  },
})
