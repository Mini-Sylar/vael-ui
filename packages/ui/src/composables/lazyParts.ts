import { WEBKIT } from './dom'

// Feature code components load only when it's used: a Button with `hold`, a Toaster's swipe, a
// Tooltip's glide. The `import()`s live here, beside the code, so both builds resolve them alike.
export const loadButtonHold = () => import('./buttonHold')
export const loadButtonLoading = () => import('./buttonLoading')
export const loadToastSwipe = () => import('./toastSwipe')
export const loadSurface = () => import('../motion/surface')
export const loadHoverHandoff = () => import('./hoverHandoff')
export const loadTabIndicator = () => import('./useTabIndicator')
let glide$: typeof import('./indicatorGlide') | undefined
/** Safari's glide for a translate indicator once loaded; the first ask starts loading it. Other
 * browsers play the CSS transition smoothly as it is. */
export const indicatorGlide = () => {
  if (!WEBKIT) return
  if (glide$) return glide$.createGlide()
  void import('./indicatorGlide').then((module) => (glide$ = module))
  return undefined
}
export const loadPopoverHover = () => import('./popoverHover')
export const loadSubmenuGrace = () => import('./submenuGrace')
let menuInput$: typeof import('./menuInput') | undefined
/** Menu's `input` mode; once loaded, `menuInput()` hands it over in the same tick. */
export const loadMenuInput = () => import('./menuInput').then((module) => (menuInput$ = module))
export const menuInput = () => menuInput$
export const loadToastStates = () => import('../motion/toastStates')
/** A panel that travels to a new anchor; asked for as the panel sets up. */
export const loadAnchorGlide = () => import('./anchorGlide')
let cells$: typeof import('./cellNavigation') | undefined
/** DataTable's `cellNavigation`; once loaded, `loadedCellNavigation()` hands it over in the same tick. */
export const loadCellNavigation = () =>
  import('./cellNavigation').then((module) => (cells$ = module))
export const loadedCellNavigation = () => cells$
export const loadDateText = () => import('./dateText')
export const loadAppearance = () => import('../motion/appearance')
const CHECK_DRAG = Symbol.for('vael-ui:check-drag')
/** @internal Its value names a group of unnamed boxes that drag together, such as DataTable's
 * selection cells: the boxes inside every element with the same value. */
export const CHECK_GROUP = 'data-ui-check-group'
/**
 * Drag across checkboxes or switches that share a name, or a component's group (checkDrag.ts): one
 * listener for the page, however many boxes and builds there are; the code loads with the first
 * press on such a box.
 */
export function armCheckDrag() {
  const page = globalThis as { [CHECK_DRAG]?: true }
  if (page[CHECK_DRAG] || typeof document === 'undefined') return
  page[CHECK_DRAG] = true
  document.addEventListener(
    'pointerdown',
    (event) => {
      const box = event.target
      if (
        !(box instanceof HTMLInputElement && box.type === 'checkbox') ||
        !(box.name || box.closest(`[${CHECK_GROUP}]`))
      )
        return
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
