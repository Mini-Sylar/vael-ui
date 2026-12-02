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
  checked: ["[data-state='checked']", "[aria-checked='true']", ':checked'],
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

const components = {}
for (const name of readdirSync(COMPONENTS_DIR).sort()) {
  const file = join(COMPONENTS_DIR, name, `${name}.vue`)
  if (!existsSync(file)) continue
  const source = readFileSync(file, 'utf8')
  const parts = {}
  for (const m of source.matchAll(
    /resolveUiPart\(\s*cx,\s*(?:themedUi\(\)|ui|\w+\(\))\?\.(\w+),\s*\[?\s*'(ui-[\w-]+)'/g,
  ))
    parts[m[1]] ??= m[2]
  if (!Object.keys(parts).length) continue

  // Its own CSS, what it imports, and what the internal components it renders import.
  const dir = join(COMPONENTS_DIR, name)
  const cssFiles = new Set([join(dir, `${name}.css`)])
  const sources = [source]
  for (const m of source.matchAll(/from '(\.\.\/internal\/[\w/]+\.vue)'/g)) {
    const inner = join(dir, m[1])
    if (existsSync(inner)) sources.push(readFileSync(inner, 'utf8'))
  }
  for (const text of sources)
    for (const m of text.matchAll(/import '([^']+\.css)'/g)) cssFiles.add(join(dir, m[1]))
  const css = [...cssFiles]
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
    .join('\n')
  // The component's class prefix: its root's, or its name's where it has no root part.
  const named = `ui-${kebab(name)}`
  const prefix =
    parts.root?.replace(/-root$/, '') ??
    (Object.values(parts).some((cls) => cls.startsWith(named))
      ? named
      : Object.values(parts)[0].replace(/-[a-z]+$/, ''))
  // Elements the `ui` prop doesn't name (a menu's item): named by their class.
  const taken = new Set(Object.values(parts))
  const classes = new Set(
    [...css.matchAll(/\.(ui-[a-z][a-z0-9-]*?)(?=--|[^\w-]|$)/g)].map((m) => m[1]),
  )
  if (!parts.root && classes.has(prefix)) parts.root = prefix
  for (const cls of [...classes].sort()) {
    // Transition classes aren't elements.
    if (/-(enter|leave)-(active|from|to)$|-move$/.test(cls)) continue
    if (taken.has(cls) || !cls.startsWith(`${prefix}-`)) continue
    const part = cls.slice(prefix.length + 1).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase())
    if (!(part in parts)) parts[part] = cls
  }
  const root = parts.root ?? prefix

  // The part each class belongs to (the first, where two parts share one).
  const partOf = {}
  for (const [part, cls] of Object.entries(parts)) partOf[cls] ??= part
  // state → the parts whose own element carries it.
  const owners = {}
  for (const m of css.matchAll(
    /\.(ui-[\w-]+?)(?:--[\w-]+)?((?:\[[^\]]+\]|:[\w-]+(?:\([^)]*\))?)+)/g,
  )) {
    const part = partOf[m[1]]
    if (!part) continue
    for (const [state, marks] of Object.entries(STATE_MARKS))
      if (marks.some((mark) => m[2].includes(mark))) (owners[state] ??= new Set()).add(part)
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
    root,
    variant: modifiers('variant'),
    size: modifiers('size'),
    owners: Object.fromEntries(Object.entries(owners).map(([k, v]) => [k, [...v]])),
    paintsBefore,
  }
}

const union = (values) => (values.length ? values.map((v) => `'${v}'`).join(' | ') : 'never')
const types = Object.entries(components)
  .map(
    ([name, c]) =>
      `  ${name}?: ThemedComponent<${union(Object.keys(c.parts))}, ${union(c.variant.values)}, ${union(c.size.values)}>`,
  )
  .join('\n')

// Compact at runtime: [root, "part=class …" where the class isn't the root's name plus the part's,
// "state=part,part …", paintsBefore].
const rows = Object.entries(components)
  .map(([name, c]) => {
    const parts = Object.entries(c.parts)
      .filter(([part, cls]) => cls !== (part === 'root' ? c.root : `${c.root}-${kebab(part)}`))
      .map(([part, cls]) => `${part}=${cls.slice(3)}`)
      .join(' ')
    const owners = Object.entries(c.owners)
      .map(([state, owned]) => `${state}=${owned.join(',')}`)
      .join(' ')
    // Where `variant` and `size` classes go when it isn't the root, and `before` for a box painted there.
    const flags = [
      c.variant.host !== 'root' && `variant=${c.variant.host}`,
      c.size.host !== 'root' && `size=${c.size.host}`,
      c.paintsBefore && 'before',
    ].filter(Boolean)
    const row = [c.root.slice(3), parts, owners]
    if (flags.length) row.push(flags.join(' '))
    return `  ${name}: ${JSON.stringify(row)},`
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
export const REGISTRY: Record<string, [string, string, string, string?]> = {
${rows}
}
`

mkdirSync(OUT_DIR, { recursive: true })
if (!existsSync(OUT_FILE) || readFileSync(OUT_FILE, 'utf8') !== body) writeFileSync(OUT_FILE, body)
console.log(`generated ${OUT_FILE} (${Object.keys(components).length} themed components)`)
