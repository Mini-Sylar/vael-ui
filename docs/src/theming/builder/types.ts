/** A theme as the builder holds it: the `UiTheme` object, strings and nested objects only. */
export interface ThemeJson {
  [key: string]: string | ThemeJson
}

export type Scheme = 'light' | 'dark'
export type Pseudo = '' | '::before' | '::after'

/** Where a component rule lands: one part, under a variant or size, in a state, on a pseudo-element. */
export interface Target {
  component: string
  part: string
  /** `''`, `variant:primary` or `size:sm`. */
  scope: string
  state: string
  pseudo: Pseudo
}

/** One rule a component holds, found by walking its object. */
export interface Rule {
  target: Target
  dark: boolean
  count: number
}
