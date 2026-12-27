// DataTable's `cellNavigation`: one cell is the body's Tab stop (roving tabindex) and the arrow keys
// move it. The stop is written to the cells, not rendered: moving it re-renders no row.
import { nextTick } from 'vue'
import { getFocusable, inlineKey, TAB_FOCUS } from './dom'

export interface CellNavigationContext {
  on: () => boolean
  root: () => HTMLElement | null
  entries: () => { kind: string; key: string }[]
  /** Cells in a row, the select and expand ones included. */
  columns: () => number
  /** The entries on the page now. */
  drawn: () => Iterable<number>
  findRow: (key: string) => HTMLElement | null
  /** Scrolls an entry that isn't drawn into being; false when every row is. */
  reveal: (index: number) => boolean
  rowsInView: (row: EventTarget | null) => number
  /** A key the grid doesn't use. */
  onKey: (event: KeyboardEvent, entry: number, index: number) => void
}

export interface CellNavigation {
  placeStop: () => void
  onKeydown: (event: KeyboardEvent) => void
  onFocusin: (event: FocusEvent) => void
}

export function createCellNavigation(ctx: CellNavigationContext): CellNavigation {
  let stop: { row: string; index: number } | null = null
  let stopEl: HTMLElement | null = null
  function cellEl(row: string, index: number): HTMLElement | null {
    return (
      ctx
        .findRow(row)
        ?.querySelector<HTMLElement>(
          `:scope > [data-cell="${Math.min(index, ctx.columns() - 1)}"]`,
        ) ?? null
    )
  }
  function moveStop(el: HTMLElement | null) {
    if (el === stopEl) return
    if (stopEl) stopEl.tabIndex = -1
    stopEl = el
    if (el) el.tabIndex = 0
  }
  // After each body render: the stop's cell, or, when its row scrolled out of the virtual window or
  // left, the same column in the first row drawn. A row on its way out is still drawn: the data says.
  function placeStop() {
    if (!ctx.on()) return moveStop(null)
    const entries = ctx.entries()
    const kept = !!stop && entries.some((entry) => entry.key === stop!.row)
    if (kept && stopEl?.isConnected && stopEl.tabIndex === 0) return
    let el = kept ? cellEl(stop!.row, stop!.index) : null
    if (!el) {
      for (const i of ctx.drawn())
        if (entries[i]?.kind === 'row') {
          el = cellEl(entries[i]!.key, stop?.index ?? 0)
          break
        }
    }
    // A recycled row keeps the old element's place in `stopEl` but not its tabindex.
    if (stopEl && !stopEl.isConnected) stopEl = null
    moveStop(el)
  }
  // The cell `target` sits in, when it's one of this table's own (not a nested table's).
  function ownCell(target: EventTarget | null): HTMLElement | null {
    const cell = (target as Element | null)?.closest?.<HTMLElement>('[data-cell]')
    if (!cell || cell.closest('.ui-datatable') !== ctx.root()) return null
    return cell
  }
  async function focusCell(entryIndex: number, index: number) {
    const entry = ctx.entries()[entryIndex]
    if (!entry) return
    stop = { row: entry.key, index }
    let el = cellEl(entry.key, index)
    if (!el && ctx.reveal(entryIndex)) {
      await nextTick()
      el = cellEl(entry.key, index)
    }
    moveStop(el)
    el?.focus()
  }
  // Tab from a cell passes over the controls in other cells: to an expanded row's content or the
  // header, else out of the table. Focus on the last control, and the browser's own Tab leaves from it.
  let leaving = false
  function tabOut(event: KeyboardEvent, cell: HTMLElement) {
    const table = ctx.root()!
    const back = event.shiftKey
    const beyond = getFocusable(table).filter(
      (el) =>
        cell.compareDocumentPosition(el) &
        (back ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING),
    )
    if (back) beyond.reverse()
    const next = beyond.find((el) => !ownCell(el))
    if (next) {
      event.preventDefault()
      next.focus(TAB_FOCUS)
      return
    }
    const edge = back ? table.querySelector<HTMLElement>('[data-cell]') : beyond.at(-1)
    leaving = true
    edge?.focus({ preventScroll: true })
    leaving = false
  }
  function onFocusin(event: FocusEvent) {
    if (leaving || !ctx.on()) return
    const cell = ownCell(event.target)
    const rowKey = cell?.parentElement?.dataset.rowKey
    // Focus inside a cell's controls (a click, a Tab) moves the Tab stop to that cell too.
    if (!cell || rowKey === undefined) return
    stop = { row: rowKey, index: Number(cell.dataset.cell) }
    moveStop(cell)
  }
  function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || !ctx.on()) return
    const cell = ownCell(event.target)
    const rowKey = cell?.parentElement?.dataset.rowKey
    if (!cell || rowKey === undefined) return
    // In the cell's own controls their keys are theirs; Escape comes back out to the cell. A popup
    // there that takes Escape first cancels it, and this skips it.
    if (event.target !== cell) {
      if (event.key === 'Escape') {
        event.preventDefault()
        cell.focus()
      }
      return
    }
    const entries = ctx.entries()
    const rowIndices: number[] = []
    entries.forEach((entry, i) => entry.kind === 'row' && rowIndices.push(i))
    const position = rowIndices.findIndex((i) => entries[i]!.key === rowKey)
    if (position === -1) return
    if (event.key === 'Tab') return tabOut(event, cell)
    const index = Number(cell.dataset.cell)
    const last = ctx.columns() - 1
    const ctrl = event.ctrlKey || event.metaKey
    let row = position
    let col = index
    switch (inlineKey(event.key, cell)) {
      case 'ArrowRight':
        col = Math.min(index + 1, last)
        break
      case 'ArrowLeft':
        col = Math.max(index - 1, 0)
        break
      case 'ArrowDown':
        row = Math.min(position + 1, rowIndices.length - 1)
        break
      case 'ArrowUp':
        row = Math.max(position - 1, 0)
        break
      case 'PageDown':
        row = Math.min(position + ctx.rowsInView(cell.parentElement), rowIndices.length - 1)
        break
      case 'PageUp':
        row = Math.max(position - ctx.rowsInView(cell.parentElement), 0)
        break
      case 'Home':
        col = 0
        if (ctrl) row = 0
        break
      case 'End':
        col = last
        if (ctrl) row = rowIndices.length - 1
        break
      case 'Enter':
      case 'F2': {
        const inner = getFocusable(cell)[0]
        if (!inner) return ctx.onKey(event, rowIndices[position]!, index)
        event.preventDefault()
        inner.focus()
        return
      }
      default:
        return ctx.onKey(event, rowIndices[position]!, index)
    }
    event.preventDefault()
    if (row !== position || col !== index) void focusCell(rowIndices[row]!, col)
  }

  return { placeStop, onKeydown, onFocusin }
}
