<template>
  <div class="builder" :data-code="codeOpen ? '' : undefined">
    <ThemeProbe />
    <header class="toolbar">
      <div class="group">
        <!-- The title is the way back: an arrow alone was easy to miss. -->
        <h1 class="title">
          <Button
            v-tooltip="t('theming.nav.theming')"
            :as="RouterLink"
            :to="{ name: 'theming-overview' }"
            size="sm"
            variant="ghost"
            class="back"
          >
            <PhArrowLeft :size="16" aria-hidden="true" />
            {{ t('theming.builder.title') }}
          </Button>
        </h1>
      </div>
      <div class="group" data-tour="start">
        <Select
          :model-value="startValue"
          :items="baseItems"
          size="sm"
          panel-width="trigger"
          :max-panel-height="640"
          :aria-label="t('theming.builder.startFrom')"
          class="base"
          @update:model-value="(value) => value && choose(value as string)"
        >
          <template #start>
            <span class="base-label">{{ t('theming.builder.startFrom') }}</span>
          </template>
        </Select>
        <span v-if="edited" class="edited">{{ t('theming.builder.edited') }}</span>
      </div>
      <div class="group">
        <Button
          v-tooltip="{ content: t('theming.builder.undo'), keys: [mod, 'Z'] }"
          icon
          size="sm"
          variant="ghost"
          :aria-label="t('theming.builder.undo')"
          :disabled="!history.canUndo.value"
          @click="history.undo()"
        >
          <PhArrowUUpLeft :size="16" />
        </Button>
        <Button
          v-tooltip="{ content: t('theming.builder.redo'), keys: [mod, '⇧', 'Z'] }"
          icon
          size="sm"
          variant="ghost"
          :aria-label="t('theming.builder.redo')"
          :disabled="!history.canRedo.value"
          @click="history.redo()"
        >
          <PhArrowUUpRight :size="16" />
        </Button>
        <Button
          v-tooltip="resetLabel"
          icon
          size="sm"
          variant="ghost"
          :aria-label="resetLabel"
          :disabled="!edited"
          @click="resetToOrigin"
        >
          <PhArrowCounterClockwise :size="16" />
        </Button>
      </div>
      <div class="group" data-tour="shuffle">
        <Button
          v-tooltip="{ content: t('theming.builder.shuffle.colourTip'), keys: ['R'] }"
          variant="outline"
          size="sm"
          @click="recolourTheme"
        >
          <template #leading><PhDiceFive :size="16" /></template>
          {{ t('theming.builder.shuffle.label') }}
        </Button>
        <Button
          v-tooltip="{ content: t('theming.builder.shuffle.styleTip'), keys: ['⇧', 'R'] }"
          variant="ghost"
          size="sm"
          @click="roll()"
        >
          <template #leading><PhShuffle :size="16" /></template>
          {{ t('theming.builder.shuffle.style') }}
        </Button>
      </div>
      <span class="spacer" />
      <div class="group">
        <SelectButton
          v-model="scheme"
          :items="schemeItems"
          :allow-empty="false"
          size="sm"
          :aria-label="t('theming.builder.editing')"
          data-tour="scheme"
        />
        <Button
          v-model:pressed="inspecting"
          v-tooltip="{ content: t('theming.builder.inspect'), keys: ['I'] }"
          size="sm"
          variant="ghost"
          data-tour="inspect"
        >
          <template #leading><PhCursorClick :size="16" /></template>
          {{ t('theming.builder.inspectShort') }}
        </Button>
        <Button v-model:pressed="codeOpen" size="sm" variant="ghost" data-tour="code">
          <template #leading><PhCode :size="16" /></template>
          {{ t('theming.builder.code') }}
        </Button>
        <Button
          v-tooltip="t('theming.builder.tour.replay')"
          icon
          size="sm"
          variant="ghost"
          :aria-label="t('theming.builder.tour.replay')"
          @click="tourOpen = true"
        >
          <PhQuestion :size="16" />
        </Button>
        <Button size="sm" data-tour="share" @click="share">
          <template #leading>
            <PhCheck v-if="shared" :size="16" />
            <PhLink v-else :size="16" />
          </template>
          {{ shared ? t('theming.builder.linkCopied') : t('theming.builder.share') }}
        </Button>
      </div>
    </header>

    <div class="body">
      <aside class="inspector" :aria-label="t('theming.builder.controls')">
        <Tabs
          v-model:active="tab"
          :items="TABS"
          :aria-label="t('theming.builder.controls')"
          class="tabs"
          data-tour="tabs"
        >
          <template #tab="{ item }">{{ t(`theming.builder.tabs.${item}`) }}</template>
        </Tabs>
        <div class="inspector-scroll">
          <TokensPanel v-if="tab === 'tokens'" />
          <ComponentsPanel v-else-if="tab === 'components'" />
          <AdvancedPanel v-else />
        </div>
      </aside>

      <section class="canvas-pane" :aria-label="t('theming.builder.preview.label')">
        <div class="canvas-bar">
          <SelectButton
            v-model="view"
            :items="viewItems"
            :allow-empty="false"
            size="sm"
            :aria-label="t('theming.gallery.view')"
          />
          <Tabs
            v-if="view === 'components'"
            v-model:active="category"
            :items="categoryKeys"
            :aria-label="t('theming.gallery.view')"
            class="categories"
          >
            <template #tab="{ item }">{{ t(`taxonomy.${item}`) }}</template>
          </Tabs>
        </div>
        <div class="canvas-area">
          <PreviewFrame
            v-model:inspecting="inspecting"
            :view="view"
            :category="category"
            class="preview"
            @picked="onPicked"
            @key="(event) => onKey(event)"
          />
          <p v-if="inspecting" class="inspect-hint">{{ t('theming.builder.inspectHint') }}</p>
        </div>
      </section>

      <aside v-if="codeOpen" class="code-pane" :aria-label="t('theming.builder.code')">
        <p class="code-note" v-html="t('theming.builder.codeBody')" />
        <div class="code-head">
          <span class="file">theme.ts</span>
          <Button variant="ghost" size="sm" @click="copySource">
            <template #leading>
              <PhCheck v-if="copied" :size="14" />
              <PhCopy v-else :size="14" />
            </template>
            {{ copied ? t('component.copied') : t('component.copy') }}
          </Button>
        </div>
        <ThemeEditor :source="source" class="code" @change="(next) => commitTheme(next, 'code')" />
      </aside>
    </div>
    <LazyTour v-if="tourUsed" v-model:open="tourOpen" :steps="tourSteps" />
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onMounted,
  onUnmounted,
  provide,
  shallowRef,
  watch,
} from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  PhArrowLeft,
  PhArrowCounterClockwise,
  PhArrowUUpLeft,
  PhArrowUUpRight,
  PhCheck,
  PhCode,
  PhCursorClick,
  PhLink,
  PhCopy,
  PhDiceFive,
  PhShuffle,
  PhQuestion,
} from '@phosphor-icons/vue'
import { Button, Select, SelectButton, Tabs, toast, vTooltip } from 'vael-ui'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import { categories } from '../../taxonomy'
import AdvancedPanel from '../../theming/builder/AdvancedPanel.vue'
import ComponentsPanel from '../../theming/builder/ComponentsPanel.vue'
import PreviewFrame from '../../theming/builder/PreviewFrame.vue'
import ThemeProbe from '../../theming/builder/ThemeProbe.vue'
import TokensPanel from '../../theming/builder/TokensPanel.vue'
import { EDITOR } from '../../theming/builder/editor'
import { useHistory } from '../../theming/builder/history'
import { setIn } from '../../theming/builder/paths'
import type { Path } from '../../theming/builder/paths'
import ThemeEditor from '../../theming/builder/ThemeEditor.vue'
import { recolour, shuffle, STYLES } from '../../theming/builder/shuffle'
import type { StyleId } from '../../theming/builder/shuffle'
import { decodeTheme, encodeTheme, toJson } from '../../theming/builder/share'
import { sourceOf } from '../../theming/builder/source'
import type { Scheme, Target, ThemeJson } from '../../theming/builder/types'
import { THEMES, THEME_IDS } from '../../theming/themes'
import type { ThemeId } from '../../theming/themes'

const { t } = useI18n()
useHead({
  title: () => t('theming.builder.title'),
})
usePageDescription(() => t('theming.builder.lede'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.builder.title'), url: 'https://vael-ui.dev/theming/builder/' },
])

// The theme is the document: every control writes into it, and undo walks it back, along with
// where it started (a gallery theme or a shuffle), so Start from and Reset follow an undo too.
interface Start {
  base: ThemeId | null
  shuffled: StyleId | null
  origin: ThemeJson
}
const history = useHistory<{ theme: ThemeJson; start: Start }>({
  theme: {},
  start: { base: 'standard', shuffled: null, origin: {} },
})
const theme = computed(() => history.state.value.theme)
const commitTheme = (next: ThemeJson, merge?: string) =>
  history.commit({ ...history.state.value, theme: next }, merge)
const begin = (start: Start) => history.commit({ theme: start.origin, start })
const scheme = shallowRef<Scheme>('light')
const target = shallowRef<Target | null>(null)
const resolved = shallowRef<Record<string, string>>({})
const stage = shallowRef<HTMLElement | null>(null)
function set(path: Path, value: string | ThemeJson | undefined, merge?: string) {
  commitTheme(setIn(theme.value, path, value), merge)
}
provide(EDITOR, { theme, scheme, resolved, stage, target, set })

const source = computed(() => sourceOf(theme.value))

const base = computed(() => history.state.value.start.base)
const shuffled = computed(() => history.state.value.start.shuffled)
const origin = computed(() => history.state.value.start.origin)
const edited = computed(() => JSON.stringify(theme.value) !== JSON.stringify(origin.value))
// The gallery's themes, then a fresh shuffle in each style: both are places to start.
const baseItems = computed(() => [
  {
    label: t('theming.builder.startGallery'),
    items: THEME_IDS.map((id) => ({ label: t(`theming.gallery.names.${id}`), value: id })),
  },
  {
    label: t('theming.builder.shuffle.group'),
    items: STYLES.map((style) => ({
      label: t('theming.builder.shuffle.random', {
        style: t(`theming.builder.shuffle.styles.${style}`).toLocaleLowerCase(),
      }),
      value: `shuffle:${style}`,
    })),
  },
])
const startValue = computed(() => (shuffled.value ? `shuffle:${shuffled.value}` : base.value))
function choose(value: string) {
  if (value.startsWith('shuffle:')) roll(value.slice('shuffle:'.length) as StyleId)
  else startFrom(value as ThemeId)
}
// What you started from, by name: a gallery theme or a shuffled style.
const originName = computed(() =>
  shuffled.value
    ? t(`theming.builder.shuffle.styles.${shuffled.value}`)
    : t(`theming.gallery.names.${base.value ?? 'standard'}`),
)
const resetLabel = computed(() => t('theming.builder.resetTo', { name: originName.value }))
const startFrom = (id: ThemeId) => begin({ base: id, shuffled: null, origin: toJson(THEMES[id]) })
const resetToOrigin = () => commitTheme(origin.value)

// A shuffle is a starting point like a gallery theme: one undo step, and Reset comes back to it.
// New colours, same look: the theme as it is, edits and all, with its brand hue turned.
function recolourTheme() {
  commitTheme(recolour(theme.value))
  notify(t('theming.builder.shuffle.recoloured', { name: originName.value }))
}
// One toast, updated in place, however fast you shuffle.
function notify(title: string) {
  toast(title, {
    id: 'shuffle',
    description: t('theming.builder.shuffle.undo', { keys: `${mod} Z` }),
    action: { label: t('theming.builder.undo'), onClick: () => history.undo() },
    duration: 4000,
  })
}
function roll(style?: StyleId) {
  const next = shuffle(style)
  begin({ base: null, shuffled: next.style, origin: next.theme })
  if (next.theme.colorScheme === 'dark') scheme.value = 'dark'
  notify(
    t('theming.builder.shuffle.done', { style: t(`theming.builder.shuffle.styles.${next.style}`) }),
  )
}

const copied = shallowRef(false)
async function copySource() {
  await navigator.clipboard.writeText(source.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}

const schemeItems = computed(() => [
  { label: t('theming.builder.light'), value: 'light' },
  { label: t('theming.builder.dark'), value: 'dark' },
])

const TABS = ['tokens', 'components', 'advanced']
const tab = shallowRef('tokens')

const view = shallowRef<'app' | 'components' | 'component'>('app')
const viewItems = computed(() => [
  { label: t('theming.builder.preview.app'), value: 'app' },
  { label: t('theming.builder.preview.components'), value: 'components' },
  {
    label: target.value
      ? target.value.component[0]!.toUpperCase() + target.value.component.slice(1)
      : t('theming.builder.preview.component'),
    value: 'component',
    disabled: !target.value,
  },
])
const categoryKeys = categories.map((entry) => entry.key).filter((key) => key !== 'setup')
const category = shallowRef(categoryKeys[0]!)

// Picked from the list, the preview shows that component; picked in the preview, it stays put.
const inspecting = shallowRef(false)
let pickedInPreview = false
const onPicked = () => {
  pickedInPreview = true
  tab.value = 'components'
}
watch(
  () => target.value?.component,
  (component) => {
    if (component && !pickedInPreview) view.value = 'component'
    if (!component && view.value === 'component') view.value = 'app'
    pickedInPreview = false
  },
)

// Beside the preview where there's room for both; narrower, it waits to be asked for.
const codeOpen = shallowRef(false)

// A first visit gets the tour once; the ? button replays it.
const LazyTour = defineAsyncComponent(() => import('../../components/LazyTour.vue'))
const TOUR_SEEN = 'vael-ui-docs-builder-tour'
const tourOpen = shallowRef(false)
const tourUsed = shallowRef(false)
watch(tourOpen, (open) => {
  if (!open) return
  tourUsed.value = true
  localStorage.setItem(TOUR_SEEN, '1')
})
const TOUR = ['start', 'shuffle', 'tabs', 'inspect', 'scheme', 'code', 'share'] as const
const tourSteps = computed(() =>
  TOUR.map((id) => ({
    target: `[data-tour="${id}"]`,
    title: t(`theming.builder.tour.${id}.title`),
    description: t(`theming.builder.tour.${id}.body`),
  })),
)

// Undo and redo from anywhere but a text field, which keeps its own; I to inspect.
const mod = typeof navigator !== 'undefined' && /Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl'
// Pressed here, or in the preview's window and passed along (no target, nothing to prevent).
type Keys = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'> &
  Partial<Pick<KeyboardEvent, 'target' | 'preventDefault'>>
function onKey(event: Keys) {
  const el = event.target as HTMLElement | null | undefined
  const typing = !!el?.closest?.('input, textarea, [contenteditable="true"]')
  if (event.key === 'Escape' && inspecting.value) {
    inspecting.value = false
    return
  }
  if (typing) return
  const key = event.key.toLowerCase()
  if ((event.metaKey || event.ctrlKey) && key === 'z') {
    event.preventDefault?.()
    if (event.shiftKey) history.redo()
    else history.undo()
  } else if ((event.metaKey || event.ctrlKey) && key === 'y') {
    event.preventDefault?.()
    history.redo()
  } else if (!event.metaKey && !event.ctrlKey && !event.altKey && key === 'i') {
    inspecting.value = !inspecting.value
  } else if (!event.metaKey && !event.ctrlKey && !event.altKey && key === 'r') {
    if (event.shiftKey) roll()
    else recolourTheme()
  }
}

// The address holds the theme, so a reload or a link opens the same one.
const route = useRoute()
const router = useRouter()
let writing: ReturnType<typeof setTimeout> | undefined
async function writeAddress() {
  const query = {
    ...route.query,
    from: !base.value || base.value === 'standard' ? undefined : base.value,
    t: edited.value ? await encodeTheme(theme.value) : undefined,
  }
  await router.replace({ query })
}
onMounted(async () => {
  document.addEventListener('keydown', onKey)
  codeOpen.value = matchMedia('(min-width: 1401px)').matches
  // Opens on the scheme the page is in.
  const page = document.documentElement.dataset.theme
  if (page ? page === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
    scheme.value = 'dark'
  const from = route.query.from
  const id: ThemeId = typeof from === 'string' && from in THEMES ? (from as ThemeId) : 'standard'
  if (!localStorage.getItem(TOUR_SEEN)) tourOpen.value = true
  const linked = typeof route.query.t === 'string' ? await decodeTheme(route.query.t) : undefined
  const start: Start = { base: id, shuffled: null, origin: toJson(THEMES[id]) }
  history.state.value = { theme: linked ?? start.origin, start }
  watch([theme, base], () => {
    clearTimeout(writing)
    // Once edits rest: a write per drag frame would flood the history API.
    writing = setTimeout(writeAddress, 300)
  })
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKey)
  clearTimeout(writing)
})

const shared = shallowRef(false)
async function share() {
  clearTimeout(writing)
  await writeAddress()
  await navigator.clipboard.writeText(location.href)
  shared.value = true
  setTimeout(() => (shared.value = false), 1600)
}
</script>

<style scoped>
/* An editor, not an article: it fills the window under the site header, and each pane scrolls on
   its own. The preview is a window of its own, so nothing in it reaches the builder. */
.builder {
  --builder-mono: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  --pane-line: 1px solid var(--ui-border);
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  block-size: calc(100dvh - var(--docs-header-height));
  margin: -2.5rem -3.5rem -4rem;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  padding: 0.5rem 1rem;
  border-block-end: var(--pane-line);
  background: var(--ui-surface);
}
.title {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
}
.back {
  gap: 0.375rem;
  font: inherit;
  letter-spacing: inherit;
}
.group {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.spacer {
  flex: 1;
}
/* Room for the longest label it shows ("Ausgangspunkt  Zufällig: brutalistisch"). */
.builder :deep(.base) {
  inline-size: 18.5rem;
  max-inline-size: 100%;
}
.base-label {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  white-space: nowrap;
}
.edited {
  margin-inline-start: 0.375rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}

.body {
  display: grid;
  grid-template-columns: 23rem minmax(0, 1fr);
  min-block-size: 0;
}
.builder[data-code] .body {
  grid-template-columns: 23rem minmax(0, 1fr) 24rem;
}
.inspector {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-block-size: 0;
  border-inline-end: var(--pane-line);
}
.tabs {
  padding: 0.5rem 0.75rem 0;
}
.inspector-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 1rem 0.875rem 2rem 1rem;
  scrollbar-width: thin;
}
.canvas-pane {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-inline-size: 0;
  min-block-size: 0;
  /* A quiet backdrop, so the theme's own page reads as a window on it. */
  background: color-mix(in oklch, var(--ui-muted) 55%, var(--ui-surface));
}
.canvas-bar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-inline-size: 0;
  padding: 0.5rem 1rem;
}
.categories {
  flex: 1;
  min-inline-size: 0;
}
.canvas-area {
  position: relative;
  display: grid;
  min-block-size: 0;
  padding: 0 1rem 1rem;
}
.inspect-hint {
  position: absolute;
  inset-block-end: 1.75rem;
  inset-inline: 0;
  inline-size: fit-content;
  margin: 0 auto;
  padding: 0.375rem 0.75rem;
  border-radius: 999px;
  background: var(--ui-text);
  color: var(--ui-surface);
  font-size: 0.75rem;
  pointer-events: none;
}
.code-pane {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: 0.5rem;
  min-inline-size: 0;
  min-block-size: 0;
  padding: 1rem;
  border-inline-start: var(--pane-line);
}
.code-note {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  text-wrap: pretty;
}
.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.code {
  min-block-size: 0;
}
.file {
  color: var(--ui-text-muted);
  font-family: var(--builder-mono);
  font-size: 0.75rem;
}

/* Code beside the preview needs room; narrower, code takes the preview's place while open. */
@media (max-width: 1400px) {
  .builder[data-code] .body {
    grid-template-columns: 23rem minmax(0, 1fr);
  }
  .builder[data-code] .canvas-pane {
    display: none;
  }
  .code-pane {
    border-inline-start: 0;
  }
}
/* A phone or narrow window: one column that scrolls with the page, the preview a window in it. */
@media (max-width: 900px) {
  .builder {
    block-size: auto;
    margin: -1.5rem -1.25rem 0;
  }
  .body,
  .builder[data-code] .body {
    grid-template-columns: minmax(0, 1fr);
  }
  .inspector {
    border-inline-end: 0;
    border-block-end: var(--pane-line);
  }
  .inspector-scroll {
    max-block-size: 60dvh;
  }
  .builder[data-code] .canvas-pane {
    display: grid;
  }
  .canvas-area {
    block-size: 80dvh;
  }
  .code-pane {
    block-size: 80dvh;
  }
  .title {
    flex: 1 0 100%;
  }
  .spacer {
    display: none;
  }
}
</style>
