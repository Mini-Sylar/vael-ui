<template>
  <div class="frame">
    <div class="os">
      <div ref="desktop" class="desktop">
        <!-- Icons open their window on a double click, or Enter. -->
        <nav class="icons" aria-label="Desktop">
          <Button
            v-for="app in apps"
            :key="app.id"
            variant="text"
            class="icon"
            :ui="{ content: 'icon-inner' }"
            @dblclick="show(app.id)"
            @keydown.enter.prevent="show(app.id)"
          >
            <template #leading>
              <component :is="app.icon" :size="32" aria-hidden="true" />
            </template>
            {{ app.title }}
          </Button>
        </nav>

        <template v-for="win in windows" :key="win.id">
          <ClassicWindow
            :ref="(el) => (frames[win.id] = el as WindowHandle | null)"
            v-model:open="win.open"
            :title="apps[win.id].title"
            :icon="apps[win.id].icon"
            :at="apps[win.id].at"
            :resizable="win.id !== 'display' && win.id !== 'copy'"
            :active="front === win.id"
            :desktop="() => desktop ?? undefined"
            :task="() => tasks[win.id] ?? undefined"
            @raise="front = win.id"
            @closed="close(win.id)"
          >
            <!-- Mail: a toolbar, the messages, a status bar. -->
            <div v-if="win.id === 'mail'" class="pane">
              <Toolbar aria-label="Mail">
                <Button variant="ghost" size="sm"><PhPencilSimple /> New</Button>
                <Button variant="ghost" size="sm" :disabled="!picked.length">
                  <PhArrowBendUpLeft /> Reply
                </Button>
                <Button variant="ghost" size="sm" :disabled="!picked.length">
                  <PhTrash /> Delete
                </Button>
              </Toolbar>
              <div class="grow">
                <DataTable
                  :data="mail"
                  row-key="id"
                  size="sm"
                  selectable
                  selection-mode="row"
                  aria-label="Inbox"
                  @update:selection="(rows) => (picked = rows)"
                >
                  <template #columns="{ Column }">
                    <component :is="Column" field="from" label="From" />
                    <component :is="Column" field="subject" label="Subject" fill />
                    <component :is="Column" field="received" label="Received" />
                  </template>
                </DataTable>
              </div>
              <footer class="status">
                <span>{{ mail.length }} messages</span>
                <span>{{ picked.length ? `${picked.length} selected` : 'Ready' }}</span>
              </footer>
            </div>

            <!-- Display properties: tabs of settings, then OK, Cancel, Apply. -->
            <div v-else-if="win.id === 'display'" class="pane props">
              <Tabs v-model:active="tab" :items="['Background', 'Appearance', 'Settings']" />
              <section class="sheet">
                <template v-if="tab === 'Background'">
                  <div class="monitor" :style="{ background: wallpaper }" aria-hidden="true" />
                  <Field label="Wallpaper">
                    <Select v-model="wallpaper" :items="wallpapers" aria-label="Wallpaper" />
                  </Field>
                  <RadioGroup v-model="placement" aria-label="Display" class="row">
                    <Radio value="center" label="Center" />
                    <Radio value="tile" label="Tile" />
                    <Radio value="stretch" label="Stretch" />
                  </RadioGroup>
                </template>
                <template v-else-if="tab === 'Appearance'">
                  <Field label="Item">
                    <Select
                      v-model="item"
                      :items="choices(['Desktop', 'Title bar', 'Menu', 'Window'])"
                      aria-label="Item"
                    />
                  </Field>
                  <Field label="Font size">
                    <Slider v-model="fontSize" :min="8" :max="16" aria-label="Font size" />
                  </Field>
                  <Checkbox v-model="smooth" label="Smooth edges of screen fonts" />
                  <Checkbox label="Show window contents while dragging" disabled />
                </template>
                <template v-else>
                  <Field label="Screen area">
                    <Slider v-model="area" :min="0" :max="3" :step="1" aria-label="Screen area" />
                  </Field>
                  <p class="hint">{{ areas[area] }} pixels</p>
                  <Field label="Colors">
                    <Select
                      v-model="colors"
                      :items="choices(['256 Colors', 'High Color (16 bit)', 'True Color (24 bit)'])"
                      aria-label="Colors"
                    />
                  </Field>
                </template>
              </section>
              <footer class="actions">
                <Button variant="primary" @click="frames.display?.minimize()">OK</Button>
                <Button @click="close('display')">Cancel</Button>
                <Button disabled>Apply</Button>
              </footer>
            </div>

            <!-- Copying: one bar that fills, one that waits. -->
            <div v-else-if="win.id === 'copy'" class="pane copy">
              <p>Copying <b>report-q3.doc</b></p>
              <p class="hint">From A:\ to C:\My Documents</p>
              <Progress :value="copied" aria-label="Copied" />
              <p class="hint">
                {{ Math.max(1, Math.round((100 - copied) / 9)) }} seconds remaining
              </p>
              <Progress :value="null" aria-label="Checking the disk" />
              <footer class="actions">
                <Button @click="close('copy')">Cancel</Button>
              </footer>
            </div>

            <!-- Notepad: a menu bar and the page. -->
            <div v-else class="pane">
              <nav class="menubar" aria-label="Notepad">
                <Menu v-for="(items, name) in notepadMenus" :key="name" :items="items">
                  <template #trigger>
                    <Button variant="text" size="sm" class="menu-name">{{ name }}</Button>
                  </template>
                </Menu>
              </nav>
              <Textarea v-model="note" class="grow page" aria-label="Note" />
            </div>
          </ClassicWindow>
        </template>
      </div>

      <!-- The taskbar: Start, a button per window, the tray. -->
      <footer class="taskbar">
        <Menu :items="startItems" side="top" align="start">
          <template #trigger>
            <Button class="start"><PhWindowsLogo weight="fill" /> Start</Button>
          </template>
        </Menu>
        <span class="divider" aria-hidden="true" />
        <div class="tasks">
          <Button
            v-for="win in windows"
            :key="win.id"
            :ref="(el) => (tasks[win.id] = (el as { $el?: HTMLElement } | null)?.$el ?? null)"
            class="task"
            :pressed="win.open && front === win.id"
            @update:pressed="toggle(win.id)"
          >
            <template #leading><component :is="apps[win.id].icon" aria-hidden="true" /></template>
            <span class="task-label">{{ apps[win.id].title }}</span>
          </Button>
        </div>
        <span v-tooltip="today" class="tray" tabindex="0">
          <PhSpeakerHigh aria-hidden="true" />
          {{ time }}
        </span>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, markRaw, onScopeDispose, reactive, shallowRef, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import {
  Button,
  Checkbox,
  DataTable,
  Field,
  Menu,
  Progress,
  Radio,
  RadioGroup,
  Select,
  Slider,
  Tabs,
  Textarea,
  Toolbar,
  vTooltip,
} from 'vael-ui'
import {
  PhArrowBendUpLeft,
  PhDesktop,
  PhEnvelopeSimple,
  PhFiles,
  PhMonitor,
  PhNotepad,
  PhPencilSimple,
  PhSpeakerHigh,
  PhTrash,
  PhWindowsLogo,
} from '@phosphor-icons/vue'
import ClassicWindow from './classic/ClassicWindow.vue'

type AppId = 'mail' | 'display' | 'copy' | 'notepad'
type WindowHandle = { focus: () => void; minimize: () => void }
interface App {
  id: AppId
  title: string
  icon: Component
  at: { x: number; y: number; width: number; height: number }
}
const apps: Record<AppId, App> = {
  mail: {
    id: 'mail',
    title: 'Inbox - Mail',
    icon: markRaw(PhEnvelopeSimple),
    at: { x: 110, y: 24, width: 520, height: 300 },
  },
  display: {
    id: 'display',
    title: 'Display Properties',
    icon: markRaw(PhMonitor),
    at: { x: 470, y: 150, width: 360, height: 400 },
  },
  copy: {
    id: 'copy',
    title: 'Copying...',
    icon: markRaw(PhFiles),
    at: { x: 150, y: 360, width: 340, height: 230 },
  },
  notepad: {
    id: 'notepad',
    title: 'Untitled - Notepad',
    icon: markRaw(PhNotepad),
    at: { x: 220, y: 90, width: 400, height: 260 },
  },
}

const desktop = useTemplateRef<HTMLElement>('desktop')
const windows = reactive<{ id: AppId; open: boolean }[]>([
  { id: 'mail', open: true },
  { id: 'copy', open: true },
  { id: 'display', open: true },
])
const frames: Partial<Record<AppId, WindowHandle | null>> = reactive({})
const tasks: Partial<Record<AppId, HTMLElement | null>> = {}
const front = shallowRef<AppId>('display')

// Opens a window, or brings an open one to the front.
function show(id: AppId) {
  const win = windows.find((w) => w.id === id)
  if (!win) windows.push({ id, open: true })
  else if (win.open) frames[id]?.focus()
  else win.open = true
  front.value = id
}
// A taskbar button: the front window minimizes, any other comes forward.
function toggle(id: AppId) {
  const win = windows.find((w) => w.id === id)!
  if (win.open && front.value === id) frames[id]?.minimize()
  else show(id)
}
function close(id: AppId) {
  const at = windows.findIndex((w) => w.id === id)
  if (at !== -1) windows.splice(at, 1)
}

// Mail.
const mail = [
  { id: 1, from: 'Alex Morgan', subject: 'Q3 report draft', received: '9:12 AM' },
  { id: 2, from: 'Sam Taylor', subject: 'Re: Team offsite in March', received: '8:47 AM' },
  { id: 3, from: 'Riley Chen', subject: 'Invoice 2041 is ready', received: 'Yesterday' },
  { id: 4, from: 'Jordan Lee', subject: 'Backup finished', received: 'Yesterday' },
  { id: 5, from: 'Casey Park', subject: 'Lunch on Friday?', received: 'Mon' },
]
const picked = shallowRef<unknown[]>([])

// Display properties.
const choices = (labels: string[]) => labels.map((label) => ({ label, value: label }))
const tab = shallowRef('Background')
const wallpapers = [
  { label: '(None)', value: 'var(--ui-background)' },
  { label: 'Clouds', value: 'linear-gradient(#6fa8dc, #cfe2f3)' },
  { label: 'Forest', value: 'linear-gradient(#274e13, #6aa84f)' },
  { label: 'Sunset', value: 'linear-gradient(#e69138, #741b47)' },
]
const wallpaper = shallowRef(wallpapers[1]!.value)
const placement = shallowRef('stretch')
const item = shallowRef('Desktop')
const fontSize = shallowRef(11)
const smooth = shallowRef(true)
const areas = ['640 by 480', '800 by 600', '1024 by 768', '1280 by 1024']
const area = shallowRef(1)
const colors = shallowRef('High Color (16 bit)')

// Copying: the bar fills, then starts the next file.
const copied = shallowRef(12)
const tick = setInterval(() => (copied.value = copied.value >= 100 ? 0 : copied.value + 4), 400)
onScopeDispose(() => clearInterval(tick))

// Notepad.
const note = shallowRef('Things to bring on Friday:\n- the Q3 report\n- a floppy for Sam\n')
const notepadMenus = {
  File: [
    { label: 'New' },
    { label: 'Open...' },
    { label: 'Save' },
    { label: 'Print', disabled: true },
  ],
  Edit: [{ label: 'Undo' }, { label: 'Cut' }, { label: 'Copy' }, { label: 'Paste' }],
  Help: [{ label: 'About Notepad' }],
}

// Start.
const startItems = computed(() => [
  { label: 'Mail', icon: markRaw(PhEnvelopeSimple), onSelect: () => show('mail') },
  { label: 'Notepad', icon: markRaw(PhNotepad), onSelect: () => show('notepad') },
  { label: 'Display Properties', icon: markRaw(PhMonitor), onSelect: () => show('display') },
  { label: 'Copy files', icon: markRaw(PhFiles), onSelect: () => show('copy') },
  { label: 'My Computer', icon: markRaw(PhDesktop), disabled: true },
])

// The tray clock.
const now = shallowRef(new Date())
const clock = setInterval(() => (now.value = new Date()), 30_000)
onScopeDispose(() => clearInterval(clock))
const time = computed(() =>
  now.value.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
)
const today = computed(() => now.value.toLocaleDateString([], { dateStyle: 'full' }))
</script>

<style scoped>
.frame {
  container-type: inline-size;
}
.os {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  block-size: min(46rem, 85vh);
  color: var(--ui-text);
  background: var(--ui-background);
  font-family: var(--ui-font-family, inherit);
  font-size: 13px;
}
.desktop {
  position: relative;
  overflow: hidden;
}
.icons {
  display: grid;
  gap: 10px;
  padding: 12px;
  inline-size: max-content;
}
.icon {
  flex-direction: column;
  gap: 4px;
  inline-size: 76px;
  block-size: auto;
  padding: 4px;
  color: #fff;
  font-size: 12px;
  text-align: center;
  white-space: normal;
}
.icon :deep(.icon-inner) {
  flex-direction: column;
  gap: 4px;
}

.pane {
  display: flex;
  flex-direction: column;
  gap: 6px;
  block-size: 100%;
  min-block-size: 0;
}
.grow {
  flex: 1;
  min-block-size: 0;
  overflow: auto;
}
.status {
  display: flex;
  gap: 2px;
}
.status span {
  flex: 1;
  padding: 2px 6px;
  box-shadow:
    inset 1px 1px var(--bevel-lo),
    inset -1px -1px var(--bevel-hi);
  font-size: 12px;
}
.props .sheet {
  display: grid;
  gap: 10px;
  flex: 1;
  padding: 12px;
  background: var(--ui-surface);
  box-shadow:
    inset -1px -1px var(--bevel-frame),
    inset 1px 1px var(--bevel-hi);
}
.monitor {
  justify-self: center;
  inline-size: 150px;
  block-size: 96px;
  border: 8px solid var(--ui-surface);
  box-shadow: 0 0 0 2px var(--bevel-lo);
}
.row {
  display: flex;
  gap: 12px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-block-start: auto;
}
.hint {
  margin: 0;
  color: var(--ui-text-muted);
}
.copy p {
  margin: 0;
}
.menubar {
  display: flex;
}
.menu-name {
  min-inline-size: 0;
  padding-inline: 8px;
}
.page {
  font-family: 'Courier New', ui-monospace, monospace;
}

.taskbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  background: var(--ui-surface);
  box-shadow:
    inset 0 1px var(--bevel-face),
    inset 0 2px var(--bevel-hi);
}
.start {
  min-inline-size: 0;
  font-weight: 700;
}
.divider {
  align-self: stretch;
  inline-size: 2px;
  box-shadow:
    inset 1px 0 var(--bevel-lo),
    inset -1px 0 var(--bevel-hi);
}
.tasks {
  display: flex;
  flex: 1;
  gap: 3px;
  min-inline-size: 0;
}
.task {
  flex: 0 1 160px;
  min-inline-size: 0;
  justify-content: flex-start;
}
.task-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tray {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  box-shadow:
    inset 1px 1px var(--bevel-lo),
    inset -1px -1px var(--bevel-hi);
  font-size: 12px;
}
/* The windows behind the front one: a grey title bar. */
:deep(.win-header.inactive) {
  --title-from: #808080;
  --title-to: #b5b5b5;
}
:deep(.win-body) {
  padding: 6px;
}
@container (max-width: 640px) {
  .task-label {
    display: none;
  }
}
</style>
