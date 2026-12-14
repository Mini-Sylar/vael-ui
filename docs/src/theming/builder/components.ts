// What a theme can style, read from the library's generated registry.
import reference from '../../../../packages/ui/src/theme/generated/reference.json'
import { REGISTRY } from '../../../../packages/ui/src/theme/generated/registry'
import { declarations } from './paths'
import type { Pseudo, Rule, Target, ThemeJson } from './types'

export interface ComponentInfo {
  name: string
  parts: string[]
  states: string[]
  variants: string[]
  sizes: string[]
}

export const COMPONENTS: ComponentInfo[] = reference
export const componentInfo = (name: string): ComponentInfo | undefined =>
  COMPONENTS.find((entry) => entry.name === name)

/** States any part can take, and the user settings a part answers to. */
export const ANY_STATES = ['hover', 'active', 'focus']
export const SETTINGS = ['reducedMotion', 'highContrast', 'reducedTransparency']
export const PSEUDOS: Pseudo[] = ['', '::before', '::after']

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

interface Owner {
  component: string
  part: string
  within?: string
  outside?: string
}
const classes = (names: string | undefined) =>
  names
    ? names
        .split(' ')
        .map((name) => `.ui-${name}`)
        .join(',')
    : undefined

/** Class name (no `ui-`) → the parts drawn with it. */
const OWNERS = new Map<string, Owner[]>()
for (const { name, parts } of COMPONENTS) {
  const row = REGISTRY[name]
  if (!row) continue
  for (const part of parts) {
    const [cls, within, outside] = ([] as string[]).concat(
      row[1][part] ?? (part === 'root' ? row[0] : `${row[0]}-${kebab(part)}`),
    )
    if (!cls) continue
    const list = OWNERS.get(cls) ?? []
    list.push({ component: name, part, within: classes(within), outside: classes(outside) })
    OWNERS.set(cls, list)
  }
}

/** The class a part is drawn with, to find it in the preview. */
export function selectorOf(component: string, part: string): string | undefined {
  for (const [cls, owners] of OWNERS)
    if (owners.some((owner) => owner.component === component && owner.part === part))
      return `.ui-${cls}`
  return undefined
}

export interface Hit {
  component: string
  part: string
  el: Element
}

/** The component parts under an element, innermost first, while `inside` holds. */
export function partsAt(el: Element | null, inside: (el: Element) => boolean): Hit[] {
  const hits: Hit[] = []
  for (let at = el; at && inside(at); at = at.parentElement) {
    for (const cls of at.classList) {
      if (!cls.startsWith('ui-')) continue
      const owner = OWNERS.get(cls.slice(3))?.find(
        (entry) =>
          (!entry.within || at.closest(entry.within)) &&
          (!entry.outside || !at.closest(entry.outside)),
      )
      if (owner) {
        hits.push({ component: owner.component, part: owner.part, el: at })
        break
      }
    }
  }
  return hits
}

/** What a click picks: the whole component under the pointer, or with `deep` the exact part. */
export function pickAt(
  el: Element | null,
  inside: (el: Element) => boolean,
  deep: boolean,
): Hit | undefined {
  const hits = partsAt(el, inside)
  const first = hits[0]
  if (!first || deep) return first
  let outer = first
  for (const hit of hits) {
    if (hit.component !== first.component) break
    outer = hit
  }
  return outer
}

const STATE_KEYS = new Set(COMPONENTS.flatMap((entry) => entry.states).concat(ANY_STATES, SETTINGS))

/** Every rule a component holds, in the order it's written. */
export function rulesOf(theme: ThemeJson, component: string): Rule[] {
  const rules: Rule[] = []
  const own = theme[component]
  if (!own || typeof own !== 'object') return rules
  const walk = (rule: ThemeJson, at: Target, dark: boolean) => {
    const count = declarations(rule).length
    if (count) rules.push({ target: at, dark, count })
    for (const [key, value] of Object.entries(rule)) {
      if (typeof value !== 'object') continue
      if (key === 'dark' && !dark) walk(value, at, true)
      else if ((key === '::before' || key === '::after') && !at.pseudo)
        walk(value, { ...at, pseudo: key }, dark)
      else if (STATE_KEYS.has(key) && !at.state && !at.pseudo)
        walk(value, { ...at, state: key }, dark)
    }
  }
  const parts = (entries: ThemeJson, scope: string) => {
    for (const [part, rule] of Object.entries(entries))
      if (typeof rule === 'object' && part !== 'variant' && part !== 'size')
        walk(rule, { component, part, scope, state: '', pseudo: '' }, false)
  }
  parts(own, '')
  for (const kind of ['variant', 'size']) {
    const group = own[kind]
    if (group && typeof group === 'object')
      for (const [name, entries] of Object.entries(group))
        if (typeof entries === 'object') parts(entries, `${kind}:${name}`)
  }
  return rules
}

/** The theme keys that are components. */
export const isComponentKey = (key: string): boolean => REGISTRY[key] !== undefined
