import { computed, nextTick, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { ComponentPublicInstance, MaybeRefOrGetter, Ref } from 'vue'
import { focusTargetIn, getFocusable, scrollBoxOf, TAB_FOCUS } from './dom'
import { inBatches } from './listScroll'
import { watchResize } from './watchResize'
import type { ElRef } from './dom'

export type ScrollAlign = 'nearest' | 'start' | 'end' | 'center'

export interface UseVirtualizerOptions {
  /** The scrollable box — for Select/Combobox this is the panel body that
   * already receives `maxHeight` from usePopover. Unset, the nearest box around `listEl` that scrolls. */
  containerEl?: ElRef<HTMLElement | null>
  count: MaybeRefOrGetter<number>
  /** The list's own element, the one `listStyle` is bound to. Given, `keepFocused` and the
   * first-row measurement only look at rows inside it, so several lists can share one scroll box,
   * and an unset `scrollMargin` is measured from where it sits in the box. */
  listEl?: ElRef<HTMLElement | null>
  /** Row size in px. Omit to auto-measure: the first `[data-virtual-index]` element in the
   * list (`listEl`, else the container) is read once it renders, so give each row that attribute.
   * A 36px estimate is used until then. Ignored when `dynamic` is true. */
  itemSize?: MaybeRefOrGetter<number | undefined>
  overscan?: MaybeRefOrGetter<number | undefined>
  /** Fires once the rendered window's last index reaches `count - 1 - overscan` — re-arms when `count` changes, so a slow fetch can't be spammed while its own append is still landing. */
  onReachEnd?: () => void
  /** Per-row measurement instead of one shared `itemSize`, for content whose
   * height genuinely varies (wrapping text, a responsive card layout at a
   * breakpoint). Call the returned `measureRow(index, el)` for every
   * rendered row (e.g. a `:ref` callback) to report its real height. */
  dynamic?: MaybeRefOrGetter<boolean>
  /** Placeholder height for a row not yet measured, while `dynamic` is true. Default 40. */
  estimateSize?: MaybeRefOrGetter<number | undefined>
  /** Mirrors `onReachEnd`, firing once the window's first index nears 0 — re-arms the same way. */
  onReachStart?: () => void
  /** `dynamic` only: each row's identity. Measured heights follow the row, so prepending older
   * items (with `onReachStart`) keeps every height on its own row. Unset, rows go by index. */
  getKey?: (index: number) => string | number
  /** Px of content above the list inside the scroll box, such as a header or a form, so the window
   * and `scrollToIndex` start where the list does. The box's own top padding is counted for you.
   * Unset with `listEl`, it's the list's measured offset, kept current as the content above it
   * resizes; unset without, 0. */
  scrollMargin?: MaybeRefOrGetter<number | undefined>
  /** Keeps the row holding focus (focus within its `[data-virtual-index]` element, inside `listEl`
   * when given) rendered while
   * it scrolls out of the window, and sends Tab or Shift+Tab from outside to the first or last row,
   * as a list that renders every row would. For rows placed by `style`: a spacer-row layout would
   * leave a gap, so pass `false` there. Default `true`. */
  keepFocused?: MaybeRefOrGetter<boolean | undefined>
}

export interface VirtualRow {
  index: number
  start: number
  /** This row's own resolved height in px — `itemSize`/measured-first-row in
   * fixed mode, this row's own measurement (or the estimate) in dynamic mode. */
  size: number
  style: Record<string, string>
}

export interface UseVirtualizerReturn {
  /** Bind to a relative, full-height spacer inside the scroll container —
   * gives the container real scrollable height without rendering every row.
   * Only valid for an absolutely-positioned layout; a real `<table>` can't
   * use this (an absolutely-positioned `<tr>` stops being table-row layout
   * and breaks column alignment) — use `totalSize` with two spacer rows instead. */
  listStyle: Ref<Record<string, string>>
  /** The currently rendered window (visible rows + overscan on both sides), plus the focused row
   * with `keepFocused`. Each row's `style` places it with `top`, so a `translate` of its own (a
   * `v-animate` entrance) moves it from there. */
  items: Readonly<Ref<VirtualRow[]>>
  /** Scrolls so row `index` is visible per `align` (default 'nearest' — what
   * keyboard nav wants: never move a row that's already visible). Counts the box's top padding
   * and `scrollMargin`. */
  scrollToIndex: (index: number, align?: ScrollAlign) => void
  /** The resolved per-row size — the `itemSize` prop, or the measured first
   * row once available, or the 36px estimate before that. Fixed-size mode only. */
  measuredSize: Readonly<Ref<number | null>>
  /**
   * Reports one rendered row's real height. No-op unless `dynamic` is true.
   *
   * Call with `(index, el)` directly from an inline ref callback, or with just `index` to get
   * back a stable, internally-memoized `(el) => void` for that index instead - prefer the latter
   * for a `:ref` binding. An inline `(el) => measureRow(row.index, el)` arrow is a fresh function
   * identity every render, and Vue's ref diffing calls the OLD identity with `null` then the NEW
   * one with the element on every reactive update, not just a genuine mount/unmount - churning
   * this composable's own observe/unobserve bookkeeping (and, transitively, its own reactive
   * version bump) far more than the "one measurement per row, plus one per real resize" this API
   * implies. `measureRow(row.index)` returns the same function on every call for that index, so
   * Vue's diffing sees an unchanged ref and only invokes it on a real mount/unmount.
   */
  measureRow: {
    (index: number, el: HTMLElement | null): void
    /** The factory form's callback accepts the same wide type a template `:ref` binding always
     * hands a callback (an element OR a component's public instance) rather than the narrower
     * `HTMLElement` the two-argument form takes directly - so `:ref="measureRow(row.index)"` type-
     * checks without a caller needing to cast, matching how every other stable-ref-callback in
     * this codebase (and its consumers) is typed. Non-`HTMLElement` values are a no-op inside. */
    (index: number): (el: Element | ComponentPublicInstance | null) => void
  }
  /** Total height of all `count` rows, in px — same value `listStyle.blockSize`
   * carries, exposed as a number for layouts (a real `<table>`'s spacer rows)
   * that can't use `listStyle`'s absolute-positioning contract. */
  totalSize: Readonly<Ref<number>>
}

const ESTIMATED_SIZE = 36
const DEFAULT_ESTIMATE_SIZE = 40

// Row whose span [offsets[i], offsets[i+1]) contains `target`. offsets has
// length count+1 (a trailing total-height sentinel), always sorted ascending.
function findIndexAtOffset(offsets: number[], target: number): number {
  let lo = 0
  let hi = offsets.length - 2
  if (hi < 0) return 0
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (offsets[mid + 1]! <= target) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function useVirtualizer(options: UseVirtualizerOptions): UseVirtualizerReturn {
  // Read once per list element, not per scroll.
  const containerEl: ElRef<HTMLElement | null> =
    options.containerEl ?? computed(() => scrollBoxOf(options.listEl?.value))
  const scrollTop = shallowRef(0)
  // The box's visible height and top padding (where the list starts), read while it has rows.
  const containerSize = shallowRef(0)
  const paddingTop = shallowRef(0)
  const measuredSize = shallowRef<number | null>(null)

  const isDynamic = computed(() => toValue(options.dynamic) ?? false)
  const estimateSize = computed(() => toValue(options.estimateSize) ?? DEFAULT_ESTIMATE_SIZE)
  const overscan = computed(() => toValue(options.overscan) ?? 8)
  const count = computed(() => Math.max(0, toValue(options.count)))

  const ownMargin = computed(() => toValue(options.scrollMargin))
  // `listEl` without a `scrollMargin`: where the list sits in the box, measured on resize, never on scroll.
  const measuredTop = shallowRef(0)
  const autoMargin = () => !!options.listEl && ownMargin.value === undefined
  // Where the list starts in the box's scroll coordinates.
  const listTop = computed(() =>
    autoMargin() ? measuredTop.value : paddingTop.value + (ownMargin.value ?? 0),
  )
  const keepFocused = computed(() => toValue(options.keepFocused) ?? true)

  // Read when it gets rows, then on each resize of its border box (a padding change included).
  const sizedBox = () => (count.value > 0 && containerEl.value) || null
  function readSize() {
    const container = sizedBox()
    containerSize.value = container?.clientHeight ?? 0
    // Hidden, or out of the page (KeepAlive), a box goes back to the top and fires no scroll.
    if (containerSize.value) scrollTop.value = container!.scrollTop
    paddingTop.value = container
      ? Number.parseFloat(getComputedStyle(container).paddingTop) || 0
      : 0
    if (container && autoMargin()) measureListTop()
  }
  watch(sizedBox, readSize, { immediate: true, flush: 'post' })
  watchResize(sizedBox, readSize, { box: 'border-box' })

  // Fixed-size resolution — untouched by dynamic mode.
  const resolvedSize = computed(
    () => toValue(options.itemSize) ?? measuredSize.value ?? ESTIMATED_SIZE,
  )
  const hasResolvedSize = computed(
    () => toValue(options.itemSize) !== undefined || measuredSize.value !== null,
  )

  // Dynamic-size bookkeeping: a per-index measured-height cache plus a prefix-sum
  // offsets array, recomputed on every real measurement change. A plain O(n) pass
  // is fast enough at realistic row counts (tens of thousands); a fancier
  // incremental structure isn't worth the complexity unless that stops being true.
  const dynamicSizes = new Map<string | number, number>()
  const keyOf = (index: number) => options.getKey?.(index) ?? index
  const sizeAt = (index: number) => dynamicSizes.get(keyOf(index))
  const sizeVersion = shallowRef(0)
  const dynamicOffsets = computed<number[]>(() => {
    void sizeVersion.value // dependency-only read: recompute whenever a real measurement changes
    const offsets: number[] = [0]
    let acc = 0
    for (let i = 0; i < count.value; i++) {
      acc += sizeAt(i) ?? estimateSize.value
      offsets.push(acc)
    }
    return offsets
  })

  function applyMeasurement(index: number, rawHeight: number) {
    // Rounded: getBoundingClientRect()/ResizeObserver can report sub-pixel-
    // jittery values for the exact same laid-out content (browser rounding
    // varies with the container's fractional scroll offset), so a strict
    // !== on the raw float can keep "changing" forever.
    const size = Math.round(rawHeight)
    const key = keyOf(index)
    if (size > 0 && dynamicSizes.get(key) !== size) {
      const before = sizeAt(index) ?? estimateSize.value
      // A row above the view changing size would shift what's on screen: the scroll follows it.
      const container = containerEl.value
      const rowTop = dynamicOffsets.value[index]! + listTop.value
      if (container && index < count.value && rowTop < scrollTop.value) {
        container.scrollTop += size - before
        scrollTop.value = container.scrollTop
      }
      dynamicSizes.set(key, size)
      sizeVersion.value++
    }
  }

  // index <-> el bookkeeping for the ResizeObserver below.
  const elByIndex = new Map<number, HTMLElement>()
  const indexByEl = new Map<HTMLElement, number>()
  // Created with the first row it measures.
  let rowResizeObserver: ResizeObserver | undefined

  // Bound to a row's `:ref` — a fresh closure every render, so it fires on
  // every re-render, not just first mount. Re-measuring on each of those
  // calls used to be a real recursive-update bug: layout can report a
  // marginally different height per call during a scroll, each "different"
  // reading bumping sizeVersion and forcing another render, forever. The
  // `prevEl === el` check below makes repeat calls for an unchanged node a
  // no-op; real size changes are instead caught by the ResizeObserver above,
  // whose callback runs decoupled from Vue's render cycle so it can't nest
  // inside — and re-trigger — the update it's reacting to.
  // Row index is stable for a rendered item's whole lifetime in every real usage (rows append or
  // get replaced wholesale, never reorder in place), so this is a small, permanent cache, not a
  // leak - same reasoning a consumer's own app-level workaround for this used to rely on before
  // the factory overload below made it unnecessary.
  const rowRefCache = new Map<number, (el: Element | ComponentPublicInstance | null) => void>()

  function measureRow(index: number, el: HTMLElement | null): void
  function measureRow(index: number): (el: Element | ComponentPublicInstance | null) => void
  function measureRow(index: number, el?: HTMLElement | null) {
    if (arguments.length < 2) {
      let fn = rowRefCache.get(index)
      if (!fn) {
        fn = (rowEl) => measureRow(index, rowEl instanceof HTMLElement ? rowEl : null)
        rowRefCache.set(index, fn)
      }
      return fn
    }
    if (!isDynamic.value) return
    const prevEl = elByIndex.get(index)
    if (prevEl === el) return
    if (prevEl) {
      rowResizeObserver?.unobserve(prevEl)
      indexByEl.delete(prevEl)
    }
    if (!el) {
      elByIndex.delete(index)
      // Its callback goes with it: an endless list doesn't keep one per row it ever showed.
      rowRefCache.delete(index)
      return
    }
    elByIndex.set(index, el)
    indexByEl.set(el, index)
    // Its first size comes from the observer, after layout and before paint: no forced layout per row.
    if (typeof ResizeObserver === 'undefined')
      return applyMeasurement(index, el.getBoundingClientRect().height)
    rowResizeObserver ??= new ResizeObserver((entries) => {
      for (const entry of entries) {
        const index = indexByEl.get(entry.target as HTMLElement)
        if (index === undefined) continue
        const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height
        applyMeasurement(index, height)
      }
    })
    rowResizeObserver.observe(el)
  }

  const totalSize = computed(() =>
    isDynamic.value ? dynamicOffsets.value[count.value]! : count.value * resolvedSize.value,
  )
  const listStyle = computed<Record<string, string>>(() => ({
    position: 'relative',
    blockSize: `${totalSize.value}px`,
  }))

  const EMPTY = { start: 0, end: -1 }
  function computeRange(): { start: number; end: number } {
    const total = count.value
    if (total === 0) return EMPTY
    // The view in the list's own px: the box's padding and what's above the list are left out.
    const viewStart = scrollTop.value - listTop.value
    const viewEnd = viewStart + containerSize.value
    const over = overscan.value
    const dynamic = isDynamic.value
    const size = dynamic ? estimateSize.value : resolvedSize.value
    if (size <= 0) return EMPTY
    const clamp = (start: number, end: number) => {
      if (start > end || end < 0 || start >= total) return EMPTY
      const rows = { start: Math.max(0, start), end: Math.min(total - 1, end) }
      // Not before the box is read: the first render has to match the server's.
      if (!containerSize.value) return rows
      const batch = inBatches(rows.start, rows.end + 1, total)
      return { start: batch.start, end: batch.end - 1 }
    }
    // Wholly below the view: only the rows within `overscan` of it, so a far list renders none.
    if (viewEnd <= 0) return clamp(0, Math.ceil(viewEnd / size) - 1 + over)
    if (dynamic) {
      const offsets = dynamicOffsets.value
      const totalPx = offsets[total]!
      // Scrolled past: the same, from its end.
      if (viewStart >= totalPx)
        return clamp(total + Math.floor((viewStart - totalPx) / size) - over, total - 1)
      const firstVisible = findIndexAtOffset(offsets, Math.max(0, viewStart))
      const lastVisible = findIndexAtOffset(offsets, viewEnd)
      return clamp(firstVisible - over, lastVisible + over)
    }
    const from = Math.max(0, viewStart)
    const visibleCount = Math.max(1, Math.ceil((viewEnd - from) / size))
    const firstVisible = Math.floor(from / size)
    return clamp(firstVisible - over, firstVisible + visibleCount + over)
  }
  // Most scroll events don't move the window; returning the same object avoids per-pixel updates.
  const range = computed<{ start: number; end: number }>((previous) => {
    const next = computeRange()
    return previous?.start === next.start && previous.end === next.end ? previous : next
  })

  // keepFocused: the index of the row holding focus, or null.
  const focusedIndex = shallowRef<number | null>(null)
  const focusedKey = shallowRef<string | number | null>(null)
  // Rows added or removed above move the focused row: with `getKey` it's found again by its key.
  function keptIndex(): number | null {
    const index = focusedIndex.value
    if (index === null || !options.getKey) return index
    const key = focusedKey.value
    if (index < count.value && keyOf(index) === key) return index
    for (let i = 0; i < count.value; i++) if (keyOf(i) === key) return i
    return null
  }

  const items = computed<VirtualRow[]>(() => {
    const { start, end } = range.value
    const dynamic = isDynamic.value
    const size = resolvedSize.value
    const offsets = dynamic ? dynamicOffsets.value : null
    const pinSize = dynamic || hasResolvedSize.value
    const rows: VirtualRow[] = []
    const push = (index: number) => {
      const rowStart = offsets ? offsets[index]! : index * size
      const rowSize = offsets ? (sizeAt(index) ?? estimateSize.value) : size
      // `top`, not `translate`: a row's own translate (an entrance) stays free.
      const style: Record<string, string> = {
        position: 'absolute',
        insetInline: '0',
        top: `${rowStart}px`,
      }
      // Explicit height prevents ancestor resolve and multi-million-pixel rows.
      if (pinSize) style.blockSize = `${rowSize}px`
      rows.push({ index, start: rowStart, size: rowSize, style })
    }
    const kept = keepFocused.value ? keptIndex() : null
    const keep = kept !== null && kept < count.value && (kept < start || kept > end)
    if (keep && kept < start) push(kept)
    for (let index = start; index <= end; index++) push(index)
    if (keep && kept > end) push(kept)
    return rows
  })

  // Shared re-arm: new data at either end (count changing) is what should
  // re-enable both triggers, mirroring the single-direction original.
  let armedEnd = true
  let armedStart = true
  let lastCount = count.value
  watch(
    [count, range],
    ([currentCount, currentRange]) => {
      if (currentCount !== lastCount) {
        // Rows past the end (by index) are gone: their heights go with them.
        if (!options.getKey && currentCount < lastCount)
          for (const key of dynamicSizes.keys())
            if ((key as number) >= currentCount) dynamicSizes.delete(key)
        armedEnd = true
        armedStart = true
        lastCount = currentCount
      }
      if (currentRange.end < 0) return
      if (armedEnd && currentRange.end >= currentCount - 1 - overscan.value) {
        armedEnd = false
        options.onReachEnd?.()
      }
      if (armedStart && options.onReachStart && currentRange.start <= overscan.value) {
        armedStart = false
        options.onReachStart()
      }
    },
    { immediate: true },
  )

  // Where this list's rows live: its own element, so lists sharing a box don't read each other's.
  const scopeEl = () => options.listEl?.value ?? containerEl.value

  function measureFirstRow() {
    if (isDynamic.value) return
    if (toValue(options.itemSize) !== undefined) return
    if (measuredSize.value !== null) return
    const row = scopeEl()?.querySelector<HTMLElement>('[data-virtual-index]')
    if (!row) return
    const size = row.getBoundingClientRect().height
    if (size > 0) measuredSize.value = size
  }

  watch(items, () => measureFirstRow(), { flush: 'post' })

  function onScroll() {
    scrollTop.value = containerEl.value?.scrollTop ?? 0
  }
  // Follows `containerEl`, so a new box gets the listener and the old one loses it.
  watch(
    containerEl,
    (container, _, onCleanup) => {
      if (!container) return
      scrollTop.value = container.scrollTop
      measureFirstRow()
      container.addEventListener('scroll', onScroll, { passive: true })
      onCleanup(() => container.removeEventListener('scroll', onScroll))
    },
    { immediate: true },
  )

  // keepFocused: which row holds focus, and whether a Tab key moved it there.
  // Only while there are rows: an empty list (a closed Menu) keeps no listener.
  const focusTarget = () => (keepFocused.value && count.value > 0 && scopeEl()) || null
  const rowOf = (node: EventTarget | null) => {
    const row = (node as Element | null)?.closest?.<HTMLElement>('[data-virtual-index]')
    return row && scopeEl()?.contains(row) ? row : null
  }
  let tabbing: 'forward' | 'back' | null = null
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Tab') return
    tabbing = event.shiftKey ? 'back' : 'forward'
    setTimeout(() => (tabbing = null))
  }
  function onFocusin(event: FocusEvent) {
    const row = rowOf(event.target)
    focusedIndex.value = row ? Number(row.dataset.virtualIndex) : null
    focusedKey.value = focusedIndex.value === null ? null : keyOf(focusedIndex.value)
    const from = event.relatedTarget as Element | null
    if (!row || !tabbing || !from || rowOf(from)) return
    // Tabbed in from outside the rows: the edge row, as if every row were rendered.
    const back = tabbing === 'back'
    const edge = back ? count.value - 1 : 0
    const fromBelow = !!(row.compareDocumentPosition(from) & Node.DOCUMENT_POSITION_FOLLOWING)
    if (focusedIndex.value !== edge && back === fromBelow) void focusEdge(edge, back)
  }
  function onFocusout() {
    // Checked once focus has landed: a window blur keeps the row, a move out of the list drops it.
    setTimeout(() => {
      if (!scopeEl()?.contains(document.activeElement)) focusedIndex.value = focusedKey.value = null
    })
  }
  watch(
    focusTarget,
    (el, _, onCleanup) => {
      if (!el) return
      document.addEventListener('keydown', onKeydown, true)
      el.addEventListener('focusin', onFocusin)
      el.addEventListener('focusout', onFocusout)
      onCleanup(() => {
        document.removeEventListener('keydown', onKeydown, true)
        el.removeEventListener('focusin', onFocusin)
        el.removeEventListener('focusout', onFocusout)
      })
    },
    { immediate: true, flush: 'post' },
  )
  async function focusEdge(index: number, back: boolean) {
    scrollToIndex(index, back ? 'end' : 'start')
    await nextTick()
    const row = scopeEl()?.querySelector<HTMLElement>(`[data-virtual-index="${index}"]`)
    if (!row) return
    const target = back ? (getFocusable(row).at(-1) ?? focusTargetIn(row)) : focusTargetIn(row)
    target?.focus(TAB_FOCUS)
  }

  // The list's offset in the box. Its ancestors and everything before them are watched, so the
  // content above resizing moves the window with it.
  function measureListTop() {
    const list = options.listEl?.value
    const container = containerEl.value
    if (!list || !container?.contains(list)) return
    const top =
      list.getBoundingClientRect().top -
      container.getBoundingClientRect().top -
      container.clientTop +
      container.scrollTop
    measuredTop.value = Math.round(top)
  }
  if (options.listEl)
    watch(
      [options.listEl, containerEl, autoMargin] as const,
      ([list, container, auto], _, onCleanup) => {
        if (!list || !container || !auto || !container.contains(list)) return
        measureListTop()
        if (typeof ResizeObserver === 'undefined') return
        // Its first reports land after layout, so they read nothing that isn't already fresh.
        const observer = new ResizeObserver(measureListTop)
        for (let el: Element | null = list; el && el !== container; el = el.parentElement) {
          if (el !== list) observer.observe(el)
          for (let above = el.previousElementSibling; above; above = above.previousElementSibling)
            observer.observe(above)
        }
        onCleanup(() => observer.disconnect())
      },
      { immediate: true, flush: 'post' },
    )

  onScopeDispose(() => rowResizeObserver?.disconnect())

  function scrollToIndex(index: number, align: ScrollAlign = 'nearest') {
    const container = containerEl.value
    if (!container) return
    const dynamic = isDynamic.value
    const size = dynamic ? (sizeAt(index) ?? estimateSize.value) : resolvedSize.value
    const rowStart = (dynamic ? dynamicOffsets.value[index]! : index * size) + listTop.value
    const rowEnd = rowStart + size
    const viewStart = container.scrollTop
    const viewEnd = viewStart + container.clientHeight

    let target: number | undefined
    switch (align) {
      case 'start':
        target = rowStart
        break
      case 'end':
        target = rowEnd - container.clientHeight
        break
      case 'center':
        target = rowStart - container.clientHeight / 2 + size / 2
        break
      case 'nearest':
      default:
        if (rowStart < viewStart) target = rowStart
        else if (rowEnd > viewEnd) target = rowEnd - container.clientHeight
        break
    }
    if (target === undefined) return
    container.scrollTop = Math.max(0, target)
    scrollTop.value = container.scrollTop
    // A fresh container reads 0 until its first resize report, which would miss the target.
    if (!containerSize.value) containerSize.value = container.clientHeight
  }

  return { listStyle, items, scrollToIndex, measuredSize, measureRow, totalSize }
}
