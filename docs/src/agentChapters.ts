// The Agent UI guide (vael-agent), chapter by chapter: each section is a heading, a sentence or two,
// a snippet or a live demo from agent-demos. The words live in the locales under agentDocs.chapters.<id>.
export interface AgentChapter {
  id: string
  routeName: string
  path: string
  /** `code`: a snippet shown under the section's words, before its demo. */
  sections: { id: string; demo?: string; code?: string }[]
}

/** The shared file every chapter builds on. */
export const CATALOG_FILE = `// shared/catalog.ts: imported by your server and your page
import { defineCatalog } from 'vael-agent'

export const catalog = defineCatalog({
  sources: {
    bookings: {
      description: 'One row per stay.',
      fields: {
        id: 'text',
        guest: 'text',
        room: ['Garden 1', 'Garden 2', 'Sea view', 'Loft'],
        status: ['pending', 'confirmed'],
        checkIn: 'date',
        checkOut: 'date',
      },
    },
  },
  actions: {
    confirmBooking: 'Confirms a pending booking. Values: id.',
  },
})`

export const SERVER_FILE = `// server/chat.ts: your chat endpoint (TanStack AI here; any library works)
import { chat, toolDefinition } from '@tanstack/ai'
import { catalog } from '../shared/catalog'

export async function reply(messages) {
  // The chat's screens so far, so the model can change one.
  const calls = messages
    .flatMap((m) => m.toolCalls ?? [])
    .filter((c) => c.function.name === 'render_a2ui')
    .map((c) => c.function.arguments)

  const renderScreen = toolDefinition(catalog.tool).server((args) => {
    const result = catalog.check(args, { previous: calls })
    calls.push(args)
    return result
  })

  return chat({
    adapter,
    messages,
    systemPrompts: [await catalog.prompt({ locale: 'en' })],
    tools: [renderScreen],
  })
}`

export const PAGE_FILE = `<template>
  <AgentScreen :catalog="catalog" :args="calls" :data="{ bookings }" @action="save" />
</template>

<script setup lang="ts">
import { AgentScreen } from 'vael-agent'
import { catalog } from '../shared/catalog'

// Every render_a2ui call's arguments up to this one.
defineProps<{ calls: string[] }>()

// The rows your page already loads, with your API's permission checks.
const { data: bookings } = useBookings()

async function save(name: string, values: Record<string, any>) {
  if (name === 'confirmBooking') await api.confirmBooking(values.id)
}
</script>`

export const AGENT_CHAPTERS: AgentChapter[] = [
  {
    id: 'start',
    routeName: 'agent-start',
    path: '/agent/start/',
    sections: [
      { id: 'install', code: 'pnpm add vael-agent' },
      { id: 'describe', code: CATALOG_FILE },
      { id: 'server', code: SERVER_FILE },
      { id: 'page', code: PAGE_FILE },
      {
        id: 'vapor',
        code: `// In a Vapor component
import { AgentScreen } from 'vael-agent/vapor'`,
      },
      { id: 'lazy' },
      {
        id: 'devtools',
        code: `<!-- App.vue -->
<template>
  <RouterView />
  <AgentDevtools />
</template>

<script setup lang="ts">
import { AgentDevtools } from 'vael-agent/devtools'
</script>`,
      },
    ],
  },
  {
    id: 'data',
    routeName: 'agent-data',
    path: '/agent/data/',
    sections: [
      {
        id: 'sources',
        code: `sources: {
  bookings: {
    description: 'One row per stay.',
    fields: {
      guest: 'text',
      nights: 'number',
      room: ['Garden 1', 'Garden 2', 'Sea view', 'Loft'],
      checkIn: 'date',
    },
  },
},`,
      },
      {
        id: 'mine',
        code: `// shared/catalog.ts
fields: { guest: 'text', checkIn: 'date', mine: 'boolean' },

// On the page
const rows = computed(() => bookings.value?.map((b) => ({ ...b, mine: b.hostId === me.id })))`,
      },
      {
        id: 'rows',
        code: `<AgentScreen
  :catalog="catalog"
  :args="calls"
  :data="{
    bookings,
    rooms: () => api.get('/api/rooms'),
  }"
/>`,
      },
      { id: 'loading' },
      { id: 'live', demo: 'data/01-Filters' },
      {
        id: 'large',
        code: `:data="{
  bookings: ({ where }) => api.get('/api/bookings', { params: where }),
}"`,
      },
    ],
  },
  {
    id: 'actions',
    routeName: 'agent-actions',
    path: '/agent/actions/',
    sections: [
      {
        id: 'define',
        code: `actions: {
  confirmBooking: 'Confirms a pending booking. Values: id.',
  changeStay: "Changes a booking's dates. Values: id, checkIn, checkOut.",
},`,
      },
      {
        id: 'handler',
        code: `async function save(name: string, values: Record<string, any>) {
  if (name === 'confirmBooking') {
    await api.confirmBooking(values.id)
    toast('Booking confirmed', {
      action: { label: 'Undo', onClick: () => api.unconfirmBooking(values.id) },
    })
  }
}`,
      },
      { id: 'undo', demo: 'actions/01-Undo' },
      { id: 'settings', demo: 'actions/02-Settings' },
    ],
  },
  {
    id: 'components',
    routeName: 'agent-components',
    path: '/agent/components/',
    sections: [
      {
        id: 'define',
        code: `components: {
  RoomCalendar: {
    description: "One room's bookings on a calendar, with drag to move a stay.",
    props: {
      room: 'text',
      view: ['week', 'month'],
      weeks: { type: 'number', min: 1, max: 8, description: 'How many weeks to show.' },
    },
    required: ['room'],
  },
},`,
      },
      {
        id: 'pass',
        code: `<AgentScreen
  :catalog="catalog"
  :args="calls"
  :data="{ bookings }"
  :components="{ RoomCalendar }"
/>`,
      },
      { id: 'live', demo: 'components/01-AppComponent' },
      { id: 'props' },
    ],
  },
  {
    id: 'charts',
    routeName: 'agent-charts',
    path: '/agent/charts/',
    sections: [
      {
        id: 'setup',
        code: `sources: {
  stays: {
    description: 'Past stays, one row each, for reports.',
    fields: { room: ['Garden 1', 'Sea view', 'Loft'], checkIn: 'date', nights: 'number', total: 'money' },
  },
},`,
      },
      { id: 'columns', demo: 'charts/01-Columns' },
      { id: 'lines', demo: 'charts/02-Lines' },
      { id: 'ranking', demo: 'charts/03-Ranking' },
      { id: 'timeline', demo: 'charts/04-Timeline' },
      {
        id: 'colours',
        code: `/* Your stylesheet: a single series, then the order for several */
.ui-chart {
  --ui-chart-1: var(--ui-primary);
  --ui-chart-2: #f47230;
}
/* A timeline's bars */
.a2-canvas {
  --a2-accent: var(--ui-primary);
}`,
      },
    ],
  },
  {
    id: 'chat',
    routeName: 'agent-chat',
    path: '/agent/chat/',
    sections: [
      { id: 'inline', demo: 'chat/01-InlineCard' },
      {
        id: 'change',
        code: `<AgentScreen
  v-for="(_, i) in calls"
  :key="i"
  :catalog="catalog"
  :args="calls.slice(0, i + 1)"
  :data="{ bookings }"
/>`,
      },
      { id: 'expand' },
      { id: 'fold' },
    ],
  },
  {
    id: 'api',
    routeName: 'agent-api',
    path: '/agent/api/',
    sections: [
      {
        id: 'defineCatalog',
        code: `defineCatalog({
  sources: { [name]: { description: string, fields: { [field]: kind } } },
  actions?: { [name]: string },
  components?: { [name]: { description: string, props: { [prop]: kind }, required?: string[] } },
  instructions?: string,
})

// kind: 'text' | 'number' | 'boolean' | 'date' | 'money' | 'percent' | ['a list', 'of values']
// A prop also takes { type: kind, description?: string, min?, max? }`,
      },
      {
        id: 'tool',
        code: `catalog.tool // { name: 'render_a2ui', description, inputSchema }`,
      },
      {
        id: 'check',
        code: `await catalog.check(args, { previous: calls })
// { ok: true }
// { ok: false, errors: ['"Tabel" (t1) is not in the catalog. …'] }`,
      },
      {
        id: 'prompt',
        code: `await catalog.prompt({ locale: 'en' }) // today defaults to the server's date`,
      },
      {
        id: 'AgentScreen',
        code: `<AgentScreen
  :catalog="catalog"
  :args="calls"
  :data="{ bookings }"
  :components="{ RoomCalendar }"
  @action="save"
/>`,
      },
      {
        id: 'AgentDevtools',
        code: `import { AgentDevtools } from 'vael-agent/devtools'`,
      },
    ],
  },
  {
    id: 'how',
    routeName: 'agent-how',
    path: '/agent/how-it-works/',
    sections: [
      { id: 'standards' },
      { id: 'catalog' },
      { id: 'checks' },
      { id: 'render' },
      { id: 'safety' },
      { id: 'limits' },
    ],
  },
]
