// x and y on one `translate`: read it, and split it when they're timed apart.
import type { MotionValues } from './types'

/** Web Animations can add one run onto another (`composite: 'add'`). */
export const additive =
  typeof KeyframeEffect !== 'undefined' && 'composite' in KeyframeEffect.prototype

/** `translate` as [x, y, z?]: split on spaces outside calc(). */
export function translateOf(value: string): string[] {
  const parts: string[] = []
  let depth = 0
  let part = ''
  for (const c of value === 'none' ? '' : value) {
    depth += c === '(' ? 1 : c === ')' ? -1 : 0
    if (c !== ' ' || depth) part += c
    else {
      parts.push(part)
      part = ''
    }
  }
  if (part) parts.push(part)
  return [parts[0] ?? '0px', parts[1] ?? '0px', ...parts.slice(2)]
}

/**
 * x and y timed apart, as two runs on one `translate`: `held` is the first group's frame with the
 * axis it doesn't name left where the element is (`at`), and `added` the other group's frame as
 * what it adds on top, from there to its own value.
 */
export function splitAxis(
  frame: Keyframe,
  values: MotionValues,
  at: string[],
): { held: string; added: string } {
  const parts = translateOf(String(frame.translate ?? ''))
  const own = 'x' in values ? 0 : 1
  const other = 1 - own
  const held = [...parts]
  held[other] = at[other]!
  const added = ['0px', '0px']
  added[own] = `calc(${parts[own]} - ${at[own]})`
  return { held: held.join(' '), added: added.join(' ') }
}
