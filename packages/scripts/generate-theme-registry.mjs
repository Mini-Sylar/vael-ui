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
// Components that render another and hand it `ui` keys: its key, then the name they give it
// (TreeSelect's rows are Tree's).
const MENU_ROWS = {
  item: 'item',
  icon: 'icon',
  shortcut: 'shortcut',
  separator: 'separator',
  check: 'check',
}
const FORWARDS = {
  TreeSelect: { Tree: { node: 'node' } },
  ContextMenu: { Menu: MENU_ROWS },
  SplitButton: { Menu: MENU_ROWS },
  CascadeSelect: { Menu: { item: 'option' } },
}
// States a script sets on an element (the select list marks its highlighted option itself).
const SCRIPT_STATES = { 'ui-select-option': ['highlighted'] }
const DATA_STATES = ['open', 'checked', 'indeterminate', 'invalid']
// Wrappers that render no element of their own.
const NO_ELEMENT = /^(?:Transition|TransitionGroup|template|slot|KeepAlive|Teleport)$/

const TAGS =
  /<(\/?)([A-Za-z][\w-]*)((?:\s+(?:[^\s"'>=/][^\s"'>=]*)(?:=(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g
const templateOf = (source) => source.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? ''
// The parts an element is, by the class it binds.
function partsOn(attrs, partOfVar, partsOfClass) {
  const parts = new Set()
  for (const m of attrs.matchAll(/:class="\[?\s*(?:\w+(?:\(\))?\.)?(\w+)(?:\([^)]*\))?\.class/g))
    for (const part of partOfVar[m[1]] ?? []) parts.add(part)
  for (const m of attrs.matchAll(/\sclass="([^"]+)"/g))
    for (const cls of m[1].split(/\s+/)) for (const part of partsOfClass(cls)) parts.add(part)
  return parts
}

// How the parts can sit to each other: `in` (inside it), `holds` (around it), `after` (inside or
// on a later sibling), each as "owner part". `known` are the parts whose place was read.
const VOID = /^(?:input|img|br|hr|col|wbr|path|circle|rect|line|polyline)$/
function readPlaces(files, main, partOfVar, partsOfClass, partNames) {
  const places = {
    in: new Set(),
    holds: new Set(),
    after: new Set(),
    known: new Set(),
    unread: new Set(),
  }
  // Every part a class binding names, `triggerParts().start.class` by its key too.
  const partsAt = (attrs) => {
    const parts = partsOn(attrs, partOfVar, partsOfClass)
    let unread = false
    for (const [, value] of attrs.matchAll(/:class="([^"]*)"/g)) {
      for (const [cls] of value.matchAll(/ui-[\w-]+/g))
        for (const part of partsOfClass(cls)) parts.add(part)
      // Calls without what they are given: `tdPart(isFrozen(i) && '…').class` is `tdPart.class`.
      let bare = value
      while (/\([^()]*\)/.test(bare)) bare = bare.replace(/\([^()]*\)/g, '')
      for (const [, path] of bare.matchAll(/([\w.]+)\??\.class\b/g)) {
        const names = path.split('.')
        const name = names.at(-1)
        const short = name.replace(/Part$/, '')
        const ends = partNames.filter((part) =>
          part.endsWith(short[0].toUpperCase() + short.slice(1)),
        )
        // By its key, or handed on under a shorter name (`chevron` for `expandChevron`): any it fits.
        const key = [name, short].find((part) => partNames.includes(part))
        const named = key ? [key] : ends
        // `parts.value.class` is the part `value`, or a ref of one part.
        const found = [partOfVar[name], named, partOfVar[names.at(-2)]].find((list) => list?.length)
        // One of an object of parts with a name no theme has isn't a part.
        if (!found && (names.length < 2 || name.endsWith('Part'))) unread = true
        for (const part of found ?? []) parts.add(part)
      }
    }
    if (unread && !parts.size) places.unread.add(attrs)
    return parts
  }
  // Its element tree, with the SFCs of its own it renders in place (a tree's row holds rows: twice).
  const build = (file, path) => {
    const top = { parts: new Set(), children: [] }
    const stack = [top]
    for (const [, close, tag, attrs, selfClose] of templateOf(files[file])
      .replace(/<!--[\s\S]*?-->/g, '')
      .matchAll(TAGS)) {
      if (close) {
        const at = stack.findLastIndex((node) => node.name === tag)
        if (at > 0) stack.length = at
        continue
      }
      const node = {
        // A TransitionGroup with a `tag` is that element.
        tag: tag === 'TransitionGroup' && /\stag="/.test(attrs) ? 'ul' : tag,
        name: tag,
        loop: /\sv-for="/.test(attrs),
        parts: partsAt(attrs),
        children: [],
      }
      if (files[tag] && path.filter((name) => name === tag).length < 2)
        node.inner = build(tag, [...path, tag])
      stack.at(-1).children.push(node)
      if (!selfClose && !VOID.test(tag)) stack.push(node)
    }
    return top.children
  }
  const all = (nodes) =>
    nodes.flatMap((node) => [...node.parts, ...all(node.children), ...all(node.inner ?? [])])
  const add = (kind, owners, parts) => {
    for (const owner of owners) for (const part of parts) places[kind].add(`${owner} ${part}`)
  }
  const walk = (nodes, above, loose) => {
    // A wrapper that renders no element puts its children among its siblings.
    const flat = nodes.flatMap(function open(node) {
      if (!NO_ELEMENT.test(node.tag)) return [node]
      const inside = node.children.flatMap(open)
      // A loop over several elements: each comes after the others, a turn later.
      if (node.loop) for (const child of inside) child.around = inside
      return inside
    })
    flat.forEach((node, i) => {
      const own = [...node.parts]
      for (const part of own) places.known.add(part)
      add('in', above, own)
      add('holds', own, above)
      // Slots of a component land where it puts them, in any order.
      const later = loose
        ? flat.filter((_, j) => j !== i)
        : [...(node.around ?? []).filter((other) => other !== node), ...flat.slice(i + 1)]
      add('after', own, all(later))
      const inside = [...above, ...own]
      walk(node.children, inside, /^[A-Z]/.test(node.tag))
      if (node.inner) {
        walk(node.inner, inside, false)
        // What it is given and what it renders: either may be around the other.
        const [given, rendered] = [all(node.children), all(node.inner)]
        for (const kind of ['in', 'holds', 'after']) {
          add(kind, given, rendered)
          add(kind, rendered, given)
        }
      }
    })
  }
  // The one element of its own at the top is the root, however its class is put together.
  const tree = build(main, [main])
  const top = tree.filter((node) => node.tag !== 'Teleport')
  if (top.length === 1 && !top[0].parts.size) top[0].parts.add('root')
  walk(tree, [], false)
  // An element whose part can't be told could be any of them.
  if (places.unread.size) places.known.clear()
  return places
}

// What a template says about its parts: the states each element binds, which parts sit on the
// outermost element (of the component, or of what it teleports), and which are teleported.
function readTemplate(source, partOfVar, partsOfClass) {
  const states = {}
  const outer = new Set()
  const away = new Set()
  const seen = new Set()
  let first = true
  let teleports = 0
  for (const [, close, tag, attrs, selfClose] of templateOf(source).matchAll(TAGS)) {
    if (tag === 'Teleport') {
      teleports += close ? -1 : selfClose ? 0 : 1
      if (!close) first = true
      continue
    }
    if (close || NO_ELEMENT.test(tag)) continue
    const parts = partsOn(attrs, partOfVar, partsOfClass)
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
  // Parts handed to another component sit on its elements, with its classes and its CSS.
  let handedCss = ''
  for (const [child, names] of Object.entries(FORWARDS[name] ?? {})) {
    const childDir = join(COMPONENTS_DIR, child)
    for (const f of readdirSync(childDir).filter((f) => f.endsWith('.vue')))
      for (const [key, classes] of uiParts(
        readFileSync(join(childDir, f), 'utf8'),
        /^(?:props\.ui|ui|themedUi\(\)|\w+\(\))\?\.(\w+)$/,
      ))
        if (names[key] in parts) for (const c of classes) (partOf[c] ??= new Set()).add(names[key])
    const file = join(childDir, `${child}.css`)
    if (existsSync(file)) handedCss += readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  }
  // state → the parts whose own element carries it.
  const owners = {}
  // A frame that rings for the one control it holds → that control's class.
  const rings = {}
  for (const m of (css + handedCss).matchAll(
    // A pseudo-class's argument may hold one level of its own: `:has(… :not(:disabled))`.
    /\.(ui-[\w-]+?)(?:--[\w-]+)?((?:\[[^\]]+\]|:[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?)+)/g,
  )) {
    // What `:has()` or `:not()` holds is about another element, or is not there.
    const held = m[2]
      .replace(':has(> input:checked)', ':checked')
      // A frame that rings while the one control it holds has focus carries the focus (Select's
      // trigger); a list holding many focusable rows doesn't (MenuList).
      .replace(
        /:has\(\s*>?\s*\.ui-[\w-]+-(?:control|input|viewport):focus-visible\)/g,
        ':focus-visible',
      )
    const control =
      m[2].match(/:has\(\s*>?\s*\.ui-([\w-]+-(?:control|input|viewport)):focus-visible\)/)?.[1] ??
      (m[2].includes(':focus-within') && (parts.input ?? parts.textarea)?.slice(3))
    const own = held.replace(/:(?:has|not)\((?:[^()]|\([^()]*\))*\)/g, '')
    for (const part of partOf[m[1]] ?? []) {
      if (control) rings[part] = control
      for (const [state, marks] of Object.entries(STATE_MARKS))
        if (marks.some((mark) => own.includes(mark))) (owners[state] ??= new Set()).add(part)
    }
  }

  // ... and what the templates bind (`aria-current` on Stepper's trigger, which its CSS never styles).
  // `const triggerPart = computed(() => resolveUiPart(…))` or `function pagePart() { return resolveUiPart(…) }`.
  const partOfVar = {}
  // The component it hands its `ui` to (TreeSelect's Tree): those parts' states are read there too.
  const handed = Object.values(FORWARDS[name] ?? {}).flatMap(Object.values)
  const forwarded = Object.keys(FORWARDS[name] ?? {}).flatMap((child) =>
    readdirSync(join(COMPONENTS_DIR, child))
      .filter((f) => f.endsWith('.vue'))
      .map((f) => readFileSync(join(COMPONENTS_DIR, child, f), 'utf8')),
  )
  for (const text of [...sources, ...forwarded])
    for (const m of text.matchAll(
      /(?:const (\w+) = (?:computed|perRender)\(\s*\(\)\s*=>|function (\w+)\([^)]*\)\s*\{\s*return)\s*resolveUiPart\(\s*cx,\s*(?:props\.ui|themedUi\(\)|ui|\w+\(\))\?\.(\w+),\s*'(ui-[\w-]+)'/g,
    ))
      partOfVar[m[1] ?? m[2]] = [...(partOf[m[4]] ?? (m[3] in parts ? [m[3]] : []))]
  // Parts resolved together, `uiParts.step.class` in the template: `step: resolveUiPart(cx, ui?.step, 'ui-…')`.
  for (const text of [...sources, ...forwarded])
    for (const block of text.matchAll(
      /const uiParts = (?:computed|perRender)\(\(\) => \{[\s\S]*?\n\}\)/g,
    ))
      for (const m of block[0].matchAll(
        /(\w+):\s*(?:ui\?\.\w+ == null\s+\? PLAIN\.\w+\s+: )?resolveUiPart\(\s*cx,\s*(?:props\.ui|themedUi\(\)|ui|\w+\(\))\?\.(\w+),\s*'(ui-[\w-]+)'/g,
      ))
        partOfVar[m[1]] ??= [...(partOf[m[3]] ?? (m[2] in parts ? [m[2]] : []))]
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
  // Teleports in any of its files: Select's sits in its own SelectPanel, around SelectListBody.
  const teleported = sources
    .flatMap((text) => [
      ...(text.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '').matchAll(
        /<Teleport[\s\S]*?<\/Teleport>/g,
      ),
    ])
    .join('\n')
  for (const text of sources.slice(1)) {
    const tag = text.match(/defineOptions\(\{\s*name:\s*'(\w+)'/)?.[1]
    const file = internalFiles[sources.indexOf(text) - 1]
    const name = tag ?? file?.match(/(\w+)\.vue$/)?.[1]
    if (name && teleported.includes(`<${name}`))
      for (const part of readTemplate(text, partOfVar, (cls) => [...(partOf[cls] ?? [])]).parts)
        away.add(part)
  }

  const places = readPlaces(
    {
      [name]: source,
      ...Object.fromEntries(internalFiles.map((f, i) => [f.match(/(\w+)\.vue$/)[1], internals[i]])),
    },
    name,
    partOfVar,
    (cls) => [...(partOf[cls] ?? [])],
    Object.keys(parts),
  )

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
  // The parts that carry `data-ui-frame`, where Field's group joins reach them.
  const frames = new Set()
  for (const text of sources)
    for (const [tag] of text.matchAll(/<[A-Za-z][^<>]*?data-ui-frame[^<>]*?>/g)) {
      const bound = tag.match(/:class="(\w+?)(?:Part(?:\(\))?\.class|Class(?:\(\))?)"/)?.[1]
      for (const part of partOfVar[`${bound}Part`] ?? (bound in parts ? [bound] : []))
        frames.add(part)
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
    places,
    frames,
    rings,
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
      for (const [kind, set] of Object.entries(c.places))
        c.places[kind] = new Set(
          [...set].map((pair) =>
            pair
              .split(' ')
              .map((p) => (p === part ? 'root' : p))
              .join(' '),
          ),
        )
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

// The rules of every component's CSS, outside any at-rule but its layer: [selector, properties].
function plainRules(css) {
  const out = []
  const walk = (text) => {
    for (let i = 0; i < text.length;) {
      const open = text.indexOf('{', i)
      if (open === -1) break
      let prelude = text.slice(i, open)
      prelude = prelude.slice(prelude.lastIndexOf(';') + 1).trim()
      let end = open + 1
      for (let depth = 1; end < text.length && depth; end++)
        depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0
      const body = text.slice(open + 1, end - 1)
      if (prelude.startsWith('@layer')) walk(body)
      else if (!prelude.startsWith('@'))
        out.push([
          prelude,
          [...body.matchAll(/(?:^|;)\s*(--[\w-]+|[a-z-]+)\s*:/g)].map((m) => m[1]),
        ])
      i = end
    }
  }
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ''))
  return out
}
// Split at commas or combinators outside brackets.
function splitTop(text, at) {
  const out = []
  let depth = 0
  let from = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (!depth && at.includes(c)) {
      out.push(text.slice(from, i))
      from = i + 1
    }
  }
  out.push(text.slice(from))
  return out.map((piece) => piece.trim()).filter(Boolean)
}
// What a `:not()` or `:has()` holds is another element, or not there.
const stripInner = (text, names) => {
  let out = text
  for (const name of names)
    for (let at = out.indexOf(`:${name}(`); at !== -1; at = out.indexOf(`:${name}(`, at + 1)) {
      let end = at + name.length + 2
      for (let depth = 1; end < out.length && depth; end++)
        depth += out[end] === '(' ? 1 : out[end] === ')' ? -1 : 0
      out = `${out.slice(0, at)}${name === 'has' ? ':has()' : ''}${out.slice(end)}`
    }
  return out
}
// Pointer and focus states the theme replaces itself; dark mode and direction aren't states.
const NOT_HELD = /:hover|:active|:focus|\[data-focus-visible|\[data-theme|\[dir|:dir\(|::/
// What a theme paints a part with: layout and motion stay the component's own.
const PAINT =
  /^(color|background(-color|-image)?|border(-[a-z]+)*|box-shadow|outline(-[a-z]+)*|opacity|filter|text-decoration(-[a-z]+)*|font-weight|fill|stroke|padding(-[a-z]+)*|margin(-[a-z]+)*|--ui-[\w-]+-(bg|border))$/
// Transition classes are motion, and the theme's states own the box variables they set.
const MOTION = /-(enter|leave)-(active|from|to)$/
// What's picked, written as a modifier alone (`.ui-calendar-cell--in-range`).
const PICKED = '(?:selected|range-start|range-end|in-range|join-start|join-end)'
const FRAME = new Map()
// Classes Field's joins name beside `[data-ui-frame]`.
const FRAME_CLASS = /^ui-button$/
const CSS_RULES = readdirSync(COMPONENTS_DIR, { recursive: true })
  .filter((file) => file.endsWith('.css'))
  .flatMap((file) => plainRules(readFileSync(join(COMPONENTS_DIR, file), 'utf8')))
// A part's own state and context rules (a checked radio's fill, a Field group's joined corners):
// what a theme's base style mustn't paint over. part → [selector, properties].
for (const c of Object.values(components)) {
  const modifiers = new Set([...c.variant.values, ...c.size.values])
  const holds = {}
  for (const [part, cls] of Object.entries(c.parts)) {
    const own = new RegExp(`\\.${cls}(?:--${PICKED})?(?![\\w-])`)
    const found = new Map()
    for (const [list, props] of CSS_RULES)
      for (const selector of splitTop(list, ',')) {
        const flat = selector.replace(/\s*([>+~])\s*/g, '$1')
        const subject = stripInner(splitTop(flat, ' >+~').at(-1) ?? '', ['not', 'has'])
        // Field's joins reach any control's frame, a Button among them: written once, for all.
        const frame = subject.includes('[data-ui-frame]')
        if (!own.test(subject) && !(frame && c.frames.has(part))) continue
        const rest = stripInner(selector, ['not'])
        if (NOT_HELD.test(rest)) continue
        const classes = [...rest.matchAll(/\.(ui-[\w-]+)/g)].map((m) => m[1])
        if (classes.some((name) => modifiers.has(name.split('--')[1]) || MOTION.test(name)))
          continue
        const marked =
          /\[(?!data-ui-frame\])|:(?!is\(|where\()[\w-]+/.test(rest) ||
          classes.some((name) => name.includes('--') || !c.own(name))
        const painted = props.filter((prop) => PAINT.test(prop))
        if (!marked || !painted.length) continue
        const key = selector.replace(/\s+/g, ' ')
        const into = frame ? FRAME : found
        into.set(key, [...new Set([...(into.get(key) ?? []), ...painted])])
      }
    const list = [...found].map(([selector, props]) => [selector, props.join(' ')])
    if (c.frames.has(part) || (part === 'root' && FRAME_CLASS.test(cls))) list.unshift('frame')
    if (list.length) holds[part] = list
  }
  c.holds = holds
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
      ...Object.entries(c.rings).map(([part, control]) => `ring=${part},${control}`),
      outer.length && `outer=${outer.join(',')}`,
    ].filter(Boolean)
    // Where each part can sit to one that carries a state. What nobody read stays possible: a part
    // is in every list, and a carrier has no entry.
    const others = (owner) => Object.keys(c.parts).filter((part) => part !== owner)
    const can = (kind, owner) => {
      const list = others(owner).filter(
        (part) => !c.places.known.has(part) || c.places[kind].has(`${owner} ${part}`),
      )
      return list.length && list.length === others(owner).length ? '*' : list.join(' ')
    }
    const places = Object.fromEntries(
      [...new Set(Object.values(c.owners).flat())]
        .filter((owner) => owner in c.parts && c.places.known.has(owner) && others(owner).length)
        .map((owner) => [
          owner,
          // A state on an outermost element reaches only what is inside it.
          [can('in', owner), can('holds', owner), c.outer.has(owner) ? '' : can('after', owner)]
            .join('|')
            .replace(/\|+$/, ''),
        ]),
    )
    const row = [c.root.slice(3), parts, owners, flags.join(' '), places]
    return `  ${name}: ${JSON.stringify(row)},`
  })
  .join('\n')

const holds = Object.entries(components)
  .filter(([, c]) => Object.keys(c.holds).length)
  .map(([name, c]) => `  ${name}: ${JSON.stringify(c.holds)},`)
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

/** Each part's own state and context rules: [selector, the properties it sets], 'frame' for Field's. */
export const HOLDS: Record<string, Record<string, ('frame' | [string, string])[]>> = {
${holds}
}

/** Field's rules for any control's frame. */
export const FRAME_HOLDS: [string, string][] = ${JSON.stringify([...FRAME].map(([selector, props]) => [selector, props.join(' ')]))}

/** [root class, off-pattern part classes, which part carries each state, flags, by that part: the parts that can sit in it, around it, after it]. */
export const REGISTRY: Record<
  string,
  [string, Record<string, string | string[]>, string, string, Record<string, string>]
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
