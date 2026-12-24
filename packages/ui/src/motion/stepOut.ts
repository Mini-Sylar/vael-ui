/**
 * @internal A view leaving while the next comes in (`swap: 'sync'`) steps out of the flow, so the
 * new one sets the size. Run in the leave hook itself: once the new view is in, both share the
 * space and measure wrong. Returns `done`, to call once the view is gone.
 */
export function stepOut(el: Element, done: () => void): () => void {
  if (!(el instanceof HTMLElement)) return done
  const parent = el.parentElement
  if (parent && getComputedStyle(parent).position === 'static') parent.style.position = 'relative'
  // Its computed size, not offsetWidth: under content-box that would add the padding again and
  // widen it, sliding anything right-aligned across. Its height too: one its parent stretched
  // would otherwise pack its rows at the top.
  const { width, height } = getComputedStyle(el)
  Object.assign(el.style, {
    position: 'absolute',
    top: `${el.offsetTop}px`,
    left: `${el.offsetLeft}px`,
    width,
    height,
    margin: '0',
  })
  const open = parent && opensUp(parent)
  if (!open) return done
  return () => {
    open.cancel()
    done()
  }
}

/**
 * A scrolling body takes the new view's size at once, which would cut a bigger old one off and
 * flash a scrollbar: while the old one leaves, the panel around it does the clipping.
 */
function opensUp(body: HTMLElement): Animation | undefined {
  const scrolls = /auto|scroll/.test(getComputedStyle(body).overflow)
  if (!scrolls || body.scrollTop || body.scrollLeft || body.nextElementSibling) return
  const shown = { overflow: 'visible' }
  return body.animate([shown, shown], { duration: 1000, iterations: Infinity })
}
