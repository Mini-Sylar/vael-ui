// What the gestures share. Apart from dom.ts, so a page without one loads none of it.
/** HTML's interactive content and ARIA's widget roles: a press on one is that control's own. */
export const CONTROL =
  'a[href],button,input:not([type=hidden]),select,textarea,label,summary,[contenteditable]:not([contenteditable=false]),audio[controls],video[controls],[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=menuitem],[role=option],[role=slider],[role=textbox],[role=combobox],[role=spinbutton]'

/** A list's own items: its children, but not the highlight `v-hover-indicator` puts first or an item on its way out. */
export const itemsIn = (list: Element) =>
  [...list.children].filter((el) => !el.matches('.ui-indicator, [data-leaving]')) as HTMLElement[]

/** Focus taken by a press: Chrome counts a plain `focus()` there as the keyboard's, ring and all. */
export const PRESS_FOCUS: FocusOptions = { focusVisible: false, preventScroll: true }

export interface ClickGuard {
  arm: () => void
  /** True once if armed, for the click handler to cancel the event. */
  consume: () => boolean
  disarm: () => void
}

/**
 * Swallows the click a drag's release can produce. The release gets no click when it lands
 * on another element, so the next press or key disarms the guard instead of letting it eat
 * a real click later.
 */
export function createClickGuard(): ClickGuard {
  let armed = false
  const opts = { capture: true, passive: true }
  function disarm() {
    if (!armed) return
    armed = false
    window.removeEventListener('pointerdown', disarm, opts)
    window.removeEventListener('keydown', disarm, opts)
  }
  return {
    arm() {
      if (armed) return
      armed = true
      window.addEventListener('pointerdown', disarm, opts)
      window.addEventListener('keydown', disarm, opts)
    },
    consume() {
      const was = armed
      disarm()
      return was
    },
    disarm,
  }
}
