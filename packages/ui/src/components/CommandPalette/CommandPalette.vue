<template>
  <Dialog
    ref="dialogRef"
    v-model:open="open"
    :size="size"
    :position="position"
    :show-close="false"
    :modal="modal"
    :close-on-esc="closeOnEsc"
    :close-on-overlay="closeOnOverlay"
    :force-mount="forceMount"
    :motion="dialogMotion"
    :before-close="beforeClose"
    :teleport-to="teleportTo"
    :container="container"
    :scroll-target="scrollTarget"
    :scroll-fade="false"
    :initial-focus="() => inputEl"
    :aria-label="messages.commandPalette.label"
    :ui="dialogUi"
    @open-change="(value, details) => emit('open-change', value, details)"
  >
    <template #default="{ close }">
      <input
        ref="inputEl"
        :value="query"
        enterkeyhint="go"
        autocapitalize="off"
        autocorrect="off"
        type="text"
        role="combobox"
        autocomplete="off"
        spellcheck="false"
        aria-autocomplete="list"
        aria-expanded="true"
        :class="uiParts.input.class"
        :style="uiParts.input.style"
        :placeholder="placeholder ?? messages.commandPalette.placeholder"
        :aria-label="messages.commandPalette.label"
        :aria-controls="listId"
        :aria-activedescendant="activeId"
        @input="onInput"
        @keydown="onInputKeydown($event, close)"
      />
      <TransitionGroup
        :id="listId"
        :ref="registerListEl"
        tag="div"
        role="listbox"
        :aria-busy="loading || undefined"
        v-scroll-mask
        :class="uiParts.list.class"
        :style="uiParts.list.style"
        v-bind="rowsTransition"
      >
        <div
          key="indicator"
          ref="indicatorEl"
          role="none"
          aria-hidden="true"
          class="ui-indicator ui-command-palette-indicator"
          :style="indicatorStyle"
        />
        <div
          v-if="filteredItems.length === 0 && loading"
          key="loading"
          :class="[uiParts.empty.class, 'ui-command-palette-loading']"
          :style="uiParts.empty.style"
        >
          <slot name="loading"><LoaderMark /></slot>
        </div>
        <div
          v-else-if="filteredItems.length === 0"
          key="empty"
          :class="uiParts.empty.class"
          :style="uiParts.empty.style"
        >
          <slot name="empty">{{ messages.commandPalette.empty }}</slot>
        </div>
        <div
          v-for="row in rows"
          :id="row.kind === 'item' ? optionId(row.index) : undefined"
          :key="row.key"
          :role="row.kind === 'item' ? 'option' : 'group'"
          :aria-selected="row.kind === 'item' ? row.index === activeIndex : undefined"
          :aria-disabled="(row.kind === 'item' && row.item.disabled) || undefined"
          :aria-labelledby="row.kind === 'group' ? row.labelId : undefined"
          :aria-owns="row.kind === 'group' ? row.owns : undefined"
          :data-active="(row.kind === 'item' && row.index === activeIndex) || undefined"
          :data-disabled="(row.kind === 'item' && row.item.disabled) || undefined"
          :class="row.kind === 'item' ? uiParts.item.class : uiParts.groupLabel.class"
          :style="row.kind === 'item' ? uiParts.item.style : uiParts.groupLabel.style"
          @mousemove="row.kind === 'item' && point(row.index)"
          @click="row.kind === 'item' && selectItem(row.item, close)"
        >
          <span v-if="row.kind === 'group'" :id="row.labelId"
            ><slot name="group-label" :group="row.label" :items="row.items">{{
              row.label
            }}</slot></span
          >
          <slot
            v-else
            name="item"
            :item="row.item"
            :index="row.index"
            :active="row.index === activeIndex"
            :group="row.item.group"
            :select="() => selectItem(row.item, close)"
          >
            <component
              :is="row.item.icon"
              v-if="row.item.icon"
              aria-hidden="true"
              :class="uiParts.icon.class"
              :style="uiParts.icon.style"
            />
            <span class="ui-command-palette-item-body">
              <span :class="uiParts.itemLabel.class" :style="uiParts.itemLabel.style">{{
                row.item.label
              }}</span>
              <span
                v-if="row.item.description"
                :class="uiParts.itemDescription.class"
                :style="uiParts.itemDescription.style"
                >{{ row.item.description }}</span
              >
            </span>
            <span
              v-if="row.item.shortcut?.length"
              :class="uiParts.itemShortcut.class"
              :style="uiParts.itemShortcut.style"
            >
              <Kbd v-for="key in row.item.shortcut" :key="key">{{ key }}</Kbd>
            </span>
          </slot>
        </div>
      </TransitionGroup>
      <span role="status" :style="visuallyHidden">{{ resultsText }}</span>
      <div v-if="$slots.footer" :class="uiParts.footer.class" :style="uiParts.footer.style">
        <slot name="footer" :active-item="activeItem" :query="query" />
      </div>
    </template>
  </Dialog>
</template>

<script lang="ts">
import type { Component } from 'vue'
import { indicatorGlide } from '../../composables/lazyParts'

export interface CommandPaletteItem {
  id: string | number
  label: string
  description?: string
  value?: unknown
  /** Extra terms matched by the default filter alongside `label`. */
  keywords?: string[]
  disabled?: boolean
  icon?: Component
  /** Display-only hint, such as `['⌘', 'K']`, rendered as Kbd badges. It doesn't bind the key; add your own listener for that. */
  shortcut?: string[]
  /** Groups items that share it under a sticky heading, in first-seen order. They don't need to be adjacent in `items`. */
  group?: string
}
</script>

<script setup lang="ts" generic="T extends CommandPaletteItem = CommandPaletteItem">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import type { DialogCloseReason } from '../../composables/useDialog'
import type { BeforeClose } from '../../motion/types'
import './CommandPalette.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, nextTick, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useEasedHeight } from '../../composables/useEasedHeight'
import { useListeners } from '../../composables/listen'
import { useTabIndicator } from '../../composables/useTabIndicator'
import '../shared/indicator.css'
import Dialog from '../Dialog/Dialog.vue'
import type { DialogExposed } from '../Dialog/dialogTypes'
import type { DialogPosition, DialogSize } from '../Dialog/Dialog.vue'
import type { DialogOpenChangeDetails } from '../../composables/useDialog'
import { scrollIntoContainer } from '../../composables/listScroll'
import { normalizeText } from '../../composables/normalizeText'
import type { DOMTarget } from '../../composables/dom'
import Kbd from '../Kbd/Kbd.vue'
import LoaderMark from '../internal/LoaderMark.vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useMessages, commandPaletteMessages } from '../../messages'
import { vScrollMask } from '../../directives/vScrollMask'
import { useComponentList } from '../../motion/useMotion'
import { useMotionStyle } from '../../motion/context'
import type { CommandPaletteMotion } from '../../motion/types'
import { useOwnerScope } from '../../composables/ownerScope'

interface CommandPaletteGroupView {
  group: string | undefined
  entries: { item: T; index: number }[]
}

const rawProps = withDefaults(
  defineProps<
    {
      /** Commands to search and run. */
      items: ReadonlyArray<T>
      /** Search input placeholder. Falls back to the localized message. */
      placeholder?: string
      /** Custom filter function; replaces the default label/keywords match. Omit to use the built-in filter. */
      filter?: (item: T, query: string) => boolean
      /** Global shortcut that toggles `open`, such as `'mod+k'` (`mod` is Cmd on Mac, Ctrl elsewhere). Nothing listens until you set it. */
      shortcut?: string
      /** Closes the palette after an item is selected. @default true */
      closeOnSelect?: boolean
      /** Results are on their way (a server search): shows a spinner instead of "No results" while the list is empty. @default false */
      loading?: boolean
      /** Panel width, as in Dialog. @default 'lg' */
      size?: DialogSize
      /**
       * Where the panel anchors in the viewport. `'top'` matches the Spotlight/Raycast convention; `'center'` feels more like a Dialog.
       * @default 'top'
       */
      position?: DialogPosition
      /**
       * `false` turns off the overlay, scroll lock, focus trap and the inert page behind it. Escape-to-close and layer stacking still apply.
       * @default true
       */
      modal?: boolean
      /** Escape key closes the panel. @default true */
      closeOnEsc?: boolean
      /**
       * Clicking the overlay closes the panel. Has no effect when `modal` is `false`, since there's no overlay.
       * @default true
       */
      closeOnOverlay?: boolean
      /** Runs before the palette closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The palette stays open while the promise is pending. CommandPalette passes it to its Dialog. */
      beforeClose?: BeforeClose<DialogCloseReason>
      /**
       * Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. Forwarded to the underlying Dialog.
       * @default false
       */
      forceMount?: boolean
      /**
       * How it moves. `false` skips all of it: opening, closing, and the results easing to their new
       * height as you type (rows change at once). An object moves the dialog your way, like Dialog's:
       * values for its parts, `{ spring }`, or `enter` / `leave` hooks. `items` animates the rows
       * (`{ items: { initial: { item: { opacity: 0 } } } }`).
       * @default true
       */
      motion?: CommandPaletteMotion
      /** Teleport target: a CSS selector. Takes precedence over `container`. */
      teleportTo?: string
      /** Scopes the palette to one element instead of the viewport. Forwarded to the underlying Dialog. */
      container?: DOMTarget
      /** Element whose scrolling locks while the palette is open, if different from `container`. Forwarded to the underlying Dialog. */
      scrollTarget?: DOMTarget
      /** Class and style overrides for each part. */
      ui?: Partial<{
        panel: UiPartValue
        /** The box around the search field, the list and the footer. */
        body: UiPartValue
        input: UiPartValue
        list: UiPartValue
        groupLabel: UiPartValue
        item: UiPartValue
        empty: UiPartValue
        footer: UiPartValue
        /** The icon at the start of an item. */
        icon: UiPartValue
        /** An item's label. */
        itemLabel: UiPartValue
        /** An item's description, under its label. */
        itemDescription: UiPartValue
        /** An item's shortcut keys. */
        itemShortcut: UiPartValue
      }>
    } & {
      /** Whether the palette is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
      /** Search text. Resets to empty each time the palette opens. @default '' */
      query?: string
      /** Read to tell a `v-model:query` from a starting value. */
      'onUpdate:query'?: (value: string) => void
    } & /* @vue-ignore */ ElementAttrs<'onSelect' | 'placeholder' | 'size'>
  >(),
  {
    open: undefined,
    closeOnSelect: true,
    loading: false,
    size: 'lg',
    position: 'top',
    modal: true,
    closeOnEsc: true,
    closeOnOverlay: true,
    forceMount: false,
    motion: undefined,
  },
)
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const query = useModelProp<string>(
  rawProps,
  'query',
  (value) => emit('update:query', value),
  () => '',
)
// Hands a consumer's scoped CSS on to the teleported panel inside, and to its parts there.
useOwnerScope(
  '.ui-command-palette-input,.ui-command-palette-list,.ui-command-palette-group-label,.ui-command-palette-item,.ui-command-palette-item-icon,.ui-command-palette-empty,.ui-command-palette-footer',
)

const props = withProviderDefaults(rawProps, { motion: true })

const emit = defineEmits<{
  /** Fires when you pick an enabled item by click or Enter. */
  select: [item: T]
  /** Fires before the palette closes, with the reason; `details.cancel()` keeps it open. */
  'open-change': [value: boolean, details: DialogOpenChangeDetails]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
  /** Fires when `query` changes (`v-model:query`). */
  'update:query': [value: string]
}>()

// Yours (an object, or a shared style): rows come and go on the motion system, which eases the
// list's height too. Otherwise rows change at once and the list eases its height itself.
const style = useMotionStyle()
const itemsOf = (source: unknown) => (source as { items?: object } | undefined)?.items
const items = () => itemsOf(rawProps.motion) ?? itemsOf(style?.value?.commandPalette)
const listMotion =
  (typeof items() === 'object' || style?.value?.list) && props.motion !== false
    ? useComponentList(items, {
        key: 'list',
        part: 'item',
        name: 'CommandPalette',
        look: { opacity: 0 },
      })
    : undefined
const rowsTransition = computed(() =>
  listMotion
    ? listMotion.transition
    : {
        name: props.motion ? 'ui-command-palette-row' : undefined,
        css: !!props.motion,
        moveClass: 'ui-command-palette-row-move',
      },
)

defineSlots<{
  /** Custom row content for each item; call `select()` to pick it. `group` is its group's name. */
  item(props: {
    item: T
    index: number
    active: boolean
    group: string | undefined
    select: () => void
  }): unknown
  /** Custom content for a group's heading. `group` is its name; `items` are its items still
   * showing. */
  'group-label'(props: { group: string; items: T[] }): unknown
  /** Replaces the localized "no results" row shown when nothing matches. */
  empty(): unknown
  /** Replaces the spinner shown while `loading` and the list is empty. */
  loading(): unknown
  /** A strip under the list, such as key hints. `activeItem` is the highlighted item, if any. */
  footer(props: { activeItem: T | undefined; query: string }): unknown
}>()

const messages = useMessages({ commandPalette: commandPaletteMessages })

// Read as Select reads letters: É is an e, Ł an l, ß an ss.
function defaultFilter(item: T, q: string): boolean {
  const query = normalizeText(q)
  if (normalizeText(item.label).includes(query)) return true
  return item.keywords?.some((k) => normalizeText(k).includes(query)) ?? false
}

// Matches, gathered by group in first-seen order: the order rows show in, so arrow keys and
// indexes follow the screen even when a group is spread through `items`.
const filteredItems = computed<T[]>(() => {
  const q = query.value.trim().toLowerCase()
  const test = props.filter ?? defaultFilter
  const matched = q ? props.items.filter((item) => test(item, q)) : props.items
  const byGroup = new Map<string | undefined, T[]>()
  for (const item of matched) {
    const bucket = byGroup.get(item.group)
    if (bucket) bucket.push(item)
    else byGroup.set(item.group, [item])
  }
  return [...byGroup.values()].flat()
})

const listId = useId()
function optionId(index: number): string {
  return `${listId}-opt-${index}`
}

const groupedItems = computed<CommandPaletteGroupView[]>(() => {
  const groups: CommandPaletteGroupView[] = []
  filteredItems.value.forEach((item, index) => {
    let bucket = groups.find((g) => g.group === item.group)
    if (!bucket) {
      bucket = { group: item.group, entries: [] }
      groups.push(bucket)
    }
    bucket.entries.push({ item, index })
  })
  return groups
})

// A heading row is the group: its options sit beside it, so it claims them with aria-owns.
const rows = computed(() =>
  groupedItems.value.flatMap((group, groupIndex) => [
    ...(group.group
      ? [
          {
            kind: 'group' as const,
            key: `group:${group.group}`,
            label: group.group,
            labelId: `${listId}-group-${groupIndex}`,
            owns: group.entries.map((entry) => optionId(entry.index)).join(' '),
            items: group.entries.map((entry) => entry.item),
          },
        ]
      : []),
    ...group.entries.map(({ item, index }) => ({
      kind: 'item' as const,
      key: `item:${item.id}`,
      item,
      index,
    })),
  ]),
)

const activeIndex = shallowRef(-1)
const activeItem = computed<T | undefined>(() => filteredItems.value[activeIndex.value])

function enabledIndices(): number[] {
  const indices: number[] = []
  filteredItems.value.forEach((item, i) => {
    if (!item.disabled) indices.push(i)
  })
  return indices
}

watch(filteredItems, () => {
  glideFar = false
  const enabled = enabledIndices()
  activeIndex.value = enabled.length > 0 ? enabled[0]! : -1
})

watch(
  open,
  (value) => {
    if (!value) return
    query.value = ''
    const enabled = enabledIndices()
    activeIndex.value = enabled.length > 0 ? enabled[0]! : -1
  },
  { immediate: true },
)

const activeId = computed(() => (activeIndex.value >= 0 ? optionId(activeIndex.value) : undefined))

// TransitionGroup's ref is a component. Vapor gives no `$el` and calls this pre-mount: use the id.
const listEl = shallowRef<HTMLElement | null>(null)
function registerListEl(el: Element | { $el?: unknown } | null) {
  if (!el) listEl.value = null
  else if (el instanceof HTMLElement) listEl.value = el
  else if ('$el' in el && el.$el instanceof HTMLElement) listEl.value = el.$el
  else nextTick(() => (listEl.value = document.getElementById(listId)))
}

// Ease to the new height from the current one, so a restart mid-animation doesn't jump.
// The highlight slides between items, Tabs-style; a long jump (a new search) lands at once.
const indicatorEl = useTemplateRef<HTMLElement>('indicatorEl')
const { style: indicatorStyle } = useTabIndicator(() => [activeIndex.value, rows.value], {
  listEl,
  orientation: 'vertical',
  selector: '[role="option"][data-active]',
  scroller: true,
  matchCross: true,
  // As every list's highlight: only the keys jump, the pointer always glides.
  maxGlide: () => (glideFar ? Number.POSITIVE_INFINITY : 3),
  motion: () => !!props.motion,
  indicatorEl,
  position: 'translate',
  glide: indicatorGlide,
})

// A heading needs a fill only at the top, where rows and the last heading pass under it. The rest
// stay clear, so the highlight glides across them.
function markStuck() {
  const list = listEl.value
  const headings = [...(list?.querySelectorAll<HTMLElement>('[role="group"]') ?? [])]
  if (!list || !headings.length) return
  const top = list.scrollTop + (Number.parseFloat(getComputedStyle(list).paddingTop) || 0)
  const stuck = headings.map((el) => list.scrollTop > 0 && el.offsetTop < top + el.offsetHeight)
  headings.forEach((el, i) => el.toggleAttribute('data-stuck', stuck[i]))
}
// A press on a row leaves focus in the input, so typing goes on when a pick keeps it open.
function keepTyping(event: MouseEvent) {
  if ((event.target as Element).closest('[role="option"]')) event.preventDefault()
}
useListeners(listEl, { scroll: [markStuck, { passive: true }], mousedown: keepTyping })
watch(rows, markStuck, { flush: 'post' })

// The list eases its own height (with a soft edge): the panel mustn't ease the same change too.
// The dialog gets yours without `items`, which the rows read.
const dialogMotion = computed(() => {
  if (props.motion === false) return false
  if (typeof props.motion !== 'object') return { resize: false }
  const { items: _items, ...dialog } = props.motion
  return { resize: false, ...dialog }
})
useEasedHeight({
  el: () => listEl.value,
  source: rows,
  enabled: () => !!props.motion && !listMotion,
  edgeProperty: '--ui-command-palette-edge',
})

// Pointing at a half-hidden row mustn't scroll the list out from under the pointer.
let pointed = false
let glideFar = false
function point(index: number) {
  if (activeIndex.value === index) return
  pointed = true
  activeIndex.value = index
}

watch(activeIndex, (index) => {
  const byPointer = (glideFar = pointed)
  pointed = false
  if (index < 0 || byPointer) return
  nextTick(() => {
    const list = listEl.value
    const row = list?.querySelector<HTMLElement>(`#${CSS.escape(optionId(index))}`)
    if (!list || !row) return
    // A group's heading sticks to the top of the list, so moving up, the row has to stop below
    // its own heading instead of scrolling under it.
    let heading = row.previousElementSibling
    while (heading && heading.getAttribute('role') !== 'group') {
      heading = heading.previousElementSibling
    }
    // It sticks inside the list's top padding, so the room it takes is both together.
    const padding = Number.parseFloat(getComputedStyle(list).paddingTop) || 0
    list.style.scrollPaddingBlockStart =
      heading instanceof HTMLElement ? `${heading.offsetHeight + padding}px` : ''
    scrollIntoContainer(list, row)
  })
})

// Read out politely as you type: how many match, or that nothing does.
const resultsText = computed(() => {
  const count = filteredItems.value.length
  if (props.loading && count === 0) return messages.value.commandPalette.loading
  if (!query.value.trim()) return ''
  if (count === 0) return messages.value.commandPalette.empty
  return messages.value.commandPalette.results.replace('{count}', String(count))
})
const visuallyHidden = {
  position: 'absolute',
  inlineSize: '1px',
  blockSize: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const

function moveActive(delta: number) {
  const enabled = enabledIndices()
  if (enabled.length === 0) return
  const pos = enabled.indexOf(activeIndex.value)
  const next =
    pos === -1
      ? delta > 0
        ? 0
        : enabled.length - 1
      : (((pos + delta) % enabled.length) + enabled.length) % enabled.length
  activeIndex.value = enabled[next]!
}

function selectItem(item: T, close: () => void) {
  if (item.disabled) return
  emit('select', item)
  if (props.closeOnSelect) close()
}

// Not v-model: it skips input while a keyboard composes, and Android
// keyboards compose a whole word, so the list would wait for the space bar.
function onInput(event: Event) {
  query.value = (event.target as HTMLInputElement).value
}

function onInputKeydown(event: KeyboardEvent, close: () => void) {
  // Keys during IME composition belong to the input method (Enter commits the text).
  if (event.isComposing || event.keyCode === 229) return
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      moveActive(1)
      return
    case 'ArrowUp':
      event.preventDefault()
      moveActive(-1)
      return
    case 'Enter': {
      event.preventDefault()
      const item = filteredItems.value[activeIndex.value]
      if (item) selectItem(item, close)
      return
    }
    default:
      return
  }
}

const dialogRef = useTemplateRef<DialogExposed>('dialogRef')

function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const lower = shortcut.toLowerCase()
  // `mod++` binds the plus key itself.
  const plus = lower.endsWith('++')
  const tokens = (plus ? lower.slice(0, -2) : lower).split('+').map((t) => t.trim())
  const key = plus ? '+' : tokens.pop()!
  const has = (mod: string) => tokens.includes(mod)
  const mod = has('mod')
  // A modifier you didn't name doesn't count: `mod+k` isn't mod+shift+k.
  if (mod ? !(event.metaKey || event.ctrlKey) : event.ctrlKey !== has('ctrl')) return false
  if (!mod && event.metaKey !== has('meta')) return false
  if (event.altKey !== has('alt')) return false
  const alnum = /^[a-z0-9]$/.test(key)
  // Shift only counts for letters and digits: `?` is typed with it.
  if ((alnum || has('shift')) && event.shiftKey !== has('shift')) return false
  if (event.key.toLowerCase() === key) return true
  // Alt changes the letter typed on a Mac (Alt+N is ˜): the physical key decides.
  return (
    alnum && event.altKey && event.code === (/\d/.test(key) ? 'Digit' : 'Key') + key.toUpperCase()
  )
}

useEventListener(
  () => (props.shortcut && typeof window !== 'undefined' ? window : undefined),
  'keydown',
  (event: KeyboardEvent) => {
    if (!props.shortcut || !matchesShortcut(event, props.shortcut)) return
    event.preventDefault()
    if (open.value) dialogRef.value?.close()
    else open.value = true
  },
)

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.commandPalette,
  () => props.ui,
)
const dialogUi = computed(() => ({
  panel: resolveUiPart(cx, themedUi()?.panel, 'ui-command-palette-panel'),
  body: resolveUiPart(cx, themedUi()?.body, 'ui-command-palette-body'),
}))
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    input: resolveUiPart(cx, ui?.input, 'ui-command-palette-input'),
    list: resolveUiPart(cx, ui?.list, 'ui-command-palette-list'),
    groupLabel: resolveUiPart(cx, ui?.groupLabel, 'ui-command-palette-group-label'),
    item: resolveUiPart(cx, ui?.item, 'ui-command-palette-item'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-command-palette-item-icon'),
    empty: resolveUiPart(cx, ui?.empty, 'ui-command-palette-empty'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-command-palette-footer'),
    itemLabel: resolveUiPart(cx, ui?.itemLabel, 'ui-command-palette-item-label'),
    itemDescription: resolveUiPart(cx, ui?.itemDescription, 'ui-command-palette-item-description'),
    itemShortcut: resolveUiPart(cx, ui?.itemShortcut, 'ui-command-palette-item-shortcut'),
  }
})

const inputEl = useTemplateRef<HTMLInputElement>('inputEl')

defineExpose({
  /** Panel element (null while closed). */
  panelEl: computed(() => dialogRef.value?.panelEl ?? null),
  /** `true` while a `beforeClose` close is pending. */
  isClosing: computed(() => dialogRef.value?.isClosing ?? false),
  /** Closes the palette, running `@open-change` and `beforeClose` first. */
  close: () => dialogRef.value?.close(),
  /** Cancels a close pending in `beforeClose` and keeps the palette open. */
  cancelClose: () => dialogRef.value?.cancelClose(),
  /** Search input element (null while closed). */
  inputEl,
  /** Results list element (null while closed). */
  listEl,
  /** The hover and keyboard highlight, sliding between items (null while closed). With `motion: false` it moves at once, for your own animation. */
  highlightEl: indicatorEl,
  /** Items matching the current query, in `items` order. */
  filteredItems,
  /** Index of the highlighted item in `filteredItems` (`-1` when none). */
  activeIndex,
  /** The highlighted item, for acting on it from your own keys (copy, open in a new tab). */
  activeItem,
})
</script>
