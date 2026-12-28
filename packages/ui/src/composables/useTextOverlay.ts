import { onScopeDispose, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import type { ElRef } from './dom'

export interface UseTextOverlayReturn {
  /** Absolute position, size and font matching the input's text box, relative to `frameEl`. */
  style: Ref<Record<string, string>>
  /** The field's scroll, so overlaid text can follow it. */
  scroll: Ref<{ x: number; y: number }>
  /** The overlay element's ref: it follows the input while it's there. */
  track: (el: unknown) => void
}

// Longhands: `font` reads back empty once `font-variant-numeric` is set (InputNumber).
const TEXT_STYLES = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'fontStretch',
  'fontVariantNumeric',
  'fontFeatureSettings',
  'letterSpacing',
  'textAlign',
  'direction',
] as const

/**
 * @internal Places an element exactly over an input's text, in its font, while it's mounted.
 * Rects stay fractional: offsetLeft and friends round, which nudges the text half a pixel.
 */
export function useTextOverlay(
  inputEl: ElRef<HTMLInputElement | HTMLTextAreaElement | null>,
  frameEl: ElRef<HTMLElement | null>,
  options: { multiline?: boolean } = {},
): UseTextOverlayReturn {
  const style = shallowRef<Record<string, string>>({})
  const scroll = shallowRef({ x: 0, y: 0 })

  function measure() {
    const input = inputEl.value
    const frame = frameEl.value
    if (!input || !frame) return
    const css = getComputedStyle(input)
    const frameCss = getComputedStyle(frame)
    const px = (from: CSSStyleDeclaration, name: string) => parseFloat(from.getPropertyValue(name))
    const rect = input.getBoundingClientRect()
    const outer = frame.getBoundingClientRect()
    // In layout px: an ancestor mid-transform (a dialog scaling in) shrinks the rects, and a
    // transform fires no resize to measure again.
    const sx = input.offsetWidth ? rect.width / input.offsetWidth : 1
    const sy = input.offsetHeight ? rect.height / input.offsetHeight : 1
    const box = {
      width: rect.width / sx,
      height: rect.height / sy,
      left: (rect.left - outer.left) / sx,
      top: (rect.top - outer.top) / sy,
    }
    const startX = px(css, 'border-left-width') + px(css, 'padding-left')
    const endX = px(css, 'border-right-width') + px(css, 'padding-right')
    const startY = px(css, 'border-top-width') + px(css, 'padding-top')
    const endY = px(css, 'border-bottom-width') + px(css, 'padding-bottom')
    const height = box.height - startY - endY
    const left = box.left - px(frameCss, 'border-left-width') + startX
    const top = box.top - px(frameCss, 'border-top-width') + startY
    // What it has in common with the frame is inherited, so a later change reaches it too.
    const text: Record<string, string> = {}
    for (const name of TEXT_STYLES) if (css[name] !== frameCss[name]) text[name] = css[name]
    const shared = { left: `${left}px`, top: `${top}px`, ...text }
    // A textarea wraps inside its client width, which leaves out the scrollbar.
    style.value = options.multiline
      ? {
          ...shared,
          // Less the caret's 1px, which a textarea keeps free at the end of each line.
          width: `${input.clientWidth - px(css, 'padding-left') - px(css, 'padding-right') - 1}px`,
          height: `${input.clientHeight - px(css, 'padding-top') - px(css, 'padding-bottom')}px`,
          lineHeight: css.lineHeight,
          whiteSpace: 'pre-wrap',
          overflowWrap: css.overflowWrap,
          wordBreak: css.wordBreak,
          tabSize: css.tabSize,
        }
      : // One line as tall as the text box centres the text the way the input centres its own.
        {
          ...shared,
          width: `${box.width - startX - endX}px`,
          height: `${height}px`,
          lineHeight: `${height}px`,
        }
    syncScroll()
  }
  function syncScroll() {
    const input = inputEl.value
    if (input) scroll.value = { x: input.scrollLeft, y: input.scrollTop }
  }

  // The caret scrolls a long value; these cover typing, arrow keys and selection.
  const sync = () => {
    syncScroll()
    requestAnimationFrame(syncScroll)
  }
  const events = ['scroll', 'input', 'keyup', 'select', 'pointerup']
  // The overlay's own ref starts the observer and listeners, so a field that never shows one
  // keeps no watcher. Its input's ref is set later in the same flush, so they wait for it.
  let stop: (() => void) | undefined
  let latest = 0
  let tracked: unknown = null
  function track(el: unknown) {
    // Vue calls a function ref on every render: starting over each time would render again, for ever.
    if (el === tracked) return
    tracked = el
    stop?.()
    stop = undefined
    const run = ++latest
    if (el) queueMicrotask(() => run === latest && follow())
  }
  function follow() {
    const input = inputEl.value
    if (!input) {
      // Vapor under a Suspense sets the input's ref only once that resolves.
      stop = watch(inputEl, () => {
        stop?.()
        follow()
      })
      return
    }
    // Its first report is the first measure: after layout, before paint, so mounting forces none.
    const observer = new ResizeObserver(measure)
    observer.observe(input)
    for (const type of events) input.addEventListener(type, sync)
    stop = () => {
      observer.disconnect()
      for (const type of events) input.removeEventListener(type, sync)
    }
  }
  onScopeDispose(() => track(null))

  return { style, scroll, track }
}
