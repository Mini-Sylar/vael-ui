<template>
  <div class="frame">
    <div ref="os" class="os" :style="osStyle" @keydown.esc="back()">
      <!-- The status line: back, where you are, and the time. -->
      <header class="status">
        <span class="where">
          <Button
            v-if="stack.length > 1"
            variant="ghost"
            size="sm"
            icon
            aria-label="Back"
            class="back"
            @click="back()"
          >
            <PhArrowLeft />
          </Button>
          <Logo v-else :size="14" />
          <AnimatedText class="trail" :value="trail" />
        </span>
        <span v-tooltip="today" class="clock" tabindex="0">{{ time }}</span>
      </header>

      <!-- The layers: what you open comes forward, and everything before it goes back in depth. -->
      <div class="layers">
        <div
          v-for="(view, i) in stack"
          :key="keyOf(view)"
          v-animate:layer="{
            initial: { opacity: 0, scale: '1.18' },
            exit: { opacity: 0, scale: '1.18' },
            spring: 'gentle',
            animate: depthOf(i),
          }"
          class="layer"
          :data-depth="stack.length - 1 - i"
          :inert="i < stack.length - 1"
        >
          <!-- Home: an endless canvas. Rows wrap up and down, each row wraps left and right. -->
          <div
            v-if="view.kind === 'home'"
            :ref="(el) => (spine = el as HTMLElement | null)"
            class="spine"
            role="region"
            aria-roledescription="canvas"
            aria-label="Vael. Arrow keys move, Enter opens."
            tabindex="0"
            @keydown="onCanvasKey"
          >
            <section
              v-for="(row, r) in rows"
              :key="row.id"
              v-animate="{ animate: ROW_LOOK, progress: () => spineWheel.progressOf(r, 2) }"
              class="row"
              :aria-label="row.label"
              @pointerdown="r !== rowIndex && spineWheel.goTo(r)"
            >
              <h3 class="row-head">
                <Button
                  variant="ghost"
                  class="row-label"
                  :tabindex="r === rowIndex ? 0 : -1"
                  :aria-label="`Open ${row.label}`"
                  @click="push({ kind: 'category', id: row.id })"
                >
                  {{ row.label }}
                  <PhCaretRight :size="18" class="door" />
                </Button>
              </h3>
              <Strip
                :ref="(s) => (strips[r] = s as StripApi | null)"
                v-model:index="cols[r]!"
                class="row-strip"
                :items="row.items"
                :label="row.label"
                :active="r === rowIndex"
                @open="open"
              >
                <template #default="{ item, current, choose }">
                  <Card
                    as="button"
                    tabindex="-1"
                    class="item"
                    :ui="{ body: { style: itemBody } }"
                    :data-tone="item.tone"
                    :data-current="current || undefined"
                    :aria-label="item.title"
                    @click="choose()"
                  >
                    <span class="faces" :data-back="flipped.has(item.id) || undefined">
                      <span class="face">
                        <!-- start -->
                        <template v-if="item.id === 'mail'">
                          <AnimatedNumber class="big" :value="unread" />
                          <span class="caption">new messages</span>
                        </template>
                        <template v-else-if="item.id === 'calendar'">
                          <span class="big">{{ new Date(now).getDate() }}</span>
                          <span class="caption">{{ weekday }}</span>
                        </template>
                        <template v-else-if="item.id === 'backup'">
                          <span class="line">holiday-photos.zip</span>
                          <Progress :value="copied" aria-label="Backing up" />
                          <span class="caption">{{ copied }}% copied</span>
                        </template>
                        <Progress
                          v-else-if="item.id === 'focus'"
                          type="circle"
                          :value="focus"
                          aria-label="Focus"
                          class="ring"
                        />
                        <!-- people -->
                        <template v-else-if="item.person">
                          <Avatar :name="item.person" size="lg" class="face-avatar" />
                          <span class="caption">{{ item.sub }}</span>
                        </template>
                        <!-- today -->
                        <template v-else-if="item.at">
                          <span class="at">{{ item.at }}</span>
                          <span class="line">{{ item.sub }}</span>
                        </template>
                        <!-- music -->
                        <template v-else-if="item.track">
                          <span class="caption">{{ item.sub }}</span>
                          <Progress
                            v-if="item.id === playing"
                            :value="played"
                            aria-label="Playing"
                            class="playing"
                          />
                        </template>
                        <!-- ask -->
                        <form
                          v-else-if="item.id === 'ask-field'"
                          class="ask"
                          @submit.prevent="pin(query)"
                          @keydown.stop
                          @pointerdown.stop
                          @click.stop
                        >
                          <Input
                            v-model="query"
                            variant="plain"
                            class="ask-field"
                            placeholder="what do you want?"
                            aria-label="What do you want to do?"
                          />
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            icon
                            :disabled="!query.trim()"
                            aria-label="Pin it"
                          >
                            <PhArrowUp weight="bold" />
                          </Button>
                        </form>
                        <span v-else-if="item.idea" class="idea">{{ item.title }}</span>
                        <!-- look -->
                        <span
                          v-else-if="item.swatch"
                          class="swatch"
                          :style="{ background: item.swatch }"
                          :data-on="accent === item.swatch || undefined"
                        />
                        <span
                          v-else-if="item.id === 'glass'"
                          class="control"
                          @keydown.stop
                          @pointerdown.stop
                          @click.stop
                        >
                          <Slider v-model="glass" :min="0" :max="100" aria-label="Glass" />
                        </span>
                        <span
                          v-else-if="item.id === 'live' || item.id === 'tinted'"
                          class="control"
                          @keydown.stop
                          @pointerdown.stop
                          @click.stop
                        >
                          <Switch
                            v-if="item.id === 'live'"
                            v-model="live"
                            :aria-label="item.title"
                          />
                          <Switch v-else v-model="accentTiles" :aria-label="item.title" />
                        </span>
                        <component :is="item.icon" v-else-if="item.icon" :size="30" />
                        <span v-if="!item.idea" class="tile-label">{{ item.title }}</span>
                      </span>
                      <span class="face back-face" aria-hidden="true">
                        <span class="line">{{ item.back }}</span>
                        <span class="tile-label">{{ item.title }}</span>
                      </span>
                    </span>
                  </Card>
                </template>
              </Strip>
            </section>
          </div>

          <!-- A category: its row's label opens the whole of it as a panorama, in front of the canvas. -->
          <Panorama
            v-else-if="view.kind === 'category'"
            :title="view.id"
            :sections="SECTIONS[view.id]!"
          >
            <!-- start -->
            <template #apps>
              <ul v-hover-indicator="HIGHLIGHT" class="names">
                <li v-for="item in rowOf('start').items" :key="item.id">
                  <Button variant="ghost" block class="name-row" @click="open(item)">
                    <span class="who">
                      <span class="glyph" :data-tone="item.tone">{{ item.title[0] }}</span>
                      <span>
                        <b>{{ item.title.toLowerCase() }}</b>
                        <small>{{ item.back }}</small>
                      </span>
                    </span>
                  </Button>
                </li>
              </ul>
            </template>
            <template #pinned>
              <ul v-if="pinned.length" class="feed">
                <li v-for="item in pinned" :key="item.id">
                  <span>{{ item.title }}</span>
                  <small>{{ item.back?.toLowerCase() }}</small>
                </li>
              </ul>
              <p v-else class="empty">nothing pinned yet. ask for something and it lands here.</p>
            </template>

            <!-- people -->
            <template #all>
              <ul v-scroll-mask v-hover-indicator="HIGHLIGHT" class="names scroll">
                <template v-for="group in byLetter" :key="group.letter">
                  <li class="letter" aria-hidden="true">{{ group.letter }}</li>
                  <li v-for="p in group.people" :key="p.name">
                    <Button variant="ghost" block class="name-row" @click="openPerson(p.name)">
                      <span class="who">
                        <Avatar :name="p.name" />
                        <span>
                          <b>{{ p.name.toLowerCase() }}</b>
                          <small>{{ p.role }}</small>
                        </span>
                      </span>
                    </Button>
                  </li>
                </template>
              </ul>
            </template>
            <template #new>
              <ul class="feed">
                <li v-for="p in people" :key="p.name">
                  <b>{{ p.name }}</b>
                  <span>{{ p.news }}</span>
                  <small>{{ p.when }}</small>
                </li>
              </ul>
            </template>
            <template #favourites>
              <div class="favourites">
                <Card
                  v-for="p in people.slice(0, 4)"
                  :key="p.name"
                  as="button"
                  class="item fav"
                  :ui="{ body: { style: itemBody } }"
                  :aria-label="p.name"
                  @click="openPerson(p.name)"
                >
                  <span class="face">
                    <Avatar :name="p.name" size="lg" class="face-avatar" />
                    <span class="tile-label">{{ p.name.split(' ')[0]!.toLowerCase() }}</span>
                  </span>
                </Card>
              </div>
            </template>

            <!-- today -->
            <template #agenda>
              <ul v-hover-indicator="HIGHLIGHT" class="names">
                <li v-for="item in rowOf('today').items" :key="item.id">
                  <Button
                    variant="ghost"
                    block
                    class="name-row"
                    :disabled="!item.with"
                    @click="item.with && openPerson(item.with)"
                  >
                    <span class="who">
                      <span class="time">{{ item.at }}</span>
                      <span>
                        <b>{{ item.title.toLowerCase() }}</b>
                        <small>{{ item.with ? `with ${item.with}` : 'on your own' }}</small>
                      </span>
                    </span>
                  </Button>
                </li>
              </ul>
            </template>
            <template #tomorrow>
              <ul class="feed">
                <li v-for="t in tomorrow" :key="t.text">
                  <span>{{ t.text }}</span>
                  <small>{{ t.at }}</small>
                </li>
              </ul>
            </template>

            <!-- music -->
            <template #playing>
              <div class="now">
                <span class="cover" :data-tone="playingItem.tone" aria-hidden="true">
                  <PhMusicNotes :size="56" />
                </span>
                <b class="now-title">{{ playingItem.title.toLowerCase() }}</b>
                <Button variant="ghost" class="link" @click="openPerson(playingItem.sub!)">
                  {{ playingItem.sub }}
                </Button>
                <Progress :value="played" aria-label="Played" />
              </div>
            </template>
            <template #tracks>
              <ul v-hover-indicator="HIGHLIGHT" class="names">
                <li v-for="item in tracks" :key="item.id">
                  <Button
                    variant="ghost"
                    block
                    class="name-row"
                    :aria-current="item.id === playing || undefined"
                    @click="playing = item.id"
                  >
                    <span class="who">
                      <span class="glyph" :data-tone="item.tone">
                        <PhPlay v-if="item.id !== playing" weight="fill" :size="14" />
                        <PhPause v-else weight="fill" :size="14" />
                      </span>
                      <span>
                        <b>{{ item.title.toLowerCase() }}</b>
                        <small>{{ item.sub }}</small>
                      </span>
                    </span>
                  </Button>
                </li>
              </ul>
            </template>
            <template #artists>
              <ul v-hover-indicator="HIGHLIGHT" class="names">
                <li v-for="item in tracks" :key="item.id">
                  <Button variant="ghost" block class="name-row" @click="openPerson(item.sub!)">
                    <span class="who">
                      <Avatar :name="item.sub!" />
                      <b>{{ item.sub!.toLowerCase() }}</b>
                    </span>
                  </Button>
                </li>
              </ul>
            </template>

            <!-- ask -->
            <template #ask>
              <form class="ask wide" @submit.prevent="pin(query)">
                <Input
                  v-model="query"
                  variant="plain"
                  class="ask-field"
                  placeholder="what do you want?"
                  aria-label="What do you want to do?"
                />
                <Button
                  type="submit"
                  variant="primary"
                  icon
                  :disabled="!query.trim()"
                  aria-label="Pin it"
                >
                  <PhArrowUp weight="bold" :size="16" />
                </Button>
              </form>
            </template>
            <template #ideas>
              <ul v-hover-indicator="HIGHLIGHT" class="names">
                <li v-for="item in rowOf('ask').items.filter((i) => i.idea)" :key="item.id">
                  <Button variant="ghost" block class="name-row" @click="pin(item.title)">
                    <b>{{ item.title }}</b>
                  </Button>
                </li>
              </ul>
            </template>

            <!-- look -->
            <template #accent>
              <div class="swatches">
                <Button
                  v-for="a in accents"
                  :key="a.value"
                  variant="ghost"
                  class="swatch-pick"
                  :aria-pressed="accent === a.value"
                  @click="accent = a.value"
                >
                  <span class="pick">
                    <span
                      class="swatch"
                      :style="{ background: a.value }"
                      :data-on="accent === a.value || undefined"
                    />
                    <small>{{ a.label.toLowerCase() }}</small>
                  </span>
                </Button>
              </div>
            </template>
            <template #tiles>
              <div class="settings">
                <Field label="live tiles" label-placement="start">
                  <Switch v-model="live" />
                </Field>
                <Field label="tiles in the accent" label-placement="start">
                  <Switch v-model="accentTiles" />
                </Field>
                <Field label="glass">
                  <Slider v-model="glass" :min="0" :max="100" />
                </Field>
              </div>
            </template>
          </Panorama>

          <!-- A person: how to reach them, what they've been up to, and your history. -->
          <Panorama
            v-else-if="view.kind === 'person'"
            :title="view.name.toLowerCase()"
            :sections="[
              { name: 'profile' },
              { name: 'new', label: 'what’s new' },
              { name: 'history' },
            ]"
          >
            <template #profile>
              <div class="hero">
                <Avatar :name="view.name" size="lg" class="hero-avatar" />
                <span>
                  <b>{{ personOf(view.name).role }}</b>
                  <small>{{ personOf(view.name).city }}</small>
                </span>
              </div>
              <ul v-hover-indicator="HIGHLIGHT" class="actions">
                <li v-for="a in actionsOf(view.name)" :key="a.label">
                  <Button variant="ghost" block class="action">
                    <b>{{ a.label }}</b>
                    <small>{{ a.detail }}</small>
                  </Button>
                </li>
              </ul>
            </template>
            <template #new>
              <ul class="feed">
                <li v-for="post in postsOf(view.name)" :key="post.text">
                  <span>{{ post.text }}</span>
                  <small>{{ post.when }}</small>
                </li>
              </ul>
            </template>
            <template #history>
              <ul class="thread">
                <li v-for="m in threadOf(view.name)" :key="m.text" :data-mine="m.mine || undefined">
                  {{ m.text }}
                </li>
              </ul>
              <form class="ask wide" @submit.prevent="reply = ''">
                <Input
                  v-model="reply"
                  variant="plain"
                  class="ask-field"
                  :placeholder="`text ${view.name.split(' ')[0]!.toLowerCase()}`"
                  :aria-label="`Text ${view.name}`"
                />
                <Button
                  type="submit"
                  variant="primary"
                  icon
                  :disabled="!reply.trim()"
                  aria-label="Send"
                >
                  <PhArrowUp weight="bold" :size="16" />
                </Button>
              </form>
            </template>
          </Panorama>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  markRaw,
  nextTick,
  onScopeDispose,
  reactive,
  shallowRef,
  useTemplateRef,
  type Component,
} from 'vue'
import {
  AnimatedNumber,
  AnimatedText,
  Avatar,
  Button,
  Card,
  Field,
  Input,
  Progress,
  Slider,
  Switch,
  useWheel,
  vHoverIndicator,
  vScrollMask,
  vTooltip,
} from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import {
  PhArrowLeft,
  PhArrowUp,
  PhCaretRight,
  PhMusicNotes,
  PhPause,
  PhPlay,
  PhNotePencil,
  PhSparkle,
  PhSun,
} from '@phosphor-icons/vue'
import Logo from '../../components/Logo.vue'
import Panorama from './vael/Panorama.vue'
import Strip from './vael/Strip.vue'

type View = { kind: 'home' } | { kind: 'category'; id: string } | { kind: 'person'; name: string }
interface Item {
  id: string
  title: string
  sub?: string
  back?: string
  tone?: 'accent' | 'ink' | 'deep'
  icon?: Component
  person?: string
  at?: string
  with?: string
  track?: boolean
  idea?: boolean
  swatch?: string
}
interface StripApi {
  step: (n: number) => void
  goTo: (i: number, options?: { animate?: boolean }) => void
}

const people = [
  {
    name: 'Alex Morgan',
    role: 'Finance lead',
    city: 'Lisbon',
    news: 'is waiting on the Q3 report',
    when: '5 min ago',
  },
  {
    name: 'Sam Taylor',
    role: 'Organiser',
    city: 'Porto',
    news: 'moved the offsite to the 24th',
    when: '20 min ago',
  },
  {
    name: 'Riley Chen',
    role: 'Design',
    city: 'Lisbon',
    news: 'shared “Agenda, draft 3”',
    when: '1 hour ago',
  },
  {
    name: 'Jordan Lee',
    role: 'Engineering',
    city: 'Sintra',
    news: 'is in Lisbon until Friday',
    when: 'yesterday',
  },
  {
    name: 'Casey Park',
    role: 'Finance',
    city: 'Porto',
    news: 'signed off the Q3 budget',
    when: 'Monday',
  },
]
const personOf = (name: string) => people.find((p) => p.name === name) ?? people[0]!
const byLetter = computed(() => {
  const groups = new Map<string, typeof people>()
  for (const p of [...people].sort((a, b) => a.name.localeCompare(b.name))) {
    const letter = p.name[0]!.toLowerCase()
    groups.set(letter, [...(groups.get(letter) ?? []), p])
  }
  return [...groups].map(([letter, list]) => ({ letter, people: list }))
})
const actionsOf = (name: string) => [
  { label: 'call mobile', detail: '+351 912 000 481' },
  { label: 'text', detail: 'last message 5 min ago' },
  { label: 'send email', detail: `${name.split(' ')[0]!.toLowerCase()}@example.com` },
  { label: 'map home address', detail: personOf(name).city },
]
const postsOf = (name: string) => [
  { text: personOf(name).news, when: personOf(name).when },
  { text: 'added 12 photos to “Offsite, day one”', when: 'yesterday' },
  { text: 'is now in the Planning group', when: 'last week' },
]
const threadOf = (name: string) => [
  { text: `Hi ${name.split(' ')[0]}, the numbers are on page 4.`, mine: true },
  { text: 'Thanks! Can we go over them at 16:00?', mine: false },
  { text: 'Works for me.', mine: true },
]

// The canvas: one row per category, Media Center style. Every row wraps, and so does the spine.
const accents = [
  { label: 'Ember', value: '#ff5b14' },
  { label: 'Lime', value: '#a4c400' },
  { label: 'Cobalt', value: '#0050ef' },
  { label: 'Magenta', value: '#d80073' },
  { label: 'Teal', value: '#00aba9' },
]
const rows = reactive([
  {
    id: 'start',
    label: 'start',
    items: [
      { id: 'mail', title: 'Mail', back: 'Alex Morgan: the Q3 report', tone: 'accent' },
      { id: 'calendar', title: 'Calendar', back: '10:00 design review' },
      { id: 'backup', title: 'Backup', back: 'Archive disk, every week', tone: 'ink' },
      { id: 'focus', title: 'Focus', back: '25 min left' },
      { id: 'weather', title: 'Weather', back: '18° and clear', icon: markRaw(PhSun) },
      { id: 'notes', title: 'Notes', back: '3 notes', icon: markRaw(PhNotePencil), tone: 'ink' },
    ] as Item[],
  },
  {
    id: 'people',
    label: 'people',
    items: people.map<Item>((p) => ({
      id: `p:${p.name}`,
      title: p.name.toLowerCase(),
      sub: p.news,
      person: p.name,
    })),
  },
  {
    id: 'today',
    label: 'today',
    items: [
      {
        id: 't1',
        title: 'Design review',
        at: '10:00',
        sub: 'Design review, room 4',
        with: 'Riley Chen',
      },
      {
        id: 't2',
        title: 'Offsite planning',
        at: '13:30',
        sub: 'Offsite planning with Sam',
        with: 'Sam Taylor',
      },
      {
        id: 't3',
        title: 'Q3 report due',
        at: '16:00',
        sub: 'Q3 report to Alex',
        tone: 'accent',
        with: 'Alex Morgan',
      },
      { id: 't4', title: 'Gym', at: '18:30', sub: 'Gym, then home' },
      { id: 't5', title: 'Dinner', at: '20:00', sub: 'Dinner with Riley', with: 'Riley Chen' },
    ] as Item[],
  },
  {
    id: 'music',
    label: 'music',
    items: [
      { id: 'm1', title: 'Low tide', sub: 'Riley Chen', track: true, tone: 'deep' },
      { id: 'm2', title: 'Night trains', sub: 'Casey Park', track: true, tone: 'accent' },
      { id: 'm3', title: 'Paper moon', sub: 'Sam Taylor', track: true, tone: 'ink' },
      { id: 'm4', title: 'Slow light', sub: 'Jordan Lee', track: true },
      { id: 'm5', title: 'Harbour', sub: 'Alex Morgan', track: true, tone: 'deep' },
      { id: 'm6', title: 'All tracks', icon: markRaw(PhMusicNotes) },
    ] as Item[],
  },
  {
    id: 'ask',
    label: 'ask',
    items: [
      { id: 'ask-field', title: 'Ask' },
      { id: 'i1', title: 'back up my photos', idea: true },
      { id: 'i2', title: 'plan the offsite', idea: true },
      { id: 'i3', title: 'send the q3 report to alex', idea: true },
      { id: 'i4', title: 'play something calm', idea: true },
    ] as Item[],
  },
  {
    id: 'look',
    label: 'look',
    items: [
      ...accents.map<Item>((a) => ({ id: `a:${a.value}`, title: a.label, swatch: a.value })),
      { id: 'glass', title: 'Glass' },
      { id: 'live', title: 'Live tiles' },
      { id: 'tinted', title: 'Tiles in the accent' },
    ] as Item[],
  },
])
const rowOf = (id: string) => rows.find((r) => r.id === id)!
// Each row's panorama: the sections its label opens onto.
const SECTIONS: Record<string, { name: string; label?: string }[]> = {
  start: [{ name: 'apps' }, { name: 'pinned' }],
  people: [{ name: 'all' }, { name: 'new', label: 'what’s new' }, { name: 'favourites' }],
  today: [{ name: 'agenda' }, { name: 'tomorrow' }],
  music: [{ name: 'playing', label: 'now playing' }, { name: 'tracks' }, { name: 'artists' }],
  ask: [{ name: 'ask' }, { name: 'ideas' }],
  look: [{ name: 'accent' }, { name: 'tiles' }],
}
const tomorrow = [
  { text: 'Offsite, day one', at: '09:00 · Sintra' },
  { text: 'Lunch with Casey', at: '12:30' },
  { text: 'Q4 planning', at: '15:00 · room 2' },
]
const pinned = computed(() => rowOf('start').items.filter((i) => i.id.startsWith('pin-')))
const tracks = computed(() => rowOf('music').items.filter((i) => i.track))
const playingItem = computed(
  () => tracks.value.find((t) => t.id === playing.value) ?? tracks.value[0]!,
)

const ROW = 250
const ROW_LOOK = { scale: [0.6, 0.82, 1, 0.82, 0.6], opacity: [0, 0.35, 1, 0.35, 0] }
const rowIndex = shallowRef(0)
const cols = reactive(rows.map(() => 0))
const strips = reactive<(StripApi | null)[]>([])
// Inside the layers' v-for a string ref would be an array: a function ref keeps the element.
const spine = shallowRef<HTMLElement | null>(null)
const spineWheel = useWheel(rowIndex, {
  el: spine,
  count: rows.length,
  size: ROW,
  orientation: 'vertical',
  loop: true,
})
const current = computed(() => rows[rowIndex.value]!.items[cols[rowIndex.value]!]!)
function onCanvasKey(event: KeyboardEvent) {
  const along = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
  if (along) {
    event.preventDefault()
    return strips[rowIndex.value]?.step(along)
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    return open(current.value)
  }
  spineWheel.onKeydown(event)
}

// Opening: a person or people comes forward as a layer; the rest act in place.
function open(item: Item) {
  if (item.person) return openPerson(item.person)
  if (item.id === 'mail') return openPerson('Alex Morgan')
  if (item.swatch) return void (accent.value = item.swatch)
  if (item.idea) return void pin(item.title)
  if (item.with) return openPerson(item.with)
  if (item.track) return void (playing.value = item.id)
  if (item.id === 'm6') return push({ kind: 'category', id: 'music' })
  if (item.id === 'live') return void (live.value = !live.value)
  if (item.id === 'tinted') return void (accentTiles.value = !accentTiles.value)
  if (item.id === 'calendar') return push({ kind: 'category', id: 'today' })
}

// The stack of layers. Each one you open sits in front; the rest step back, one level each.
const stack = reactive<View[]>([{ kind: 'home' }])
const keyOf = (view: View) =>
  view.kind === 'person' ? `person:${view.name}` : view.kind === 'category' ? view.id : 'home'
function depthOf(i: number) {
  const d = stack.length - 1 - i
  return {
    scale: 1 - d * 0.14,
    y: -d * 28,
    // The one just behind stays whole, covered by the front; deeper ones would only bleed through it.
    opacity: d < 2 ? 1 : 0,
  }
}
function push(view: View) {
  if (stack.some((v) => keyOf(v) === keyOf(view))) return
  stack.push(view)
  focusFront()
}
function back() {
  if (stack.length < 2) return
  stack.pop()
  focusFront()
}
// The layers behind go inert, so focus moves to the front one: Escape and the arrows keep working.
const os = useTemplateRef<HTMLElement>('os')
async function focusFront() {
  await nextTick()
  os.value
    ?.querySelector<HTMLElement>('.layer[data-depth="0"] [role="region"]')
    ?.focus({ preventScroll: true })
}
const trail = computed(() =>
  stack
    .map((v) =>
      v.kind === 'home'
        ? `vael · ${rows[rowIndex.value]!.label} · ${current.value.title.toLowerCase()}`
        : v.kind === 'category'
          ? v.id
          : v.name.toLowerCase(),
    )
    .join('  ›  '),
)
const openPerson = (name: string) => push({ kind: 'person', name })

// Live tiles: every couple of seconds one turns over to show its other side.
const live = shallowRef(true)
const flipped = reactive(new Set<string>())
const flippable = rows[0]!.items
const flipTick = setInterval(() => {
  if (!live.value) return flipped.clear()
  const item = flippable[Math.floor(Math.random() * flippable.length)]!
  if (flipped.has(item.id)) flipped.delete(item.id)
  else flipped.add(item.id)
}, 2200)
onScopeDispose(() => clearInterval(flipTick))

// Asking pins a tile to the front of start, and the canvas swings up to show it arrive.
const query = shallowRef('')
const reply = shallowRef('')
let pins = 0
async function pin(text: string) {
  const title = text.trim()
  if (!title) return
  query.value = ''
  rows[0]!.items.unshift({ id: `pin-${++pins}`, title, back: 'Working on it', tone: 'ink' })
  await nextTick()
  spineWheel.goTo(0)
  strips[0]?.goTo(0)
}

// Ticking numbers for the live faces.
const unread = shallowRef(3)
const copied = shallowRef(42)
const focus = shallowRef(60)
const playing = shallowRef('m2')
const played = shallowRef(20)
const tick = setInterval(() => {
  copied.value = copied.value >= 100 ? 0 : copied.value + 2
  focus.value = focus.value <= 0 ? 100 : focus.value - 1
  played.value = played.value >= 100 ? 0 : played.value + 1
  if (Math.random() < 0.08) unread.value++
}, 600)
onScopeDispose(() => clearInterval(tick))

const itemBody = { padding: 0, blockSize: '100%' }
// One highlight glides between a list's rows, instead of each row lighting its own pill.
const HIGHLIGHT = { itemSelector: '.name-row, .action', class: 'metro-hl' }
const accent = shallowRef('#ff5b14')
const accentTiles = shallowRef(true)
const glass = shallowRef(0)

const osStyle = computed(() => ({
  '--signal': accent.value,
  // Glass off, the front layer covers what's behind once it has arrived; on, it frosts over it.
  '--glass-alpha': String(1 - (glass.value / 100) * 0.35),
  '--glass-blur': `${(glass.value / 100) * 8}px`,
  '--tile-accent': accentTiles.value ? accent.value : 'var(--ui-text)',
}))

const now = shallowRef(Date.now())
const clockTick = setInterval(() => (now.value = Date.now()), 1000)
onScopeDispose(() => clearInterval(clockTick))
const time = computed(() =>
  new Date(now.value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
)
const today = computed(() => new Date(now.value).toLocaleDateString([], { dateStyle: 'full' }))
const weekday = computed(() =>
  new Date(now.value).toLocaleDateString([], { weekday: 'long' }).toLowerCase(),
)
</script>

<style scoped>
.os {
  --metro: 'Segoe UI Variable Display', 'Segoe UI', var(--ui-font-family, system-ui), sans-serif;
  --mono: ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  block-size: min(48rem, 88vh);
  overflow: hidden;
  color: var(--ui-text);
  background: var(--ui-background);
  font-family: var(--metro);
  font-size: 13px;
  -webkit-font-smoothing: antialiased;
}
.status {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-block-size: 32px;
  padding: 6px 16px 0;
  font-size: 12px;
}
.where {
  display: flex;
  align-items: center;
  gap: 8px;
}
.trail {
  font-weight: 600;
}
.clock {
  font-family: var(--mono);
  font-variant-numeric: tabular-nums;
  border-radius: 6px;
}

/* Layers: the ones behind recede as the front one arrives over them; glass lets them show through. */
.layers {
  position: relative;
  min-block-size: 0;
}
.layer {
  position: absolute;
  inset: 0;
  transform-origin: 50% 35%;
}
/* Every opened layer keeps its own ground, so going behind never reveals the one under it. */
.layer:not(:first-child) {
  background: rgb(from var(--ui-background) r g b / var(--glass-alpha));
  backdrop-filter: blur(var(--glass-blur));
}
.layer:not([data-depth='0']) {
  pointer-events: none;
}

/* The canvas: rows stacked on a spine that wraps; the focused one sits in the middle. */
.spine {
  position: relative;
  block-size: 100%;
  overflow: hidden;
  outline: none;
  touch-action: pan-x;
}
.spine:focus-visible {
  box-shadow: inset 0 0 0 2px var(--ui-text);
}
.row {
  position: absolute;
  inset-inline: 0;
  inset-block-start: calc(50% - 125px);
  block-size: 250px;
  translate: 0 var(--ui-wheel-distance, 200vh);
  transform-origin: 30% 50%;
}
.row-head {
  position: absolute;
  z-index: 1;
  inset-block-start: 32px;
  inset-inline-start: 20px;
  margin: 0;
  font: inherit;
}
.row-label,
.row-label:hover {
  --ui-button-bg: transparent;
}
.row-label {
  gap: 6px;
  block-size: auto;
  padding: 6px 12px;
  font-size: 52px;
  font-weight: 200;
  line-height: 1;
  letter-spacing: -0.03em;
}
/* Button centres an icon on the capitals; a lowercase word reads centred on its x-height, which `vertical-align: middle` already gives. */
.door {
  translate: 0 0;
  opacity: 0.4;
  transition:
    translate 160ms cubic-bezier(0.23, 1, 0.32, 1),
    opacity 160ms ease;
}
.row-label:hover .door,
.row-label:focus-visible .door {
  opacity: 1;
  translate: 4px 0;
}
.row-strip {
  position: absolute;
  inset-block: 40px 40px;
  inset-inline: 260px 0;
}

/* Items: Metro tiles. The one in focus is lifted and ringed, as Media Center lit its focus. */
.item {
  position: relative;
  overflow: hidden;
  clip-path: inset(0 round 10px);
  inline-size: 100%;
  block-size: 100%;
  padding: 0;
  border-radius: 10px;
  text-align: start;
}
.item[data-current] {
  clip-path: none;
  scale: 1.08;
  box-shadow:
    0 0 0 3px var(--signal),
    0 18px 40px -12px rgb(from var(--signal) r g b / 0.55);
}
.item[data-tone='accent'] {
  background: var(--tile-accent);
  color: #fff;
}
/* Ink inverts in light; in dark it's a raised tile, not a white block. */
.item[data-tone='ink'],
.glyph[data-tone='ink'] {
  background: light-dark(var(--ui-text), rgb(from var(--ui-text) r g b / 0.14));
  color: light-dark(var(--ui-surface), var(--ui-text));
}
.item[data-tone='deep'] {
  background: linear-gradient(160deg, var(--tile-accent), var(--ui-text) 130%);
  color: #fff;
}
.faces {
  display: grid;
  grid-template-rows: 100% 100%;
  block-size: 100%;
  inline-size: 100%;
  overflow: hidden;
  border-radius: 10px;
  transition: transform 700ms cubic-bezier(0.23, 1, 0.32, 1);
}
.faces[data-back] {
  transform: translateY(-100%);
}
.face {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 6px;
  box-sizing: border-box;
  block-size: 100%;
  min-block-size: 0;
  padding: 12px 14px 32px;
}
.back-face {
  justify-content: flex-start;
}
.big {
  font-size: 52px;
  font-weight: 200;
  line-height: 1;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}
.caption {
  font-size: 12px;
  opacity: 0.8;
}
.line {
  font-size: 15px;
  line-height: 1.25;
}
.tile-label {
  position: absolute;
  inset-block-end: 10px;
  inset-inline-start: 14px;
  font-size: 13px;
  font-weight: 600;
}
.ring {
  inline-size: 72px;
  margin-block-end: auto;
}
.face-avatar {
  margin-block-end: auto;
}
.at {
  margin-block-end: auto;
  color: var(--signal);
  font-family: var(--mono);
  font-size: 22px;
}
.item[data-tone='accent'] .at {
  color: #fff;
}
.playing {
  margin-block-start: 4px;
}
.idea {
  font-size: 22px;
  font-weight: 300;
  line-height: 1.15;
}
.swatch {
  inline-size: 56px;
  block-size: 56px;
  margin-block-end: auto;
  border-radius: 10px;
}
.swatch[data-on] {
  box-shadow:
    0 0 0 3px var(--ui-surface),
    0 0 0 5px var(--ui-text);
}
.control {
  display: flex;
  align-items: center;
  margin-block-end: auto;
  padding-block-start: 12px;
}
.control:has(.ui-slider) {
  inline-size: 100%;
}
.ask {
  /* Concentric: the button sits the same inset from every side of the end cap, so its radius is the pill's minus that inset. */
  --inset: 8px;
  box-sizing: border-box;
  display: flex;
  align-self: stretch;
  align-items: center;
  gap: 6px;
  margin-block-end: auto;
  padding: var(--inset) var(--inset) var(--inset) calc(var(--inset) + 6px);
  border-radius: 999px;
  background: var(--fill);
}
.ask.wide .ask-field :deep(input) {
  font-size: 15px;
}
.ask.wide {
  margin: 0;
  background: var(--ui-surface);
  box-shadow: 0 0 0 1px var(--hairline);
}
.ask-field {
  flex: 1 1 0;
  min-inline-size: 0;
  inline-size: 0;
  /* The button sets the pill's height, not the field. */
  block-size: auto;
  min-block-size: 0;
}
.ask-field :deep(input) {
  block-size: auto;
  padding-block: 0;
  font-size: 13px;
  outline: none;
}

/* The layers' panoramas: Metro lists, names large and light. */
.names,
.feed,
.actions,
.thread {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}
b {
  display: block;
  font-weight: 400;
}
small {
  display: block;
  color: var(--ui-text-muted);
  font-size: 12px;
}
.names {
  gap: 2px;
}
.scroll {
  min-block-size: 0;
  overflow-y: auto;
  scrollbar-width: none;
}
.who {
  display: flex;
  align-items: center;
  gap: 14px;
  min-inline-size: 0;
  text-align: start;
}
.name-row,
.action {
  --ui-button-bg: transparent;
  justify-content: start;
  block-size: auto;
  margin-inline: -12px;
  padding: 8px 12px;
  text-align: start;
}
.name-row:hover,
.action:hover {
  --ui-button-bg: transparent;
}
/* Metro's highlight: a square-cornered wash, not a pill. */
.os :deep(.metro-hl) {
  border-radius: 4px;
  background: rgb(from var(--ui-text) r g b / 0.07);
}
.swatch-pick[aria-pressed='true'] {
  --ui-button-bg: var(--fill);
}
.name-row b {
  font-size: 22px;
  font-weight: 300;
  letter-spacing: -0.01em;
}
.letter {
  box-sizing: border-box;
  inline-size: 40px;
  block-size: 40px;
  margin-block: 10px 4px;
  padding: 4px 6px;
  border-radius: 6px;
  background: var(--tile-accent);
  color: #fff;
  font-size: 20px;
  font-weight: 300;
  line-height: 1.6;
}
.feed {
  gap: 18px;
}
.glyph,
.time {
  display: grid;
  flex: none;
  place-items: center;
  inline-size: 40px;
  block-size: 40px;
  border-radius: 6px;
  background: var(--fill);
  font-size: 18px;
  font-weight: 300;
}
.glyph[data-tone='accent'],
.glyph[data-tone='deep'] {
  background: var(--tile-accent);
  color: #fff;
}
.time {
  inline-size: 56px;
  background: none;
  color: var(--signal);
  font-family: var(--mono);
  font-size: 15px;
}
.empty {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 17px;
  font-weight: 300;
}
.now {
  display: grid;
  justify-items: start;
  gap: 10px;
}
.cover {
  display: grid;
  place-items: center;
  inline-size: 200px;
  block-size: 200px;
  border-radius: 10px;
  background: linear-gradient(160deg, var(--tile-accent), var(--ui-text) 130%);
  color: #fff;
}
.now-title {
  font-size: 28px;
  font-weight: 300;
}
.now .ui-progress {
  inline-size: 200px;
}
.link {
  block-size: auto;
  margin-inline: -8px;
  padding: 2px 8px;
  color: var(--signal);
}
.swatches {
  display: grid;
  grid-template-columns: repeat(3, 96px);
  gap: 10px;
}
.swatch-pick {
  block-size: auto;
  padding: 8px;
}
.pick {
  display: grid;
  justify-items: center;
  gap: 6px;
}
.pick .swatch {
  display: block;
  margin: 0;
}
.settings {
  display: grid;
  gap: 18px;
  font-size: 15px;
  max-inline-size: 280px;
}
.feed span {
  display: block;
  font-size: 17px;
  font-weight: 300;
}
.feed b {
  font-weight: 600;
}
.favourites {
  display: grid;
  grid-template-columns: repeat(2, 150px);
  grid-auto-rows: 150px;
  gap: 10px;
}
.hero {
  display: flex;
  align-items: center;
  gap: 16px;
}
.hero-avatar {
  inline-size: 96px;
  block-size: 96px;
  font-size: 28px;
}
.hero b {
  font-size: 20px;
  font-weight: 300;
}
.actions {
  gap: 4px;
}
.action {
  flex-direction: column;
  align-items: start;
}
.action b {
  font-size: 20px;
  font-weight: 300;
}
.action small {
  color: var(--signal);
}
.thread {
  gap: 8px;
}
.thread li {
  justify-self: start;
  max-inline-size: 80%;
  padding: 8px 12px;
  border-radius: 14px;
  background: var(--fill);
  font-size: 14px;
}
.thread li[data-mine] {
  justify-self: end;
  background: var(--tile-accent);
  color: #fff;
}

@media (prefers-reduced-motion: reduce) {
  .faces {
    transition: none;
  }
}
</style>
