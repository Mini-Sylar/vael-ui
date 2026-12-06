import { effectScope, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import type { MaybeRefOrGetter } from 'vue'
import type { IndicatorMode, UseTabIndicatorReturn } from './useTabIndicator'
import type { ElRef } from './dom'
import { loadHoverHandoff, loadTabIndicator } from './lazyParts'
import { injectDefaults, runOutside } from '../config'
import { onLayoutMove } from '../motion/layoutMoved'

export interface UseHoverIndicatorOptions {
  /** The rows the indicator moves between, matched inside `listEl`. */
  itemSelector: string
  /** A row counts only when its nearest match for this is `listEl` itself, so a nested list (a submenu) keeps its own rows. */
  scope?: string
  orientation?: MaybeRefOrGetter<'horizontal' | 'vertical'>
  /** `listEl` scrolls and the indicator scrolls inside it. A function is asked once, on the
   * first highlight, so mounting reads no style. */
  scroller?: boolean | (() => boolean)
  /** Also match each row on the cross axis (rows inset by the list's padding). */
  matchCross?: boolean
  /** A move longer than this many rows jumps instead of gliding. @default 3 */
  maxGlide?: number
  /** `false` hides the indicator and stops tracking. */
  enabled?: MaybeRefOrGetter<boolean>
  /** `false` moves the indicator at once, for an animation of your own. Unset, it follows the nearest ConfigProvider's `motion`. */
  motion?: MaybeRefOrGetter<boolean | undefined>
  /** How it moves: `'glide'`, `'instant'` or a spring. Unset, it follows the nearest ConfigProvider's `indicator`. */
  indicator?: MaybeRefOrGetter<IndicatorMode | undefined>
  /** The indicator element. A spring writes to it directly each frame; without it, a spring falls back to the glide. */
  indicatorEl?: ElRef<HTMLElement | null>
  /** Lists sharing a group hand the highlight over: moving straight from one into a neighbour, it glides across instead of fading out and in. `false` or unset keeps it in this list. */
  group?: MaybeRefOrGetter<string | false | undefined>
}

const MARK = 'data-indicated'
let instances = 0
const DISABLED = ':disabled, [aria-disabled="true"], [data-disabled]'
// A row a scroll area shows: its middle is inside `box`.
const inside = (r: DOMRect, box: DOMRect) =>
  r.top + r.height / 2 >= box.top && r.top + r.height / 2 <= box.bottom

/**
 * A hover highlight that slides between rows: the row under a mouse or pen, or else the row with
 * keyboard focus. Marks that row `data-indicated` and positions an indicator element on it with
 * `useTabIndicator`. Touch is ignored, as hover styles are. Bind the returned `style` on an element
 * with the `ui-indicator` class inside the list, and give the list `position: relative;
 * isolation: isolate`.
 */
export function useHoverIndicator(
  listEl: ElRef<HTMLElement | null>,
  options: UseHoverIndicatorOptions,
): UseTabIndicatorReturn {
  const provided = injectDefaults()
  // Each instance marks with its own value, so a list nested inside another (a submenu, a table
  // in an expanded row) never measures the outer list's row, or the outer the inner's.
  const id = String(++instances)
  let current: HTMLElement | null = null
  let pointerInside = false
  // Keyboard jumps (typeahead, Home, End) land at once; the pointer always glides, however fast,
  // so a quick sweep chases the cursor instead of teleporting between the rows it skipped.
  let fromKeyboard = false

  // The highlight's code loads apart, fetched as this sets up: it shows only on a hover or a key.
  // It starts in this scope with the provider's defaults, writing into the refs handed out now.
  const into = {
    style: shallowRef<Record<string, string | undefined>>({}),
    placed: shallowRef(false),
  }
  let moved: UseTabIndicatorReturn | undefined
  const indicator: UseTabIndicatorReturn = { ...into, update: () => moved?.update() }
  const later = effectScope()
  let gone = false
  if (typeof window !== 'undefined') {
    void loadTabIndicator().then(({ useTabIndicator }) => {
      if (gone) return
      later.run(() => {
        moved = runOutside(provided, () =>
          useTabIndicator(() => listEl.value, {
            listEl,
            into,
            orientation: options.orientation ?? 'vertical',
            selector: `[${MARK}="${id}"]`,
            scroller:
              typeof options.scroller === 'function' ? options.scroller() : options.scroller,
            matchCross: options.matchCross ?? true,
            maxGlide: () => (fromKeyboard ? (options.maxGlide ?? 3) : Number.POSITIVE_INFINITY),
            motion: () => toValue(options.motion) ?? provided?.value.motion,
            indicator: options.indicator,
            indicatorEl: options.indicatorEl,
            position: 'translate',
          }),
        )
      })
    })
  }
  function mark(el: HTMLElement | null, keyboard = false) {
    if (el === current) return
    current?.removeAttribute(MARK)
    current = el
    el?.setAttribute(MARK, id)
    fromKeyboard = keyboard
    indicator.update()
  }

  function rowOf(target: EventTarget | null): HTMLElement | null {
    const list = listEl.value
    if (!list || !(target instanceof Element)) return null
    const row = target.closest<HTMLElement>(options.itemSelector)
    if (!row || !list.contains(row) || row.matches(DISABLED)) return null
    if (options.scope && row.closest(options.scope) !== list) return null
    return row
  }

  function focusedRow(): HTMLElement | null {
    const active = document.activeElement
    if (!active?.matches(':focus-visible')) return null
    return rowOf(active)
  }

  function indicatorOf(): HTMLElement | null {
    return (
      options.indicatorEl?.value ?? listEl.value?.querySelector(':scope > .ui-indicator') ?? null
    )
  }
  // Lists in a group hand the highlight over; that code loads only for them, and only in a browser
  // (a server render would start an import that outlives it).
  let handoff: typeof import('./hoverHandoff') | undefined
  let unjoin: (() => void) | undefined
  let entry: import('./hoverHandoff').HoverList | undefined
  const letGo = () => pointerInside || mark(null)
  // A pointer on its way in from a neighbour: the edge row nearest it, highlighted ahead of it.
  function edge(edge: 'first' | 'last', within: DOMRect) {
    const list = listEl.value
    if (!list || toValue(options.enabled) === false || dragging()) return null
    const rows = [...list.querySelectorAll<HTMLElement>(options.itemSelector)].filter(
      (row) =>
        !row.matches(DISABLED) &&
        (!options.scope || row.closest(options.scope) === list) &&
        row.getClientRects().length > 0 &&
        inside(row.getBoundingClientRect(), within),
    )
    return (edge === 'first' ? rows[0] : rows.at(-1)) ?? null
  }
  function take(at: 'first' | 'last', within: DOMRect) {
    const row = edge(at, within)
    if (row) mark(row)
    return !!row
  }
  if (typeof window !== 'undefined')
    watch(
      () => !!toValue(options.group),
      (grouped) =>
        grouped &&
        !handoff &&
        void loadHoverHandoff().then((kit) => {
          if (gone) return
          handoff = kit
          entry = {
            group: () => toValue(options.group),
            list: () => listEl.value,
            indicator: indicatorOf,
            edge,
            take,
            marked: () => current,
            inside: () => pointerInside,
            moves: () => kit.moves(options, provided?.value),
            letGo,
          }
          unjoin = kit.hoverJoin(entry)
        }),
      { immediate: true },
    )

  // Rows a drag is moving (a Sortable inside the list) aren't hovered: the highlight stands down.
  const dragging = () =>
    !!listEl.value?.querySelector('[data-dragging], [data-grabbed], [data-settling]')
  // One listener for the four events, named by type: a closed popup's list sets up one watcher.
  const on = {
    pointerover(event: PointerEvent) {
      if (event.pointerType === 'touch' || toValue(options.enabled) === false) return
      pointerInside = true
      if (dragging()) return mark(null)
      const row = rowOf(event.target)
      if (row) {
        mark(row)
        // In a group, the highlight comes over from the list that shows it.
        if (entry && toValue(options.group)) handoff?.enter(entry)
        return
      }
      // Between rows (a gap, a group label, a separator) it keeps the last one and glides on from
      // there; a row it can't take (disabled, or a nested list's) clears it.
      if (event.target instanceof Element && event.target.closest(options.itemSelector)) mark(null)
    },
    pointerleave(event: PointerEvent) {
      if (event.pointerType === 'touch') return
      pointerInside = false
      const focused = focusedRow()
      // In a group it stays a moment, as between rows, and can go on to a neighbour.
      if (current && indicatorOf() && toValue(options.group) && handoff && entry && !focused)
        return handoff.leave(entry, event)
      mark(focused)
    },
    // Keyboard focus always wins, even with the pointer resting in the list: arrow keys move the
    // highlight with them. Pointer focus isn't :focus-visible, so a click leaves the hover alone.
    focusin() {
      if (toValue(options.enabled) === false) return
      const row = focusedRow()
      if (row || !pointerInside) mark(row, true)
    },
    focusout(event: FocusEvent) {
      if (!pointerInside && !listEl.value?.contains(event.relatedTarget as Node | null)) mark(null)
    },
  }
  // VueUse re-binds when the list element changes and unbinds with the scope.
  useEventListener(listEl, Object.keys(on), (event: Event) =>
    on[event.type as keyof typeof on](event as never),
  )
  // Rows sliding to new places (a row above left): it goes to where the hovered row comes to rest.
  onScopeDispose(
    onLayoutMove((parent) => {
      if (current && listEl.value?.contains(parent)) indicator.update()
    }),
  )
  // A removed list lets go of its last row.
  watch(listEl, () => {
    current = null
  })
  onScopeDispose(() => {
    current = null
    gone = true
    later.stop()
    unjoin?.()
  })
  watch(
    () => toValue(options.enabled),
    (enabled) => enabled === false && mark(null),
  )

  return indicator
}

/**
 * @internal The current page's highlight handed between lists in a group (MenuList, Tree): `leave`
 * with where it showed, read before the DOM changes; `arrive` once the new one is in place.
 */
export function usePageHandoff(
  group: MaybeRefOrGetter<string | false | undefined>,
  motion: () => unknown,
  list: ElRef<HTMLElement | null>,
  highlight: () => HTMLElement | null,
) {
  const provided = injectDefaults()
  // Off with the component's or the provider's motion, or with instant indicators.
  const live = () =>
    (motion() ?? provided?.value.motion) === false || provided?.value.indicator === 'instant'
      ? undefined
      : toValue(group) || undefined
  let kit: typeof import('./hoverHandoff') | undefined
  let leaveGroup: (() => void) | undefined
  if (typeof window !== 'undefined')
    watch(
      () => !!toValue(group),
      (grouped) =>
        grouped &&
        !kit &&
        void loadHoverHandoff().then((k) => {
          if (disposed) return
          kit = k
          leaveGroup = k.pageJoin({ group: live, list: () => list.value, highlight })
        }),
      { immediate: true },
    )
  // Unmounted before the handoff code loaded: it never joins.
  let disposed = false
  onScopeDispose(() => {
    disposed = true
    leaveGroup?.()
  })
  return {
    leave(rect: DOMRect) {
      const name = live()
      if (name && list.value) kit?.pageLeave(name, list.value, rect)
    },
    arrive() {
      const name = live()
      if (name && list.value) kit?.pageArrive(name, list.value, highlight)
    },
  }
}
