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
