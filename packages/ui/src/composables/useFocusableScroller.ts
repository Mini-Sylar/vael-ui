import { getCurrentScope, isRef, onScopeDispose, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { onElement } from './listen'
import { watchResize } from './watchResize'
import type { ElRef } from './dom'

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable=""], [contenteditable="true"]'

// Like Chrome's focusable scrollers: a tab stop only while it overflows with nothing tabbable inside.
export function useFocusableScroller(
  el: ElRef<HTMLElement | null | undefined>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  let owned: HTMLElement | null = null

  function release() {
    if (owned?.getAttribute('tabindex') === '0') owned.removeAttribute('tabindex')
    owned = null
  }

  function update() {
    const node = el.value
    if (!node || !toValue(enabled)) {
      release()
      return
    }
    if (owned && owned !== node) release()
    // A consumer's own tabindex wins.
    if (owned !== node && node.hasAttribute('tabindex')) return
    const style = getComputedStyle(node)
    const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll'
    const overflows =
      (scrolls(style.overflowY) && node.scrollHeight > node.clientHeight + 1) ||
      (scrolls(style.overflowX) && node.scrollWidth > node.clientWidth + 1)
    const hasTabbable = node.querySelector(TABBABLE) !== null
    if (overflows && !hasTabbable) {
      if (node.getAttribute('tabindex') !== '0') node.setAttribute('tabindex', '0')
      owned = node
    } else if (owned === node) {
      release()
    }
  }

  // The resize observer, the mutation observer and a new element share one watcher.
  watchResize(el, update)
  let observer: MutationObserver | undefined
  onElement(el, (node) => {
    observer?.disconnect()
    if (node && typeof MutationObserver !== 'undefined') {
      observer ??= new MutationObserver(update)
      observer.observe(node as Node, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['tabindex', 'disabled', 'href', 'hidden'],
      })
    }
    update()
  })
  if (getCurrentScope()) onScopeDispose(() => observer?.disconnect())
  if (typeof enabled === 'function' || isRef(enabled)) watch(enabled, update, { flush: 'post' })

  return { update }
}
