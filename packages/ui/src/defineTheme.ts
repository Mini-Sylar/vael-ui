import * as extras from './themeExtras'
import { provideThemeExtras } from './themeExtrasLazy'
import type { UiTheme } from './theme'

/**
 * A theme whose CSS is written with the first render. A theme that sets colours, `dark`, `vars` or
 * component parts needs code that otherwise downloads on first use, and a client-rendered page
 * waits for it before its first paint; this brings that code in with your app instead. Seeds
 * (`primary`, `radius`, `fontSize`…) never wait, so a theme of only those doesn't need it.
 */
export function defineTheme(theme: UiTheme): UiTheme {
  provideThemeExtras(extras)
  return theme
}
