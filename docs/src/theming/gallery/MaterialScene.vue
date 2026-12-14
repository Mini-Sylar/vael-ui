<template>
  <div class="frame">
    <div class="app">
      <!-- Top bar: menu and brand over the folders, the search pill, then icons and the avatar far right. -->
      <header class="top">
        <div class="brand">
          <Button icon variant="ghost" aria-label="Main menu"><PhList :size="22" /></Button>
          <span class="logo" aria-hidden="true"><PhEnvelopeSimple weight="fill" /></span>
          <span class="word">Post</span>
        </div>
        <div class="search">
          <PhMagnifyingGlass :size="20" />
          <Input
            v-model="query"
            variant="plain"
            placeholder="Search mail"
            aria-label="Search mail"
          />
          <Button v-tooltip="'Search options'" icon variant="ghost" aria-label="Search options">
            <PhSlidersHorizontal :size="20" />
          </Button>
        </div>
        <div class="actions">
          <Button v-tooltip="'Support'" icon variant="ghost" aria-label="Support">
            <PhQuestion :size="22" />
          </Button>
          <Button
            v-tooltip="'Settings'"
            icon
            variant="ghost"
            aria-label="Settings"
            @click="settings = true"
          >
            <PhGear :size="22" />
          </Button>
          <Button v-tooltip="'Apps'" icon variant="ghost" aria-label="Apps">
            <PhDotsNine :size="22" weight="bold" />
          </Button>
          <Avatar name="Alex Morgan" class="me" />
        </div>
      </header>

      <nav class="folders" aria-label="Mail">
        <Button class="compose" @click="composing = true">
          <template #leading><PhPencilSimple :size="22" /></template>
          Compose
        </Button>
        <MenuList
          :active="folder"
          :items="folders"
          as="div"
          aria-label="Folders"
          :ui="{ item: 'folder' }"
          @select="(item) => (folder = item.value)"
        >
          <template #label="{ item }">
            <span class="folder-label">{{ item.label }}</span>
            <span v-if="item.count" class="folder-count">{{ item.count }}</span>
          </template>
        </MenuList>
        <div class="labels-head">
          <h4>Labels</h4>
          <Button v-tooltip="'New label'" icon size="sm" variant="ghost" aria-label="New label">
            <PhPlus />
          </Button>
        </div>
        <ul class="labels">
          <li v-for="label in labels" :key="label.name">
            <span class="swatch" :style="{ background: label.colour }" />{{ label.name }}
          </li>
        </ul>
      </nav>

      <main ref="page" class="sheet">
        <div class="toolbar">
          <Checkbox
            :model-value="allPicked"
            :indeterminate="somePicked"
            aria-label="Select all"
            @update:model-value="pickAll"
          />
          <Button v-tooltip="'Refresh'" icon size="sm" variant="ghost" aria-label="Refresh">
            <PhArrowClockwise :size="18" />
          </Button>
          <Button v-tooltip="'More'" icon size="sm" variant="ghost" aria-label="More">
            <PhDotsThreeVertical :size="18" weight="bold" />
          </Button>
          <span class="range">1–{{ shown.length }} of 312</span>
          <Button icon size="sm" variant="ghost" aria-label="Newer" disabled>
            <PhCaretLeft :size="18" />
          </Button>
          <Button icon size="sm" variant="ghost" aria-label="Older">
            <PhCaretRight :size="18" />
          </Button>
        </div>

        <Tabs
          v-model:active="box"
          :items="boxes"
          :ui="{ list: 'boxes', item: 'box', indicator: { style: { display: 'none' } } }"
        >
          <template #tab="{ item, active }">
            <component :is="boxInfo[item].icon" :size="20" :weight="active ? 'fill' : 'regular'" />
            <span class="box-text">
              <span class="box-name">
                {{ item }}
                <span v-if="boxInfo[item].fresh" class="fresh">{{ boxInfo[item].fresh }} new</span>
              </span>
              <span v-if="boxInfo[item].peek" class="box-peek">{{ boxInfo[item].peek }}</span>
            </span>
          </template>
        </Tabs>

        <ScrollArea class="scroll" aria-label="Messages">
          <ul class="mails">
            <li
              v-for="mail in shown"
              :key="mail.id"
              :class="{ unread: isUnread(mail), picked: picked.includes(mail.id) }"
            >
              <Checkbox
                v-model="picked"
                :value="mail.id"
                :aria-label="`Select ${mail.from}`"
                class="pick"
              />
              <Button
                icon
                size="sm"
                variant="ghost"
                :ui="{ root: 'star' }"
                :pressed="starred.has(mail.id)"
                :aria-label="`Star ${mail.subject}`"
                @update:pressed="(on) => star(mail.id, on)"
              >
                <PhStar :size="18" :weight="starred.has(mail.id) ? 'fill' : 'regular'" />
              </Button>
              <span class="from">
                {{ mail.from }}<span v-if="mail.thread" class="thread">{{ mail.thread }}</span>
              </span>
              <span class="line">
                <span class="subject">{{ mail.subject }}</span>
                <span class="snippet"> – {{ mail.snippet }}</span>
              </span>
              <time class="when">{{ mail.when }}</time>
              <!-- Gmail's row actions: over the date while the row is hovered or focused. -->
              <span class="acts">
                <Button
                  v-for="act in rowActs(mail)"
                  :key="act.label"
                  v-tooltip="act.label"
                  icon
                  size="sm"
                  variant="ghost"
                  :aria-label="`${act.label}: ${mail.subject}`"
                  @click="act.run"
                >
                  <component :is="act.icon" :size="18" />
                </Button>
              </span>
              <span v-if="mail.file" class="files">
                <Tag pill :ui="{ root: 'file' }">
                  <template #icon>
                    <component :is="fileIcon[mail.file.kind]" class="file-icon" />
                  </template>
                  {{ mail.file.name }}
                </Tag>
              </span>
            </li>
          </ul>
        </ScrollArea>

        <Dialog
          v-model:open="composing"
          :container="page"
          title="New message"
          description="Drafts save as you type."
        >
          <div class="form">
            <Field label="To"><Input v-model="to" placeholder="name@example.com" /></Field>
            <Field label="Subject"><Input v-model="subject" /></Field>
            <Textarea v-model="body" :rows="5" aria-label="Message" />
          </div>
          <template #footer="{ close }">
            <Button variant="ghost" @click="close()">Discard</Button>
            <Button @click="close()">Send</Button>
          </template>
        </Dialog>

        <Dialog v-model:open="settings" :container="page" size="sm" title="Quick settings">
          <div class="form">
            <Switch v-model="tabsOn" label="Inbox categories" />
            <Switch v-model="nudges" label="Remind me to reply" />
            <Switch v-model="compact" label="Compact rows" />
          </div>
        </Dialog>
      </main>

      <aside class="rail" aria-label="Side apps">
        <Button
          v-for="app in sideApps"
          :key="app.label"
          v-tooltip="app.label"
          icon
          variant="ghost"
          :aria-label="app.label"
        >
          <component :is="app.icon" :size="20" weight="fill" :style="{ color: app.colour }" />
        </Button>
        <span class="rail-rule" />
        <Button v-tooltip="'Get add-ons'" icon variant="ghost" aria-label="Get add-ons">
          <PhPlus :size="20" />
        </Button>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, shallowRef, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import {
  Avatar,
  Button,
  Checkbox,
  Dialog,
  Field,
  Input,
  MenuList,
  ScrollArea,
  Switch,
  Tabs,
  Tag,
  Textarea,
  vTooltip,
} from 'vael-ui'
import {
  PhArchive,
  PhArrowClockwise,
  PhCalendarBlank,
  PhCaretLeft,
  PhCaretRight,
  PhCheckCircle,
  PhClock,
  PhDotsNine,
  PhDotsThreeVertical,
  PhEnvelopeSimple,
  PhEnvelopeSimpleOpen,
  PhFile,
  PhFilePdf,
  PhGear,
  PhImage,
  PhLightbulb,
  PhList,
  PhMagnifyingGlass,
  PhPaperPlaneTilt,
  PhPencilSimple,
  PhPlus,
  PhQuestion,
  PhShoppingBag,
  PhSlidersHorizontal,
  PhStar,
  PhTag,
  PhTrash,
  PhTray,
  PhUser,
  PhUsers,
} from '@phosphor-icons/vue'

// A mail client in Material's tonal layers: page, white sheet, tinted read rows, a tonal Compose.
const folders = [
  { label: 'Inbox', value: 'inbox', icon: PhTray, count: 24 },
  { label: 'Starred', value: 'starred', icon: PhStar },
  { label: 'Snoozed', value: 'snoozed', icon: PhClock },
  { label: 'Sent', value: 'sent', icon: PhPaperPlaneTilt },
  { label: 'Drafts', value: 'drafts', icon: PhFile, count: 3 },
  { label: 'Purchases', value: 'purchases', icon: PhShoppingBag, count: 2 },
]
const folder = shallowRef('inbox')
const labels = [
  { name: 'Family', colour: '#e8710a' },
  { name: 'Studio', colour: '#1a73e8' },
  { name: 'Receipts', colour: '#188038' },
]

type Box = 'Primary' | 'Promotions' | 'Social'
const boxes: Box[] = ['Primary', 'Promotions', 'Social']
const boxInfo: Record<Box, { icon: Component; fresh?: number; peek?: string }> = {
  Primary: { icon: PhTray },
  Promotions: { icon: PhTag, fresh: 12, peek: 'Orchard Market — Winter boxes are back' },
  Social: { icon: PhUsers },
}
const box = shallowRef<Box>('Primary')

type File = { name: string; kind: 'pdf' | 'image' }
type Mail = {
  id: number
  box: Box
  from: string
  thread?: number
  subject: string
  snippet: string
  when: string
  unread: boolean
  file?: File
}
const mails: Mail[] = [
  {
    id: 1,
    box: 'Primary',
    from: 'Riley Chen',
    subject: 'Spring brochure, second pass',
    snippet:
      'Tightened the intro and swapped the cover photo. Shout if the new one feels too dark.',
    when: '10:24',
    unread: true,
    file: { name: 'brochure-v2.pdf', kind: 'pdf' },
  },
  {
    id: 2,
    box: 'Primary',
    from: 'Sam Taylor',
    thread: 3,
    subject: 'Venue walkthrough moved to 3pm',
    snippet: 'The loading dock is booked until then, so we’ll start at the side entrance.',
    when: '9:41',
    unread: true,
  },
  {
    id: 3,
    box: 'Primary',
    from: 'Northwind Press',
    subject: 'Invoice #2041 is paid',
    snippet: 'We received €1,240.00 by card. A receipt is attached for your records.',
    when: '8:02',
    unread: true,
  },
  {
    id: 4,
    box: 'Primary',
    from: 'Jordan Lee',
    subject: 'Dinner Saturday?',
    snippet: 'There’s a new place by the river. Table for four at eight, or is that too late?',
    when: 'Nov 30',
    unread: true,
  },
  {
    id: 5,
    box: 'Primary',
    from: 'Harbour Books',
    subject: 'Your order has shipped',
    snippet: 'Three books are on their way and should arrive by Thursday.',
    when: 'Nov 29',
    unread: false,
  },
  {
    id: 6,
    box: 'Primary',
    from: 'Taylor Kim',
    thread: 5,
    subject: 'Photos from the weekend',
    snippet: 'These came out so well. Here are the ones from the beach, the rest tonight.',
    when: 'Nov 29',
    unread: false,
    file: { name: 'beach-04.jpg', kind: 'image' },
  },
  {
    id: 7,
    box: 'Primary',
    from: 'Morgan Reyes',
    subject: 'Quarterly planning notes',
    snippet: 'Three themes stood out: onboarding, pricing and the mobile app. Notes inside.',
    when: 'Nov 28',
    unread: true,
  },
  {
    id: 8,
    box: 'Primary',
    from: 'City Library',
    subject: 'Two items due next week',
    snippet: 'Renew online before Tuesday to keep them another three weeks.',
    when: 'Nov 28',
    unread: false,
  },
  {
    id: 9,
    box: 'Primary',
    from: 'Casey Brooks',
    subject: 'Book club: next pick',
    snippet: 'Voting closes Friday. Two novels and one memoir made the list.',
    when: 'Nov 27',
    unread: false,
  },
  {
    id: 10,
    box: 'Primary',
    from: 'Pinecrest Bank',
    subject: 'Your November statement is ready',
    snippet: 'Sign in to view your statement and this month’s spending summary.',
    when: 'Nov 26',
    unread: true,
    file: { name: 'statement-nov.pdf', kind: 'pdf' },
  },
  {
    id: 11,
    box: 'Primary',
    from: 'Alex Morgan',
    subject: 'Re: Studio key handover',
    snippet: 'Left the spare with reception. The alarm code hasn’t changed.',
    when: 'Nov 25',
    unread: false,
  },
  {
    id: 12,
    box: 'Primary',
    from: 'Bluebird Air',
    subject: 'Check-in is open for Lisbon',
    snippet: 'Your flight leaves Friday at 07:40. Choose your seat now.',
    when: 'Nov 24',
    unread: false,
  },
  {
    id: 13,
    box: 'Primary',
    from: 'Juniper Atelier',
    subject: 'Fitting confirmed for Tuesday',
    snippet: 'We’ll have the jacket ready to try. Bring the shoes you plan to wear.',
    when: 'Nov 23',
    unread: false,
  },
  {
    id: 14,
    box: 'Primary',
    from: 'Fieldnote Weekly',
    subject: 'Five quiet places to work in the city',
    snippet: 'This week: a greenhouse café, a reading room and a rooftop with wifi.',
    when: 'Nov 22',
    unread: false,
  },
  {
    id: 15,
    box: 'Primary',
    from: 'Riley Chen',
    subject: 'Moodboard for the launch',
    snippet: 'Pulled a few references — warm, a bit grainy, lots of daylight.',
    when: 'Nov 21',
    unread: false,
    file: { name: 'moodboard.png', kind: 'image' },
  },
  {
    id: 16,
    box: 'Promotions',
    from: 'Orchard Market',
    subject: 'Winter boxes are back',
    snippet: 'Apples, pears and squash from farms within 50 km. Free delivery this week.',
    when: 'Nov 30',
    unread: true,
  },
  {
    id: 17,
    box: 'Promotions',
    from: 'Trailhead Outfitters',
    subject: '20% off rain jackets',
    snippet: 'Two days only, while sizes last.',
    when: 'Nov 28',
    unread: false,
  },
  {
    id: 18,
    box: 'Social',
    from: 'Harbour Books',
    subject: 'Casey shared a list with you',
    snippet: '12 books for winter evenings.',
    when: 'Nov 27',
    unread: false,
  },
]
const gone = reactive(new Set<number>())
const flipped = reactive(new Set<number>())
const shown = computed(() => mails.filter((mail) => mail.box === box.value && !gone.has(mail.id)))
const isUnread = (mail: Mail) => mail.unread !== flipped.has(mail.id)
const flip = (id: number) => (flipped.has(id) ? flipped.delete(id) : flipped.add(id))
const rowActs = (mail: Mail) => [
  { label: 'Archive', icon: PhArchive, run: () => gone.add(mail.id) },
  { label: 'Delete', icon: PhTrash, run: () => gone.add(mail.id) },
  {
    label: isUnread(mail) ? 'Mark as read' : 'Mark as unread',
    icon: isUnread(mail) ? PhEnvelopeSimpleOpen : PhEnvelopeSimple,
    run: () => flip(mail.id),
  },
  { label: 'Snooze', icon: PhClock, run: () => gone.add(mail.id) },
]
const fileIcon: Record<File['kind'], Component> = { pdf: PhFilePdf, image: PhImage }

const starred = reactive(new Set([4, 7]))
const star = (id: number, on?: boolean) => (on ? starred.add(id) : starred.delete(id))
const picked = shallowRef<number[]>([])
const allPicked = computed(
  () => shown.value.length > 0 && picked.value.length === shown.value.length,
)
const somePicked = computed(() => picked.value.length > 0 && !allPicked.value)
const pickAll = (on?: boolean) => (picked.value = on ? shown.value.map((mail) => mail.id) : [])

const sideApps = [
  { label: 'Calendar', icon: PhCalendarBlank, colour: '#1a73e8' },
  { label: 'Notes', icon: PhLightbulb, colour: '#f9ab00' },
  { label: 'Tasks', icon: PhCheckCircle, colour: '#1a73e8' },
  { label: 'Contacts', icon: PhUser, colour: '#1a73e8' },
]

const query = shallowRef('')
const page = useTemplateRef<HTMLElement>('page')
const composing = shallowRef(false)
const to = shallowRef('')
const subject = shallowRef('')
const body = shallowRef('')
const settings = shallowRef(false)
const tabsOn = shallowRef(true)
const nudges = shallowRef(true)
const compact = shallowRef(false)
</script>

<style scoped>
.frame {
  container-type: inline-size;
  /* Material's tonal steps, from the theme: sheet lightest, then page, read rows, search, chosen. */
  --sheet: var(--ui-background);
  --page: color-mix(in oklch, var(--ui-background), var(--ui-surface) 45%);
  --read: color-mix(in oklch, var(--ui-background), var(--ui-surface) 60%);
  --pill: color-mix(in oklch, var(--ui-surface), var(--ui-muted) 45%);
  --chosen: var(--ui-muted);
  --tonal: color-mix(in oklch, var(--ui-primary) 22%, var(--ui-background));
  --rule: color-mix(in oklch, var(--ui-border) 22%, transparent);
}
.app {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr) 3.5rem;
  grid-template-rows: 4rem minmax(0, 1fr);
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
  background: var(--page);
}
.top {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: 15rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 1rem;
  padding-inline: 0.5rem 1rem;
}
.brand {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.logo {
  display: grid;
  place-items: center;
  margin-inline-start: 0.25rem;
  color: var(--ui-primary);
  font-size: 1.75rem;
}
.word {
  font-size: 1.375rem;
  color: var(--ui-text-muted);
}
.search {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  max-inline-size: 45rem;
  block-size: 3rem;
  padding-inline: 1rem 0.25rem;
  border-radius: 999px;
  background: var(--pill);
  color: var(--ui-text-muted);
}
.search > :deep(.ui-input) {
  flex: 1;
}
.search:focus-within {
  background: var(--sheet);
  box-shadow: var(--ui-panel-shadow);
}
.actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--ui-text-muted);
}
.me {
  margin-inline-start: 0.5rem;
}

.folders {
  display: grid;
  align-content: start;
  gap: 0.5rem;
  padding-inline-end: 1rem;
  overflow: auto;
}
/* Compose: a tonal tile, square-ish, the one thing to do here. */
.compose {
  justify-self: start;
  block-size: 3.5rem;
  margin: 0.25rem 0 0.75rem 0.5rem;
  padding-inline: 1.25rem 1.75rem;
  border-radius: 1rem;
  --ui-button-bg: var(--tonal);
  color: var(--ui-text);
  font-weight: 500;
}
.compose:hover {
  --ui-button-bg: var(--tonal);
  box-shadow: var(--ui-panel-shadow);
}
/* Folders: the chosen one is a pill flush to the left edge, rounded only on the right. */
.folders :deep(.ui-menu-list) {
  --ui-menu-list-current-bg: var(--chosen);
  --ui-menu-list-current-color: var(--ui-text);
  padding: 0;
}
.folders :deep(.folder) {
  block-size: 2rem;
  padding-inline: 1.625rem 0.75rem;
  border-radius: 0 999px 999px 0;
  font-size: 0.875rem;
}
.folders :deep(.folder[aria-current='page']) {
  font-weight: 700;
}
.folder-label {
  flex: 1;
}
.folder-count {
  font-size: 0.75rem;
  font-weight: 600;
}
.labels-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-block-start: 0.75rem;
  padding-inline: 1.625rem 0;
}
.labels-head h4 {
  margin: 0;
  font-size: 1rem;
  font-weight: 500;
}
.labels {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;
}
.labels li {
  display: flex;
  align-items: center;
  gap: 1.125rem;
  block-size: 2rem;
  padding-inline-start: 1.75rem;
}
.swatch {
  inline-size: 0.75rem;
  block-size: 0.75rem;
  border-radius: 3px;
}

/* The sheet: the lightest layer, rounded, holding the toolbar, tabs and rows. */
.sheet {
  position: relative;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  grid-template-columns: minmax(0, 1fr);
  margin-block-end: 1rem;
  border-radius: 1rem;
  background: var(--sheet);
  overflow: hidden;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem 0.25rem 1.25rem;
  color: var(--ui-text-muted);
}
.toolbar > :first-child {
  margin-inline-end: 0.75rem;
}
.range {
  margin-inline: auto 0.5rem;
  font-size: 0.75rem;
}
.sheet :deep(.boxes) {
  border-block-end: 1px solid var(--rule);
}
.sheet :deep(.box) {
  display: flex;
  align-items: center;
  gap: 1rem;
  inline-size: 15rem;
  block-size: 3.5rem;
  padding-inline: 1rem;
}
.box-text {
  display: grid;
  text-align: start;
}
.box-name {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.fresh {
  padding: 0 0.375rem;
  border-radius: 999px;
  background: var(--ui-success);
  color: var(--ui-success-contrast);
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.25rem;
}
.box-peek {
  max-inline-size: 11rem;
  overflow: hidden;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.scroll {
  min-block-size: 0;
}

/* Rows share one set of columns: pick, star, sender, subject and snippet, date. */
.mails {
  display: grid;
  grid-template-columns: auto auto 12.5rem minmax(0, 1fr) 4.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.mails li {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  column-gap: 0.375rem;
  min-block-size: 2.5rem;
  padding: 0.25rem 1rem 0.25rem 1.25rem;
  border-block-end: 1px solid var(--rule);
  background: var(--read);
  font-size: 0.875rem;
}
.mails li.unread {
  background: var(--sheet);
}
.mails li.picked {
  background: var(--chosen);
}
.mails li:hover {
  position: relative;
  z-index: 1;
  box-shadow:
    inset 1px 0 0 var(--rule),
    inset -1px 0 0 var(--rule),
    0 1px 3px 1px color-mix(in oklch, black 15%, transparent);
}
.pick {
  margin-inline-end: 0.375rem;
}
.from,
.line {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.from {
  padding-inline: 0.5rem 1rem;
}
.thread {
  margin-inline-start: 0.375rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.snippet {
  color: var(--ui-text-muted);
}
.when {
  text-align: end;
  font-size: 0.75rem;
  color: var(--ui-text-muted);
}
.unread .from,
.unread .subject,
.unread .when {
  color: var(--ui-text);
  font-weight: 700;
}
.files {
  grid-column: 4 / -1;
  padding-block: 0.25rem 0.375rem;
}
.files :deep(.file) {
  gap: 0.5rem;
  padding: 0.25rem 0.75rem 0.25rem 0.5rem;
  border: 1px solid color-mix(in oklch, var(--ui-border) 45%, transparent);
  background: transparent;
  color: var(--ui-text);
  font-size: 0.8125rem;
}
.file-icon {
  color: #d93025;
  font-size: 1.125rem;
}
.star {
  color: var(--ui-text-muted);
}
.star[aria-pressed='true'] {
  --ui-button-bg: transparent;
  color: #f4b400;
}

.rail {
  display: grid;
  align-content: start;
  justify-items: center;
  gap: 0.75rem;
  padding-block-start: 0.5rem;
}
.rail-rule {
  inline-size: 1.25rem;
  border-block-start: 1px solid var(--rule);
}
.form {
  display: grid;
  gap: 1rem;
}

/* Chrome icons are grey, as in Gmail; the theme's ghost buttons are primary text buttons. */
.top :deep(.ui-button--ghost),
.toolbar :deep(.ui-button--ghost),
.acts :deep(.ui-button--ghost),
.rail :deep(.ui-button--ghost),
.labels-head :deep(.ui-button--ghost) {
  color: var(--ui-text-muted);
}
.sheet :deep(.box[aria-selected='true']) {
  color: var(--ui-primary);
}
.folders :deep(.ui-menu-list) {
  --ui-menu-list-icon-size: 1.25rem;
}
.folders :deep(.folder) {
  gap: 1.125rem;
}
.mails li {
  position: relative;
}
.acts {
  position: absolute;
  inset-block-start: 0.25rem;
  inset-inline-end: 0.75rem;
  display: flex;
  gap: 0.125rem;
  padding-inline-start: 1rem;
  background: inherit;
  opacity: 0;
  pointer-events: none;
}
.mails li:hover .acts,
.mails li:focus-within .acts {
  opacity: 1;
  pointer-events: auto;
}
.mails li:hover .when,
.mails li:focus-within .when {
  visibility: hidden;
}

@container (max-width: 60rem) {
  .app {
    grid-template-columns: 16rem minmax(0, 1fr);
  }
  .rail {
    display: none;
  }
  .sheet {
    margin-inline-end: 1rem;
  }
}
@container (max-width: 44rem) {
  .app {
    grid-template-columns: minmax(0, 1fr);
  }
  .top {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .word,
  .actions > :not(.me),
  .folders,
  .box-peek {
    display: none;
  }
  .sheet {
    margin-inline: 0.5rem;
  }
  .sheet :deep(.box) {
    flex: 1;
    inline-size: auto;
    gap: 0.5rem;
    padding-inline: 0.5rem;
  }
  .mails {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .mails li > :nth-child(2),
  .from {
    display: none;
  }
  .files {
    grid-column: 2 / -1;
  }
}
</style>
