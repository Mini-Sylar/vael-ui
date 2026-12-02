// @experimental Styling a component from a theme: its parts by their `ui` names, its states by
// HTML and ARIA names, its variants and sizes by their prop values. What each component has is
// read from the component itself (scripts/generate-theme-registry.mjs).
import type { CSSProperties } from 'vue'
import { REGISTRY } from './theme/generated/registry'

export type { UiThemeParts } from './theme/generated/registry'

type Css = CSSProperties
// How each state shows in the DOM, whatever the component: its selector list.
const STATES = {
  hover: ':hover',
  active: ':active',
  focus: ':focus-visible,[data-focus-visible],:has(:focus-visible)',
  disabled: ":disabled,[aria-disabled='true'],[data-disabled]",
  checked: "[data-state='checked'],[aria-checked='true'],:checked,:has(> input:checked)",
  indeterminate: "[data-state='indeterminate'],[aria-checked='mixed']",
  selected: "[aria-selected='true'],[data-selected]",
  pressed: "[aria-pressed='true']",
  current: '[aria-current]',
  open: "[data-state='open'],[aria-expanded='true']",
  invalid: "[data-state='invalid'],[data-invalid],[aria-invalid='true']",
  highlighted: '[data-active]',
  dragging: '[data-dragging]',
}
/** A part's states, by their HTML and ARIA names. `highlighted` is the option the keyboard is on. */
export type PartState = keyof typeof STATES
// States every part can have, taken from the platform's own media features.
type Environment = 'dark' | 'reducedTransparency' | 'reducedMotion' | 'highContrast'
/**
 * @experimental Code for a part's element: called when it appears, and what it returns runs when
 * it goes. For what CSS can't do (a glass lens, a ripple).
 */
export type PartHook = (el: HTMLElement) => void | (() => void)
/** A part's CSS, its states and its hook: `{ background: 'red', hover: { background: 'blue' } }`. */
export type PartStyle = Css & { [K in PartState | Environment]?: Css } & {
  /** Code for the part's element; `false` in a variant turns the base part's off for it. */
  use?: PartHook | false
}
type Parts<P extends string> = { [K in P]?: PartStyle }
/** A component in a theme: its parts, then the same parts for one `variant` or `size`. */
export type ThemedComponent<
  P extends string,
  V extends string = never,
  Z extends string = never,
> = Parts<P> & { variant?: { [K in V]?: Parts<P> }; size?: { [K in Z]?: Parts<P> } }

interface Def {
  root: string
  /** A part's selector. */
  part: (name: string) => string
  /** State → the parts whose own element carries it. */
  owners: Record<string, string[]>
  /** The part that takes the `variant` and `size` classes. */
  variant: string
  size: string
  /** The root paints its box on `::before`: a theme's fill and border go there. */
  before: boolean
}

const kebab = (key: string) =>
  key.startsWith('--') ? key : key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const pairs = (text: string) =>
  Object.fromEntries(text ? text.split(' ').map((pair) => pair.split('=') as [string, string]) : [])

const defs = new Map<string, Def>()
function defOf(name: string): Def | undefined {
  const row = REGISTRY[name]
  if (!row) return undefined
  let def = defs.get(name)
  if (!def) {
    const root = `.ui-${row[0]}`
    const odd = pairs(row[1])
    const flags = pairs(row[3] ?? '')
    def = {
      root,
      part: (part) =>
        odd[part] ? `.ui-${odd[part]}` : part === 'root' ? root : `${root}-${kebab(part)}`,
      owners: Object.fromEntries(
        Object.entries(pairs(row[2])).map(([state, owned]) => [state, owned.split(',')]),
      ),
      variant: flags.variant ?? 'root',
      size: flags.size ?? 'root',
      before: 'before' in flags,
    }
    defs.set(name, def)
  }
  return def
}

const BOX = /^(background|border(?!Radius)|boxShadow)/

const ENVIRONMENT: Record<string, string> = {
  reducedTransparency: '(prefers-reduced-transparency: reduce)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  highContrast: '(prefers-contrast: more)',
}
const PROPERTY = /^(--[\w-]+|[a-zA-Z]+)$/
const COLOUR_PROPS = /^(background|backgroundColor|color|borderColor)$/
const LITERAL = /#[\da-f]{3,8}\b|\b(rgb|hsl|oklch|oklab|lab|lch)a?\(/i
// A value that could close the block or load something is left out.
const UNSAFE = /[{};<>]|\/\*|\\|url\(|expression\(|@import/i
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function declarations(
  style: Record<string, unknown>,
  skip: (key: string) => boolean,
  warn: (message: string) => void,
  where: string,
  take?: (key: string) => boolean,
): string {
  const out: string[] = []
  for (const [key, value] of Object.entries(style)) {
    if (key === 'use' || skip(key) || (take && !take(key))) continue
    if (!PROPERTY.test(key)) warn(`${where}.${key}: not a CSS property, left out`)
    else if (typeof value === 'number' || (typeof value === 'string' && !UNSAFE.test(value)))
      out.push(`${kebab(key)}: ${value}`)
    else if (value !== undefined)
      warn(`${where}.${key}: value left out (a stray brace, url() or tag)`)
  }
  return out.join('; ')
}

// Where a part's rules go: its own selector, and its selector under one variant or size.
function selectors(
  def: Def,
  scope: string,
  part: string,
  modifier: [host: string, value: string] | null,
) {
  const own = def.part(part)
  if (!modifier) return `${scope} ${own}`
  const host = `${def.part(modifier[0])}--${modifier[1]}`
  if (modifier[0] === part) return `${scope} ${host}`
  // The class sits on the root (around every part) or on a part beside this one.
  return modifier[0] === 'root'
    ? `${scope} ${host} ${own}`
    : `${scope} :is(${host}, ${def.root}:has(${host})) ${own}`
}

// A state is read on the element that carries it: the part itself, or the one it sits in or after.
function stateSelector(def: Def, base: string, part: string, state: PartState): string {
  const marks = STATES[state].includes(',') ? `:is(${STATES[state]})` : STATES[state]
  const own = def.part(part)
  const at = base.lastIndexOf(own)
  const before = base.slice(0, at)
  const others = (def.owners[state] ?? []).filter((owner) => owner !== part)
  const forms = [`${base}${marks}`]
  for (const owner of others) {
    const carrier = `${def.part(owner)}${marks}`
    // Under a variant the root is already in the selector: the state goes on it.
    if (before.includes(def.part(owner))) forms.push(before.replace(def.part(owner), carrier) + own)
    else
      forms.push(
        `${before}${carrier} ${own}`,
        `${before}${carrier} ~ ${own}`,
        `${before}${carrier} ~ * ${own}`,
      )
  }
  return forms.length > 1 ? `:is(${forms.join(', ')})` : forms[0]!
}

type Slice = [parts: Record<string, unknown>, modifier: [string, string] | null, path: string]
// A component's parts, then the same for each variant and size it styles.
function slices(def: Def, slice: Record<string, unknown>): Slice[] {
  const out: Slice[] = [[slice, null, '']]
  for (const prop of ['variant', 'size'] as const) {
    const values = slice[prop]
    if (isRecord(values))
      for (const [value, parts] of Object.entries(values))
        if (isRecord(parts) && PROPERTY.test(value))
          out.push([parts, [def[prop], value], `${prop}.${value}.`])
  }
  return out
}

/** CSS for every component a theme styles, scoped to the provider. */
export function componentCss(
  theme: Record<string, unknown>,
  scope: string,
  warn: (message: string) => void,
  /** The theme is drawn for one scheme only: nothing to say about dark mode. */
  fixed = false,
): string[] {
  const rules: string[] = []
  const isState = (key: string) => key === 'dark' || key in STATES || key in ENVIRONMENT
  for (const [name, slice] of Object.entries(theme)) {
    const def = defOf(name)
    if (!def || !isRecord(slice)) continue
    for (const [parts, modifier, path] of slices(def, slice)) {
      for (const [part, style] of Object.entries(parts)) {
        if (part === 'variant' || part === 'size' || !isRecord(style)) continue
        const isRoot = def.part(part) === def.root
        const box = isRoot && def.before
        const where = `theme.${name}.${path}${part}`
        const plain = (target: string, css: Record<string, unknown>) => {
          const own = declarations(css, isState, warn, where, box ? (k) => !BOX.test(k) : undefined)
          const onBox = box ? declarations(css, isState, warn, where, (k) => BOX.test(k)) : ''
          if (own) rules.push(`${target} { ${own} }`)
          if (onBox) rules.push(`${target}::before { ${onBox} }`)
        }
        const base = selectors(def, scope, part, modifier)
        plain(base, style)
        // A colour written out stays put when the page goes dark; say so where it's written.
        if (!fixed && !isRecord(style.dark))
          for (const [key, value] of Object.entries(style))
            if (
              COLOUR_PROPS.test(key) &&
              typeof value === 'string' &&
              LITERAL.test(value) &&
              !value.includes('var(--')
            )
              warn(
                `${where}.${key}: "${value}" stays the same in dark mode. Use a --ui-* colour, or give the part a dark value.`,
              )
        // A themed fill replaces the library's own hover and press (those change the colour it
        // paints with), so it gets a shade of its own unless you write one.
        if (box && Object.keys(style).some((k) => !isState(k) && BOX.test(k)))
          for (const [state, shade] of [
            ['hover', 0.94],
            ['active', 0.88],
          ] as const)
            if (!isRecord(style[state]))
              rules.push(
                `${stateSelector(def, base, part, state)}:not(:disabled)::before { filter: brightness(${shade}) }`,
              )
        for (const [key, value] of Object.entries(style)) {
          if (!isRecord(value)) continue
          if (key === 'dark') {
            // The page's dark mode, by the same two hooks the colours use.
            const save = rules.length
            plain(base, value)
            const inner = rules.splice(save)
            rules.push(
              // `:where()` adds nothing to the weight, so a variant's light style still beats its
              // base part's dark one, as written.
              ...inner.map((rule) => `:where(:root[data-theme='dark']) ${rule}`),
              `@media (prefers-color-scheme: dark) { ${inner.map((rule) => `:where(:root:not([data-theme='light'])) ${rule}`).join(' ')} }`,
            )
          } else if (key in ENVIRONMENT) {
            const save = rules.length
            plain(base, value)
            const inner = rules.splice(save)
            if (inner.length) rules.push(`@media ${ENVIRONMENT[key]} { ${inner.join(' ')} }`)
          } else if (key in STATES) {
            plain(stateSelector(def, base, part, key as PartState), value)
          }
        }
      }
    }
  }
  return rules
}

/**
 * Runs each part's `use` on every element that matches it, now and as they appear (a dialog
 * opening, a list growing). Returns what stops it and runs every cleanup.
 */
export function watchParts(theme: Record<string, unknown>, scope: string): () => void {
  if (typeof document === 'undefined') return () => {}
  const hooks: { sel: string; hook: PartHook }[] = []
  for (const [name, slice] of Object.entries(theme)) {
    const def = defOf(name)
    if (!def || !isRecord(slice)) continue
    const all = slices(def, slice)
    // A variant that says `use: false` keeps the base part's hook off its elements.
    const off: Record<string, string[]> = {}
    for (const [parts, modifier] of all)
      if (modifier)
        for (const [part, style] of Object.entries(parts))
          if (isRecord(style) && style.use === false)
            (off[part] ??= []).push(selectors(def, scope, part, modifier))
    for (const [parts, modifier] of all)
      for (const [part, style] of Object.entries(parts)) {
        if (!isRecord(style) || typeof style.use !== 'function') continue
        const not = modifier ? '' : (off[part] ?? []).map((sel) => `:not(${sel})`).join('')
        hooks.push({
          sel: selectors(def, scope, part, modifier) + not,
          hook: style.use as PartHook,
        })
      }
  }
  if (!hooks.length) return () => {}

  const running = new Map<Element, Map<PartHook, void | (() => void)>>()
  const scan = () => {
    for (const { sel, hook } of hooks)
      for (const el of document.querySelectorAll<HTMLElement>(sel)) {
        let mine = running.get(el)
        if (!mine) running.set(el, (mine = new Map()))
        if (!mine.has(hook)) mine.set(hook, hook(el))
      }
    for (const [el, mine] of running)
      if (!el.isConnected) {
        for (const cleanup of mine.values()) if (typeof cleanup === 'function') cleanup()
        running.delete(el)
      }
  }
  let frame = 0
  const later = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(scan)
  }
  scan()
  const observer = new MutationObserver(later)
  observer.observe(document.body, { childList: true, subtree: true })
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    for (const mine of running.values())
      for (const cleanup of mine.values()) if (typeof cleanup === 'function') cleanup()
    running.clear()
  }
}
