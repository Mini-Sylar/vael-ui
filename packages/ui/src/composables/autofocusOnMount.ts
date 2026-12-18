import { onMounted, onScopeDispose } from 'vue'

// HTML's autofocus works once per page, so a field shown later (a step, a search, a column) takes
// focus here. It waits for an inert ancestor to lift, and yields if focus moved elsewhere first.
export function autofocusOnMount(
  attrs: Record<string, unknown>,
  el: () => HTMLElement | null | undefined,
): void {
  const value = attrs.autofocus
  if (value == null || value === false || value === 'false') return
  let observer: MutationObserver | undefined
  onMounted(() => {
    const before = document.activeElement
    const tryFocus = () => {
      const field = el()
      if (!field?.isConnected || document.activeElement === field) return
      const active = document.activeElement
      // Someone else took focus meanwhile: theirs wins.
      if (active !== before && active !== document.body && active !== null) return
      const inert = field.closest('[inert]')
      if (inert) {
        observer = new MutationObserver(() => {
          if (inert.hasAttribute('inert')) return
          observer!.disconnect()
          observer = undefined
          tryFocus()
        })
        observer.observe(inert, { attributes: true, attributeFilter: ['inert'] })
        return
      }
      // Like the overlays: never scroll the page to reach it.
      field.focus({ preventScroll: true })
    }
    tryFocus()
  })
  onScopeDispose(() => observer?.disconnect())
}
