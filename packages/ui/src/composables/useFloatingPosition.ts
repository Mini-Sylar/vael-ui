import { shallowRef, toValue, watch, onScopeDispose } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ElRef } from './dom'
import { restingRect } from './dom'
import type { Placement, Side } from '@floating-ui/dom'

export type Align = 'start' | 'center' | 'end'

type FloatingUi = typeof import('./floatingKit')
// Floating UI loads apart: only an open panel is placed, and it stays hidden until placed.
let floatingUi: FloatingUi | undefined
let loadingFloatingUi: Promise<FloatingUi> | undefined
/** @internal The positioning code, loaded once; every popover starts it as it sets up. */
export const loadFloatingUi = (): Promise<FloatingUi> =>
  (loadingFloatingUi ??= import('./floatingKit').then((module) => (floatingUi = module)))

export interface UseFloatingPositionOptions {
  referenceEl: ElRef<HTMLElement | null>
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
}

// Position absolute to avoid scroll jitter; hidden until computed.
const HIDDEN_STYLE: Record<string, string> = {
  position: 'absolute',
  top: '0px',
  left: '0px',
  visibility: 'hidden',
}

export function useFloatingPosition(options: UseFloatingPositionOptions) {
  if (typeof window !== 'undefined') void loadFloatingUi()
  const positionerStyle = shallowRef<Record<string, string>>({ ...HIDDEN_STYLE })
  const placement = shallowRef<Placement>('bottom')
  const transformOrigin = shallowRef('center center')
  // Available space (null when no constraint)
  const maxHeight = shallowRef<number | null>(null)
  // The anchor width `size` last read, set only when matchReferenceWidth is on.
  const size: { anchorInlineSize?: string } = {}
  // `update` is async (`computePosition` itself awaits a layout read); autoUpdate's own
  // ResizeObserver/scroll listeners routinely fire it again before an earlier call resolves — a
  // reference swap especially, which restarts the observers and typically gets several redundant
  // calls in the same burst. Without this, whichever call happens to resolve LAST wins even if an
  // EARLIER call for a newer reference resolves first, and consumers (Tooltip's warm-glide) see a
  // stream of stale/duplicate position updates instead of one settled value.
  let updateToken = 0

  async function update() {
    const reference = options.referenceEl.value
    const floating = options.floatingEl.value
    if (!reference || !floating || !floatingUi) return
    if (!reference.isConnected) return
    const token = ++updateToken
    const kit = floatingUi
    // The reference where it will rest: a trigger in an overlay still springing in isn't caught mid-flight.
    const resting = {
      getBoundingClientRect: () => restingRect(reference),
      contextElement: reference,
    }
    const result = await kit.place(resting, floating, options, maxHeight, size)
    // A newer call already started (or the scope was disposed and `update` will never be called
    // again) — this result is stale, discard it rather than clobber a more current position.
    if (token !== updateToken) return
    const [style, origin] = kit.placedStyle(floating, result, options, size)
    setStyle(style)
    placement.value = result.placement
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
  watch(
    () => [toValue(options.active), options.referenceEl.value, options.floatingEl.value] as const,
    ([isActive, reference], previous) => {
      const wasActive = previous?.[0] ?? false
      stopAutoUpdate?.()
      stopAutoUpdate = undefined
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
      }
      fresh = true
      const floating = options.floatingEl.value
      if (!isActive || !reference || !floating) return
      // Opened before the positioning code arrived: placed as soon as it does, hidden till then.
      const start = ({ autoUpdate }: FloatingUi) => {
        stopAutoUpdate = autoUpdate(reference, floating, update)
      }
      if (floatingUi) start(floatingUi)
      else {
        const token = updateToken
        void loadFloatingUi().then((module) => token === updateToken && start(module))
      }
      if (options.onReferenceDisconnected && typeof MutationObserver !== 'undefined') {
        disconnectObserver = new MutationObserver(() => {
          if (reference.isConnected) return
          disconnectObserver?.disconnect()
          disconnectObserver = undefined
          options.onReferenceDisconnected?.()
        })
        disconnectObserver.observe(document.body, { childList: true, subtree: true })
      }
    },
    { flush: 'post' },
  )

  // autoUpdate only reacts to layout, so a changed option needs its own nudge.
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
      if (stopAutoUpdate) void update()
    },
    { flush: 'post' },
  )

  onScopeDispose(() => {
    stopAutoUpdate?.()
    disconnectObserver?.disconnect()
    // In case an `update()` call is still in flight when the scope tears down — its resolution
    // must not write to a ref nothing will ever read again.
    updateToken++
  })

  return { positionerStyle, placement, transformOrigin, maxHeight, update }
}
