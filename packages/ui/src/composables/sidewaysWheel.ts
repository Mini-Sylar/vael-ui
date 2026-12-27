import { isRtl, prefersReducedMotion } from './dom'

/** A wheel's first delta (px) at or past this is a mouse notch; a trackpad starts smaller. */
const NOTCH = 30
/** Notches closer than this (ms) are one run, and add up. */
const RUN = 300

/**
 * A mouse has only an up-and-down wheel, so over a row that scrolls sideways it moves the row. A
 * trackpad scrolls it sideways by itself, and a run that starts at the row's end is the page's.
 */
export function createSidewaysWheel(still: () => boolean): (event: WheelEvent) => void {
  let owner: 'row' | 'page' | undefined
  let aim = 0
  let last = -Infinity
  return (event) => {
    const row = event.currentTarget as HTMLElement
    const room = row.scrollWidth - row.clientWidth
    if (room < 1 || event.ctrlKey || event.shiftKey || !event.deltaY) return
    if (event.timeStamp - last > RUN) {
      owner = undefined
      aim = row.scrollLeft
    }
    last = event.timeStamp
    const rtl = isRtl(row)
    const by = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
    const to = Math.min(rtl ? 0 : room, Math.max(rtl ? -room : 0, aim + (rtl ? -by : by)))
    // A row that fits isn't a scroller, though its sliding highlight can reach past its end.
    owner ??=
      Math.abs(by) >= NOTCH &&
      !event.deltaX &&
      Math.abs(to - aim) >= 1 &&
      getComputedStyle(row).overflowX !== 'visible'
        ? 'row'
        : 'page'
    if (owner === 'page') return
    event.preventDefault()
    aim = to
    row.scrollTo({ left: to, behavior: still() || prefersReducedMotion() ? 'instant' : 'smooth' })
  }
}
