// The theme's extras are fetched on first use: the part that imports them statically stays small.
type ThemeExtras = typeof import('./themeExtras')

let loaded: ThemeExtras | undefined
/** The extras once any provider has fetched them, so a later one renders with them at once. */
export const loadedThemeExtras = () => loaded
export const loadThemeExtras = () => import('./themeExtras').then((module) => (loaded = module))
