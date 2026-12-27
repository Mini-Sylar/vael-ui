// A field driving a Menu's rows (`input`): focus stays in it, its keys move the active row, and it
// names that row with aria-activedescendant. Loaded only by menus that are given a field.
import { nextTick, watch } from 'vue'
import type { Ref } from 'vue'
import { markIndicator } from './useHoverIndicator'
import type { UseTabIndicatorReturn } from './useTabIndicator'
import { isComposing } from './useLayerStack'
import { scrollIntoContainer } from './listScroll'
import type { VirtualElement } from './useFloatingPosition'
import type { MenuProps } from '../components/Menu/menuTypes'

export interface MenuInputContext {
  field: () => HTMLElement | null | undefined
  menuId: () => string
  open: Ref<boolean>
  entries: Ref<unknown>
  rowEls: Record<number, HTMLElement | null>
  indicator: UseTabIndicatorReturn
  stepEnabled: (from: number, delta: 1 | -1) => number | undefined
  /** Draws row `i` of a long list first; false when it's already there. */
  reveal: (i: number) => boolean
}

const INPUT_ARIA = ['aria-controls', 'aria-autocomplete', 'aria-activedescendant'] as const

export function createMenuInput(ctx: MenuInputContext) {
  let activeRow = -1
  let markedRow: HTMLElement | null = null
  let listening: HTMLElement | null = null
  let savedAria: Record<string, string | null> = {}
  // A row on the page: one a filter just took away may still be in the list for a moment.
  const rowAt = (i: number) => {
    const row = ctx.rowEls[i]
    return row?.isConnected ? row : null
  }

  function setActive(i: number, scroll: boolean) {
    activeRow = i
    const show = () => {
      const row = i >= 0 ? rowAt(i) : null
      markedRow?.removeAttribute('aria-selected')
      markedRow = row
      row?.setAttribute('aria-selected', 'true')
      markIndicator(ctx.indicator, row)
      if (row) listening?.setAttribute('aria-activedescendant', row.id)
      else listening?.removeAttribute('aria-activedescendant')
      // The list only: the page under it stays put, even before the panel is placed.
      const list = row?.closest<HTMLElement>('.ui-menu-body')
      if (scroll && row && list) scrollIntoContainer(list, row)
    }
    if (scroll && i >= 0 && !rowAt(i) && ctx.reveal(i)) void nextTick(show)
    else show()
  }

  function onKeydown(event: KeyboardEvent) {
    const field = listening
    if (!field || event.defaultPrevented || isComposing(event)) return
    if (!(event.target instanceof Node) || !field.contains(event.target)) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    let next: number | undefined
    if (event.key === 'ArrowDown') next = ctx.stepEnabled(activeRow, 1)
    else if (event.key === 'ArrowUp') next = ctx.stepEnabled(activeRow === -1 ? 0 : activeRow, -1)
    // Tab completes too, as in most editors' mention lists; Shift keeps its usual meaning.
    else if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey) {
      const row = rowAt(activeRow)
      if (!row) return
      // First, so the editor doesn't also start a new line or indent.
      event.preventDefault()
      event.stopPropagation()
      row.click()
      return
    }
    // No rows to move to: the key stays the field's.
    if (next === undefined) return
    event.preventDefault()
    event.stopPropagation()
    setActive(next, true)
  }

  const first = () => ctx.stepEnabled(-1, 1) ?? -1
  // Filtering while open starts again from the first match. Runs in the panel's scope.
  // The rows on the page, in order: rows keyed by value are the same elements when the same rows return.
  let rows: HTMLElement[] = []
  const shownRows = () =>
    Object.keys(ctx.rowEls)
      .map(Number)
      .sort((a, b) => a - b)
      .map(rowAt)
      .filter((row): row is HTMLElement => !!row)
  // New rows start from the top; the same rows again (a fresh array of them) keep their highlight.
  watch(
    ctx.entries,
    () => {
      if (!ctx.open.value || !listening) return
      const now = shownRows()
      const same = now.length === rows.length && now.every((row, i) => row === rows[i])
      rows = now
      setActive(same && activeRow >= 0 ? activeRow : first(), true)
    },
    { flush: 'post' },
  )

  function start() {
    const field = ctx.field()
    if (!field) return
    if (listening !== field) {
      stop()
      listening = field
      savedAria = Object.fromEntries(INPUT_ARIA.map((name) => [name, field.getAttribute(name)]))
      field.setAttribute('aria-controls', ctx.menuId())
      field.setAttribute('aria-autocomplete', 'list')
      document.addEventListener('keydown', onKeydown, true)
    }
    rows = shownRows()
    setActive(first(), true)
  }

  function stop() {
    const field = listening
    if (!field) return
    listening = null
    document.removeEventListener('keydown', onKeydown, true)
    for (const name of INPUT_ARIA) {
      const was = savedAria[name]
      if (was == null) field.removeAttribute(name)
      else field.setAttribute(name, was)
    }
    markedRow?.removeAttribute('aria-selected')
    markedRow = null
    activeRow = -1
  }

  return {
    start,
    stop,
    /** The panel is shown: start, or show the highlight on the row already active. */
    ready: () => (listening ? setActive(activeRow, false) : start()),
    point: (i: number) => listening && setActive(i, false),
    // Leaving the list hands the highlight back to the active row.
    leave: () => listening && queueMicrotask(() => listening && setActive(activeRow, false)),
    isListening: () => listening !== null,
  }
}

export type MenuInput = ReturnType<typeof createMenuInput>

// What a mirror copies so its text wraps and measures as the field's does.
const MIRRORED = [
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'fontStretch',
  'fontVariant',
  'letterSpacing',
  'wordSpacing',
  'lineHeight',
  'textTransform',
  'textIndent',
  'textAlign',
  'wordBreak',
  'tabSize',
  'direction',
] as const

// Where the word the caret is in starts, from the field's border box, unscrolled.
function wordStart(field: HTMLElement): { x: number; y: number; height: number } | null {
  if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
    const value = field.value
    let i = field.selectionStart ?? value.length
    while (i > 0 && !/\s/.test(value[i - 1]!)) i--
    // A browser can't say where a field's caret is: a hidden copy of its text can.
    const style = getComputedStyle(field)
    const mirror = document.createElement('div')
    for (const key of MIRRORED) mirror.style[key] = style[key]
    const area = field instanceof HTMLTextAreaElement
    // A scrollbar takes its width from the text.
    const bar =
      field.offsetWidth -
      field.clientWidth -
      parseFloat(style.borderLeftWidth) -
      parseFloat(style.borderRightWidth)
    Object.assign(mirror.style, {
      boxSizing: 'border-box',
      width: `${field.offsetWidth - Math.max(0, bar)}px`,
      position: 'absolute',
      top: '0',
      left: '0',
      visibility: 'hidden',
      overflow: 'hidden',
      whiteSpace: area ? style.whiteSpace : 'pre',
      overflowWrap: 'break-word',
    })
    mirror.textContent = value.slice(0, i)
    const mark = document.createElement('span')
    mark.textContent = /\S/.test(value[i] ?? '') ? value[i]! : '.'
    // The rest of the word too: it wraps as one.
    mirror.append(mark, /^\S*/.exec(value.slice(i + 1))![0])
    document.body.append(mirror)
    const at = {
      x: field.clientLeft + mark.offsetLeft,
      y: field.clientTop + mark.offsetTop,
      height: mark.offsetHeight,
    }
    // An input centres its one line; a mirror starts it at the top.
    if (!area)
      at.y +=
        (field.clientHeight -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom) -
          at.height) /
        2
    mirror.remove()
    return at
  }
  const selection = field.ownerDocument.getSelection()
  if (!selection?.rangeCount) return null
  const range = selection.getRangeAt(0).cloneRange()
  const node = range.startContainer
  if (!field.contains(node)) return null
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? ''
    let i = range.startOffset
    while (i > 0 && !/\s/.test(text[i - 1]!)) i--
    range.setStart(node, i)
  }
  range.collapse(true)
  const rect = range.getClientRects()[0] ?? range.getBoundingClientRect()
  if (!rect.height) return null
  const box = field.getBoundingClientRect()
  return {
    x: rect.left - box.left + field.scrollLeft,
    y: rect.top - box.top + field.scrollTop,
    height: rect.height,
  }
}

// Where the menu opens: the word's start as it opens, held there as you type on, not each letter.
export function caretAnchor(field: HTMLElement): VirtualElement | null {
  const at = wordStart(field)
  if (!at) return null
  return {
    getBoundingClientRect: () => {
      const box = field.getBoundingClientRect()
      const x = box.left + at.x - field.scrollLeft
      const y = box.top + at.y - field.scrollTop
      return new DOMRect(x, y, 0, at.height)
    },
    contextElement: field,
  }
}

/** The word a `trigger` starts, from it up to the caret. */
interface TriggerWord {
  start: number
  end: number
  query: string
  /** What a pick puts before the label unless `insertText` says otherwise: the trigger as typed. */
  prefix: string
}

type TextField = HTMLTextAreaElement | HTMLInputElement
const isTextField = (el: HTMLElement): el is TextField =>
  el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement

// The trigger's word before the caret: the trigger at the start or after a space, no space after it.
// Longer than any word a menu completes.
const REACH = 256

export function triggerWord(field: HTMLElement, trigger: string | RegExp): TriggerWord | null {
  if (!isTextField(field) || !trigger) return null
  const end = field.selectionStart
  if (end === null || field.selectionEnd !== end) return null
  if (typeof trigger !== 'string') {
    // The caret's line, at most REACH back: a slow pattern on a pasted line stays cheap.
    const lineStart = field.value.lastIndexOf('\n', end - 1) + 1
    const from = Math.max(lineStart, end - REACH)
    const cut = from > lineStart
    // Cut mid-line, a stand-in keeps `^` off the cut.
    const text = (cut ? '\uFFFF' : '') + field.value.slice(from, end)
    // Anchored to the caret here, so a pattern without `$` finds the word being typed, not the first.
    const atCaret = new RegExp(`(?:${trigger.source})$`, trigger.flags.replace(/[gy]/g, ''))
    const match = atCaret.exec(text)
    if (!match || (cut && match.index === 0)) return null
    const query = match.length > 1 ? (match[1] ?? '') : match[0]
    const prefix = match[0].slice(0, match[0].length - query.length)
    return { start: from - (cut ? 1 : 0) + match.index, end, query, prefix }
  }
  const before = field.value.slice(0, end)
  const start = before.lastIndexOf(trigger)
  if (start < 0 || (start > 0 && !/\s/.test(before[start - 1]!))) return null
  const query = before.slice(start + trigger.length)
  return /\s/.test(query) ? null : { start, end, query, prefix: trigger }
}

// The word the caret ends, for a menu opened by hand (a shortcut): empty after a space.
function caretWord(field: HTMLElement): TriggerWord | null {
  if (!isTextField(field)) return null
  const end = field.selectionStart
  if (end === null || field.selectionEnd !== end) return null
  const text = field.value
  let start = end
  while (start > 0 && !/\s/.test(text[start - 1]!)) start--
  return { start, end, query: text.slice(start, end), prefix: '' }
}

// Puts `text` in place of the word the way typing would, so Cmd+Z takes it back and v-model hears it.
function replaceWord(field: HTMLElement, word: TriggerWord, text: string): void {
  if (!isTextField(field)) return
  field.focus({ preventScroll: true })
  field.setSelectionRange(word.start, word.end)
  // The only undoable insert there is; deprecated, yet in every browser, and nothing replaces it.
  if (field.ownerDocument.execCommand('insertText', false, text)) return
  field.setRangeText(text, word.start, word.end, 'end')
  field.dispatchEvent(
    new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }),
  )
}

const CARET_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
])

// Calls `changed` whenever the text or the caret may have moved in `field`; returns the stop.
function watchField(field: HTMLElement, changed: (event?: Event) => void): () => void {
  const onKey = (event: KeyboardEvent) => CARET_KEYS.has(event.key) && changed(event)
  field.addEventListener('input', changed)
  field.addEventListener('click', changed)
  field.addEventListener('keyup', onKey)
  // Typed in before it listened, as the code loaded: read what's there now.
  if ((field.getRootNode() as Document | ShadowRoot).activeElement === field) changed()
  return () => {
    field.removeEventListener('input', changed)
    field.removeEventListener('click', changed)
    field.removeEventListener('keyup', onKey)
  }
}

/** @internal What Menu hands over for its field's `trigger`. */
export interface FieldWordOptions<T> {
  field: Ref<HTMLElement | null>
  open: Ref<boolean>
  trigger: () => MenuProps['trigger']
  insertText: (item: T) => string | undefined
  onQuery: (query: string) => void
}
/** @internal */
export interface FieldWord<T> {
  /** Closed by the user: it stays closed until another word. */
  dismiss: () => void
  /** Puts the picked row in place of the word. */
  pick: (item: T) => void
}

/**
 * `trigger`: the word it starts in the field opens the menu, reports its query and gets the pick.
 * Runs in Menu's own scope.
 */
export function createFieldWord<T extends { label: string }>(
  options: FieldWordOptions<T>,
): FieldWord<T> {
  const { open } = options
  let word: TriggerWord | null = null
  // Put away on this word (Escape, a click away): it stays closed until another word.
  let dismissedAt: number | null = null
  // Opened by hand (a shortcut sets `open`): the word at the caret then, while it lasts.
  let handAt: number | null = null
  // This code's own write to `open`, as you type: not a hand open.
  let syncing = false

  // The trigger at the caret: a function decides it from the text before the caret.
  function triggerHere(field: HTMLElement): string | RegExp | null {
    const trigger = options.trigger()
    if (typeof trigger !== 'function') return trigger || null
    const caret = (field as HTMLTextAreaElement).selectionStart
    if (typeof caret !== 'number') return null
    return trigger((field as HTMLTextAreaElement).value.slice(0, caret)) || null
  }
  function findWord(field: HTMLElement): TriggerWord | null {
    const trigger = triggerHere(field)
    if (!trigger) return null
    const typed = triggerWord(field, trigger)
    if (typed || handAt === null) return typed
    const here = caretWord(field)
    if (here?.start !== handAt) return null
    return { ...here, prefix: typeof trigger === 'string' ? trigger : '' }
  }
  // Typing opens it; a click or an arrow key only moves or closes an open one, as in an editor.
  function syncWord(event?: Event) {
    const field = options.field.value
    if (!field || !options.trigger()) return
    const next = findWord(field)
    if (!next) handAt = null
    if (next && next.query !== word?.query) options.onQuery(next.query)
    word = next
    if (next?.start !== dismissedAt) dismissedAt = null
    const show = !!next && dismissedAt === null && (open.value || !event || event.type === 'input')
    if (open.value === show) return
    syncing = true
    open.value = show
    syncing = false
  }
  // Opened by your code, not a typed trigger: it takes the word at the caret.
  watch(
    open,
    (now) => {
      if (!now) handAt = null
      const field = options.field.value
      if (!now || syncing || !field || !options.trigger()) return
      dismissedAt = null
      const trigger = triggerHere(field)
      if (!trigger) return
      handAt = triggerWord(field, trigger) ? null : (caretWord(field)?.start ?? null)
      word = findWord(field)
      if (word) options.onQuery(word.query)
    },
    { flush: 'sync' },
  )
  // Whether there's a trigger, not which: an inline `/regex/` is new on every render.
  watch(
    [options.field, () => !!options.trigger()],
    ([field, trigger], _, onCleanup) => {
      if (field && trigger) onCleanup(watchField(field, syncWord))
      else word = null
    },
    { immediate: true },
  )
  return {
    dismiss() {
      if (word) dismissedAt = word.start
    },
    pick(item) {
      const field = options.field.value
      const at = field && findWord(field)
      if (!at) return
      // The word it writes may match again (code completion): closed until the next word.
      dismissedAt = at.start
      handAt = null
      replaceWord(field, at, options.insertText(item) ?? `${at.prefix}${item.label} `)
    },
  }
}
