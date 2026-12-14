#!/usr/bin/env node
// Runs axe-core (WCAG 2.2 A and AA rules) on every built benchmark page of each library, closed and
// with its popup open, and writes the distinct violated rules per library as JSON.
// Usage: node axe-fixtures.mjs <benchmarks/dist> <playwright module dir> <out.json>
import { createServer } from 'node:http'
import { readFileSync, existsSync, writeFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { createRequire } from 'node:module'

const [dist, playwrightDir, outFile] = process.argv.slice(2)
const require = createRequire(import.meta.url)
const { chromium } = require(playwrightDir)
// AXE_CORE: the path to axe.min.js, when axe-core isn't installed beside this script.
const axeSource = readFileSync(process.env.AXE_CORE ?? require.resolve('axe-core/axe.min.js'), 'utf8')

const LIBS = {
  'vael-ui': 'vdom',
  'vase-ui': 'vdom',
  'base-ui': 'react',
  'reka-ui': 'vdom',
  'ark-ui': 'vdom',
  'headless-ui': 'vdom',
  vuetify0: 'vdom',
}
const SCENARIOS = [
  'Accordion',
  'Checkbox',
  'Combobox',
  'Dialog',
  'Menu',
  'Popover',
  'Select',
  'Slider',
  'Tabs',
  'Tooltip',
]
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }

const server = createServer((req, res) => {
  let path = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname))
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html')
  if (!existsSync(path)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' })
  res.end(readFileSync(path))
})
await new Promise((resolve) => server.listen(0, resolve))
const base = `http://localhost:${server.address().port}`

const browser = await chromium.launch()
const out = {}
for (const [lib, setup] of Object.entries(LIBS)) {
  const rules = new Map()
  let pages = 0
  for (const scenario of SCENARIOS) {
    if (!existsSync(join(dist, setup, lib, scenario, 'index.html'))) continue
    const page = await browser.newPage()
    await page.goto(`${base}/${setup}/${lib}/${scenario}/`)
    await page.waitForTimeout(600)
    const run = async () => {
      await page.addScriptTag({ content: axeSource })
      const found = await page.evaluate(async () => {
        const result = await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
        return result.violations.map((v) => ({ id: v.id, nodes: v.nodes.length }))
      })
      for (const v of found) rules.set(v.id, (rules.get(v.id) ?? 0) + v.nodes)
      pages++
    }
    await run()
    // The same page with its first popup open, where there is one.
    const trigger = page.locator('[data-bench="trigger"]').first()
    if (await trigger.count()) {
      await trigger.click().catch(() => {})
      await page.waitForTimeout(500)
      await run()
    }
    await page.close()
  }
  out[lib] = { pages, rules: Object.fromEntries(rules) }
  console.log(lib, pages, 'pages', [...rules.keys()].join(', ') || 'no violations')
}
await browser.close()
server.close()
writeFileSync(outFile, `${JSON.stringify(out, null, 2)}\n`)
