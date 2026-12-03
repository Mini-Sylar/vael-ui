<template>
  <div class="frame">
    <div class="app">
      <header class="top">
        <h3>Start</h3>
        <div class="me">
          <span>Alex Morgan</span>
          <Avatar name="Alex Morgan" size="sm" />
        </div>
      </header>

      <div class="view" @keydown.esc="close">
        <ScrollArea class="scroll" aria-label="Start">
          <div class="hub">
            <section class="tiles" aria-label="Tiles">
              <template v-for="tile in tiles" :key="tile.name">
                <!-- The open tile leaves its place empty, so the others stay where they are. -->
                <div v-if="opened === tile" :class="['tile', 'slot', tile.size]" />
                <Card
                  v-else
                  v-animate="{
                    layoutId: tile.name,
                    onAfterMove: (el: Element) => landed(el, tile),
                  }"
                  as="button"
                  :class="['tile', tile.size]"
                  :style="{ '--tile': tile.colour }"
                  :aria-label="tile.label ?? tile.name"
                  :data-tile="tile.name"
                  @click="open(tile)"
                >
                  <component
                    :is="tile.icon"
                    class="glyph"
                    :size="tile.size === 'small' ? 28 : 36"
                  />
                  <p v-if="tile.live" class="live">{{ tile.live }}</p>
                  <span v-if="tile.count" class="count">{{ tile.count }}</span>
                  <span v-if="tile.size !== 'small'" class="name">{{ tile.name }}</span>
                </Card>
              </template>
            </section>

            <section class="agenda" aria-labelledby="agenda-title">
              <Tabs v-model:active="day" :items="days" class="pivot">
                <template #tab="{ item }">{{ item }}</template>
              </Tabs>
              <h4 id="agenda-title" class="date">
                {{ day === 'today' ? 'Thursday 3' : 'Friday 4' }}
              </h4>
              <ol class="events">
                <li
                  v-for="event in agenda[day]"
                  :key="event.title"
                  :style="{ '--tile': event.colour }"
                >
                  <time>{{ event.time }}</time>
                  <div>
                    <p class="title">{{ event.title }}</p>
                    <p class="where">{{ event.where }}</p>
                  </div>
                </li>
              </ol>
              <Select v-model="calendar" :items="calendars" aria-label="Calendar" size="sm" />
            </section>
          </div>
        </ScrollArea>

        <!-- The tile itself grows into its app, over what you see, and shrinks home on Back. -->
        <section
          v-if="opened"
          v-animate="{ layoutId: opened.name, onAfterMove: focusBack }"
          class="opened"
          :style="{ '--tile': opened.colour }"
          :aria-label="opened.name"
        >
          <div class="opened-body" v-animate="{ initial: { opacity: 0, y: 8 }, delay: 0.12 }">
            <header class="opened-head">
              <component :is="opened.icon" :size="40" />
              <h4>{{ opened.name }}</h4>
              <Button variant="ghost" class="back" @click="close">
                <template #leading><PhArrowLeft /></template>
                Back
              </Button>
            </header>
            <ul class="opened-list">
              <li v-for="line in opened.detail" :key="line">{{ line }}</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import type { Component } from 'vue'
import { Avatar, Button, Card, ScrollArea, Select, Tabs } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import {
  PhArrowLeft,
  PhCalendarBlank,
  PhCamera,
  PhCloudSun,
  PhEnvelopeSimple,
  PhGameController,
  PhMapTrifold,
  PhMusicNote,
  PhNewspaper,
  PhUsers,
} from '@phosphor-icons/vue'

// A start screen of live tiles: flat colour, light type, content on the tile itself.
type Tile = {
  name: string
  icon: Component
  colour: string
  size: 'small' | 'medium' | 'wide'
  live?: string
  count?: number
  label?: string
  /** What the app shows once it's open. */
  detail: string[]
}
const tiles: Tile[] = [
  {
    name: 'Mail',
    icon: PhEnvelopeSimple,
    colour: '#0078d7',
    size: 'wide',
    live: 'Sam Taylor · Venue walkthrough on Thursday',
    count: 4,
    label: 'Mail, 4 unread',
    detail: [
      'Sam Taylor — Venue walkthrough on Thursday',
      'Riley Chen — Draft of the spring brochure',
      'Northwind Press — Your invoice is paid',
      'Morgan Reyes — Quarterly planning notes',
    ],
  },
  {
    name: 'Calendar',
    icon: PhCalendarBlank,
    colour: '#00a300',
    size: 'medium',
    live: 'Design review\n10:30',
    detail: ['09:00  Stand-up', '10:30  Design review', '13:00  Lunch with Riley', '16:00  Gym'],
  },
  {
    name: 'Weather',
    icon: PhCloudSun,
    colour: '#2d89ef',
    size: 'medium',
    live: '14° Partly cloudy',
    detail: [
      'Today  14° partly cloudy',
      'Friday  12° light rain',
      'Saturday  16° sunny',
      'Sunday  15° breezy',
    ],
  },
  {
    name: 'People',
    icon: PhUsers,
    colour: '#da532c',
    size: 'small',
    detail: ['Riley Chen', 'Sam Taylor', 'Jordan Lee', 'Taylor Kim'],
  },
  {
    name: 'Photos',
    icon: PhCamera,
    colour: '#9f00a7',
    size: 'small',
    detail: [
      'Weekend at the coast · 48 photos',
      'Birthday dinner · 21 photos',
      'Screenshots · 112',
    ],
  },
  {
    name: 'Music',
    icon: PhMusicNote,
    colour: '#e3008c',
    size: 'small',
    detail: ['Now playing: Harbour Lights', 'Up next: Night Ferry', 'Your mix: Evening focus'],
  },
  {
    name: 'Maps',
    icon: PhMapTrifold,
    colour: '#00aba9',
    size: 'small',
    detail: ['Home → Office · 24 min by bike', 'Harbour Café · 1.2 km', 'Saved: Riverside park'],
  },
  {
    name: 'News',
    icon: PhNewspaper,
    colour: '#b91d47',
    size: 'wide',
    live: 'City council approves the new riverside park',
    detail: [
      'City council approves the new riverside park',
      'Night trains return next spring',
      'Local team wins the cup final',
    ],
  },
  {
    name: 'Games',
    icon: PhGameController,
    colour: '#107c10',
    size: 'medium',
    detail: ['Continue: Puzzle Garden, level 12', 'Friends online: 3', 'New: Tile Drop'],
  },
]
const opened = shallowRef<Tile | null>(null)
// The panel is hidden while the tile travels, so focus moves once it has landed.
const open = (tile: Tile) => (opened.value = tile)
const focusBack = (el: Element) => el.querySelector<HTMLElement>('.back')?.focus()
// Back to the start screen, and to the tile it came from once that is home.
const returning = shallowRef<Tile | null>(null)
function close() {
  returning.value = opened.value
  opened.value = null
}
function landed(el: Element, tile: Tile) {
  if (returning.value !== tile) return
  returning.value = null
  ;(el as HTMLElement).focus()
}

type Day = 'today' | 'tomorrow'
const days: Day[] = ['today', 'tomorrow']
const day = shallowRef<Day>('today')
const agenda = {
  today: [
    { time: '09:00', title: 'Stand-up', where: 'Room 4', colour: '#0078d7' },
    { time: '10:30', title: 'Design review', where: 'Online', colour: '#00a300' },
    { time: '13:00', title: 'Lunch with Riley', where: 'Harbour Café', colour: '#da532c' },
    { time: '16:00', title: 'Gym', where: 'Northside', colour: '#9f00a7' },
  ],
  tomorrow: [
    { time: '08:30', title: 'Dentist', where: 'Elm Street Clinic', colour: '#e3008c' },
    { time: '14:00', title: 'Quarterly planning', where: 'Room 2', colour: '#0078d7' },
  ],
}
const calendars = [
  { label: 'All calendars', value: 'all' },
  { label: 'Work', value: 'work' },
  { label: 'Personal', value: 'personal' },
]
const calendar = shallowRef('all')
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.app {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
  background: var(--ui-background);
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem 2rem 0.5rem;
}
.top h3 {
  margin: 0;
  font-size: 2.75rem;
  font-weight: 300;
  letter-spacing: -0.01em;
}
.me {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 1.125rem;
  font-weight: 300;
}
/* The panel covers what's on screen, not the whole scrolled grid. */
.view {
  position: relative;
  display: grid;
  min-block-size: 0;
}
.scroll {
  min-block-size: 0;
}
.hub {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 20rem;
  gap: 2.5rem;
  padding: 1rem 2rem 2rem;
}
.tiles {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: 7.5rem;
  grid-auto-flow: dense;
  gap: 0.5rem;
  align-content: start;
}
/* The tile is all colour; the theme's black frame would fight it. */
.tile {
  position: relative;
  padding: 0.75rem;
  border: 0;
  background: var(--tile);
  color: #fff;
  text-align: start;
  overflow: hidden;
}
.tile.medium {
  grid-column: span 2;
  grid-row: span 2;
}
.tile.wide {
  grid-column: span 4;
}
.slot {
  background: transparent;
}
/* An open tile: the visible room, the tile's colour, its content in light type. */
.opened {
  position: absolute;
  inset: 0;
  z-index: 2;
  background: var(--tile);
  color: #fff;
  overflow: hidden;
}
.opened-body {
  display: grid;
  gap: 1.5rem;
  padding: 1.5rem;
}
.opened-head {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.opened-head h4 {
  margin: 0 auto 0 0;
  font-size: 2.5rem;
  font-weight: 300;
}
.back,
.back:hover {
  color: #fff;
  --ui-button-bg: rgb(255 255 255 / 0.12);
}
.back:hover {
  --ui-button-bg: rgb(255 255 255 / 0.22);
}
.opened-list {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 1.375rem;
  font-weight: 300;
  white-space: pre;
}
/* Glyph on top, live content under it, the name pinned to the bottom. */
.tile :deep(.ui-card-body) {
  display: flex;
  flex-direction: column;
  block-size: 100%;
  padding: 0;
  color: #fff;
}
.tile.small :deep(.ui-card-body) {
  align-items: center;
  justify-content: center;
}
.wide :deep(.ui-card-body) {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 1rem;
  align-items: center;
}
.live {
  margin: 0.5rem 0 0;
  color: #fff;
  white-space: pre-line;
  font-size: 1.125rem;
  font-weight: 300;
  line-height: 1.3;
}
.medium .live {
  font-size: 1.5rem;
}
.name {
  margin-block-start: auto;
  font-size: 0.875rem;
}
.wide .live {
  margin: 0;
}
.wide .name {
  position: absolute;
  inset-block-end: 0.5rem;
  inset-inline-start: 0.75rem;
}
.count {
  position: absolute;
  inset-block-end: 0.5rem;
  inset-inline-end: 0.75rem;
  font-size: 1.5rem;
  font-weight: 300;
}
.agenda {
  display: grid;
  align-content: start;
  gap: 0.75rem;
}
.date {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 300;
}
.events {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.events li {
  display: grid;
  grid-template-columns: 3.5rem minmax(0, 1fr);
  gap: 0.75rem;
  padding-inline-start: 0.75rem;
  border-inline-start: 4px solid var(--tile);
}
.events time {
  font-size: 1.125rem;
  font-weight: 300;
}
.title,
.where {
  margin: 0;
}
.title {
  font-weight: 600;
}
.where {
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}
/* Read out, not shown: the tile itself is the feedback. */
.status {
  position: absolute;
  clip-path: inset(50%);
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
}

@container (max-width: 56rem) {
  .hub {
    grid-template-columns: minmax(0, 1fr);
  }
}
@container (max-width: 30rem) {
  .tiles {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .tile.wide {
    grid-column: span 2;
  }
}
</style>
