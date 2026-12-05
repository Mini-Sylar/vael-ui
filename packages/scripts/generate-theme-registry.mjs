#!/usr/bin/env node
// Writes ui/src/theme/generated/registry.ts: what a theme can style in each component, read from
// the component itself. Parts come from its `ui` names, variants and sizes from its props, and
// which element carries each state from its CSS. Nothing here is written by hand.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const COMPONENTS_DIR = join(__dirname, '../ui/src/components')
const OUT_DIR = join(__dirname, '../ui/src/theme/generated')
const OUT_FILE = join(OUT_DIR, 'registry.ts')

// How each state shows in the DOM. Kept in step with STATES in ui/src/themeParts.ts.
const STATE_MARKS = {
  hover: [':hover'],
  active: [':active'],
  focus: [':focus-visible', ':focus-within', '[data-focus-visible]'],
  disabled: [':disabled', "[aria-disabled='true']", '[data-disabled]'],
  checked: ["[data-state='checked']", '[data-checked]', "[aria-checked='true']", ':checked'],
  indeterminate: ["[data-state='indeterminate']", "[aria-checked='mixed']"],
  selected: ["[aria-selected='true']", '[data-selected]'],
  pressed: ["[aria-pressed='true']"],
  current: ['[aria-current'],
  open: ["[data-state='open']", "[aria-expanded='true']"],
  invalid: ["[data-state='invalid']", '[data-invalid]', "[aria-invalid='true']"],
  highlighted: ['[data-active]'],
  dragging: ['[data-dragging]'],
}

const camel = (name) => name[0].toLowerCase() + name.slice(1)
const kebab = (key) => key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

function literals(source, prop) {
  const declared = source.match(new RegExp(`\\b${prop}\\?:\\s*([^\\n]+)`))
  if (!declared) return []
  let type = declared[1].trim()
  // An alias declared in the same file: `variant?: ButtonVariant`.
  if (/^[A-Z]\w+$/.test(type)) {
    const alias = source.match(new RegExp(`type ${type}\\s*=\\s*([^\\n]+(?:\\n\\s*\\|[^\\n]+)*)`))
    if (!alias) return []
    type = alias[1]
  }
  const values = [...type.matchAll(/'([\w-]+)'/g)].map((m) => m[1])
  return /^[\s|'\w-]+$/.test(type.replace(/\/\/.*$/, '')) ? values : []
}

// The `ui` keys each component takes, from UiTheme: the names a theme may use for what it renders.
const THEME_SOURCE = readFileSync(join(__dirname, '../ui/src/theme.ts'), 'utf8')
const UI_KEYS = {}
for (const m of THEME_SOURCE.slice(THEME_SOURCE.indexOf('interface UiThemeBase')).matchAll(
  /^ {2}(\w+)\?: \{\s*ui\?: Partial<\{([\s\S]*?)\}>/gm,
))
  UI_KEYS[m[1]] = new Set([...m[2].matchAll(/(\w+): UiPartValue/g)].map((k) => k[1]))
// Elements with a class that are there for the component's own work, not for a theme: screen
// reader text, live regions, layout spacers, the sliding hover highlight (its name is also a state).
const PRIVATE = new Set([
  'hover',
  'sr',
  'srOnly',
  'status',
  'spacer',
  'labelsSpacer',
  'chevronSpacer',
  'placeholderRoom',
  'run',
  'read',
  'pin',
  'rowHighlight',
  'level',
  'ticksSvg',
  'indicatorPivot',
  'surfaceShape',
  // `display: contents` wrappers and the motion system's own layers.
  'popover.trigger',
  'popover.surface',
  'menu.trigger',
  // A class on the empty row while it loads, not an element of its own.
  'commandPalette.loading',
])

// `resolveUiPart(cx, ui?.key, 'ui-a', 'ui-b')`: the key and the classes written out for it.
function uiParts(source, uiArg) {
  const out = []
  const call = 'resolveUiPart('
  for (let at = source.indexOf(call); at !== -1; at = source.indexOf(call, at + 1)) {
    let end = at + call.length
    for (let depth = 1; end < source.length; end++) {
      if (source[end] === '(') depth++
      else if (source[end] === ')' && --depth === 0) break
    }
    const args = []
    let arg = ''
    let depth = 0
    for (const c of source.slice(at + call.length, end)) {
      if ('([{'.includes(c)) depth++
      else if (')]}'.includes(c)) depth--
      if (c === ',' && depth === 0) {
        args.push(arg.trim())
        arg = ''
      } else arg += c
    }
    args.push(arg.trim())
    const key = args[1]?.match(uiArg)?.[1]
    if (!key) continue
    // Classes always there: a literal, or a list of literals. A conditional or built one is not.
    const classes = args
      .slice(2)
      .filter((a) => /^\[?\s*'ui-[\w-]+'(\s*,\s*'ui-[\w-]+')*\s*,?\s*\]?$/.test(a))
      .flatMap((a) => [...a.matchAll(/'(ui-[\w-]+)'/g)].map((m) => m[1]))
    if (classes.length) out.push([key, classes])
  }
  return out
}

// Attributes a component binds on an element, and the states they mean.
const ATTR_STATES = [
  [/^(?:aria-current)$/, ['current']],
  [/^(?:aria-selected|data-selected)$/, ['selected']],
  [/^(?:aria-expanded)$/, ['open']],
  [/^(?:aria-pressed)$/, ['pressed']],
  [/^(?:aria-checked|checked|data-checked)$/, ['checked']],
  [/^(?:disabled|aria-disabled|data-disabled)$/, ['disabled']],
  [/^(?:aria-invalid|data-invalid)$/, ['invalid']],
  [/^(?:data-active)$/, ['highlighted']],
  [/^(?:data-dragging)$/, ['dragging']],
]
// Components that render another and hand it these `ui` keys (TreeSelect's rows are Tree's).
const FORWARDS = { TreeSelect: { Tree: ['node'] } }
// States a script sets on an element (the select list marks its highlighted option itself).
const SCRIPT_STATES = { 'ui-select-option': ['highlighted'] }
const DATA_STATES = ['open', 'checked', 'indeterminate', 'invalid']
// Wrappers that render no element of their own.
const NO_ELEMENT = /^(?:Transition|TransitionGroup|template|slot|KeepAlive|Teleport)$/

// What a template says about its parts: the states each element binds, which parts sit on the
// outermost element (of the component, or of what it teleports), and which are teleported.
function readTemplate(source, partOfVar, partsOfClass) {
  const template = source.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
  const states = {}
  const outer = new Set()
  const away = new Set()
  const seen = new Set()
  let first = true
  let teleports = 0
  const tags = template.matchAll(
    /<(\/?)([A-Za-z][\w-]*)((?:\s+(?:[^\s"'>=]+)(?:=(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g,
  )
  for (const [, close, tag, attrs, selfClose] of tags) {
    if (tag === 'Teleport') {
      teleports += close ? -1 : selfClose ? 0 : 1
      if (!close) first = true
      continue
    }
    if (close || NO_ELEMENT.test(tag)) continue
    const parts = new Set()
    for (const m of attrs.matchAll(/:class="\[?\s*(?:\w+\.)?(\w+)(?:\([^)]*\))?\.class/g))
      for (const part of partOfVar[m[1]] ?? []) parts.add(part)
    for (const m of attrs.matchAll(/\sclass="([^"]+)"/g))
      for (const cls of m[1].split(/\s+/)) for (const part of partsOfClass(cls)) parts.add(part)
    if (first) for (const part of parts) outer.add(part)
    first = false
    for (const part of parts) {
      seen.add(part)
      if (teleports > 0) away.add(part)
      for (const m of attrs.matchAll(/\s:?([\w-]+)(?:="([^"]*)")?/g)) {
        const [, name, value = ''] = m
        for (const [pattern, list] of ATTR_STATES)
          if (pattern.test(name)) for (const state of list) (states[state] ??= new Set()).add(part)
        if (name === 'data-state')
          for (const state of DATA_STATES)
            if (value.includes(state)) (states[state] ??= new Set()).add(part)
        if (name === 'aria-checked' && value.includes('mixed'))
          (states.indeterminate ??= new Set()).add(part)
      }
    }
  }
  return { states, outer, away, parts: seen }
}

const components = {}
for (const name of readdirSync(COMPONENTS_DIR).sort()) {
  const file = join(COMPONENTS_DIR, name, `${name}.vue`)
  const keys = UI_KEYS[camel(name)]
  if (!existsSync(file) || !keys) continue
  const source = readFileSync(file, 'utf8')
  const dir = join(COMPONENTS_DIR, name)
  // The internal components it imports and the other SFCs in its folder (DataTable's head and body).
  const internalFiles = [
    ...[...source.matchAll(/from '(\.\.\/internal\/[\w/]+\.vue)'/g)].map((m) => join(dir, m[1])),
    ...readdirSync(dir)
      .filter((f) => f.endsWith('.vue') && f !== `${name}.vue`)
      .map((f) => join(dir, f)),
  ].filter((inner) => existsSync(inner))
  const internals = internalFiles.map((inner) => readFileSync(inner, 'utf8'))
  // Its own `ui` keys, then those it hands to an internal component (Combobox's list and options).
  const candidates = {}
  for (const [key, classes] of [
    ...uiParts(source, /^(?:themedUi\(\)|ui|\w+\(\))\?\.(\w+)$/),
    ...internals.flatMap((inner) =>
      uiParts(inner, /^(?:props\.ui|ui|themedUi\(\)|\w+\(\))\?\.(\w+)$/),
    ),
  ])
    if (keys.has(key)) candidates[key] ??= classes
  // `withLegacyClass('ui-tree-select-row', themedUi()?.node)`: a key handed on with a class.
  for (const m of source.matchAll(
    /withLegacyClass\(\s*'(ui-[\w-]+)',\s*(?:themedUi\(\)|ui|\w+\(\))\?\.(\w+)\s*\)/g,
  ))
    if (keys.has(m[2])) candidates[m[2]] ??= [m[1]]
  if (!Object.keys(candidates).length) continue
  const named = `ui-${kebab(name)}`
  const own = (cls) => cls === named || cls.startsWith(`${named}-`)
  // Of a part's classes, its own (`ui-combobox-panel` over the shared `ui-select-panel`), and of
  // those the one no other part has (`--inc` for one of two steppers).
  const parts = {}
  for (const [key, classes] of Object.entries(candidates)) {
    const pool = classes.some(own) ? classes.filter(own) : classes
    const others = Object.entries(candidates)
      .filter(([k]) => k !== key)
      .flatMap(([, c]) => c)
    parts[key] = pool.find((cls) => !others.includes(cls)) ?? pool[0]
  }

  // Its own CSS, what it imports, and what the internal components it renders import.
  const cssFiles = new Set([join(dir, `${name}.css`)])
  const sources = [source, ...internals]
  for (const text of sources)
    for (const m of text.matchAll(/import '([^']+\.css)'/g)) cssFiles.add(join(dir, m[1]))
  const css = [...cssFiles]
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
    .join('\n')
  // The component's class prefix: its root's, or its name's where it has no root part.
  const prefix =
    parts.root?.replace(/-root$/, '') ??
    (Object.values(parts).some((cls) => cls.startsWith(named))
      ? named
      : Object.values(parts)[0].replace(/-[a-z]+$/, ''))
  // Elements the `ui` prop doesn't name (a menu's item): named by their class, where the component
  // renders that class as it is (not only in its CSS, nor only with a modifier).
  const rendered = sources.join('\n')
  const isRendered = (cls) => new RegExp(`(?<![\\w.-])${cls}(?![\\w-])`).test(rendered)
  const taken = new Set(Object.values(parts))
  const classes = new Set(
    [...css.matchAll(/\.(ui-[a-z][a-z0-9-]*?)(?=--|[^\w-]|$)/g)].map((m) => m[1]),
  )
  if (!parts.root && classes.has(prefix) && !taken.has(prefix) && isRendered(prefix))
    parts.root = prefix
  for (const cls of [...classes].sort()) {
    // Transition classes aren't elements.
    if (/-(enter|leave)-(active|from|to)$|-move$/.test(cls)) continue
    if (taken.has(cls) || !cls.startsWith(`${prefix}-`) || !isRendered(cls)) continue
    const part = cls.slice(prefix.length + 1).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase())
    if (!(part in parts) && !PRIVATE.has(part) && !PRIVATE.has(`${camel(name)}.${part}`))
      parts[part] = cls
  }
  const root = parts.root ?? prefix

  // The parts each class sits on: its own, and the shared ones it carries beside it.
  const partOf = {}
  for (const [part, cls] of Object.entries(parts))
    for (const c of new Set([cls, ...(candidates[part] ?? [])])) (partOf[c] ??= new Set()).add(part)
  // state → the parts whose own element carries it.
  const owners = {}
  for (const m of css.matchAll(
    /\.(ui-[\w-]+?)(?:--[\w-]+)?((?:\[[^\]]+\]|:[\w-]+(?:\([^)]*\))?)+)/g,
  )) {
    // What `:has()` or `:not()` holds is about another element, or is not there.
    const own = m[2]
      .replace(':has(> input:checked)', ':checked')
      // A frame that rings while what it holds has focus carries the focus (Select's trigger).
      .replace(/:has\((?:[^()]|\([^()]*\))*:focus-visible\)/g, ':focus-visible')
      .replace(/:(?:has|not)\((?:[^()]|\([^()]*\))*\)/g, '')
    for (const part of partOf[m[1]] ?? [])
      for (const [state, marks] of Object.entries(STATE_MARKS))
        if (marks.some((mark) => own.includes(mark))) (owners[state] ??= new Set()).add(part)
  }

  // ... and what the templates bind (`aria-current` on Stepper's trigger, which its CSS never styles).
  // `const triggerPart = computed(() => resolveUiPart(…))` or `function pagePart() { return resolveUiPart(…) }`.
  const partOfVar = {}
  // The component it hands its `ui` to (TreeSelect's Tree): those parts' states are read there too.
  const handed = Object.values(FORWARDS[name] ?? {}).flat()
  const forwarded = Object.keys(FORWARDS[name] ?? {}).flatMap((child) =>
    readdirSync(join(COMPONENTS_DIR, child))
      .filter((f) => f.endsWith('.vue'))
      .map((f) => readFileSync(join(COMPONENTS_DIR, child, f), 'utf8')),
  )
  for (const text of [...sources, ...forwarded])
    for (const m of text.matchAll(
      /(?:const (\w+) = computed\(\s*\(\)\s*=>|function (\w+)\([^)]*\)\s*\{\s*return)\s*resolveUiPart\(\s*cx,\s*(?:props\.ui|themedUi\(\)|ui|\w+\(\))\?\.(\w+),\s*'(ui-[\w-]+)'/g,
    ))
      partOfVar[m[1] ?? m[2]] = [...(partOf[m[4]] ?? (m[3] in parts ? [m[3]] : []))]
  // A row SFC's `const part = computed(() => ctx.nodePart(…))`: the part its parent resolves.
  for (const text of [...sources, ...forwarded])
    for (const m of text.matchAll(/const (\w+) = computed\(\s*\(\)\s*=>\s*(?:\w+\.)?(\w+)\(/g))
      if (partOfVar[m[2]] && !partOfVar[m[1]]) partOfVar[m[1]] = partOfVar[m[2]]
  const outer = new Set(['root'])
  const away = new Set()
  for (const text of sources) {
    const read = readTemplate(text, partOfVar, (cls) => [...(partOf[cls] ?? [])])
    for (const [state, set] of Object.entries(read.states))
      for (const part of set) (owners[state] ??= new Set()).add(part)
    // The outermost element of the main template only: an inner SFC's is inside the component.
    if (text === source) for (const part of read.outer) outer.add(part)
    for (const part of read.away) away.add(part)
  }
  for (const text of forwarded)
    for (const [state, set] of Object.entries(readTemplate(text, partOfVar, () => []).states))
      for (const part of set) if (handed.includes(part)) (owners[state] ??= new Set()).add(part)
  for (const [cls, states] of Object.entries(SCRIPT_STATES))
    for (const part of partOf[cls] ?? [])
      for (const state of states) (owners[state] ??= new Set()).add(part)
  const teleported = [
    ...(source.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '').matchAll(
      /<Teleport[\s\S]*?<\/Teleport>/g,
    ),
  ].join('\n')
  for (const text of sources.slice(1)) {
    const tag = text.match(/defineOptions\(\{\s*name:\s*'(\w+)'/)?.[1]
    const file = internalFiles[sources.indexOf(text) - 1]
    const name = tag ?? file?.match(/(\w+)\.vue$/)?.[1]
    if (name && teleported.includes(`<${name}`))
      for (const part of readTemplate(text, partOfVar, (cls) => [...(partOf[cls] ?? [])]).parts)
        away.add(part)
  }

  // Which element takes the prop's class (`ui-select-trigger--sm`), read from where it's built.
  const partOfClass = (cls) => Object.keys(parts).find((part) => parts[part] === cls)
  const modifiers = (prop) => {
    const values = literals(source, prop)
    const haystack = css + sources.join('\n')
    // A class built from the prop takes every value; otherwise the values that have a class written out.
    const built = haystack.match(new RegExp(`(ui-[\\w-]+)--\\$\\{[^}]*${prop}[^}]*\\}`, 'i'))?.[1]
    let best = { values: [], host: 'root' }
    for (const cls of built ? [built] : Object.values(parts)) {
      const host = partOfClass(cls)
      const has = built ? values : values.filter((v) => haystack.includes(`${cls}--${v}`))
      if (host && has.length > best.values.length) best = { values: has, host }
    }
    return best
  }
  // The root paints its box on `::before`: a theme's fill and border go there.
  const paintsBefore = new RegExp(`\\.${root}::before\\s*\\{[^}]*\\b(background|border)`).test(css)

  components[camel(name)] = {
    parts,
    candidates,
    root,
    isRendered,
    // Written in a template's `class` (TreeSelect's `ui-select-control`).
    inTemplate: (cls) =>
      sources.some((text) =>
        [...text.matchAll(/\sclass="([^"]+)"/g)].some((m) => m[1].split(/\s+/).includes(cls)),
      ),
    // Rendered by an internal component another component may render too (SelectListBody).
    sharesInternal: (cls) =>
      new RegExp(`(?<![\\w.-])${cls}(?![\\w-])`).test(
        internals.filter((_, i) => internalFiles[i].includes('/internal/')).join('\n'),
      ),
    own: (cls) => own(cls) || cls === root || cls.startsWith(`${root}-`),
    variant: modifiers('variant'),
    size: modifiers('size'),
    owners: Object.fromEntries(Object.entries(owners).map(([k, v]) => [k, [...v]])),
    outer,
    away,
    paintsBefore,
  }
}

// A class two components both render (the select family's `ui-select-panel`) would carry one's
// theme to the other: a part on a class of another's sits inside its own root or panel, and a part
// on a class of its own that another also renders stays out of that one.
const anchors = (c) =>
  ['root', 'trigger', 'positioner', 'panel']
    .map((part) => c.parts[part])
    .filter((cls) => cls && c.own(cls))
const names = (c, cls) => Object.values(c.candidates).some((list) => list.includes(cls))
const renders = (c, cls) => names(c, cls) || c.sharesInternal(cls) || c.inTemplate(cls)
// The component a shared class is named after: the longest prefix (`ui-select-` for `ui-select-value`).
const ownerOf = (cls) =>
  Object.entries(components)
    .filter(([, c]) => renders(c, cls) && c.own(cls))
    .sort(([, a], [, b]) => b.root.length - a.root.length)[0]?.[0]
const selectorOf = (name, c, cls) => {
  const sharers = Object.entries(components).filter(
    ([other, o]) => other !== name && renders(o, cls),
  )
  if (!sharers.length || !renders(c, cls)) return cls.slice(3)
  if (ownerOf(cls) !== name) {
    const mine = anchors(c)
    return mine.length ? [cls.slice(3), mine.map((a) => a.slice(3)).join(' ')] : cls.slice(3)
  }
  // Class names without `ui-`; the runtime writes the `:is()` chain once per use.
  const list = [...new Set(sharers.flatMap(([, o]) => anchors(o)))].map((a) => a.slice(3)).join(' ')
  return list ? [cls.slice(3), '', list] : cls.slice(3)
}
// A class found only in a component's CSS that another component renders as one of its parts
// (Breadcrumb's `ui-breadcrumb-item`) is that one's part, not this one's.
for (const c of Object.values(components))
  for (const [part, cls] of Object.entries(c.parts))
    if (!(part in c.candidates) && Object.values(components).some((o) => o !== c && names(o, cls)))
      delete c.parts[part]
// A `ui` key on the outermost element (Tabs' `list`, AccordionItem's `item`) is `root` in a theme,
// as in every other component.
for (const c of Object.values(components))
  for (const [part, cls] of Object.entries(c.parts))
    if (part !== 'root' && cls === c.root) {
      delete c.parts[part]
      c.parts = { root: cls, ...c.parts }
      for (const owned of Object.values(c.owners))
        if (owned.includes(part)) owned.splice(owned.indexOf(part), 1, 'root')
      if (c.away.delete(part)) c.away.add('root')
    }

// A part a theme styles in one form only: a ring's track is its square box (its visible track is
// `ringTrack`), so a theme's track shadow or fill would paint a square behind the ring.
const SKIP = { progress: { track: '.ui-progress--ring > *' } }
const skipping = (name, part, sel) => {
  const not = SKIP[name]?.[part]
  if (!not) return sel
  const [cls, within = '', other = ''] = [].concat(sel)
  return [cls, within, other, not]
}

// Compact at runtime: [root, { part: class or [class, inside, not inside, not] } where the class isn't the
// root's name plus the part's, "state=part,part …", flags].
const rows = Object.entries(components)
  .map(([name, c]) => {
    const parts = Object.fromEntries(
      Object.entries(c.parts)
        .map(([part, cls]) => [part, skipping(name, part, selectorOf(name, c, cls))])
        .filter(
          ([part, sel]) => sel !== (part === 'root' ? c.root : `${c.root}-${kebab(part)}`).slice(3),
        ),
    )
    const owners = Object.entries(c.owners)
      .map(([state, owned]) => [state, owned.filter((part) => part in c.parts)])
      .filter(([, owned]) => owned.length)
      .map(([state, owned]) => `${state}=${owned.join(',')}`)
      .join(' ')
    // Parts on an outermost element: a state there reaches only what is inside it.
    const outer = [...c.outer].filter((part) => part !== 'root' && part in c.parts)
    // Where `variant` and `size` classes go when it isn't the root, and `before` for a box painted there.
    const flags = [
      c.variant.host !== 'root' && `variant=${c.variant.host}`,
      c.size.host !== 'root' && `size=${c.size.host}`,
      c.paintsBefore && 'before',
      outer.length && `outer=${outer.join(',')}`,
    ].filter(Boolean)
    const row = [c.root.slice(3), parts, owners]
    if (flags.length) row.push(flags.join(' '))
    return `  ${name}: ${JSON.stringify(row)},`
  })
  .join('\n')

const union = (values) => (values.length ? values.map((v) => `'${v}'`).join(' | ') : 'never')
// Hover, press and focus show on any element; the rest only where the component has them: on the
// part, or on an element beside it on the same side of a teleport.
const ANY = new Set(['hover', 'active', 'focus'])
const statesOf = (c, part) =>
  Object.entries(c.owners)
    .filter(
      ([state, owned]) =>
        !ANY.has(state) &&
        owned.some((o) => o in c.parts && (o === part || c.away.has(o) === c.away.has(part))),
    )
    .map(([state]) => state)
    .sort()
const types = Object.entries(components)
  .map(([name, c]) => {
    const parts = Object.keys(c.parts)
      .map((part) => `${part}: ${union(statesOf(c, part))}`)
      .join('; ')
    return `  ${name}?: ThemedComponent<{ ${parts} }, ${union(c.variant.values)}, ${union(c.size.values)}>`
  })
  .join('\n')

const body = `// Generated by scripts/generate-theme-registry.mjs — do not edit by hand.
// Source of truth: each component's own \`ui\` parts, props and CSS.
import type { ThemedComponent } from '../../themeParts'

/** The components a theme can style, by their \`ui\` part names. */
export interface UiThemeParts {
${types}
}

/** [root class, off-pattern part classes, which part carries each state, flags]. */
export const REGISTRY: Record<
  string,
  [string, Record<string, string | string[]>, string, string?]
> = {
${rows}
}
`

// The same facts as a list, for the docs' reference page.
const reference = Object.entries(components).map(([name, c]) => ({
  name,
  parts: Object.keys(c.parts),
  states: Object.keys(c.owners),
  variants: c.variant.values,
  sizes: c.size.values,
}))
const write = (file, text) => {
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text)
}

mkdirSync(OUT_DIR, { recursive: true })
write(OUT_FILE, body)
write(join(OUT_DIR, 'reference.json'), `${JSON.stringify(reference)}\n`)
console.log(`generated ${OUT_FILE} (${Object.keys(components).length} themed components)`)
