#!/usr/bin/env node
// Turns one benchmark run into docs/src/benchmarks/results.ts: medians per scenario and library,
// sizes, behaviour and axe scores. Usage:
//   node docs/scripts/benchmarks/import-results.mjs <results.json> <up-front.txt> <axe.json> [vael.json]
// The optional vael.json is a vael-ui-only run of both setups: the page's vdom-and-Vapor section.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [resultsFile, upFrontFile, axeFile, vaelFile] = process.argv.slice(2)
if (!resultsFile || !upFrontFile || !axeFile) {
  console.error('usage: import-results.mjs <results.json> <up-front.txt> <axe.json>')
  process.exit(1)
}
const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '../../src/benchmarks/results.ts')

// Only these are published, in this order.
const LIBS = ['vael-ui', 'vase-ui', 'base-ui', 'reka-ui', 'ark-ui', 'headless-ui', 'vuetify0']
const NAMES = {
  'vael-ui': 'vael-ui',
  'vase-ui': 'vase-ui',
  'base-ui': 'Base UI',
  'reka-ui': 'Reka UI',
  'ark-ui': 'Ark UI',
  'headless-ui': 'Headless UI',
  vuetify0: 'Vuetify0',
}

const results = JSON.parse(readFileSync(resultsFile, 'utf8'))

// A run of unreleased work is labelled with the version its pending changesets release.
function releasing(version) {
  const dir = join(here, '../../../.changeset')
  const bumps = readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .map(
      (file) =>
        readFileSync(join(dir, file), 'utf8').match(/^'vael-ui': (major|minor|patch)$/m)?.[1],
    )
  const [major, minor, patch] = version.split('.').map(Number)
  if (bumps.includes('major')) return `${major + 1}.0.0`
  if (bumps.includes('minor')) return `${major}.${minor + 1}.0`
  if (bumps.includes('patch')) return `${major}.${minor}.${patch + 1}`
  return version
}
const vael = results.libraries['vael-ui']
if (vael?.version) vael.version = releasing(vael.version)
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
const round = (value) => (value >= 100 ? Math.round(value) : Math.round(value * 10) / 10)

function speed(setup) {
  const run = results.time?.chromium?.[setup]
  if (!run) return null
  const metrics = {}
  for (const [metric, byLib] of Object.entries(run.metrics)) {
    // Heap is memory, not time; closing waits for the next frame in every library.
    if (metric.endsWith('.heap') || metric.endsWith('.close')) continue
    const row = {}
    for (const lib of LIBS) if (byLib[lib]?.length) row[lib] = round(median(byLib[lib]))
    if (row['vael-ui'] != null) metrics[metric] = row
  }
  return {
    browser: `Chromium ${run.browserVersion.split('.')[0]}`,
    throttle: run.cpuThrottle,
    rounds: run.rounds,
    machine: run.machine.cpu,
    metrics,
  }
}

// Gzipped bytes on top of an empty app of the same setup.
const sizes = {}
for (const [app, bySetup] of Object.entries(results.size.apps)) {
  const empty = results.size.emptyApp.vdom.gzip
  const emptyReact = results.size.emptyApp.react.gzip
  const row = {}
  for (const lib of LIBS) {
    const vdom = bySetup.vdom?.[lib]?.gzip
    const react = bySetup.react?.[lib]?.gzip
    if (vdom != null) row[lib] = vdom - empty
    else if (react != null) row[lib] = react - emptyReact
  }
  if (row['vael-ui'] != null) sizes[app] = row
}

// measure-app-size.mjs prints "<entry> <now> <baseline> <diff>".
const upFront = {}
for (const line of readFileSync(upFrontFile, 'utf8').split('\n')) {
  const match = line.match(/^(\w+)\s+(\d+)\s/)
  if (match) upFront[match[1]] = Number(match[2])
}

// A check passes when every case in it passed in every run, in Chromium.
const behavior = {}
const checks = results.behavior?.chromium?.checks ?? {}
for (const byLib of Object.values(checks))
  for (const lib of LIBS) {
    const cases = byLib[lib]
    if (!cases) continue
    behavior[lib] ??= { passed: 0, total: 0 }
    behavior[lib].total++
    if (cases.every((item) => item.passes === item.valid)) behavior[lib].passed++
  }

const axe = JSON.parse(readFileSync(axeFile, 'utf8'))

// vael-ui on its own, vdom against Vapor: time and memory.
function vaelRun(file) {
  if (!file) return null
  const run = JSON.parse(readFileSync(file, 'utf8'))
  const setup = (id) => {
    const metrics = run.time?.chromium?.[id]?.metrics ?? {}
    const time = {}
    const heap = {}
    for (const [metric, byLib] of Object.entries(metrics)) {
      const values = byLib['vael-ui']
      if (!values?.length || metric.endsWith('.close')) continue
      if (metric.endsWith('.heap')) heap[metric.slice(0, -5)] = Math.round(median(values))
      else time[metric] = round(median(values))
    }
    return { time, heap }
  }
  return {
    date: run.date.slice(0, 10),
    rounds: run.time?.chromium?.vapor?.rounds ?? 0,
    vdom: setup('vdom'),
    vapor: setup('vapor'),
  }
}

const data = {
  date: results.date.slice(0, 10),
  versions: Object.fromEntries(LIBS.map((lib) => [lib, results.libraries[lib]?.version ?? ''])),
  names: NAMES,
  vue: results.setups.vdom.version,
  vapor: results.setups.vapor?.version ?? '',
  vdom: speed('vdom'),
  vaporRun: speed('vapor'),
  sizes,
  upFront,
  behavior,
  axe,
  vael: vaelRun(vaelFile),
}

const LIB_TYPE = LIBS.map((lib) => `'${lib}'`).join(' | ')
writeFileSync(
  out,
  `// Generated by docs/scripts/benchmarks/import-results.mjs from one benchmark run. Don't edit.
export type BenchLib = ${LIB_TYPE}
type ByLib = Partial<Record<BenchLib, number>>
export interface BenchRun {
  browser: string
  throttle: number
  rounds: number
  machine: string
  metrics: Record<string, ByLib>
}

export const BENCH: {
  date: string
  versions: Record<BenchLib, string>
  names: Record<BenchLib, string>
  vue: string
  vapor: string
  vdom: BenchRun
  vaporRun: BenchRun | null
  sizes: Record<string, ByLib>
  upFront: Record<string, number>
  behavior: Partial<Record<BenchLib, { passed: number; total: number }>>
  axe: Partial<Record<BenchLib, { pages: number; rules: Record<string, number> }>>
  /** vael-ui alone, vdom against Vapor: medians in ms, heap in bytes. */
  vael: {
    date: string
    rounds: number
    vdom: { time: Record<string, number>; heap: Record<string, number> }
    vapor: { time: Record<string, number>; heap: Record<string, number> }
  } | null
} = ${JSON.stringify(data, null, 2)}
`,
)
console.log('wrote', out)
