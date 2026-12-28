import { computed, effectScope, nextTick, shallowRef, toValue, watch } from 'vue'
import type { ComponentPublicInstance, Ref } from 'vue'
import { useListeners } from './listen'
import { scrollBoxOf } from './dom'
import type {
  ScrollAlign,
  UseVirtualizerOptions,
  UseVirtualizerReturn,
  VirtualRow,
} from './useVirtualizer'

type VirtualizerModule = typeof import('./useVirtualizer')

// Loads with the first long list: an app of short lists never ships it. One request for the page.
const loaded = shallowRef<VirtualizerModule>()
let request: Promise<VirtualizerModule> | undefined
/** @internal Fetches the virtualizer once; every list shares the request. */
export const loadVirtualizer = () =>
  (request ??= import('./useVirtualizer').then((module) => (loaded.value = module)))

/** @internal What a spacer-row list reads: its rows sit between two spacers, so `style` is empty. */
export interface LazyVirtualizerReturn extends Pick<
  UseVirtualizerReturn,
  'items' | 'totalSize' | 'measureRow' | 'scrollToIndex'
> {
  /** The real virtualizer is running; until then `items` is an estimate over the current view. */
  ready: Readonly<Ref<boolean>>
}

const noop = () => {}
const NO_STYLE: Record<string, string> = {}
const FALLBACK_SIZE = 36
const FALLBACK_DYNAMIC_SIZE = 40

/**
 * @internal `useVirtualizer` for a spacer-row list, fetched the first time `wanted()` is true.
 * Already loaded, it runs at once. Until it arrives, rows are estimated over the current view and
 * the last `scrollToIndex` is replayed once it lands.
 */
export function useLazyVirtualizer(
  options: UseVirtualizerOptions,
  wanted: () => boolean,
): LazyVirtualizerReturn {
  // The default box is found once here and shared with the real one.
  if (!options.containerEl) {
    const listEl = options.listEl
    options = { ...options, containerEl: computed(() => scrollBoxOf(listEl?.value)) }
  }
  const containerEl = options.containerEl!
  const real = shallowRef<UseVirtualizerReturn | null>(null)
  // Created in setup, so the real one's watchers and observers stop with the component.
  const scope = effectScope()
  let pending: [number, ScrollAlign | undefined] | null = null

  const start = (module: VirtualizerModule) => {
    if (real.value) return
    real.value = scope.run(() => module.useVirtualizer(options)) ?? null
    if (!pending) return
    const [index, align] = pending
    pending = null
    void nextTick(() => real.value?.scrollToIndex(index, align))
  }
  if (loaded.value) start(loaded.value)
  else if (typeof window !== 'undefined') {
    // Fetched as soon as the list is long, started as soon as it has arrived.
    const stop = watch(
      () => wanted() && (loaded.value ?? true),
      (state) => {
        if (state === true) return void loadVirtualizer()
        if (!state) return
        start(state)
        stop()
      },
      { immediate: true, flush: 'sync' },
    )
  }

  const size = () =>
    toValue(options.dynamic)
      ? (toValue(options.estimateSize) ?? FALLBACK_DYNAMIC_SIZE)
      : (toValue(options.itemSize) ?? FALLBACK_SIZE)
  const count = () => Math.max(0, toValue(options.count))
  // The box can scroll while the module is on its way: each scroll re-reads the estimate.
  const scrolled = shallowRef(0)
  useListeners(() => (real.value ? null : containerEl.value), {
    scroll: [() => scrolled.value++, { passive: true }],
  })
  // Rows over the box's current view at the estimated size; the box is read once it renders.
  const fallbackRows = computed<VirtualRow[]>(() => {
    const box = containerEl.value
    const total = count()
    const rowSize = size()
    if (real.value || total === 0 || rowSize <= 0) return []
    const over = toValue(options.overscan) ?? 8
    void scrolled.value
    const firstVisible = Math.floor((box?.scrollTop ?? 0) / rowSize)
    const visible = Math.max(1, Math.ceil((box?.clientHeight ?? 0) / rowSize))
    const last = Math.min(total - 1, firstVisible + visible + over)
    const rows: VirtualRow[] = []
    for (let index = Math.max(0, firstVisible - over); index <= last; index++)
      rows.push({ index, start: index * rowSize, size: rowSize, style: NO_STYLE })
    return rows
  })

  function measureRow(index: number, el: HTMLElement | null): void
  function measureRow(index: number): (el: Element | ComponentPublicInstance | null) => void
  function measureRow(index: number, el?: HTMLElement | null) {
    if (arguments.length < 2) return real.value ? real.value.measureRow(index) : noop
    real.value?.measureRow(index, el ?? null)
  }
  return {
    ready: computed(() => !!real.value),
    items: computed(() => real.value?.items.value ?? fallbackRows.value),
    totalSize: computed(() => real.value?.totalSize.value ?? count() * size()),
    measureRow,
    scrollToIndex: (index, align) => {
      if (real.value) real.value.scrollToIndex(index, align)
      else pending = [index, align]
    },
  }
}
