#!/usr/bin/env node
// Regenerates the vael-ui-skills references from the docs site's own sources, so the agent skill
// stays in step with the library:
// - references/docs/<Name>.md: each file keeps its hand-written header (title, summary, import);
//   the Parts tree and CSS variables (part-tree.mjs, from the component's template and CSS) and the
//   Props/Slots/Events/Exposed tables below it (component-meta.json) are rewritten.
// - references/composables/*.md and _INDEX.md: written whole from composablesContent.ts and
//   pairedComposables.ts, the data the composable pages render. Edit those, not the skill pages.
//
// Usage: node scripts/sync-skill-references.mjs [path/to/vael-ui-skills]
// Run `pnpm gen` (or extract-component-meta.mjs) first.

import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { RELATED, cell, meta, motionSection, sections } from './api-markdown.mjs'
import { cssVarsSection, partsSection } from './part-tree.mjs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { composablesContent } from '../src/composablesContent.ts'
import { pairedComposables } from '../src/pairedComposables.ts'
import {
  PAIRED_COMPOSABLES,
  PAIRED_WITHOUT_PAGE,
  composableCategories,
} from '../src/composablesTaxonomy.ts'
import { importCode } from '../src/importCode.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const skillsRepo = resolve(process.argv[2] ?? join(__dirname, '../../../vael-ui-skills'))
const REFS_DIR = join(skillsRepo, 'skills/vael-ui/references/docs')
const COMPOSABLES_DIR = join(skillsRepo, 'skills/vael-ui/references/composables')
const en = JSON.parse(readFileSync(join(__dirname, '../src/locales/en.json'), 'utf8'))

for (const dir of [REFS_DIR, COMPOSABLES_DIR]) {
  if (!existsSync(dir)) {
    console.error(`No references folder at ${dir}`)
    process.exit(1)
  }
}

// Writes only on a change; returns whether it wrote.
function writeIfChanged(path, text) {
  const out = text.trimEnd().replace(/[ \t]+$/gm, '') + '\n'
  if (existsSync(path) && readFileSync(path, 'utf8') === out) return false
  writeFileSync(path, out)
  return true
}

let written = 0
const missing = []
for (const file of readdirSync(REFS_DIR)) {
  if (!file.endsWith('.md') || file.startsWith('_')) continue
  const name = file.slice(0, -3)
  const entry = meta[name]
  if (!entry) {
    missing.push(name)
    continue
  }
  const path = join(REFS_DIR, file)
  const source = readFileSync(path, 'utf8')
  const headerEnd = Math.min(
    ...['\n## Parts', '\n## CSS variables', '\n## Props']
      .map((h) => source.indexOf(h))
      .filter((i) => i !== -1),
  )
  // A new page has no generated sections yet: all of it is the hand-written header.
  const header =
    headerEnd === Infinity
      ? `${source.trimEnd() || `# ${name}`}\n\n`
      : source.slice(0, headerEnd + 1)
  const styling = [partsSection(name, 2), cssVarsSection(name, 2)].filter(Boolean)
  let out = `${header}${styling.map((s) => `${s}\n`).join('')}${sections(entry, 2)}${motionSection(name, 2)}`
  for (const child of RELATED[name] ?? []) {
    if (!meta[child]) continue
    const own = [partsSection(child, 3), cssVarsSection(child, 3)].filter(Boolean)
    out += `\n## ${child}\n\n${own.map((s) => `${s}\n`).join('')}${sections(meta[child], 3)}`
  }
  // Keep the file's existing trailing whitespace so regeneration only diffs content.
  out = (out.trimEnd() + (source.match(/\s*$/)?.[0] || '\n')).replace(/[ \t]+$/gm, '')
  if (out !== source) {
    writeFileSync(path, out)
    written++
  }
}

console.log(`updated ${written} reference file(s) in ${REFS_DIR}`)
if (missing.length) console.warn(`no metadata for: ${missing.join(', ')}`)

// --- Composables ---

const paired = Object.fromEntries(
  Object.entries(pairedComposables).flatMap(([component, list]) =>
    list.map((entry) => [entry.name, { ...entry, component }]),
  ),
)
const contentOf = (name) => composablesContent[name] ?? paired[name]

function rowsTable(rows) {
  if (!rows?.length) return '_None._\n'
  const lines = rows.map((row) =>
    [`\`${cell(row.name)}\``, row.type ? `\`${cell(row.type)}\`` : '', cell(row.description)].join(
      ' | ',
    ),
  )
  return ['Name | Type | Description', '--- | --- | ---', ...lines].join('\n') + '\n'
}

// The import block, with which build each line comes from.
function importBlock(names) {
  const lines = importCode(names)
    .split('\n')
    .map((line) =>
      line.endsWith("'vael-ui/motion'")
        ? `${line} // either build`
        : `${line} // or 'vael-ui/vapor'`,
    )
  return '```ts\n' + lines.join('\n') + '\n```\n'
}

const fence = (code) =>
  '```' + (code.trimStart().startsWith('<') ? 'vue' : 'ts') + '\n' + code.trim() + '\n```\n'

function composableMarkdown(name) {
  const c = contentOf(name)
  const parts = [`# ${name}\n`]
  if (c.component) parts.push(`The headless engine behind \`<${c.component}>\`.\n`)
  parts.push(`${c.description}\n`, importBlock(c.installNames ?? [name]))
  if (c.hint?.length)
    parts.push('## Which one?\n\n' + c.hint.map((l) => `- ${l}`).join('\n') + '\n')
  if (c.exampleCode) parts.push('## Example\n\n' + fence(c.exampleCode))
  if (c.headCode)
    parts.push(
      'In the HTML head, so a saved choice applies before first paint:\n\n```html\n' +
        c.headCode.trim() +
        '\n```\n',
    )
  for (const topic of c.sections ?? []) {
    parts.push(
      `## ${topic.title}\n\n${topic.text}\n` + (topic.code ? '\n' + fence(topic.code) : ''),
    )
  }
  parts.push('## Parameters\n\n' + rowsTable(c.params), '## Returns\n\n' + rowsTable(c.returns))
  return parts.join('\n')
}

// The index's one line per page: the site's summary, else the description's first sentence.
function summaryOf(name) {
  const text = en.composableDescriptions?.[name] ?? contentOf(name).description
  return text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text
}

const INDEX_NOTES = {
  motion:
    '- **The motion system** (`useMotion`, `vAnimate`, `parseMotionStyle`, `MotionStyle`, the `*Motion` types): see the [Motion guide](../guides/motion.md). The pages below are the pieces behind it, for motion of your own.',
  withComponents:
    "Each drives one component and renders nothing. Reach for one when a component's slots can't give you the markup you need.",
}

const pages = [...composableCategories.flatMap((cat) => cat.items), ...PAIRED_WITHOUT_PAGE]
const missingContent = pages.filter((name) => !contentOf(name))
if (missingContent.length) {
  console.error(`no composable content for: ${missingContent.join(', ')}`)
  process.exit(1)
}

let composablesWritten = 0
for (const name of pages) {
  if (writeIfChanged(join(COMPOSABLES_DIR, `${name}.md`), composableMarkdown(name)))
    composablesWritten++
}

const index = ['# Composable reference index', '']
for (const cat of composableCategories) {
  index.push(`## ${en.composablesTaxonomy?.[cat.key] ?? cat.name}`, '')
  if (INDEX_NOTES[cat.key]) index.push(INDEX_NOTES[cat.key], '')
  const items = cat.key === 'withComponents' ? [...cat.items, ...PAIRED_WITHOUT_PAGE] : cat.items
  for (const name of items) {
    const component = PAIRED_COMPOSABLES[name] ?? contentOf(name).component
    const tag = component ? ` (\`<${component}>\`)` : ''
    index.push(`- [${name}](./${name}.md)${tag}: ${summaryOf(name)}`)
  }
  index.push('')
}
if (writeIfChanged(join(COMPOSABLES_DIR, '_INDEX.md'), index.join('\n'))) composablesWritten++

// Pages the docs no longer have go, so a removed composable can't linger in the skill.
const keep = new Set([...pages.map((name) => `${name}.md`), '_INDEX.md'])
const stale = readdirSync(COMPOSABLES_DIR).filter((f) => f.endsWith('.md') && !keep.has(f))
for (const file of stale) rmSync(join(COMPOSABLES_DIR, file))

console.log(`updated ${composablesWritten} composable file(s) in ${COMPOSABLES_DIR}`)
if (stale.length) console.log(`removed: ${stale.join(', ')}`)
