import { shallowRef, toValue, watch, onScopeDispose } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { ElRef } from './dom'
import { restingRect } from './dom'
import type { Middleware, Placement, Platform, Side } from '@floating-ui/dom'

export type Align = 'start' | 'center' | 'end'

type FloatingUi = typeof import('@floating-ui/dom')
// Floating UI loads apart: only an open panel is placed, and it stays hidden until placed.
let floatingUi: FloatingUi | undefined
let loadingFloatingUi: Promise<FloatingUi> | undefined
/** @internal The positioning code, loaded once; every popover starts it as it sets up. */
export const loadFloatingUi = (): Promise<FloatingUi> =>
  (loadingFloatingUi ??= import('@floating-ui/dom').then((module) => (floatingUi = module)))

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

// Coarse mapping for transform-origin (enough for scale/fade).
const BLOCK_ORIGIN: Record<Side, string> = {
  top: 'bottom',
  bottom: 'top',
  left: 'center',
  right: 'center',
}
const INLINE_ORIGIN: Record<Align, string> = {
  start: 'left',
  center: 'center',
  end: 'right',
}

function toPlacement(side: Side, align: Align): Placement {
  return align === 'center' ? side : (`${side}-${align}` as Placement)
}

function toTransformOrigin(placement: Placement): string {
  const [side, align = 'center'] = placement.split('-') as [Side, Align | undefined]
  const vertical = side === 'top' || side === 'bottom'
  const block = BLOCK_ORIGIN[side]
  const inline = INLINE_ORIGIN[align]
  return vertical ? `${inline} ${block}` : `${block} ${inline}`
}

// Grows from the trigger's centre, on the edge facing it, even after flip and shift move the panel.
const triggerOrigin: Middleware = {
  name: 'triggerOrigin',
  fn({ x, y, rects, placement }) {
    const side = placement.split('-')[0] as Side
    const clamp = (value: number, max: number) => Math.round(Math.min(Math.max(value, 0), max))
    const centerX = clamp(rects.reference.x + rects.reference.width / 2 - x, rects.floating.width)
    const centerY = clamp(rects.reference.y + rects.reference.height / 2 - y, rects.floating.height)
    const data =
      side === 'top' || side === 'bottom'
        ? { x: centerX, y: side === 'top' ? rects.floating.height : 0 }
        : { x: side === 'left' ? rects.floating.width : 0, y: centerY }
    return { data }
  },
}

// One pass asks each middleware for the same offset parent and direction: read them once per pass.
function onePass(platform: Platform): Platform {
  const parents = new Map<unknown, ReturnType<NonNullable<Platform['getOffsetParent']>>>()
  const rtl = new Map<unknown, ReturnType<NonNullable<Platform['isRTL']>>>()
  return {
    ...platform,
    getOffsetParent: (element, polyfill) => {
      if (polyfill) return platform.getOffsetParent!(element, polyfill)
      if (!parents.has(element)) parents.set(element, platform.getOffsetParent!(element))
      return parents.get(element)!
    },
    isRTL: (element) => {
      if (!rtl.has(element)) rtl.set(element, platform.isRTL!(element))
      return rtl.get(element)!
    },
  }
}

// Position absolute to avoid scroll jitter; hidden until computed.
const HIDDEN_STYLE: Record<string, string> = {
  position: 'absolute',
  top: '0px',
  left: '0px',
  visibility: 'hidden',
}

/** Insets from the far side for the edges that face the trigger: its containing block is whatever the insets resolve against now. */
function facingEdge(
  el: HTMLElement,
  placement: Placement,
  x: number,
  y: number,
  snap: (value: number) => number,
): Record<string, string> {
  const [side, align] = placement.split('-') as [Side, Align | undefined]
  const vertical = side === 'top' || side === 'bottom'
  const fromBottom = side === 'top' || (!vertical && align === 'end')
  const fromRight = side === 'left' || (vertical && align === 'end')
  // top + size + bottom spans the containing block, so the new bottom is top + bottom - y.
  const style = getComputedStyle(el)
  const far = (start: string, end: string, at: number) =>
    `${snap(Number.parseFloat(start) + Number.parseFloat(end) - at)}px`
  return {
    top: fromBottom ? 'auto' : `${snap(y)}px`,
    bottom: fromBottom ? far(style.top, style.bottom, y) : 'auto',
    left: fromRight ? 'auto' : `${snap(x)}px`,
    right: fromRight ? far(style.left, style.right, x) : 'auto',
  }
}

export function useFloatingPosition(options: UseFloatingPositionOptions) {
  if (typeof window !== 'undefined') void loadFloatingUi()
  const positionerStyle = shallowRef<Record<string, string>>({ ...HIDDEN_STYLE })
  const placement = shallowRef<Placement>('bottom')
  const transformOrigin = shallowRef('center center')
  // Available space (null when no constraint)
  const maxHeight = shallowRef<number | null>(null)
  // Set only when matchReferenceWidth enabled (avoid spreading undefined)
  let anchorInlineSize: string | undefined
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
    const { computePosition, offset, flip, shift, size } = floatingUi
    if (!reference.isConnected) return
    const token = ++updateToken

    const side = toValue(options.side) ?? 'bottom'
    const align = toValue(options.align) ?? 'center'
    const matchWidth = toValue(options.matchReferenceWidth) ?? false
    // The reference where it will rest: a trigger in an overlay still springing in isn't caught mid-flight.
    const resting = {
      getBoundingClientRect: () => restingRect(reference),
      contextElement: reference,
    }
    const result = await computePosition(resting, floating, {
      placement: toPlacement(side, align),
      strategy: 'absolute',
      platform: onePass(floatingUi.platform),
      middleware: [
        offset({
          mainAxis: toValue(options.sideOffset) ?? 8,
          crossAxis: toValue(options.alignOffset) ?? 0,
        }),
        // No altBoundary here: it resolves the boundary from the REFERENCE's
        // clipping ancestors, so a trigger inside any scrollable panel makes
        // flip/shift/size believe there's no room anywhere.
        // Asked for left or right with no room on either (a full-width card on a phone), it goes
        // below or above instead of overflowing: shift only moves along the side it's on. Top and
        // bottom keep their axis; there `size` makes the panel fit by scrolling. Only room beside the
        // trigger counts: poking out above or below is shift's, or a row near the top would drop under.
        flip(
          side === 'left' || side === 'right'
            ? { fallbackAxisSideDirection: 'end', crossAxis: false }
            : {},
        ),
        shift({ padding: 8 }),
        size({
          padding: 8,
          apply({ availableHeight, rects }) {
            const cap = toValue(options.maxHeightCap)
            maxHeight.value = cap != null ? Math.min(availableHeight, cap) : availableHeight
            anchorInlineSize = matchWidth ? `${rects.reference.width}px` : undefined
          },
        }),
        triggerOrigin,
      ],
    })
    // A newer call already started (or the scope was disposed and `update` will never be called
    // again) — this result is stale, discard it rather than clobber a more current position.
    if (token !== updateToken) return

    // Whole device pixels: a fractional offset blurs the text, and once an animation ends the
    // text shifts onto the pixel grid, which reads as a flinch.
    const dpr = window.devicePixelRatio || 1
    const snap = (value: number) => Math.round(value * dpr) / dpr
    setStyle({
      position: 'absolute',
      ...(options.holdFacingEdge
        ? facingEdge(floating, result.placement, result.x, result.y, snap)
        : { top: `${snap(result.y)}px`, left: `${snap(result.x)}px` }),
      visibility: 'visible',
      ...(anchorInlineSize ? { '--ui-anchor-inline-size': anchorInlineSize } : {}),
    })
    placement.value = result.placement
    const origin = result.middlewareData.triggerOrigin as { x: number; y: number } | undefined
    transformOrigin.value = origin
      ? `${origin.x}px ${origin.y}px`
      : toTransformOrigin(result.placement)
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
