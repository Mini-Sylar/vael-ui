<template>
  <div class="frame">
    <div class="desk">
      <div ref="screen" class="phone" :class="{ 'in-app': opened && !open }" @keydown.esc="escape">
        <!-- Home: a clock, a weather block, apps and the dock, on the wallpaper. -->
        <div class="home" :inert="open || !!opened">
          <div class="clock">
            <span class="time">09:41</span>
            <span class="date">Thu, 3 December</span>
          </div>
          <Card class="weather">
            <PhCloudSun :size="36" weight="fill" class="sun" />
            <div>
              <p class="temp">18°</p>
              <p class="place">Lisbon · Cloudy</p>
            </div>
            <p class="range">21° / 12°</p>
          </Card>
          <div class="apps">
            <Button
              v-for="app in apps"
              :key="app.name"
              variant="ghost"
              :ui="{ root: 'app' }"
              :motion="false"
              @click="opened = app"
            >
              <span
                v-if="opened !== app"
                v-animate="returning === app ? {} : { layoutId: app.name }"
                :data-app="app.name"
                class="icon"
                :style="{ '--app': app.colour }"
              >
                <component :is="app.icon" :size="26" weight="fill" />
              </span>
              <span v-else class="icon gap" />
              <span class="app-name">{{ app.name }}</span>
            </Button>
          </div>
          <div class="dock">
            <Button
              v-for="app in dock"
              :key="app.name"
              variant="ghost"
              :ui="{ root: 'app' }"
              :motion="false"
              :aria-label="app.name"
              @click="opened = app"
            >
              <span
                v-if="opened !== app"
                v-animate="returning === app ? {} : { layoutId: app.name }"
                :data-app="app.name"
                class="icon"
                :style="{ '--app': app.colour }"
              >
                <component :is="app.icon" :size="26" weight="fill" />
              </span>
              <span v-else class="icon gap" />
            </Button>
          </div>
        </div>

        <!-- An app grows out of its icon: a splash in its colour, then a tall title. -->
        <section
          v-if="opened"
          v-animate="{
            layoutId: returning ? undefined : opened.name,
            onAfterMove: focusBack,
            leave: shrinkHome,
            onAfterLeave: landed,
          }"
          class="page"
          :style="{ '--app': opened.colour }"
          :aria-label="opened.name"
        >
          <span v-animate="{ initial: { opacity: 1 }, delay: 0.12 }" class="splash">
            <component :is="opened.icon" :size="40" weight="fill" />
          </span>
          <header class="page-bar">
            <Button icon variant="ghost" class="back" aria-label="Back" @click="closeApp">
              <PhCaretLeft :size="22" />
            </Button>
            <Button icon variant="ghost" aria-label="Search">
              <PhMagnifyingGlass :size="20" />
            </Button>
          </header>
          <h4 class="page-title">{{ opened.name }}</h4>
          <div v-hover-indicator="'.row'" class="rows">
            <Button
              v-for="row in opened.rows"
              :key="row.title"
              block
              variant="ghost"
              :motion="false"
              :ui="{ root: 'row' }"
            >
              <template #leading>
                <Avatar v-if="row.person" :name="row.title" size="sm" />
                <span v-else class="row-icon" :style="{ background: row.colour ?? opened.colour }">
                  <component :is="row.icon ?? opened.icon" :size="16" weight="fill" />
                </span>
              </template>
              <span class="row-text">
                <span class="row-title">{{ row.title }}</span>
                <span class="row-sub">{{ row.sub }}</span>
              </span>
            </Button>
          </div>
        </section>

        <!-- The quick panel dims and blurs what's under it as it comes down. -->
        <div
          class="scrim"
          :class="{ shown: open }"
          aria-hidden="true"
          v-animate="{ animate: { opacity: () => progress() } }"
          @click="setOpen(false)"
        />

        <!-- Pulled down from the status bar; it follows the finger, and a flick decides. -->
        <div ref="shade" class="shade">
          <div class="panel" :inert="!open">
            <div class="panel-head" data-grab>
              <span class="panel-date">Thu, 3 December</span>
              <Button icon variant="ghost" size="sm" aria-label="Settings">
                <PhGear :size="20" />
              </Button>
            </div>
            <div class="wide">
              <Button
                v-for="tile in wide"
                :key="tile.label"
                v-model:pressed="tile.on"
                :ui="{ root: 'pill' }"
                :motion="false"
              >
                <template #leading>
                  <component :is="tile.icon" :size="22" weight="bold" />
                </template>
                <span class="pill-text">
                  <span class="pill-label">{{ tile.label }}</span>
                  <span class="pill-sub">{{ tile.on ? tile.detail : 'Off' }}</span>
                </span>
              </Button>
            </div>
            <div class="toggles">
              <div v-for="toggle in toggles" :key="toggle.label" class="toggle">
                <Button
                  v-model:pressed="toggle.on"
                  icon
                  :ui="{ root: 'round' }"
                  :aria-label="toggle.label"
                  :motion="false"
                >
                  <component :is="toggle.icon" :size="22" weight="bold" />
                </Button>
                <span class="toggle-label" aria-hidden="true">{{ toggle.label }}</span>
              </div>
            </div>
            <Slider
              v-model="brightness"
              :min="1"
              class="fluid"
              aria-label="Brightness"
              :value-text="(v) => `${v}%`"
            >
              <template #track="{ percents }">
                <span class="fluid-fill" :style="{ inlineSize: `${percents[0] ?? 0}%` }" />
                <PhSun class="fluid-icon" :size="20" weight="fill" aria-hidden="true" />
              </template>
            </Slider>
            <!-- Swipe a notification either way for its actions; Dismiss takes it away. -->
            <SwipeToReveal
              v-for="note in notices"
              :key="note.title"
              v-animate="{ layout: true }"
              class="swipe"
              :ui="{ content: { style: { borderRadius: '26px' } } }"
            >
              <Card class="notice">
                <span class="row-icon" :style="{ background: note.colour }">
                  <component :is="note.icon" :size="16" weight="fill" />
                </span>
                <span class="row-text">
                  <span class="notice-app">{{ note.app }} · {{ note.when }}</span>
                  <span class="row-title">{{ note.title }}</span>
                  <span class="row-sub">{{ note.body }}</span>
                </span>
              </Card>
              <template #leading-actions="{ close }">
                <div class="acts">
                  <Button icon :ui="{ root: 'act' }" aria-label="Reply" @click="close()">
                    <PhArrowBendUpLeft :size="18" weight="bold" />
                  </Button>
                </div>
              </template>
              <template #trailing-actions="{ close }">
                <div class="acts">
                  <Button icon :ui="{ root: 'act' }" aria-label="Snooze" @click="close()">
                    <PhClock :size="18" weight="bold" />
                  </Button>
                  <Button
                    icon
                    :ui="{ root: 'act gone' }"
                    aria-label="Dismiss"
                    @click="notices = notices.filter((n) => n !== note)"
                  >
                    <PhX :size="18" weight="bold" />
                  </Button>
                </div>
              </template>
            </SwipeToReveal>
          </div>
          <!-- Closed, the status bar; open, the handle that pushes it back up. -->
          <Button
            variant="ghost"
            :ui="{ root: 'strip' }"
            :motion="false"
            :aria-label="open ? 'Close quick panel' : 'Open quick panel'"
            :aria-expanded="open"
            data-grab
            @click="setOpen(!open)"
          >
            <span class="status" v-animate="{ animate: { opacity: () => 1 - progress() * 2 } }">
              <span>9:41</span>
              <span class="status-icons">
                <PhCellSignalFull :size="14" weight="fill" />
                <PhWifiHigh :size="14" weight="bold" />
                <PhBatteryHigh :size="16" weight="fill" />
              </span>
            </span>
            <span
              class="handle"
              aria-hidden="true"
              v-animate="{ animate: { opacity: () => progress() * 2 - 1 } }"
            />
          </Button>
        </div>
        <span class="gesture" aria-hidden="true" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, reactive, shallowRef, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import { useElementSize } from '@vueuse/core'
import { Avatar, Button, Card, Slider, SwipeToReveal, useDrag, vHoverIndicator } from 'vael-ui'
import { mapRange, vAnimate } from 'vael-ui/motion'
import {
  PhAirplane,
  PhArrowBendUpLeft,
  PhAlarm,
  PhBatteryHigh,
  PhBell,
  PhBluetooth,
  PhCalendarBlank,
  PhCamera,
  PhCaretLeft,
  PhCellSignalFull,
  PhChatCircle,
  PhClock,
  PhCloudSun,
  PhFlashlight,
  PhFolder,
  PhGear,
  PhImages,
  PhLeaf,
  PhMagnifyingGlass,
  PhMinusCircle,
  PhMusicNotes,
  PhNotePencil,
  PhPhone,
  PhSpeakerHigh,
  PhSun,
  PhWifiHigh,
  PhX,
} from '@phosphor-icons/vue'

// A phone: a home screen, apps that grow from their icons, and a quick panel pulled from the top.
type Row = { title: string; sub: string; person?: boolean; icon?: Component; colour?: string }
type App = { name: string; icon: Component; colour: string; rows: Row[] }
const people = (rows: [string, string][]): Row[] =>
  rows.map(([title, sub]) => ({ title, sub, person: true }))
const apps: App[] = [
  {
    name: 'Calendar',
    icon: PhCalendarBlank,
    colour: '#3e7bfa',
    rows: [
      { title: 'Stand-up', sub: '09:00 · Room 4' },
      { title: 'Design review', sub: '10:30 · Online' },
      { title: 'Lunch with Riley', sub: '13:00 · Harbour Café' },
      { title: 'Gym', sub: '18:00 · Northside' },
    ],
  },
  {
    name: 'Gallery',
    icon: PhImages,
    colour: '#e8457c',
    rows: [
      { title: 'Recents', sub: '1,284 items' },
      { title: 'Lisbon trip', sub: '212 items' },
      { title: 'Screenshots', sub: '96 items' },
    ],
  },
  {
    name: 'Notes',
    icon: PhNotePencil,
    colour: '#f5a524',
    rows: [
      { title: 'Groceries', sub: 'Oat milk, lemons, sourdough' },
      { title: 'Gift ideas', sub: 'Updated yesterday' },
      { title: 'Books to read', sub: '28 Nov' },
    ],
  },
  {
    name: 'Clock',
    icon: PhAlarm,
    colour: '#6b5cf0',
    rows: [
      { title: '06:30', sub: 'Weekdays' },
      { title: '08:00', sub: 'Saturday, Sunday' },
    ],
  },
  {
    name: 'Camera',
    icon: PhCamera,
    colour: '#e5484d',
    rows: [
      { title: 'Photo', sub: '50 MP · 4:3' },
      { title: 'Video', sub: '4K · 60 fps' },
    ],
  },
  {
    name: 'Music',
    icon: PhMusicNotes,
    colour: '#f0505a',
    rows: [
      { title: 'Harbour Lights', sub: 'The Evening Arcade' },
      { title: 'Slow Tide', sub: 'Juniper Atelier' },
      { title: 'Northern Line', sub: 'Fieldnote' },
    ],
  },
  {
    name: 'Files',
    icon: PhFolder,
    colour: '#16a3a3',
    rows: [
      { title: 'Downloads', sub: '38 items' },
      { title: 'Documents', sub: '112 items' },
      { title: 'Audio', sub: '9 items' },
    ],
  },
  {
    name: 'Settings',
    icon: PhGear,
    colour: '#5b6472',
    rows: [
      {
        title: 'Connections',
        sub: 'Wi-Fi · Bluetooth · Flight mode',
        icon: PhWifiHigh,
        colour: '#3e7bfa',
      },
      {
        title: 'Sounds and vibration',
        sub: 'Mode · Ringtone',
        icon: PhSpeakerHigh,
        colour: '#8a5cf0',
      },
      {
        title: 'Notifications',
        sub: 'Status bar · Do not disturb',
        icon: PhBell,
        colour: '#f2763c',
      },
      { title: 'Display', sub: 'Brightness · Eye comfort', icon: PhSun, colour: '#1e9e5a' },
      { title: 'Battery', sub: '86% · About 1 day left', icon: PhBatteryHigh, colour: '#16a3a3' },
    ],
  },
]
const dock: App[] = [
  {
    name: 'Phone',
    icon: PhPhone,
    colour: '#1e9e5a',
    rows: people([
      ['Sam Taylor', 'Mobile · 08:12'],
      ['Riley Chen', 'Missed · Yesterday'],
      ['Jordan Lee', 'Mobile · Tuesday'],
    ]),
  },
  {
    name: 'Messages',
    icon: PhChatCircle,
    colour: '#3e7bfa',
    rows: people([
      ['Sam Taylor', 'See you at six!'],
      ['Riley Chen', 'Sent the photos'],
      ['Alex Morgan', 'Keys are at reception'],
    ]),
  },
]
const opened = shallowRef<App | null>(null)
const returning = shallowRef<App | null>(null)
const focusBack = (el: Element) => el.querySelector<HTMLElement>('.back')?.focus()
// The page lets go of its layoutId first, so it leaves by its own hook, not a morph back.
async function closeApp() {
  returning.value = opened.value
  await nextTick()
  opened.value = null
}
// Closing, the app shows its splash and shrinks into its icon's rounded square, fading as it
// lands so the icon underneath takes over. Opening is the shared-element morph.
function shrinkHome(el: Element, { reducedMotion }: { reducedMotion: boolean }) {
  const page = el as HTMLElement
  const icon = screen.value?.querySelector(`[data-app="${returning.value?.name}"]`)
  if (reducedMotion || !icon) return page.animate({ opacity: [1, 0] }, 150).finished
  const p = page.getBoundingClientRect()
  const i = icon.getBoundingClientRect()
  const s = i.width / p.width
  const dx = i.left + i.width / 2 - (p.left + p.width / 2)
  const dy = i.top + i.height / 2 - (p.top + p.height / 2)
  // A square the page's width, centred, rounded like the icon once scaled down.
  const y = (p.height - p.width) / 2
  const round = (i.width * 0.32) / s
  // The splash covers the page, and its glyph grows as the page shrinks: it lands icon-sized.
  const splash = page.querySelector<HTMLElement>('.splash')
  splash?.animate({ opacity: [0, 1] }, { duration: 70, easing: 'ease-out', fill: 'forwards' })
  splash?.firstElementChild?.animate(
    { scale: [1, 26 / 40 / s] },
    { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' },
  )
  const shrink = page.animate(
    {
      transform: ['none', `translate(${dx}px, ${dy}px) scale(${s})`],
      clipPath: [
        'inset(0px 0px 0px 0px round 36px)',
        `inset(${y}px 0px ${y}px 0px round ${round}px)`,
      ],
    },
    { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' },
  )
  // The fade waits for the shrink to be mostly done, so it lands as the icon, not a ghost.
  const fade = page.animate(
    { opacity: [1, 0] },
    { duration: 170, delay: 210, easing: 'linear', fill: 'forwards' },
  )
  return Promise.all([shrink.finished, fade.finished])
}
// Back home, focus goes to the icon it came from.
function landed() {
  const name = returning.value?.name
  returning.value = null
  screen.value?.querySelector<HTMLElement>(`[data-app="${name}"]`)?.closest('button')?.focus()
}

// The shade rests closed (only the status bar shows); open is the screen's height less that.
const STRIP = 28
const screen = useTemplateRef<HTMLElement>('screen')
const shade = useTemplateRef<HTMLElement>('shade')
const { height } = useElementSize(screen)
const reach = () => Math.max(height.value - STRIP, 1)
const open = shallowRef(false)
const drag = useDrag({
  el: shade,
  axis: 'y',
  handle: '[data-grab]',
  onRelease({ projected }) {
    open.value = projected.y > reach() / 2
    return open.value ? { x: 0, y: reach() } : null
  },
})
const progress = () => mapRange(drag.y.value, [0, reach()], [0, 1])
function setOpen(next: boolean) {
  open.value = next
  if (next) drag.throwTo({ x: 0, y: reach() })
  else drag.reset()
}
function escape() {
  if (open.value) setOpen(false)
  else if (opened.value) closeApp()
}

const wide = reactive([
  { label: 'Wi-Fi', detail: 'Home', icon: PhWifiHigh, on: true },
  { label: 'Bluetooth', detail: 'Buds', icon: PhBluetooth, on: false },
])
const toggles = reactive([
  { label: 'Sound', icon: PhSpeakerHigh, on: true },
  { label: 'Flight mode', icon: PhAirplane, on: false },
  { label: 'Torch', icon: PhFlashlight, on: false },
  { label: 'Do not disturb', icon: PhMinusCircle, on: false },
  { label: 'Power saving', icon: PhLeaf, on: true },
])
const brightness = shallowRef(64)
const notices = shallowRef([
  {
    app: 'Messages',
    when: 'now',
    title: 'Sam Taylor',
    body: 'See you at six! I’ll bring the tickets.',
    icon: PhChatCircle,
    colour: '#3e7bfa',
  },
  {
    app: 'Calendar',
    when: '10:30',
    title: 'Design review',
    body: 'In 15 minutes · Online',
    icon: PhCalendarBlank,
    colour: '#3e7bfa',
  },
])
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.desk {
  display: grid;
  place-items: center;
  block-size: min(46rem, 85vh);
  padding-block: 1.25rem;
  background: var(--ui-background);
}
/* The phone: a black bezel, a rounded screen, and everything clipped to it. */
.phone {
  position: relative;
  inline-size: min(20rem, 100%);
  block-size: 100%;
  overflow: hidden;
  border: 0.5rem solid #0b0b0c;
  border-radius: 2.75rem;
  background:
    radial-gradient(120% 70% at 15% 0%, #8fb8ff 0%, transparent 60%),
    radial-gradient(120% 70% at 100% 100%, #ffb69a 0%, transparent 55%),
    linear-gradient(170deg, #6d7cf6, #b48af2 55%, #f3a6c2);
  box-shadow: 0 24px 60px rgb(0 0 0 / 0.25);
  color: var(--ui-text);
  user-select: none;
}
@media (prefers-color-scheme: dark) {
  .phone {
    border-color: #2a2a2c;
  }
}
.home {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: calc(1.75rem + 1.25rem) 1rem 2rem;
}
.clock {
  display: grid;
  padding-inline: 0.5rem;
  color: #fff;
  text-shadow: 0 1px 8px rgb(0 0 0 / 0.2);
}
.time {
  font-size: 3.5rem;
  font-weight: 300;
  line-height: 1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.date {
  margin-block-start: 0.375rem;
  font-weight: 600;
}
.weather {
  background: color-mix(in oklch, var(--ui-surface) 80%, transparent);
  backdrop-filter: blur(16px);
}
.weather :deep(.ui-card-body) {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem 1.125rem;
}
.sun {
  color: #f5a524;
}
.temp {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.1;
}
.place,
.range {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.range {
  margin-inline-start: auto;
  white-space: nowrap;
  font-weight: 600;
}
.apps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem 0.25rem;
  margin-block-start: 0.5rem;
}
.dock {
  display: flex;
  justify-content: center;
  gap: 1rem;
  margin-block-start: auto;
  padding: 0.625rem 1rem;
  border-radius: 1.75rem;
  background: rgb(255 255 255 / 0.25);
  backdrop-filter: blur(16px);
}
/* An app: a squircle and its name; no button fill, the icon is the target. */
.app {
  flex-direction: column;
  gap: 0.375rem;
  block-size: auto;
  padding: 0.25rem;
  --ui-button-bg: transparent;
}
.app:hover,
.app:active {
  --ui-button-bg: transparent;
}
.icon {
  display: grid;
  place-items: center;
  inline-size: 3.25rem;
  aspect-ratio: 1;
  border-radius: 32%;
  background: linear-gradient(160deg, color-mix(in oklch, var(--app), white 18%), var(--app));
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.15);
  color: #fff;
}
.app:active .icon {
  scale: 0.94;
}
.icon.gap {
  background: rgb(255 255 255 / 0.2);
  box-shadow: none;
}
.app-name {
  color: #fff;
  font-size: 0.6875rem;
  font-weight: 500;
  text-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
}

/* An app page: a tall title leaves the top for reading, the rows within thumb reach. */
.page {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--ui-background);
}
.splash {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  background: var(--app);
  color: #fff;
  opacity: 0;
  pointer-events: none;
}
.page-bar {
  display: flex;
  justify-content: space-between;
  padding: calc(1.75rem + 0.25rem) 0.5rem 0;
}
.page-title {
  margin: 0;
  padding: 3.5rem 1.5rem 1.5rem;
  font-size: 2rem;
  font-weight: 600;
}
.rows {
  display: grid;
  margin-inline: 0.75rem;
  padding: 0.375rem;
  border-radius: 26px;
  background: var(--ui-surface);
}
/* Under the hover indicator, rows keep no fill of their own. */
.row,
.row:hover {
  --ui-button-bg: transparent;
}
.row {
  justify-content: start;
  gap: 0.875rem;
  block-size: auto;
  padding: 0.625rem 0.75rem;
  border-radius: 20px;
  font-weight: 400;
  text-align: start;
}
.row-icon {
  display: grid;
  flex: none;
  place-items: center;
  inline-size: 2rem;
  aspect-ratio: 1;
  border-radius: 50%;
  color: #fff;
}
.row-text {
  display: grid;
  min-inline-size: 0;
}
.row-title {
  font-weight: 600;
  font-size: 0.9375rem;
}
.row-sub {
  overflow: hidden;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.scrim {
  position: absolute;
  inset: 0;
  z-index: 2;
  /* A blurred layer escapes a rounded parent's clip: it rounds to the screen itself. */
  border-radius: 2.25rem;
  background: rgb(0 0 0 / 0.25);
  backdrop-filter: blur(12px);
  opacity: 0;
}
/* Only an open panel's scrim takes a tap, to close it. */
.scrim:not(.shown) {
  pointer-events: none;
}
/* The shade rests above the screen with the status bar showing; it reaches past the top so
   pulling it further shows more panel, never a gap. */
.shade {
  position: absolute;
  inset-inline: 0;
  inset-block-start: calc(-100% - 12rem + 1.75rem);
  z-index: 3;
  display: flex;
  flex-direction: column;
  block-size: calc(100% + 12rem);
  padding-block-start: 12rem;
  pointer-events: none;
}
.shade > * {
  pointer-events: auto;
}
.panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.75rem;
  min-block-size: 0;
  margin-block-start: -12rem;
  padding: calc(12rem + 2.25rem) 0.875rem 0.5rem;
  border-radius: 0 0 2rem 2rem;
  background: color-mix(in oklch, var(--ui-background) 92%, transparent);
  overflow: hidden;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-inline: 0.375rem;
  touch-action: none;
}
.panel-date {
  font-size: 0.8125rem;
  font-weight: 600;
}
.wide {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.pill {
  justify-content: start;
  gap: 0.625rem;
  block-size: 3.5rem;
  padding-inline: 1rem;
  --ui-button-bg: var(--ui-surface);
  color: var(--ui-text);
}
.pill:hover {
  --ui-button-bg: var(--ui-surface);
}
.pill[aria-pressed='true'],
.round[aria-pressed='true'] {
  --ui-button-bg: var(--ui-primary);
  color: #fff;
}
.pill-text {
  display: grid;
  text-align: start;
}
.pill-label {
  font-size: 0.8125rem;
}
.pill-sub {
  font-size: 0.6875rem;
  font-weight: 500;
  opacity: 0.75;
}
.toggles {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.25rem;
  padding: 0.75rem 0.25rem;
  border-radius: 26px;
  background: var(--ui-surface);
}
.toggle {
  display: grid;
  justify-items: center;
  gap: 0.375rem;
}
.round {
  inline-size: 2.75rem;
  block-size: 2.75rem;
  --ui-button-bg: var(--ui-muted);
  color: var(--ui-text);
}
.round:hover {
  --ui-button-bg: var(--ui-muted);
}
.toggle-label {
  font-size: 0.625rem;
  line-height: 1.2;
  text-align: center;
}
/* The fluid brightness bar: a thick pill that fills from the left, no thumb to aim for. */
.fluid {
  --ui-slider-thumb-size: 0px;
  --ui-slider-track: 3rem;
}
.fluid :deep(.ui-slider-track) {
  overflow: hidden;
  border-radius: 999px;
  background: var(--ui-surface);
}
.fluid :deep(.ui-slider-fill) {
  display: none;
}
.fluid :deep(.ui-slider-thumb) {
  inline-size: 1px;
  block-size: 100%;
  border: none;
  background: transparent;
  box-shadow: none;
  outline: none;
}
.fluid:has(:deep(.ui-slider-thumb[data-focus-visible])) :deep(.ui-slider-track) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.fluid-fill {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  min-inline-size: 3rem;
  border-radius: 999px;
  background: var(--ui-primary);
}
.fluid-icon {
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: 0.875rem;
  translate: 0 -50%;
  color: #fff;
  pointer-events: none;
}
.notice :deep(.ui-card-body) {
  display: flex;
  align-items: start;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
}
.swipe {
  border-radius: 26px;
}
.acts {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  block-size: 100%;
  padding-inline: 0.75rem;
}
.act {
  inline-size: 2.75rem;
  block-size: 2.75rem;
  --ui-button-bg: var(--ui-surface);
  color: var(--ui-text);
}
.act:hover {
  --ui-button-bg: var(--ui-muted);
}
.act.gone {
  --ui-button-bg: var(--ui-danger);
  color: #fff;
}
.notice-app {
  color: var(--ui-text-muted);
  font-size: 0.6875rem;
}
/* The status bar, the grab handle when open. */
.strip {
  position: relative;
  flex: none;
  justify-content: stretch;
  block-size: 1.75rem;
  padding: 0;
  border-radius: 0;
  touch-action: none;
  --ui-button-bg: transparent;
}
.strip:hover,
.strip:active {
  --ui-button-bg: transparent;
}
/* The label spans the strip, so the time sits left and the icons right. */
.strip :deep(.ui-button-inner),
.strip :deep(.ui-button-content),
.strip :deep(.ui-button-label) {
  flex: 1;
  inline-size: 100%;
}
.status {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  padding-inline: 1.5rem 1.25rem;
  color: #fff;
  font-size: 0.75rem;
  font-weight: 600;
}
.in-app .status {
  color: var(--ui-text);
}
.status-icons {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.handle {
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: 50%;
  inline-size: 2.5rem;
  block-size: 0.25rem;
  border-radius: 999px;
  background: color-mix(in oklch, var(--ui-text) 35%, transparent);
  translate: -50% -50%;
  opacity: 0;
}
.gesture {
  position: absolute;
  inset-block-end: 0.5rem;
  inset-inline-start: 50%;
  z-index: 4;
  inline-size: 6rem;
  block-size: 0.25rem;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.7);
  translate: -50% 0;
  pointer-events: none;
}
</style>
