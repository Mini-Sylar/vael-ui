// A dragged row's copy in `<body>`, dressed as it was in its page. Loads with the drag engine.
import { stampScope } from './ownerScope'

type ScopeIds = readonly string[]
const NONE: ScopeIds = []

const CARRIER = 'data-ui-scope'
const INHERITED = [
  'color',
  'direction',
  'font-family',
  'font-feature-settings',
  'font-size',
  'font-style',
  'font-variant-numeric',
  'font-weight',
  'letter-spacing',
  'line-height',
  'text-align',
  'text-transform',
  'white-space',
]

// The scoped-CSS ids on the elements around `el`: what its `:deep()` rules match through.
function ancestorScopeIds(el: Element): ScopeIds {
  let ids: string[] | undefined
  for (let node = el.parentElement; node; node = node.parentElement)
    for (const { name } of node.attributes)
      if (name.startsWith('data-v-') && !ids?.includes(name)) (ids ??= []).push(name)
  return ids ?? NONE
}

// The scopes of the ConfigProviders around `el`, outermost first, as a teleported overlay lists them.
// The nearest light or dark is the one that counts.
function themeScopes(el: Element): string {
  let scopes = ''
  for (let node: Element | null = el; node; node = node.parentElement) {
    const own = node.getAttribute('data-ui-theme')
    if (!own) continue
    const outer = / (light|dark)\b/.test(scopes) ? own.replace(/ (light|dark)\b/g, '') : own
    scopes = scopes ? `${outer} ${scopes}` : outer
  }
  return scopes
}

// `line-height: 1.5` hands down the 1.5, not the px it makes here: smaller text inside sets its own.
function lineHeight(el: Element, px: string): string {
  const set = el.computedStyleMap?.().get('line-height')?.toString()
  if (set) return set
  return `${Number.parseFloat(px) / Number.parseFloat(getComputedStyle(el).fontSize) || 'normal'}`
}

/** @internal Puts a copy of `source` in `<body>` inside a `display: contents` carrier of the ids
 * around `source`, so the page's scoped and `:deep()` rules still reach it, its theme, and its text
 * styles. */
export function appendToBody(copy: Element, source: Element) {
  const ids = ancestorScopeIds(source)
  // The text styles its page hands down, where they aren't `<body>`'s: on the carrier, so the
  // copy's own CSS still wins.
  const parent = source.parentElement ?? source
  const [around, body] = [parent, document.body].map((el) => getComputedStyle(el))
  const text = INHERITED.map((prop) => [prop, around!.getPropertyValue(prop)] as const).filter(
    ([prop, value]) => value !== body!.getPropertyValue(prop),
  )
  const theme = themeScopes(source)
  if (!ids.length && !text.length && !theme) return void document.body.appendChild(copy)
  const carrier = document.createElement('div')
  carrier.setAttribute(CARRIER, '')
  carrier.style.display = 'contents'
  if (theme) carrier.setAttribute('data-ui-theme', theme)
  for (const [prop, value] of text)
    carrier.style.setProperty(prop, prop === 'line-height' ? lineHeight(parent, value) : value)
  stampScope(carrier, ids)
  carrier.appendChild(copy)
  document.body.appendChild(carrier)
}

/** @internal Removes a copy put in `<body>` by `appendToBody`, with its carrier. */
export function removeFromBody(copy: Element) {
  const carrier = copy.parentElement
  copy.remove()
  if (carrier?.hasAttribute(CARRIER) && !carrier.firstChild) carrier.remove()
}
