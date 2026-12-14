import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import ThemedSwatchFixture from './fixtures/ThemedSwatchFixture.vue'
import { generateThemeCss } from '../src/theme'
import { extrasCss } from '../src/themeExtras'
import type { UiTheme } from '../src/theme'

const swatch = () => getComputedStyle(document.querySelector('[data-testid="swatch"]')!)
// The browser reports a flipped colour as `oklch(L C H / A)`, a plain one as `rgb()`.
const parts = (value: string) => value.match(/[\d.]+(?:e-?\d+)?/g)!.map(Number)
const alpha = (value: string) => (value.includes('/') ? parts(value).at(-1)! : 1)
const lightness = (value: string) => {
  if (value.startsWith('oklch(')) return parts(value)[0]!
  const [r, g, b] = parts(value)
  return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255
}
const dark = (on: boolean) =>
  on
    ? document.documentElement.setAttribute('data-theme', 'dark')
    : document.documentElement.removeAttribute('data-theme')
afterEach(() => dark(false))

async function mount(theme: UiTheme) {
  const screen = await render(ThemedSwatchFixture, { props: { theme } })
  await vi.waitFor(() => expect(document.querySelector('[data-ui-theme]')).not.toBeNull())
  // Colours and dark mode are their own chunk: they land once it has loaded.
  await vi.waitFor(() =>
    expect(document.querySelector('body style')?.textContent ?? '').toContain('--ui-'),
  )
  return screen
}

test('the neutrals a theme sets paint what they name', async () => {
  const screen = await mount({ surface: '#f3edf7', text: '#1d1b20', border: '#79747e' })
  expect(swatch().backgroundColor).toBe('rgb(243, 237, 247)')
  expect(swatch().color).toBe('rgb(29, 27, 32)')
  expect(swatch().borderTopColor).toBe('rgb(121, 116, 126)')
  await screen.unmount()
})

test('dark mode flips them by themselves: a light surface goes dark, dark text goes light', async () => {
  const screen = await mount({ surface: '#f3edf7', text: '#1d1b20' })
  dark(true)
  await vi.waitFor(() => expect(lightness(swatch().backgroundColor)).toBeLessThan(0.3))
  expect(lightness(swatch().color)).toBeGreaterThan(0.8)
  await screen.unmount()
})

test('a colour you write in dark wins over the one worked out from the light one', async () => {
  const screen = await mount({ surface: '#f3edf7', dark: { surface: '#102030' } })
  dark(true)
  await vi.waitFor(() => expect(swatch().backgroundColor).toBe('rgb(16, 32, 48)'))
  await screen.unmount()
})

test('transparency survives the flip, so a glass surface stays glass', async () => {
  const screen = await mount({ surface: 'rgb(255 255 255 / .6)' })
  dark(true)
  await vi.waitFor(() => expect(lightness(swatch().backgroundColor)).toBeLessThan(0.3))
  expect(alpha(swatch().backgroundColor)).toBeCloseTo(0.6, 1)
  await screen.unmount()
})

test('hover and the firmer line follow `muted` and `border` when you do not set them', async () => {
  const screen = await mount({ muted: '#e8def8', border: '#79747e', text: '#1d1b20' })
  const hover = swatch().outlineColor
  expect(hover).not.toBe('rgb(232, 222, 248)')
  expect(hover).not.toBe('rgb(228, 228, 231)') // not the library's zinc hover
  await screen.unmount()
})

test('a value that is not a CSS colour warns by key, and the page still renders', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const screen = await mount({ surface: 'redd' })
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('theme.surface'))
  warn.mockRestore()
  await screen.unmount()
})

test('the colours people really pass around all work: names, var(), transparent, oklch, 8-digit hex', async () => {
  for (const value of [
    'rebeccapurple',
    'transparent',
    'oklch(0.9 0.02 300)',
    '#f3edf7cc',
    'var(--brand, #ddd)',
  ]) {
    const screen = await mount({ surface: value })
    expect(swatch().backgroundColor, value).not.toBe('')
    dark(true)
    expect(swatch().backgroundColor, value).not.toBe('')
    dark(false)
    await screen.unmount()
  }
})

test('the generator needs no browser: a theme becomes CSS on the server too', () => {
  const css = extrasCss(
    { surface: '#fff', text: '#111', dark: { text: '#eee' } },
    '[data-ui-theme~="a"]',
  )
  expect(css).toContain('--ui-surface: #fff;')
  expect(css).toContain('@supports (color: oklch(from red l c h))')
  expect(css.indexOf('oklch(from')).toBeLessThan(css.indexOf('--ui-text: #eee;'))
  expect(generateThemeCss({})).toBe('')
})

test('a dark colour with no light one, and a theme of only dark, still apply', async () => {
  const screen = await mount({ dark: { surface: '#102030', primary: '#abcdef' } })
  dark(true)
  await vi.waitFor(() => expect(swatch().backgroundColor).toBe('rgb(16, 32, 48)'))
  await screen.unmount()
})

test('a long value, an empty one and odd spacing do not throw', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  for (const surface of ['', '   #fff   ', 'red '.repeat(500), 'COLOR(SRGB 1 0 0)', '#FFF']) {
    // An empty theme writes nothing, so there is no scope to wait for.
    const screen = await render(ThemedSwatchFixture, {
      props: { theme: { surface, text: surface } },
    })
    expect(swatch()).toBeTruthy()
    await screen.unmount()
  }
  warn.mockRestore()
})

test('a theme drawn for dark only keeps its colours in light mode, and says so', () => {
  const css = extrasCss({ colorScheme: 'dark', surface: '#0d140d', background: '#000' }, '[x]')
  expect(css).toContain('color-scheme: dark')
  expect(css).toContain('--ui-background: #000')
  expect(css).not.toContain('oklch(from')
})

// Read a CSS colour as 0–255 channels, whatever colour space the browser reports it in.
function channels(value: string) {
  const context = document.createElement('canvas').getContext('2d')!
  context.fillStyle = value
  context.fillRect(0, 0, 1, 1)
  return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
}

test('the strong border worked out from a cool grey stays cool, not pink', async () => {
  const screen = await mount({ border: '#d1d9e0', text: '#1f2328' })
  const probe = document.createElement('div')
  probe.style.color = 'var(--ui-border-strong)'
  document.querySelector('[data-ui-theme]')!.append(probe)
  const [r, , b] = channels(getComputedStyle(probe).color)
  // A mix of two blue-greys has more blue than red; the old oklch mix put red ahead.
  expect(b!).toBeGreaterThan(r!)
  probe.remove()
  await screen.unmount()
})

test('a theme sets variables of its own, for each scheme, and a bad name is left out', () => {
  const css = extrasCss(
    {
      vars: { '--app-well': '#f6f8fa', '--app-gap': '12px', '--bad name': 'red' },
      dark: { vars: { '--app-well': '#151b23' } },
    },
    '[x]',
  )
  expect(css).toMatch(/\[x\] \{[^}]*--app-well: #f6f8fa;[^}]*--app-gap: 12px;/)
  expect(css).toMatch(/\[data-theme='dark'\]\) \[x\][^{]*\{ --app-well: #151b23; \}/)
  expect(css).not.toContain('bad name')
  // Not a colour of the library's: it keeps its value in dark unless you write one.
  expect(css).not.toMatch(/--app-gap: oklch/)
})
