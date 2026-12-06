/// <reference types="vite/client" />
import { expect, test } from 'vitest'
import manifest from '../src/style.css?raw'

// `vael-ui/style.css` is built from this hand-kept list, so a stylesheet missing here ships unstyled.
const stylesheets = Object.keys(import.meta.glob('../src/components/**/*.css'))

test('the full bundle imports every component stylesheet', () => {
  // Chart's stylesheet ships with its own entry, vael-ui/chart, beside its optional peer.
  const missing = stylesheets
    .filter((path) => !path.includes('/Chart/'))
    .map((path) => path.replace('../src/', './'))
    .filter((path) => !manifest.includes(`'${path}'`))
  expect(missing).toEqual([])
})
