// Styling a component from a theme: its parts by their `ui` names, its states by
// HTML and ARIA names, its variants and sizes by their prop values. What each component has is
// read from the component itself (scripts/generate-theme-registry.mjs).
import type { CSSProperties } from 'vue'
import { unsafeCss } from './cssSafety'
import { FRAME_HOLDS, HOLDS, REGISTRY } from './theme/generated/registry'

export type { UiThemeParts } from './theme/generated/registry'

type Css = CSSProperties
// How each state shows in the DOM, whatever the component: its selector list. Written in the
// order they win in, whatever order a theme writes them: a selected tab stays selected on hover.
const STATES = {
  hover: ':hover',
  focus: ':focus-visible,[data-focus-visible],:has(:focus-visible)',
  active: ':active',
  highlighted: '[data-active]',
  open: "[data-state='open'],[aria-expanded='true']",
  current: '[aria-current]',
  // The days inside a range are selected too, and keep the band's look.
  selected: "[aria-selected='true']:not(:where(.ui-calendar-cell--in-range)),[data-selected]",
  checked:
    "[data-state='checked'],[data-checked],[aria-checked='true'],:checked,:has(> input:checked)",
  indeterminate: "[data-state='indeterminate'],[aria-checked='mixed']",
  pressed: "[aria-pressed='true']",
  dragging: '[data-dragging]',
  invalid: "[data-state='invalid'],[data-invalid],[aria-invalid='true']",
  disabled: ":disabled,[aria-disabled='true'],[data-disabled]",
}
/** A part's states, by their HTML and ARIA names. `highlighted` is the option the keyboard is on. */
export type PartState = keyof typeof STATES
// States every part can have, taken from the platform's own media features.
type Environment = 'dark' | 'reducedTransparency' | 'reducedMotion' | 'highContrast'
/**
 * Code for a part's element: called when it appears, and what it returns runs when
 * it goes. For what CSS can't do (a glass lens, a ripple).
 */
export type PartHook = (el: HTMLElement) => void | (() => void)
// Hover, press and focus show on any element; the other states only where the component has them.
type AnyState = 'hover' | 'active' | 'focus'
/** A part's `::before` and `::after`; `content` is `''` unless you write one. */
type Pseudo = { '::before'?: Css; '::after'?: Css }
/** A state's CSS, and the same under a setting of the user's: `hover: { reducedMotion: { … } }`. */
type StateStyle = Css & Pseudo & { [K in Exclude<Environment, 'dark'>]?: Css & Pseudo }
/** A part's CSS, its states and its hook: `{ background: 'red', hover: { background: 'blue' } }`. */
export type PartStyle<S extends string = PartState> = Css &
  Pseudo & {
    [K in Extract<S, PartState> | AnyState]?: StateStyle
  } & { [K in Exclude<Environment, 'dark'>]?: Css & Pseudo } & {
    /** The part in dark mode, its states too: `dark: { background: '#222', hover: { … } }`. */
    dark?: Css & Pseudo & { [K in Extract<S, PartState> | AnyState]?: Css & Pseudo }
  } & {
    /** Code for the part's element; `false` in a variant turns the base part's off for it. */
    use?: PartHook | false
  }
type Parts<P extends Record<string, string>> = { [K in keyof P]?: PartStyle<P[K]> }
/**
 * A component in a theme: its parts (each with the states it can have), then the same parts for
 * one `variant` or `size`.
 */
export type ThemedComponent<
  P extends Record<string, string>,
  V extends string = never,
  Z extends string = never,
> = Parts<P> & {
  variant?: [V] extends [never] ? never : { [K in V]?: Parts<P> }
  size?: [Z] extends [never] ? never : { [K in Z]?: Parts<P> }
}

/** @internal */
export interface Def {
  root: string
  /** A part's selector, with a modifier (`--sm`) on its class. */
  part: (name: string, modifier?: string) => string
  /** State → the parts whose own element carries it. */
  owners: Record<string, string[]>
  /** The part that takes the `variant` and `size` classes. */
  variant: string
  size: string
  /** The root paints its box on `::before`: a theme's fill and border go there. */
  before: boolean
  /** A frame that rings for the control it holds, and that control's class (Select's trigger). */
  ring?: string[]
  /** Parts on an outermost element, the root's included. */
  outer: string[]
  /** Whether a part can sit in the one that carries a state, around it, and after it. */
  can: (owner: string, part: string) => boolean[]
}

const kebab = (key: string) =>
  key.startsWith('--') ? key : key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const pairs = (text: string) =>
  Object.fromEntries(text ? text.split(' ').map((pair) => pair.split('=') as [string, string]) : [])

// `select-panel chip` → `.ui-select-panel,.ui-chip`.
const classList = (names: string | undefined) =>
  names &&
  names
    .split(' ')
    .map((name) => `.ui-${name}`)
    .join(',')

const defs = new Map<string, Def>()
/** @internal */
export function defOf(name: string): Def | undefined {
  const row = REGISTRY[name]
  if (!row) return undefined
  let def = defs.get(name)
  if (!def) {
    const odd = row[1]
    const flags = pairs(row[3])
    const outer = ['root', ...(flags.outer?.split(',') ?? [])]
    // A class, or [class, inside these, not inside these, not this] where other components share it.
    const part = (name: string, modifier = '') => {
      const [cls, within, outside, raw] = ([] as string[]).concat(
        odd[name] ?? (name === 'root' ? row[0] : `${row[0]}-${kebab(name)}`),
      )
      const away = classList(outside)
      const not = [away && `:is(${away}), :is(${away}) *`, raw].filter(Boolean).join(', ')
      return `${within ? `:is(${classList(within)}) ` : ''}.ui-${cls}${modifier}${not ? `:not(${not})` : ''}`
    }
    def = {
      root: part('root'),
      part,
      owners: Object.fromEntries(
        Object.entries(pairs(row[2])).map(([state, owned]) => [state, owned.split(',')]),
      ),
      variant: flags.variant ?? 'root',
      size: flags.size ?? 'root',
      before: 'before' in flags,
      ring: flags.ring?.split(','),
      outer,
      can: (owner, part) => {
        // Unread: any place but after an outermost element, whose siblings are other instances.
        const lists = (row[4][owner] ?? (outer.includes(owner) ? '*|*' : '*|*|*')).split('|')
        return [0, 1, 2].map((i) => lists[i] === '*' || !!lists[i]?.split(' ').includes(part))
      },
    }
    defs.set(name, def)
  }
  return def
}

const BOX = /^(background|border(?!Radius)|boxShadow)/
// A box's fill and edge colour, as the variables its `::before` paints with.
const BOX_VARS: Record<string, string> = {
  background: 'bg',
  backgroundColor: 'bg',
  borderColor: 'border',
}
function boxVars(name: string, css: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(css))
    out[key in BOX_VARS ? `--ui-${kebab(name)}-${BOX_VARS[key]}` : key] = value
  return out
}

const ENVIRONMENT: Record<string, string> = {
  reducedTransparency: '(prefers-reduced-transparency: reduce)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  highContrast: '(prefers-contrast: more)',
}
const PSEUDO = { '::before': true, '::after': true }
const PROPERTY = /^(--[\w-]+|[a-zA-Z]+)$/
// Properties that paint a colour, longhands included (`borderBottomColor`).
const COLOUR_PROPS =
  /^(background|color|fill|stroke|outline|border(Top|Right|Bottom|Left|Block|Inline)?(Start|End)?)$|Color$/
// A colour written out: hex, a colour function, or a named colour other than black and white.
const LITERAL =
  /#[\da-f]{3,8}\b|\b(?:rgb|hsl|hwb|oklch|oklab|lab|lch)a?\([^)]*\)|\b(?!black\b|white\b|transparent\b|currentcolor\b|inherit\b|none\b)[a-z]+\b/gi
// Black and white at any alpha (a scrim, a highlight) read the same on both schemes.
const NEUTRAL =
  /^(?:#(?:000|fff)(?:[\da-f]|f)?$|#(?:000000|ffffff)(?:[\da-f]{2})?$|(?:rgba?)\(\s*(?:0[\s,]+0[\s,]+0|255[\s,]+255[\s,]+255)\b)/i
const NAMED = /^(?:[a-z]+)$/i
// A value with a colour of its own in it that dark mode can't flip: not a `var()`, not black or white.
function fixedColour(value: string): boolean {
  if (value.includes('var(--')) return false
  return (value.match(LITERAL) ?? []).some(
    (colour) =>
      !NEUTRAL.test(colour) && (!NAMED.test(colour) || CSS_NAMED.has(colour.toLowerCase())),
  )
}
// Named colours a theme is likely to write; other words in a value are keywords (`solid`, `to`).
const CSS_NAMED = new Set(
  'red orange yellow green blue purple pink brown gray grey navy teal olive maroon aqua lime fuchsia silver gold indigo violet crimson coral salmon tomato khaki beige ivory lavender plum orchid tan cyan magenta'.split(
    ' ',
  ),
)
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function declarations(
  style: Record<string, unknown>,
  skip: (key: string) => boolean,
  warn: (message: string) => void,
  where: string,
  take?: (key: string) => boolean,
  names?: Record<string, string>,
): string {
  const out: string[] = []
  for (const [key, value] of Object.entries(style)) {
    if (key === 'use' || skip(key) || (take && !take(key))) continue
    if ((key === 'before' || key === 'after') && isRecord(value))
      warn(`${where}.${key}: a pseudo-element is written as CSS writes it, '::${key}'`)
    else if (!PROPERTY.test(key)) warn(`${where}.${key}: not a CSS property, left out`)
    else if (typeof value === 'number' || (typeof value === 'string' && !unsafeCss(value)))
      out.push(
        `${kebab(key)}: ${names && ANIMATION.test(key) ? renamed(String(value), names) : value}`,
      )
    else if (value !== undefined)
      warn(`${where}.${key}: value left out (a stray brace, url() or tag)`)
  }
  return out.join('; ')
}

// A theme's keyframes are named for its provider, so two providers can each have a `shine`.
const ANIMATION = /^animation(Name)?$/
const NAME = /^[a-z_][\w-]*$/i
const STEP = /^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/
const renamed = (value: string, names: Record<string, string>) =>
  value.replace(/[\w-]+/g, (word) => names[word] ?? word)
function keyframes(
  theme: Record<string, unknown>,
  scope: string,
  warn: (message: string) => void,
): [rules: string[], names: Record<string, string>] {
  const rules: string[] = []
  const names: Record<string, string> = {}
  if (!isRecord(theme.keyframes)) return [rules, names]
  const id = (scope.match(/'([^']+)'/)?.[1] ?? scope).replace(/[^\w-]/g, '')
  for (const [name, steps] of Object.entries(theme.keyframes)) {
    const where = `theme.keyframes.${name}`
    if (!NAME.test(name) || !isRecord(steps)) {
      warn(`${where}: not a keyframes name, left out`)
      continue
    }
    const body: string[] = []
    for (const [step, css] of Object.entries(steps)) {
      if (!STEP.test(step) || !isRecord(css))
        warn(`${where}.${step}: not a keyframe step, left out`)
      else {
        const decls = declarations(css, () => false, warn, `${where}.${step}`)
        if (decls) body.push(`${step} { ${decls} }`)
      }
    }
    names[name] = id ? `${name}-${id}` : name
    rules.push(`@keyframes ${names[name]} { ${body.join(' ')} }`)
  }
  return [rules, names]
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
  const host = def.part(modifier[0], `--${modifier[1]}`)
  if (modifier[0] === part) return `${scope} ${host}`
  // The class sits on the root (around every part) or on a part beside this one.
  return modifier[0] === 'root'
    ? `${scope} ${host} ${own}${nearest(host, `${def.root}:not(${host})`, own)}`
    : `${scope} :is(${host}, ${def.root}:has(${host})) ${own}`
}

// Not through another of its kind without the mark: a plain Message nested in an error one, a
// closed item in an open one, a row in the block after a selected folder's. `:where()` keeps the weight as written.
const nearest = (above: string, between: string, own: string) =>
  `:where(:not(${above} ${between} ${own}))`

const anyOf = (marks: string) => (marks.includes(',') ? `:is(${marks})` : marks)
// An owner holds the focus itself, or in the one control it names: an unnamed `:has(:focus-visible)`
// beside another part makes Safari restyle the page on every focus (about 100 ms on a big one).
function ownerMarks(def: Def, owner: string, state: PartState): string {
  if (state !== 'focus') return anyOf(STATES[state])
  const [frame, control] = def.ring ?? []
  const held = owner === frame ? `,:has(.ui-${control}:focus-visible)` : ''
  return `:is(:focus-visible,[data-focus-visible]${held})`
}

// A state is read on the element that carries it: the part itself, one it sits in, one it holds,
// or one it comes after. An outermost element (a Switch's root, a Select's trigger) is only read
// around what it holds: a later sibling is another instance.
function stateSelector(def: Def, base: string, part: string, state: PartState): string {
  const marks = anyOf(STATES[state])
  const own = def.part(part)
  // The part's own place, before a variant's `nearest` guard (which names it too).
  const guard = base.indexOf(':where(:not(')
  const at = base.lastIndexOf(own, guard === -1 ? base.length : guard)
  const before = base.slice(0, at)
  const others = (def.owners[state] ?? []).filter((owner) => owner !== part)
  const forms = [`${base}${marks}`]
  for (const owner of others) {
    const marks = ownerMarks(def, owner, state)
    const carrier = `${def.part(owner)}${marks}`
    // Under a variant the root is already in the selector: the state goes on it.
    if (before.includes(def.part(owner)))
      forms.push(
        before.replace(def.part(owner), carrier) + own + (guard === -1 ? '' : base.slice(guard)),
      )
    else {
      // Only the places the two can have: a selector that never matches still costs the browser
      // on every element it adds.
      const [inside, around, after] = def.can(owner, part)
      if (inside)
        forms.push(
          `${before}${carrier} ${own}${nearest(carrier, `${def.part(owner)}:not(${marks})`, own)}`,
        )
      if (around) forms.push(`${base}:has(${carrier})`)
      // Not into a later carrier of the same kind: a selected row's cells, not the next row's.
      if (after)
        forms.push(
          `${before}${carrier} ~ ${own}`,
          `${before}${carrier} ~ :not(${def.part(owner)}) ${own}${nearest(`${carrier} ~ *`, `${def.part(owner)}:not(${marks})`, own)}`,
        )
      // `:is()` weighs as its heaviest form, matched or not, and the order states win in rests on
      // that: one left out leaves its weight behind, on a form nothing matches.
      const outermost = def.outer.includes(owner)
      if (outermost ? !inside && !around : !after)
        forms.push(
          `${base}:not(*, ${state === 'checked' ? 'a' : ''}${def.part(owner)}[x]${outermost ? '' : def.part(owner)})`,
        )
    }
  }
  return forms.length > 1 ? `:is(${[...new Set(forms)].join(', ')})` : forms[0]!
}

// Where a theme's property and a component's overlap, the narrower of the two (`border-color` of
// `border`, one corner of `border-radius`): border never takes in radius.
function overlap(a: string, b: string): string | undefined {
  if (a === b) return a
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  if (
    short === 'border-radius'
      ? long.endsWith('-radius')
      : long.startsWith(`${short}-`) && !long.endsWith('-radius')
  )
    return long
}

// A theme's hover shows only where a pointer can hover, as the components' own do: on touch a
// tap would leave it stuck until the next tap elsewhere.
const HOVER = '@media (hover: hover) and (pointer: fine) { '
const hoverOnly = (rule: string) => `${HOVER}${rule} }`
// A selector prefix goes inside that query, not before it.
const lead = (pre: string, rule: string) =>
  rule.startsWith(HOVER) ? `${HOVER}${pre}${rule.slice(HOVER.length)}` : `${pre}${rule}`

// A section with a scheme of its own (ConfigProvider colorScheme) carries it in its scope.
const LIGHT = "[data-ui-theme~='light']"
const DARK = "[data-ui-theme~='dark']"
const NOT_LIGHT = `:where(:not(${LIGHT}, ${LIGHT} *))`
const IN_DARK = `:where(:is(${DARK}, ${DARK} *):not(${DARK} ${LIGHT}, ${DARK} ${LIGHT} *))`

// A teleported panel carries the scope on its own outermost element: each `scope X` becomes
// `X:is(scope, scope *)`, so X matches whether it is the scoped element or inside it.
function within(scope: string, selector: string): string {
  const mark = `${scope} `
  let out = selector
  for (let at = out.indexOf(mark); at !== -1; at = out.indexOf(mark, at)) {
    let end = at + mark.length
    for (let depth = 0; end < out.length; end++) {
      const c = out[end]!
      if (c === '(' || c === '[') depth++
      else if (c === ')' || c === ']') {
        if (--depth < 0) break
      } else if (depth === 0 && ' ,>~+'.includes(c)) break
    }
    const compound = out.slice(at + mark.length, end)
    const placed = `${compound}:is(${scope}, ${scope} *)`
    out = out.slice(0, at) + placed + out.slice(end)
    at += placed.length
  }
  return out
}

// A part name becomes a selector, so only plain names pass: a shared theme can't add rules.
const PART = /^[a-zA-Z]+$/
const partEntries = (parts: Record<string, unknown>) =>
  Object.entries(parts).filter(([part]) => PART.test(part))

type Slice = [parts: Record<string, unknown>, modifier: [string, string] | null, path: string]
// A component's parts, then the same for each size and variant it styles. Both weigh the same,
// so the later wins: a variant over a size, as in the components' own CSS.
function slices(def: Def, slice: Record<string, unknown>): Slice[] {
  const out: Slice[] = [[slice, null, '']]
  for (const prop of ['size', 'variant'] as const) {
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
  const [rules, names] = keyframes(theme, scope, warn)
  const isState = (key: string) =>
    key === 'dark' || key in STATES || key in ENVIRONMENT || key in PSEUDO
  for (const [name, slice] of Object.entries(theme)) {
    const def = defOf(name)
    if (!def || !isRecord(slice)) continue
    for (const [parts, modifier, path] of slices(def, slice)) {
      for (const [part, style] of partEntries(parts)) {
        // `ui` is the per-instance classes and styles, applied by the component, not CSS here.
        if (part === 'variant' || part === 'size' || part === 'ui' || !isRecord(style)) continue
        const isRoot = def.part(part) === def.root
        const box = isRoot && def.before
        const where = `theme.${name}.${path}${part}`
        const plain = (selector: string, css: Record<string, unknown>) => {
          const target = within(scope, selector)
          // The fill and edge colour go through the box's variables, so a class still sets them.
          const vars = box ? boxVars(name, css) : css
          const own = declarations(
            vars,
            isState,
            warn,
            where,
            box ? (k) => !BOX.test(k) : undefined,
            names,
          )
          const onBox = box
            ? declarations(vars, isState, warn, where, (k) => BOX.test(k), names)
            : ''
          if (own) rules.push(`${target} { ${own} }`)
          if (onBox) rules.push(`${target}::before { ${onBox} }`)
          for (const pseudo of Object.keys(PSEUDO)) {
            const rec = css[pseudo]
            if (!isRecord(rec)) continue
            const decls = declarations(rec, isState, warn, `${where}${pseudo}`, undefined, names)
            const content = 'content' in rec ? '' : "content: ''; "
            if (decls || content) rules.push(`${target}${pseudo} { ${content}${decls} }`)
          }
        }
        // Rules written inside a user setting's media query.
        const media = (env: string, write: () => void) => {
          const save = rules.length
          write()
          const inner = rules.splice(save)
          if (inner.length) rules.push(`@media ${ENVIRONMENT[env]} { ${inner.join(' ')} }`)
        }
        // Each state in the order they win in, and a state's own user settings after it.
        const states = (css: Record<string, unknown>, settings = true) => {
          for (const state of Object.keys(STATES) as PartState[]) {
            const value = css[state]
            if (!isRecord(value)) continue
            const selector = stateSelector(def, base, part, state)
            const save = rules.length
            plain(selector, value)
            if (settings)
              for (const env of Object.keys(ENVIRONMENT))
                if (isRecord(value[env])) media(env, () => plain(selector, value[env] as never))
            if (state === 'hover') rules.push(...rules.splice(save).map(hoverOnly))
          }
        }
        // Dark mode's own states (`dark: { hover }`), each read where the light one is.
        const darkStates = (css: Record<string, unknown>) => {
          plain(base, css)
          held(css)
          states(css, false)
        }
        // The component's own state and context rules (a checked radio's fill, a Field group's
        // joined corners) still win over the theme's base: it hands those properties back there.
        const holds = HOLDS[name]?.[part]
        const held = (css: Record<string, unknown>) => {
          if (!holds) return
          const keys = Object.keys(box ? boxVars(name, css) : css)
            .filter((k) => !isState(k) && k !== 'use' && PROPERTY.test(k) && !(box && BOX.test(k)))
            .map(kebab)
          if (!keys.length) return
          const target = within(scope, base)
          for (const hold of holds)
            for (const [selector, props] of hold === 'frame' ? FRAME_HOLDS : [hold]) {
              const back = new Set<string>()
              for (const p of props.split(' '))
                for (const k of keys) {
                  const prop = overlap(k, p)
                  if (prop) back.add(prop)
                }
              if (back.size)
                rules.push(
                  `${target}:where(${selector}) { ${[...back].map((k) => `${k}: revert-layer`).join('; ')} }`,
                )
            }
        }
        const base = selectors(def, scope, part, modifier)
        plain(base, style)
        held(style)
        // A colour written out stays put when the page goes dark; say so where it's written, its
        // states' too.
        if (!fixed && !isRecord(style.dark))
          for (const [at, css] of [
            ['', style] as const,
            ...Object.entries(style).filter(([k, v]) => k in STATES && isRecord(v)),
          ])
            for (const [key, value] of Object.entries(css as Record<string, unknown>))
              if (COLOUR_PROPS.test(key) && typeof value === 'string' && fixedColour(value))
                warn(
                  `${where}.${at ? `${at}.` : ''}${key}: "${value}" stays the same in dark mode. Use a --ui-* colour, or give the part a dark value.`,
                )
        // A themed fill replaces the library's own hover and press (those change the colour it
        // paints with), so it gets a shade of its own unless you write one.
        if (box && Object.keys(style).some((k) => !isState(k) && BOX.test(k)))
          for (const [state, shade] of [
            ['hover', 0.94],
            ['active', 0.88],
          ] as const)
            if (!isRecord(style[state])) {
              const rule = `${within(scope, stateSelector(def, base, part, state))}:not(:disabled)::before { filter: brightness(${shade}) }`
              rules.push(state === 'hover' ? hoverOnly(rule) : rule)
            }
        // States, then dark mode (its states beat the light ones), then the user's settings.
        states(style)
        if (isRecord(style.dark)) {
          // The page's dark mode, by the same two hooks the colours use.
          const save = rules.length
          darkStates(style.dark)
          const inner = rules.splice(save)
          // The page's dark outside a light section, and a dark section not inside a light one.
          const mark = `:is(${scope}, ${scope} *)`
          const guard = (rule: string, extra: string) => rule.split(mark).join(mark + extra)
          const page = inner.map((rule) => guard(rule, NOT_LIGHT))
          rules.push(
            // `:where()` adds nothing to the weight, so a variant's light style still beats its
            // base part's dark one, as written.
            ...page.map((rule) => lead(":where(:root[data-theme='dark']) ", rule)),
            ...inner.map((rule) => guard(rule, IN_DARK)),
            `@media (prefers-color-scheme: dark) { ${page.map((rule) => lead(":where(:root:not([data-theme='light'])) ", rule)).join(' ')} }`,
          )
        }
        for (const env of Object.keys(ENVIRONMENT)) {
          const value = style[env]
          if (isRecord(value)) media(env, () => plain(base, value))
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
        for (const [part, style] of partEntries(parts))
          if (isRecord(style) && style.use === false)
            (off[part] ??= []).push(within(scope, selectors(def, scope, part, modifier)))
    for (const [parts, modifier] of all)
      for (const [part, style] of partEntries(parts)) {
        if (!isRecord(style) || typeof style.use !== 'function') continue
        const not = modifier ? '' : (off[part] ?? []).map((sel) => `:not(${sel})`).join('')
        hooks.push({
          sel: within(scope, selectors(def, scope, part, modifier)) + not,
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
