// What only runs once a panel is placed: Floating UI and the middleware around it, loaded with it.
import { computePosition, flip, offset, platform, shift, size } from '@floating-ui/dom'
import type { Middleware, Placement, Platform, Side, VirtualElement } from '@floating-ui/dom'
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

type Held = { anchorInlineSize?: string }

/** @internal One placement pass; `size` sets `maxHeight` and `held.anchorInlineSize` as it runs. */
export function place(
  reference: VirtualElement,
  floating: HTMLElement,
  options: UseFloatingPositionOptions,
  maxHeight: ShallowRef<number | null>,
  held: Held,
) {
  const side = toValue(options.side) ?? 'bottom'
  const align = toValue(options.align) ?? 'center'
  const matchWidth = toValue(options.matchReferenceWidth) ?? false
  return computePosition(reference, floating, {
    placement: toPlacement(side, align),
    strategy: 'absolute',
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
      position: 'absolute',
      ...(options.holdFacingEdge
        ? facingEdge(floating, result.placement, result.x, result.y, snap)
        : { top: `${snap(result.y)}px`, left: `${snap(result.x)}px` }),
      visibility: 'visible',
      ...(held.anchorInlineSize ? { '--ui-anchor-inline-size': held.anchorInlineSize } : {}),
    },
    origin ? `${origin.x}px ${origin.y}px` : toTransformOrigin(result.placement),
  ]
}
