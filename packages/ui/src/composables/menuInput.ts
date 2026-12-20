// A field driving a Menu's rows (`input`): focus stays in it, its keys move the active row, and it
// names that row with aria-activedescendant. Loaded only by menus that are given a field.
import { nextTick, watch } from 'vue'
import type { Ref } from 'vue'
import { markIndicator } from './useHoverIndicator'
import type { UseTabIndicatorReturn } from './useTabIndicator'
import { isComposing } from './useLayerStack'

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
      if (scroll && row) row.scrollIntoView({ block: 'nearest' })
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
  watch(ctx.entries, () => ctx.open.value && listening && setActive(first(), true), {
    flush: 'post',
  })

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
