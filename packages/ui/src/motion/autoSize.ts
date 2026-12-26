import { cssName } from './values'

export const SIZE = /^(width|height|inlineSize|blockSize)$/

/** The sizes in `frame` as `style` measures them: CSS can't ease from or to `auto`. */
export function sizesOf(style: CSSStyleDeclaration, frame: Keyframe): Keyframe {
  const out: Keyframe = {}
  for (const key of Object.keys(frame))
    if (SIZE.test(key)) out[key] = style.getPropertyValue(cssName(key))
  return out
}

// Just before the end: WebKit rests on the first of two keyframes at 1, not the last.
const THERE = 1 - 1e-6

/** `[start, end]` with an `auto` size in `end` eased to in px, then `auto` again once there. */
export function throughAuto(el: Element, frames: Keyframe[]): Keyframe[] {
  const end = frames[1]!
  const auto: Keyframe = {}
  for (const key of Object.keys(end)) if (SIZE.test(key) && end[key] === 'auto') auto[key] = 'auto'
  if (!Object.keys(auto).length) return frames
  const probe = el.animate([auto, auto], { duration: 1, fill: 'both' })
  const sizes = sizesOf(getComputedStyle(el), auto)
  probe.cancel()
  return [frames[0]!, { ...sizes, offset: THERE }, end]
}
