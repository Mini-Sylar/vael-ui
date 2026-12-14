<template>
  <div class="frame" :data-fill="fill ? '' : undefined">
    <div class="app">
      <nav class="side" aria-label="vael-theme">
        <div class="brand">
          <Logo :size="22" class="brand-logo" />
          <span class="brand-name"
            ><span>vael</span><span class="brand-hyphen">-</span
            ><span class="brand-theme">theme</span></span
          >
        </div>
        <Button
          v-for="item in screens"
          :key="item.key"
          variant="ghost"
          block
          :ui="{ root: 'nav-item' }"
          :pressed="screen === item.key"
          @update:pressed="(on) => on && (screen = item.key)"
        >
          <template #leading><component :is="item.icon" /></template>
          <span class="nav-label">{{ item.label }}</span>
        </Button>
      </nav>

      <div class="main">
        <header class="top">
          <Breadcrumb aria-label="Breadcrumb">
            <BreadcrumbItem href="#" @click.prevent>Home</BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem current>{{ current.label }}</BreadcrumbItem>
          </Breadcrumb>
          <Input
            class="search"
            type="search"
            size="sm"
            placeholder="Search bookings"
            aria-label="Search bookings"
          >
            <template #start><PhMagnifyingGlass /></template>
          </Input>
          <Button icon variant="ghost" size="sm" aria-label="Notifications, 3 unread">
            <template #badge><Badge variant="danger" :count="3" /></template>
            <PhBell />
          </Button>
          <Avatar name="Alex Morgan" size="sm" />
        </header>

        <main ref="page" class="page">
          <ScrollArea class="scroll" :aria-label="current.label">
            <div class="content"><component :is="current.view" @book="booking = true" /></div>
          </ScrollArea>
          <Dialog
            v-model:open="booking"
            :container="page"
            size="sm"
            title="New booking"
            description="Pick a room and a time. We’ll email the confirmation."
          >
            <div class="form">
              <Field label="Band or client"><Input v-model="who" placeholder="Name" /></Field>
              <Field label="Room">
                <Select v-model="room" :items="rooms" aria-label="Room" />
              </Field>
              <Field label="Date"><DatePicker v-model="date" aria-label="Date" /></Field>
              <Checkbox v-model="gear" label="Include backline gear" />
            </div>
            <template #footer="{ close }">
              <Button variant="ghost" @click="close()">Cancel</Button>
              <Button @click="close()">Book room</Button>
            </template>
          </Dialog>
        </main>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import {
  Avatar,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbSeparator,
  Button,
  Checkbox,
  DatePicker,
  Dialog,
  Field,
  Input,
  ScrollArea,
  Select,
} from 'vael-ui'
import { PhBell, PhCalendarBlank, PhGear, PhHouse, PhMagnifyingGlass } from '@phosphor-icons/vue'
import Logo from '../../components/Logo.vue'
import BookingsScreen from './BookingsScreen.vue'
import OverviewScreen from './OverviewScreen.vue'
import SettingsScreen from './SettingsScreen.vue'

// A rehearsal-room booking app: one product, so every component reads in context.

// `fill`: the app is the whole window, as in the theme builder's preview.
defineProps<{ fill?: boolean }>()
const screens: { key: string; label: string; icon: Component; view: Component }[] = [
  { key: 'overview', label: 'Overview', icon: PhHouse, view: OverviewScreen },
  { key: 'bookings', label: 'Bookings', icon: PhCalendarBlank, view: BookingsScreen },
  { key: 'settings', label: 'Settings', icon: PhGear, view: SettingsScreen },
]
const screen = shallowRef('overview')
const current = computed(() => screens.find((item) => item.key === screen.value) ?? screens[0]!)

const page = useTemplateRef<HTMLElement>('page')
const booking = shallowRef(false)
const who = shallowRef('')
const room = shallowRef('live')
const rooms = [
  { label: 'Live room', value: 'live' },
  { label: 'Control room', value: 'control' },
  { label: 'Vocal booth', value: 'booth' },
]
const date = shallowRef<Date | null>(new Date(2026, 9, 14))
const gear = shallowRef(true)
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.app {
  display: grid;
  grid-template-columns: 13rem minmax(0, 1fr);
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
}
/* Alone in a window (the builder's preview), it is the whole window. */
.frame[data-fill] .app {
  block-size: 100dvh;
}
.side {
  display: grid;
  align-content: start;
  gap: 0.25rem;
  padding: 1rem 0.75rem;
  border-inline-end: 1px solid var(--ui-border);
  background: var(--ui-surface);
}
.brand {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-block-end: 0.75rem;
  padding-inline: 0.5rem;
  color: var(--ui-primary);
  font-size: 1.25rem;
}
.brand-name {
  color: var(--ui-text);
  font-size: 0.9375rem;
  font-weight: 700;
  white-space: nowrap;
}
.brand-hyphen {
  color: var(--ui-text-muted);
}
.brand-theme {
  color: var(--ui-primary);
}
.side :deep(.nav-item) {
  justify-content: start;
}
.main {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-inline-size: 0;
}
.top {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1.25rem;
  border-block-end: 1px solid var(--ui-border);
}
.top :deep(nav) {
  margin-inline-end: auto;
}
.search {
  inline-size: 14rem;
}
/* The page scrolls inside the window, like an app, so the gallery stays one screen tall. */
.page {
  position: relative;
  min-block-size: 0;
  background: var(--ui-background, transparent);
}
.scroll {
  position: absolute;
  inset: 0;
}
.content {
  padding: 1.5rem 1.25rem;
}
.form {
  display: grid;
  gap: 1rem;
}

/* A narrow canvas, like a phone: the nav becomes a row of icons above the page. */
@container (max-width: 44rem) {
  .app {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .side {
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    padding: 0.5rem;
    border-inline-end: 0;
    border-block-end: 1px solid var(--ui-border);
  }
  .brand,
  .nav-label {
    display: none;
  }
  .search {
    display: none;
  }
}
</style>
