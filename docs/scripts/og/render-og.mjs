#!/usr/bin/env node
// Renders og-card.html to a 1200 × 630 PNG. Usage: node render-og.mjs [out.png]
// Default output: docs/public/og-image.png.
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(join(here, '../../../packages/ui/package.json'))
const { chromium } = require('playwright')

const out = process.argv[2] ?? join(here, '../../public/og-image.png')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.goto(pathToFileURL(join(here, 'og-card.html')).href)
await page.waitForSelector('body[data-ready]')
await page.evaluate(() => document.fonts.ready)
await page.locator('.card').screenshot({ path: out })
await browser.close()
console.log('wrote', out)
