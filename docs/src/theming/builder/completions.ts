// @env browser
// Autocomplete for theme.ts, from the same registry the rest of the builder reads.
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { EditorView } from '@codemirror/view'
import { ANY_STATES, COMPONENTS, SETTINGS, componentInfo } from './components'
import { COLOUR_KEYS, TOKENS, TOKEN_ORDER } from './keys'
import { contextAt } from './literal'

let properties: string[] | undefined
// Every property this browser knows, in the camelCase a theme writes.
function cssProperties(): string[] {
  if (properties) return properties
  const names = new Set<string>()
  const style = document.documentElement.style as unknown as Record<string, unknown>
  for (const name in style)
    if (
      /^[a-z][a-zA-Z]+$/.test(name) &&
      typeof style[name] === 'string' &&
      !name.startsWith('webkit')
    )
      names.add(name)
  return (properties = [...names].sort())
}

const VAR_VALUES = TOKENS.flatMap((group) => group.names.map((name) => `var(--ui-${name})`))
const PSEUDO = ["'::before'", "'::after'"]

// A CSS property goes in as `name: ''` with the cursor between the quotes.
function property(label: string): Completion {
  return {
    label,
    type: 'property',
    detail: 'CSS',
    apply: (view: EditorView, _c: Completion, from: number, to: number) =>
      view.dispatch({
        changes: { from, to, insert: `${label}: ''` },
        selection: { anchor: from + label.length + 3 },
      }),
  }
}
// A nested rule goes in as `name: {}` with the cursor inside.
function rule(label: string, detail: string): Completion {
  return {
    label,
    type: 'class',
    detail,
    boost: 2,
    apply: (view: EditorView, _c: Completion, from: number, to: number) =>
      view.dispatch({
        changes: { from, to, insert: `${label}: {  }` },
        selection: { anchor: from + label.length + 4 },
      }),
  }
}
const value = (label: string, detail?: string): Completion => ({
  label: `'${label}'`,
  type: 'constant',
  detail,
})

// The part-level keys of a component: states, settings, dark, pseudo-elements, then CSS.
function partKeys(component: string | undefined, depth: { dark: boolean; state: boolean }) {
  const states = [...new Set([...ANY_STATES, ...(componentInfo(component ?? '')?.states ?? [])])]
  return [
    ...(depth.state ? [] : states.map((name) => rule(name, 'state'))),
    ...(depth.dark || depth.state ? [] : [rule('dark', 'scheme')]),
    ...(depth.dark ? [] : SETTINGS.map((name) => rule(name, 'setting'))),
    ...PSEUDO.map((name) => rule(name, 'pseudo')),
    ...cssProperties().map(property),
  ]
}

function keysFor(path: string[]): Completion[] {
  const [first, ...rest] = path
  if (first === undefined)
    return [
      ...TOKEN_ORDER.filter((key) => !['vars', 'keyframes'].includes(key)).map((key) =>
        property(key),
      ),
      rule('dark', 'scheme'),
      rule('vars', 'your variables'),
      rule('keyframes', 'animations'),
      ...COMPONENTS.map(({ name }) => rule(name, 'component')),
    ]
  if (first === 'dark')
    return rest.length ? [] : [...COLOUR_KEYS, 'panelShadow'].map(property).concat(rule('vars', ''))
  if (first === 'vars' || (first === 'keyframes' && rest.length < 2)) return []
  if (first === 'keyframes') return cssProperties().map(property)
  const info = componentInfo(first)
  if (!info) return []
  // component › [variant|size › name ›] part › [dark ›] [state ›] [pseudo]
  let at = rest
  if (at[0] === 'variant' || at[0] === 'size') {
    const names = at[0] === 'variant' ? info.variants : info.sizes
    if (at.length === 1) return names.map((name) => rule(name, at[0]!))
    at = at.slice(2)
  }
  if (!at.length)
    return [
      ...info.parts.map((part) => rule(part, 'part')),
      ...(rest.length
        ? []
        : [rule('variant', ''), rule('size', '')].filter((entry) =>
            entry.label === 'variant' ? info.variants.length : info.sizes.length,
          )),
    ]
  const inner = at.slice(1)
  if (inner.some((key) => key.startsWith('::'))) return cssProperties().map(property)
  return partKeys(first, {
    dark: inner.includes('dark'),
    state: inner.some((key) => key !== 'dark'),
  })
}

function valuesFor(path: string[], key: string | undefined, own: string[]): Completion[] {
  if (key === 'colorScheme') return [value('light'), value('dark')]
  if (path[0] === 'vars' || path.at(-1) === 'vars') return VAR_VALUES.map((name) => value(name))
  return [
    ...own.map((name) => value(`var(${name})`, 'this theme')),
    ...VAR_VALUES.map((name) => value(name, 'vael-ui')),
  ]
}

/** The completion source: keys where a key goes, values where a value goes. */
export function themeCompletions(ownVars: () => string[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const text = context.state.doc.toString()
    const where = contextAt(text, context.pos)
    if (!where) return null
    if (where.slot === 'key') {
      const word = context.matchBefore(/['"]?[\w$:-]*/)
      if (!word || (word.from === word.to && !context.explicit)) return null
      return { from: word.from, options: keysFor(where.path), validFor: /^['"]?[\w$:-]*$/ }
    }
    const word = context.matchBefore(/['"][^'"]*/)
    if (!word && !context.explicit) return null
    return {
      from: word?.from ?? context.pos,
      options: valuesFor(where.path, where.key, ownVars()),
      validFor: /^['"][^'"]*$/,
    }
  }
}
