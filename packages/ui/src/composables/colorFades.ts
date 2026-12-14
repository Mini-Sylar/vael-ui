// A scheme or theme switch lands at once: controls take the new colours with the page instead of
// fading each one. Movement (a switch's thumb) keeps its timing; only colour fades read the hold.
const pending = new WeakMap<Element, number>()

/** Holds colour fades under `el` until the switch has painted (two frames). */
export function holdColorFades(el: Element | null | undefined): void {
  if (!el || typeof requestAnimationFrame === 'undefined') return
  el.setAttribute('data-ui-switching', '')
  cancelAnimationFrame(pending.get(el) ?? 0)
  pending.set(
    el,
    requestAnimationFrame(() =>
      pending.set(
        el,
        requestAnimationFrame(() => el.removeAttribute('data-ui-switching')),
      ),
    ),
  )
}

let followingSystem = false
/** Once per page: the system's own light/dark switch lands at once too, and so does an app's own
 * `data-theme` on `<html>` (observed before the frame renders). */
export function holdColorFadesOnSystemSwitch(): void {
  if (followingSystem || typeof matchMedia === 'undefined') return
  followingSystem = true
  const root = document.documentElement
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => holdColorFades(root))
  new MutationObserver(() => holdColorFades(root)).observe(root, {
    attributeFilter: ['data-theme'],
  })
}
