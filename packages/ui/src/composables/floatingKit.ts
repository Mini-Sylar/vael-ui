// What only runs once a panel is placed: Floating UI and the middleware around it, loaded with it.
import {
  computePosition,
  detectOverflow,
  flip,
  limitShift,
  offset,
  platform,
  shift,
  size,
} from '@floating-ui/dom'
import type {
  Middleware,
  MiddlewareState,
  Placement,
  Platform,
  Rect,
  Side,
  VirtualElement,
} from '@floating-ui/dom'
import { toValue } from 'vue'
import type { ShallowRef } from 'vue'
import type { Align, UseFloatingPositionOptions } from './useFloatingPosition'

export { autoUpdate } from '@floating-ui/dom'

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

/** Room beside a trigger that is still worth opening in; its content scrolls there. */
const USABLE = 160

// A trigger that fills the window leaves no side to open on: the panel goes over it, inside the window.
async function fillsView(
  state: MiddlewareState,
  rootBoundary: Rect | 'viewport' | 'document',
): Promise<boolean> {
  const { reference, floating } = state.rects
  if (reference.height < USABLE) return false
  const past = await detectOverflow(state, {
    elementContext: 'reference',
    altBoundary: true,
    rootBoundary,
  })
  return Math.max(-past.top, -past.bottom) < Math.min(floating.height, USABLE) + 8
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

type Held = {
  /** The side it opened on: while open it starts from there, so new content doesn't flip it. */
  side?: Side
  anchorInlineSize?: string
  availableWidth?: number
  pinned?: { el: Element; fixed: boolean }
}

// A trigger in a fixed or sticky bar stays put while the page scrolls: its panel is fixed too, or
// the page carries it along and the next scroll pass pulls it back a frame late, which jitters.
function isPinned(el: Element | undefined, held: Held) {
  if (!el) return false
  if (held.pinned?.el === el) return held.pinned.fixed
  let fixed = false
  for (let node = el.parentElement; node && !fixed; node = node.parentElement) {
    const position = getComputedStyle(node).position
    fixed = position === 'fixed' || position === 'sticky'
  }
  held.pinned = { el, fixed }
  return fixed
}

// The notch, the home indicator and the rounded corners: a panel keeps clear of them, as a
// dialog does. Read from CSS's env(), once per screen size.
let insets: { key: string; top: number; right: number; bottom: number; left: number } | undefined
function safeInsets() {
  const key = `${window.innerWidth}x${window.innerHeight}`
  if (insets?.key === key) return insets
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
  document.body.append(probe)
  const style = getComputedStyle(probe)
  insets = {
    key,
    top: Number.parseFloat(style.paddingTop) || 0,
    right: Number.parseFloat(style.paddingRight) || 0,
    bottom: Number.parseFloat(style.paddingBottom) || 0,
    left: Number.parseFloat(style.paddingLeft) || 0,
  }
  probe.remove()
  return insets
}

/**
 * @internal While a panel is open: the boxes that scroll its trigger out of sight go in `away`, and
 * a move of the visual viewport (an iPhone's keyboard, a pinch-zoom) places it again.
 */
export function watchSurroundings(
  reference: Element | VirtualElement,
  away: Set<EventTarget>,
  update: () => void,
): () => void {
  // A virtual reference (the caret) is inside the element it names.
  const inside = reference instanceof Element ? reference : reference.contextElement
  const onScroll = (event: Event) => {
    const box = event.target
    if (!(box instanceof Element) || !inside || !box.contains(inside)) return
    const r = reference.getBoundingClientRect()
    // A point (a context menu's cursor) is placed on purpose: it never counts as scrolled away.
    if (!r.width && !r.height) return
    const c = box.getBoundingClientRect()
    if (r.bottom <= c.top || r.top >= c.bottom || r.right <= c.left || r.left >= c.right)
      away.add(box)
    else away.delete(box)
  }
  // Capture: scroll doesn't bubble, and this runs before autoUpdate's own listener places it.
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  const viewport = window.visualViewport
  viewport?.addEventListener('resize', update, { passive: true })
  viewport?.addEventListener('scroll', update, { passive: true })
  return () => {
    document.removeEventListener('scroll', onScroll, true)
    viewport?.removeEventListener('resize', update)
    viewport?.removeEventListener('scroll', update)
  }
}

/** @internal One placement pass; `size` sets `maxHeight` and `held.anchorInlineSize` as it runs. */
export function place(
  reference: VirtualElement,
  floating: HTMLElement,
  options: UseFloatingPositionOptions,
  maxHeight: ShallowRef<number | null>,
  held: Held,
) {
  const side = held.side ?? toValue(options.side) ?? 'bottom'
  const align = toValue(options.align) ?? 'center'
  const matchWidth = toValue(options.matchReferenceWidth) ?? false
  // What's actually on screen: on an iPhone the keyboard and a pinch-zoom shrink the visual
  // viewport but not the layout one, so a panel measured against the layout one opened under them.
  const vv = typeof window === 'undefined' ? null : window.visualViewport
  const safe = typeof window === 'undefined' ? null : safeInsets()
  const at = reference.getBoundingClientRect()
  // A trigger scrolled out of sight (a panel kept in a box below the fold): the screen has no say,
  // only the box it's clipped to, so the side holds until it's scrolled to.
  const unseen =
    !!vv &&
    (at.bottom <= vv.offsetTop ||
      at.top >= vv.offsetTop + vv.height ||
      at.right <= vv.offsetLeft ||
      at.left >= vv.offsetLeft + vv.width)
  const rootBoundary: Rect | 'viewport' | 'document' = unseen
    ? 'document'
    : vv
      ? {
          x: vv.offsetLeft + (safe?.left ?? 0),
          y: vv.offsetTop + (safe?.top ?? 0),
          width: vv.width - (safe?.left ?? 0) - (safe?.right ?? 0),
          height: vv.height - (safe?.top ?? 0) - (safe?.bottom ?? 0),
        }
      : 'viewport'
  // Asked once a pass, and only of a tall trigger.
  let over: Promise<boolean> | undefined
  const isOver = (state: MiddlewareState) => (over ??= fillsView(state, rootBoundary))
  const beside = shift({ padding: 8, rootBoundary, limiter: limitShift() })
  const flipped = flip(
    side === 'left' || side === 'right'
      ? { fallbackAxisSideDirection: 'end', crossAxis: false, rootBoundary }
      : { rootBoundary },
  )
  return computePosition(reference, floating, {
    placement: toPlacement(side, align),
    strategy: isPinned(reference.contextElement, held) ? 'fixed' : 'absolute',
    platform: onePass(platform),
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
      {
        ...flipped,
        // Over the trigger, above or below is only an edge of the window: it keeps the one asked for.
        fn: async (state) =>
          (side === 'top' || side === 'bottom') && (await isOver(state)) ? {} : flipped.fn(state),
      },
      // Slides it into view, but no further than keeps it beside its trigger: a trigger near an
      // edge keeps its panel next to it instead of the panel parting from it.
      {
        ...beside,
        fn: async (state) =>
          ((await isOver(state))
            ? shift({ padding: 8, rootBoundary, crossAxis: true })
            : beside
          ).fn(state),
      },
      size({
        padding: 8,
        rootBoundary,
        apply({ availableHeight, availableWidth, rects }) {
          held.availableWidth = availableWidth
          const cap = toValue(options.maxHeightCap)
          maxHeight.value = cap != null ? Math.min(availableHeight, cap) : availableHeight
          held.anchorInlineSize = matchWidth ? `${rects.reference.width}px` : undefined
        },
      }),
      triggerOrigin,
    ],
  })
}

/** @internal A current pass's result as the positioner's style and its transform origin. */
export function placedStyle(
  floating: HTMLElement,
  result: Awaited<ReturnType<typeof place>>,
  options: UseFloatingPositionOptions,
  held: Held,
): [Record<string, string>, string] {
  // Whole device pixels: a fractional offset blurs the text, and once an animation ends the
  // text shifts onto the pixel grid, which reads as a flinch.
  const dpr = window.devicePixelRatio || 1
  const snap = (value: number) => Math.round(value * dpr) / dpr
  const origin = result.middlewareData.triggerOrigin as { x: number; y: number } | undefined
  return [
    {
      position: result.strategy,
      ...(options.holdFacingEdge
        ? facingEdge(floating, result.placement, result.x, result.y, snap)
        : { top: `${snap(result.y)}px`, left: `${snap(result.x)}px` }),
      visibility: 'visible',
      ...(held.anchorInlineSize ? { '--ui-anchor-inline-size': held.anchorInlineSize } : {}),
      // Never wider than the room on screen: a phone wraps a long menu instead of spilling off it.
      ...(held.availableWidth != null
        ? { maxInlineSize: `${Math.floor(held.availableWidth)}px` }
        : {}),
    },
    origin ? `${origin.x}px ${origin.y}px` : toTransformOrigin(result.placement),
  ]
}
