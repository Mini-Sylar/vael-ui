import type { Target, ThemeJson } from './types'

export type Path = readonly string[]

/** What sits at a path, or `undefined`. */
export function getIn(theme: ThemeJson, path: Path): string | ThemeJson | undefined {
  let at: string | ThemeJson | undefined = theme
  for (const key of path) {
    if (!at || typeof at === 'string') return undefined
    at = at[key]
  }
  return at
}

/** The object at a path, `{}` if there is none. */
export function objectAt(theme: ThemeJson, path: Path): ThemeJson {
  const at = getIn(theme, path)
  return at && typeof at === 'object' ? at : {}
}

/** A copy with one value set, or removed when `undefined`; emptied objects drop out. */
export function setIn(
  theme: ThemeJson,
  path: Path,
  value: string | ThemeJson | undefined,
): ThemeJson {
  const [key, ...rest] = path
  if (key === undefined) return typeof value === 'object' ? value : theme
  const next = { ...theme }
  if (!rest.length) {
    if (value === undefined || (typeof value === 'object' && !Object.keys(value).length))
      delete next[key]
    else next[key] = value
    return next
  }
  const child = theme[key]
  const inner = setIn(child && typeof child === 'object' ? child : {}, rest, value)
  if (Object.keys(inner).length) next[key] = inner
  else delete next[key]
  return next
}

/** A rule's path in the theme: `button.variant.primary.root.dark.hover['::after']`. */
export function pathOf(target: Target, dark: boolean): string[] {
  const [kind, name] = target.scope ? target.scope.split(':') : []
  return [
    target.component,
    ...(kind && name ? [kind, name] : []),
    target.part,
    ...(dark ? ['dark'] : []),
    ...(target.state ? [target.state] : []),
    ...(target.pseudo ? [target.pseudo] : []),
  ]
}

/** The declarations of an object: its string values, not its nested rules. */
export const declarations = (rule: ThemeJson): [string, string][] =>
  Object.entries(rule).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
