// Feature code components load only when it's used: a Button with `hold`, a Toaster's swipe, a
// Tooltip's glide. The `import()`s live here, beside the code, so both builds resolve them alike.
export const loadButtonHold = () => import('./buttonHold')
export const loadButtonLoading = () => import('./buttonLoading')
export const loadToastSwipe = () => import('./toastSwipe')
export const loadSurface = () => import('../motion/surface')
export const loadHoverHandoff = () => import('./hoverHandoff')
export const loadTabIndicator = () => import('./useTabIndicator')
let glide$: typeof import('./indicatorGlide') | undefined
/** A translate indicator's glide once loaded; the first ask starts loading it (until then, CSS). */
export const indicatorGlide = () => {
  if (glide$) return glide$.createGlide()
  void import('./indicatorGlide').then((module) => (glide$ = module))
  return undefined
}
export const loadPopoverHover = () => import('./popoverHover')
export const loadSubmenuGrace = () => import('./submenuGrace')
export const loadToastStates = () => import('../motion/toastStates')
export const loadDateText = () => import('./dateText')
export const loadAppearance = () => import('../motion/appearance')
const CHECK_DRAG = Symbol.for('vael-ui:check-drag')
/**
 * Drag across checkboxes that share a name (checkDrag.ts): one listener for the page, however many
 * Checkboxes and builds there are; the code loads with the first press on such a box.
 */
export function armCheckDrag() {
  const page = globalThis as { [CHECK_DRAG]?: true }
  if (page[CHECK_DRAG] || typeof document === 'undefined') return
  page[CHECK_DRAG] = true
  document.addEventListener(
    'pointerdown',
    (event) => {
      const box = event.target
      if (!(box instanceof HTMLInputElement && box.type === 'checkbox' && box.name)) return
      // A quick click can end before the code arrives: then there's no drag to follow.
      let ended = false
      const end = () => (ended = true)
      addEventListener('pointerup', end, { capture: true, once: true })
      addEventListener('pointercancel', end, { capture: true, once: true })
      void import('./checkDrag').then((module) => {
        removeEventListener('pointerup', end, true)
        removeEventListener('pointercancel', end, true)
        if (!ended) module.start(event)
      })
    },
    true,
  )
}
