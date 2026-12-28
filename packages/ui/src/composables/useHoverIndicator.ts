import '../components/shared/indicator.css'
import '../components/shared/tokens.css'
import '../motion/timing.css'
import { effectScope, isRef, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { EffectScope } from 'vue'
import { useListeners } from './listen'
import { watchRendered } from './watchRendered'
import type { MaybeRefOrGetter } from 'vue'
import type { IndicatorMode, UseTabIndicatorReturn } from './useTabIndicator'
import type { ElRef } from './dom'
import { loadHoverHandoff, loadTabIndicator, indicatorGlide } from './lazyParts'
import { injectDefaults, runOutside } from '../config'
import { onLayoutMove } from '../motion/layoutMoved'
import { onPointerCheck, pointer, watchPointer } from './pointerWatch'
import { contextTarget, onContextTarget } from './contextTarget'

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
  /** @internal The caller's template renders `enabled` and `group` (props count): a regular-build component follows them as it updates, with no watcher. */
  rendered?: boolean
  /** @internal Over a disabled row the highlight stays where it was, as over a group label, and glides on from there. */
  keepOnDisabled?: boolean
  /** @internal What the highlight takes its corners from: the selected look a theme or `ui` shaped. */
  shapeOf?: (row: HTMLElement) => Element | null | undefined
}

const MARK = 'data-indicated'
let instances = 0
// A frame count, ticking only while a list waits on one: tells a list that was already on screen
// (its highlight fades in) from one that showed this frame (it appears with its list).
let frames = 0
let counting = false
function countFrame() {
  if (counting || typeof requestAnimationFrame === 'undefined') return
  counting = true
  requestAnimationFrame(() => {
    frames++
    counting = false
  })
}
const DISABLED = ':disabled, [aria-disabled="true"], [data-disabled]'
// What the pointer is on, besides a row: nothing of the list, a gap between its rows, or a row it
// can't take.
const OUT = 0
const GAP = 1
const BLOCKED = 2
type Spot = HTMLElement | typeof OUT | typeof GAP | typeof BLOCKED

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

  // The highlight's code loads apart, fetched as this sets up. The indicator itself starts on the
  // first hover or keyboard focus (a grouped list's at once, for its handoff), writing into the
  // refs handed out now.
  const into = {
    style: shallowRef<Record<string, string | undefined>>({}),
    placed: shallowRef(false),
  }
  let moved: UseTabIndicatorReturn | undefined
  const indicator: UseTabIndicatorReturn = {
    ...into,
    update: () => moved?.update(),
    follow: (at) => moved?.follow(at),
  }
  // Made at the first start: most lists never show a highlight.
  let later: EffectScope | undefined
  let gone = false
  let indicatorKit: typeof import('./useTabIndicator') | undefined
  let shownAt = frames
  if (listEl.value) countFrame()
  function start() {
    if (moved || !indicatorKit || gone) return
    const { useTabIndicator } = indicatorKit
    ;(later ??= effectScope(true)).run(() => {
      moved = runOutside(provided, () =>
        useTabIndicator(() => listEl.value, {
          listEl,
          into,
          orientation: options.orientation ?? 'vertical',
          selector: `[${MARK}="${id}"]`,
          scroller: typeof options.scroller === 'function' ? options.scroller() : options.scroller,
          matchCross: options.matchCross ?? true,
          maxGlide: () => (fromKeyboard ? (options.maxGlide ?? 3) : Number.POSITIVE_INFINITY),
          motion: () => toValue(options.motion) ?? provided?.value.motion,
          indicator: options.indicator,
          indicatorEl: options.indicatorEl,
          position: 'translate',
          glide: indicatorGlide,
          // On a list already showing, it fades in on that row; on one that just opened, it shows with it.
          measured: !!current && frames > shownAt,
        }),
      )
    })
  }
  if (typeof window !== 'undefined') {
    void loadTabIndicator().then((module) => {
      indicatorKit = module
      if (current || toValue(options.group)) start()
    })
  }
  function mark(el: HTMLElement | null, keyboard = false) {
    if (el === current) return
    current?.removeAttribute(MARK)
    current = el
    el?.setAttribute(MARK, id)
    const shape = el && options.shapeOf?.(el)
    const highlight = shape && indicatorOf()
    if (highlight) highlight.style.borderRadius = getComputedStyle(shape).borderRadius
    fromKeyboard = keyboard
    if (el) start()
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
  const letGo = () => pointerInside || behind() || mark(null)
  // Rows a neighbour's highlight can come over to; none while off or dragging.
  const rows = () => {
    const list = listEl.value
    if (!list || toValue(options.enabled) === false || dragging()) return []
    return [...list.querySelectorAll<HTMLElement>(options.itemSelector)].filter(
      (row) =>
        !row.matches(DISABLED) &&
        (!options.scope || row.closest(options.scope) === list) &&
        row.getClientRects().length > 0,
    )
  }
  const follow = <T>(source: () => T, run: (now: T) => void, opts?: { immediate?: boolean }) =>
    options.rendered ? watchRendered(source, run, opts) : void watch(source, run, opts)
  if (typeof window !== 'undefined' && options.group !== undefined)
    follow(
      () => !!toValue(options.group),
      (grouped) => {
        if (!grouped) return
        start()
        if (handoff) return
        void loadHoverHandoff().then((kit) => {
          if (gone) return
          handoff = kit
          entry = {
            group: () => toValue(options.group),
            list: () => listEl.value,
            indicator: indicatorOf,
            rows,
            mark,
            marked: () => current,
            inside: () => pointerInside,
            moves: () => kit.moves(options, provided?.value),
            letGo,
          }
          unjoin = kit.hoverJoin(entry)
        })
      },
      { immediate: true },
    )

  // Rows a drag is moving (a Sortable inside the list) aren't hovered: the highlight stands down.
  const dragging = () =>
    !!listEl.value?.querySelector('[data-dragging], [data-grabbed], [data-settling]')
  // The pointer's place in the list has one reading, whoever asks: the browser's enter and leave
  // events, or the check that runs while the pointer is here and nothing moves it.
  function spot(target: EventTarget | null): Spot {
    const list = listEl.value
    if (!list || !(target instanceof Element) || !list.contains(target)) return OUT
    if (dragging()) return BLOCKED
    // Between rows (a gap, a group label, a separator) it keeps the last one and glides on from
    // there; a row it can't take (disabled, or a nested list's) clears it.
    const row = target.closest(options.itemSelector)
    if (!row || (options.keepOnDisabled && row.matches(DISABLED))) return GAP
    return rowOf(target) ?? BLOCKED
  }
  // Behind an open context menu a list stands still: the row the menu is for keeps the highlight.
  // The menu's own lists go on.
  const behind = () => !!contextTarget() && !listEl.value?.closest('.ui-menu-positioner')
  let on: Spot = OUT
  // Its row was removed: over a label or a gap, there's nothing left to wait at.
  const lost = () => !!current && !current.isConnected
  let unwatch: (() => void) | undefined
  function arrive(now: Exclude<Spot, typeof OUT>, at: { clientX: number; clientY: number }) {
    on = now
    pointerInside = true
    unwatch ??= watchPointer(at)
    if (now === GAP) return void (lost() && mark(null))
    if (now === BLOCKED) return mark(null)
    mark(now)
    // In a group, the highlight comes over from the list that shows it.
    if (entry && toValue(options.group)) handoff?.enter(entry)
  }
  function depart(at: { clientX: number; clientY: number }) {
    on = OUT
    pointerInside = false
    unwatch = void unwatch?.()
    const focused = focusedRow()
    // In a group it stays a moment, as between rows, and can go on to a neighbour.
    if (current && indicatorOf() && toValue(options.group) && handoff && entry && !focused)
      return handoff.leave(entry, at)
    mark(focused)
  }
  // Rows that slid, scrolled or went away under a resting pointer, or something now covering it:
  // only a change counts, so a highlight the keyboard moved stays where the keys put it.
  const forget = onPointerCheck((under) => {
    if (toValue(options.enabled) === false || behind()) return
    const now = spot(under)
    if (now === on && !(now === GAP && lost())) return
    if (now === OUT) depart(pointer)
    else arrive(now, pointer)
    return true
  })
  const unhold = onContextTarget((target, under) => {
    if (toValue(options.enabled) === false) return
    if (target) {
      if (behind()) mark(rowOf(target), !pointerInside)
      return
    }
    // Closed: back to the pointer, wherever it is by now, or to the row focus returned to.
    const now = spot(under)
    if (now !== OUT) arrive(now, pointer)
    else if (pointerInside) depart(pointer)
    else mark(focusedRow())
  })
  // One listener for the four events, named by type: a closed popup's list sets up one watcher.
  const events = {
    pointerover(event: PointerEvent) {
      if (event.pointerType === 'touch' || toValue(options.enabled) === false || behind()) return
      const now = spot(event.target)
      if (now !== OUT) arrive(now, event)
    },
    pointerleave(event: PointerEvent) {
      if (event.pointerType !== 'touch' && !behind()) depart(event)
    },
    // Keyboard focus always wins, even with the pointer resting in the list: arrow keys move the
    // highlight with them. Pointer focus isn't :focus-visible, so a click leaves the hover alone.
    focusin() {
      if (toValue(options.enabled) === false || behind()) return
      const row = focusedRow()
      if (row || !pointerInside) mark(row, true)
    },
    focusout(event: FocusEvent) {
      if (behind()) return
      if (!pointerInside && !listEl.value?.contains(event.relatedTarget as Node | null)) mark(null)
    },
  }
  // Re-bound when the list element changes; a removed list lets go of its last row and the pointer.
  useListeners(listEl, events, (el) => {
    current = null
    on = OUT
    pointerInside = false
    unwatch = void unwatch?.()
    shownAt = frames
    if (el) countFrame()
  })
  // Rows sliding to new places (a row above left): it goes to where the hovered row comes to rest.
  onScopeDispose(
    onLayoutMove((parent) => {
      if (current && listEl.value?.contains(parent)) indicator.update()
    }),
  )
  onScopeDispose(() => {
    current = null
    gone = true
    later?.stop()
    unjoin?.()
    forget()
    unhold()
    unwatch?.()
  })
  if (isRef(options.enabled) || typeof options.enabled === 'function')
    follow(
      () => toValue(options.enabled),
      (enabled) => enabled === false && mark(null),
    )

  indicatorMarks.set(indicator, (el) => mark(el, true))
  return indicator
}

// Lets a list whose focus stays elsewhere (a Menu driven from an editor) place the highlight.
const indicatorMarks = new WeakMap<UseTabIndicatorReturn, (el: HTMLElement | null) => void>()
/** @internal Moves a list's highlight to `el`, as the keyboard would. */
export function markIndicator(indicator: UseTabIndicatorReturn, el: HTMLElement | null): void {
  indicatorMarks.get(indicator)?.(el)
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
  // Both callers pass a prop, so a regular-build component follows it as it updates.
  if (typeof window !== 'undefined')
    watchRendered(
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
