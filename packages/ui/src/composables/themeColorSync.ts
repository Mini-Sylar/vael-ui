import { onScopeDispose, toValue, watch, type MaybeRefOrGetter, type WatchSource } from 'vue'
import { modalBackdrops } from './useLayerStack'

type Rgb = [number, number, number]

let probe: CanvasRenderingContext2D | null | undefined
let resolver: HTMLElement | undefined

// Any CSS colour, `var()` included, to sRGB with its alpha, as the browser paints it.
function toRgba(color: string): [...Rgb, number] {
  if (color.includes('var(')) {
    if (!resolver?.isConnected) {
      resolver = document.createElement('span')
      resolver.style.display = 'none'
      document.body.append(resolver)
    }
    resolver.style.color = ''
    resolver.style.color = color
    color = getComputedStyle(resolver).color
  }
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!probe) return [0, 0, 0, 0]
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = color
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data
  return [r!, g!, b!, a! / 255]
}

// The colour the page paints itself: the body's background, else the root's, else the scheme's.
function pageColor(): string {
  for (const el of [document.body, document.documentElement]) {
    const color = getComputedStyle(el).backgroundColor
    if (toRgba(color)[3] > 0) return color
  }
  return getComputedStyle(document.documentElement).colorScheme.includes('dark') ? '#000' : '#fff'
}

const moving = (el: HTMLElement) =>
  el.getAnimations().some((animation) => animation.playState === 'running')

/**
 * Keeps every `theme-color` meta on `color`, dimmed by each modal backdrop on screen at its colour
 * and opacity, frame by frame while one fades. An installed app's status bar is drawn from it, and
 * no backdrop can cover that.
 */
export function syncThemeColor(color: MaybeRefOrGetter<string> | true, scheme: WatchSource) {
  let written = ''
  // Backdrops on screen: the open ones, and a closing one until its fade ends.
  const shown = new Set<HTMLElement>()

  function write() {
    const base = color === true ? pageColor() : toValue(color)
    let [r, g, b] = toRgba(base)
    for (const el of shown) {
      const style = getComputedStyle(el)
      const [lr, lg, lb, la] = toRgba(style.backgroundColor)
      const a = la * Number(style.opacity)
      r = r * (1 - a) + lr * a
      g = g * (1 - a) + lg * a
      b = b * (1 - a) + lb * a
    }
    const next = `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
    if (next === written) return
    written = next
    // Each scheme's meta: the browser shows the first one whose media matches.
    for (const meta of document.querySelectorAll('meta[name="theme-color"]'))
      meta.setAttribute('content', next)
  }

  // Runs while a backdrop moves, and a few frames after a change, for a fade that starts late.
  let frame = 0
  let grace = 0
  function follow() {
    // A closing one counts until it's gone or hidden: its fade may start a frame late.
    for (const el of shown) if (!el.isConnected || !el.checkVisibility()) shown.delete(el)
    write()
    const busy = [...shown].some(moving)
    frame = busy || grace-- > 0 ? requestAnimationFrame(follow) : 0
  }
  function start() {
    for (const el of modalBackdrops()) shown.add(el)
    grace = 3
    if (!frame) frame = requestAnimationFrame(follow)
  }

  watch(modalBackdrops, start)
  // A new scheme or colour paints after this tick: read it on the next frame.
  watch([scheme, () => (color === true ? 0 : toValue(color))], start, { flush: 'post' })
  start()
  onScopeDispose(() => {
    cancelAnimationFrame(frame)
    shown.clear()
  }, true)
}
