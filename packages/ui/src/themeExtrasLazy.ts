// The theme's extras are fetched on first use: the part that imports them statically stays small.
type ThemeExtras = typeof import('./themeExtras')

let loaded: ThemeExtras | undefined
/** The extras once any provider has fetched them, so a later one renders with them at once. */
export const loadedThemeExtras = () => loaded
export const loadThemeExtras = () => import('./themeExtras').then((module) => (loaded = module))
/** Hands over extras an app imported itself (`defineTheme`), so no provider waits for them. */
export const provideThemeExtras = (module: ThemeExtras) => {
  loaded ??= module
}

let hinted = false
/** Development only: once per page, when a client render waits for the extras. */
export function hintDefineTheme(): void {
  if (hinted) return
  hinted = true
  // eslint-disable-next-line no-console -- dev-only, stripped in production
  console.info(
    "[vael-ui] This theme's CSS needs code that downloads on first use, so the page paints after it arrives. Wrap the theme in defineTheme() from 'vael-ui' to load that code with your app.",
  )
}
