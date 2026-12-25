import { getCurrentScope, shallowRef, toValue, watch, onScopeDispose } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ElRef } from './dom'
import type { Later } from '../motion/later'
import { runOrLater } from '../motion/later'
import { restingRect } from './dom'
import type { Placement, Side, VirtualElement } from '@floating-ui/dom'

export type Align = 'start' | 'center' | 'end'

/** A rect to anchor to instead of an element, such as the caret. `contextElement` is the element it sits in. */
export type { VirtualElement }

/** @internal A rect to open at, not an element to wire, focus or return to. */
export const isVirtualElement = (ref: unknown): ref is VirtualElement =>
  !!ref &&
  typeof ref === 'object' &&
  !(ref instanceof Element) &&
  typeof (ref as VirtualElement).getBoundingClientRect === 'function'

// A Range has no `contextElement`: it gets the element it sits in, so scrolls in there move it.
const withContext = (reference: HTMLElement | VirtualElement): HTMLElement | VirtualElement => {
  if (reference instanceof Element || reference.contextElement) return reference
  if (typeof Range === 'undefined' || !(reference instanceof Range)) return reference
  const node = reference.commonAncestorContainer
  const contextElement = node instanceof Element ? node : (node.parentElement ?? undefined)
  return {
    getBoundingClientRect: () => reference.getBoundingClientRect(),
    getClientRects: () => reference.getClientRects(),
    contextElement,
  }
}

// The element a reference sits in: itself, or a virtual one's `contextElement`.
const contextOf = (reference: HTMLElement | VirtualElement): Element | undefined => {
  const anchor = withContext(reference)
  return anchor instanceof Element ? anchor : anchor.contextElement
}

type FloatingUi = typeof import('./floatingKit')
// Floating UI loads apart: only an open panel is placed, and it stays hidden until placed.
let floatingUi: FloatingUi | undefined
let loadingFloatingUi: Promise<FloatingUi> | undefined
/** @internal The positioning code, loaded once; every popover starts it as it sets up. */
export const loadFloatingUi = (): Promise<FloatingUi> =>
  (loadingFloatingUi ??= import('./floatingKit').then((module) => (floatingUi = module)))

export interface UseFloatingPositionOptions {
  /** The anchor: an element, or a `VirtualElement` such as the caret's rect. Call `update()` when a virtual one moves. */
  referenceEl: ElRef<HTMLElement | VirtualElement | null>
  floatingEl: ElRef<HTMLElement | null>
  /** Positioning (and its scroll/resize tracking) only runs while true. */
  active: MaybeRefOrGetter<boolean>
  side?: MaybeRefOrGetter<Side>
  align?: MaybeRefOrGetter<Align>
  /** Gap between reference and floating element, along `side`. */
  sideOffset?: MaybeRefOrGetter<number>
  /** Shift along the alignment axis, independent of `align`. */
  alignOffset?: MaybeRefOrGetter<number>
  /** Writes the reference element's measured width into `positionerStyle` as `--ui-anchor-inline-size` (a custom property, not `inline-size` directly — the positioner still shrink-to-fits by default; only a component that opts in, like Select's panel, consumes the variable). Default false; Popover/Menu/Tooltip never pass this and are byte-for-byte unaffected. */
  matchReferenceWidth?: MaybeRefOrGetter<boolean>
  /** Caps the returned `maxHeight` at this value even when more viewport space is available — the available-space budget still wins when it's smaller. Omitted keeps today's behavior (viewport space is the only limit). */
  maxHeightCap?: MaybeRefOrGetter<number | undefined>
  /** Fires once if `referenceEl` is removed from the document while `active` — a route change under a delegated/external reference otherwise leaves `autoUpdate` repositioning against a detached node, which degenerates to a `{0,0,0,0}` rect. */
  onReferenceDisconnected?: () => void
  /** @internal Pins the edge facing the trigger (`bottom` above it, `right` to its left), so a panel that resizes grows away from the trigger instead of a frame behind it. */
  holdFacingEdge?: boolean
  /** @internal Holds the watcher until `later` starts: a closed panel that isn't warmed costs none. */
  later?: Later
}

// Position absolute to avoid scroll jitter; hidden until computed.
/** @internal Shared, so a closed shell and its panel's first style are the same object. */
export const HIDDEN_STYLE: Readonly<Record<string, string>> = Object.freeze({
  position: 'absolute',
  top: '0px',
  left: '0px',
  visibility: 'hidden',
})

export function useFloatingPosition(options: UseFloatingPositionOptions) {
  if (typeof window !== 'undefined') void loadFloatingUi()
  const positionerStyle = shallowRef<Record<string, string>>(HIDDEN_STYLE)
  const placement = shallowRef<Placement>('bottom')
  const transformOrigin = shallowRef('center center')
  // Available space (null when no constraint)
  const maxHeight = shallowRef<number | null>(null)
  // The anchor width `size` last read (only with matchReferenceWidth), and whether the trigger sits in a pinned bar.
  const size: { side?: Side; anchorInlineSize?: string; pinned?: { el: Element; fixed: boolean } } =
    {}
  // `update` is async (`computePosition` itself awaits a layout read); autoUpdate's own
  // ResizeObserver/scroll listeners routinely fire it again before an earlier call resolves — a
  // reference swap especially, which restarts the observers and typically gets several redundant
  // calls in the same burst. Without this, whichever call happens to resolve LAST wins even if an
  // EARLIER call for a newer reference resolves first, and consumers (Tooltip's warm-glide) see a
  // stream of stale/duplicate position updates instead of one settled value.
  let updateToken = 0
  // Boxes that have scrolled the trigger out of sight (floatingKit fills it while open): the panel
  // hides with its trigger instead of floating over what's there now.
  const scrolledAwayBy = new Set<EventTarget>()
  let stopWatching: (() => void) | undefined
  // Once it has been scrolled away, it fades out and back (and stays out of the way while hidden);
  // until then its style is exactly what was placed, so an entrance's own opacity is untouched.
  let everAway = false
  function withScrollAway(style: Record<string, string>): Record<string, string> {
    const away = scrolledAwayBy.size > 0
    everAway ||= away
    if (!everAway) return style
    return away
      ? {
          ...style,
          opacity: '0',
          visibility: 'hidden',
          pointerEvents: 'none',
          transition: 'opacity 120ms ease-out, visibility 0s linear 120ms',
        }
      : { ...style, opacity: '1', transition: 'opacity 120ms ease-out' }
  }

  async function update() {
    const reference = options.referenceEl.value
    const floating = options.floatingEl.value
    if (!reference || !floating || !floatingUi) return
    const context = contextOf(reference)
    if (context && !context.isConnected) return
    // A trigger hidden as its panel leaves (display: none on blur) has no box: measured, it reads
    // as 0,0 and the panel would fly to the corner on its way out. It stays where it was.
    if (context?.checkVisibility?.() === false) return
    // Nor has a Range whose text was just rewritten (bold on a selection): it stays until it's given a new one.
    if (reference instanceof Range && !fresh && !reference.getClientRects().length) return
    const token = ++updateToken
    const kit = floatingUi
    // The reference where it will rest: a trigger in an overlay still springing in isn't caught mid-flight.
    const resting =
      reference instanceof Element
        ? { getBoundingClientRect: () => restingRect(reference), contextElement: reference }
        : withContext(reference)
    const result = await kit.place(resting, floating, options, maxHeight, size)
    // A newer call already started (or the scope was disposed and `update` will never be called
    // again) — this result is stale, discard it rather than clobber a more current position.
    if (token !== updateToken) return
    const [style, origin] = kit.placedStyle(floating, result, options, size)
    setStyle(withScrollAway(style))
    placement.value = result.placement
    size.side = result.placement.split('-')[0] as Side
    transformOrigin.value = origin
  }

  // A pass that lands where the panel already is re-renders nothing; the first after a (re)start always lands.
  let fresh = true
  function setStyle(next: Record<string, string>) {
    const now = positionerStyle.value
    if (fresh || Object.keys({ ...now, ...next }).some((key) => now[key] !== next[key]))
      positionerStyle.value = next
    fresh = false
  }

  let stopAutoUpdate: (() => void) | undefined
  let disconnectObserver: MutationObserver | undefined
  // floatingEl is a source so a panel that mounts already open still starts positioning.
  runOrLater(options.later, () =>
    watch(
      () => [toValue(options.active), options.referenceEl.value, options.floatingEl.value] as const,
      ([isActive, reference], previous) => {
        const wasActive = previous?.[0] ?? false
        stopAutoUpdate?.()
        stopAutoUpdate = undefined
        stopWatching?.()
        stopWatching = undefined
        scrolledAwayBy.clear()
        everAway = false
        disconnectObserver?.disconnect()
        disconnectObserver = undefined
        // Invalidate whatever `update()` call might already be in flight for the config being torn
        // down — its result, whenever it resolves, must not overwrite what's set up next.
        updateToken++
        // Reset on (re)open, but not on reference swap while active (avoid blink)
        if (!isActive || !wasActive) {
          // Already hidden (a first open) stays the same object.
          if (positionerStyle.value.visibility !== 'hidden')
            positionerStyle.value = { ...HIDDEN_STYLE }
          maxHeight.value = null
          size.side = undefined
        }
        fresh = true
        // Read again on each open: a bar can be sticky on one screen size and not on another.
        size.pinned = undefined
        const floating = options.floatingEl.value
        if (!isActive || !reference || !floating) return
        if (!optionsWatched) watchOptions()
        // Opened before the positioning code arrived: placed as soon as it does, hidden till then.
        const start = ({ autoUpdate, watchSurroundings }: FloatingUi) => {
          const anchor = withContext(reference)
          stopAutoUpdate = autoUpdate(anchor, floating, update)
          stopWatching = watchSurroundings(anchor, scrolledAwayBy, update)
        }
        if (floatingUi) start(floatingUi)
        else {
          const token = updateToken
          void loadFloatingUi().then((module) => token === updateToken && start(module))
        }
        const context = contextOf(reference)
        if (context && options.onReferenceDisconnected && typeof MutationObserver !== 'undefined') {
          disconnectObserver = new MutationObserver(() => {
            if (context.isConnected) return
            disconnectObserver?.disconnect()
            disconnectObserver = undefined
            options.onReferenceDisconnected?.()
          })
          disconnectObserver.observe(document.body, { childList: true, subtree: true })
        }
      },
      // Started later, it takes in what's already so.
      { flush: 'post', immediate: !!options.later },
    ),
  )

  // autoUpdate only reacts to layout, so a changed option needs its own nudge: watched from the
  // first open, since nothing runs to nudge before it.
  const scope = getCurrentScope()
  let optionsWatched = false
  const watchOptions = () => {
    optionsWatched = true
    scope?.run(() =>
      watch(
        () => [
          toValue(options.side),
          toValue(options.align),
          toValue(options.sideOffset),
          toValue(options.alignOffset),
          toValue(options.matchReferenceWidth),
          toValue(options.maxHeightCap),
        ],
        () => {
          // A side asked for anew is where it goes.
          size.side = undefined
          if (stopAutoUpdate) void update()
        },
        { flush: 'post' },
      ),
    )
  }

  onScopeDispose(() => {
    stopAutoUpdate?.()
    stopWatching?.()
    disconnectObserver?.disconnect()
    // In case an `update()` call is still in flight when the scope tears down — its resolution
    // must not write to a ref nothing will ever read again.
    updateToken++
  })

  return { positionerStyle, placement, transformOrigin, maxHeight, update }
}
