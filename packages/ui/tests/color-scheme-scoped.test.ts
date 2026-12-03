import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { render } from 'vitest-browser-vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { useColorScheme } from '../src/composables/useColorScheme'
import ScopedSchemeFixture from './fixtures/ScopedSchemeFixture.vue'
import type { UiTheme } from '../src/theme'

const style = (id: string) => getComputedStyle(document.querySelector(`[data-testid="${id}"]`)!)
const surface = (id: string) => style(id).backgroundColor
const LIGHT = 'rgb(255, 255, 255)'
const DARK = 'rgb(31, 31, 35)'
const page = (scheme?: 'dark' | 'light') =>
  scheme
    ? document.documentElement.setAttribute('data-theme', scheme)
    : document.documentElement.removeAttribute('data-theme')
afterEach(() => page())
afterEach(() => delete document.documentElement.dataset.theme)

test('colorScheme="dark" turns one section dark on a light page, and nothing outside it', async () => {
  const screen = await render(ScopedSchemeFixture, { props: { scheme: 'dark' } })
  page('light')
  await vi.waitFor(() => expect(surface('swatch')).toBe(DARK))
  expect(style('swatch').colorScheme).toBe('dark')
  expect(surface('outside')).toBe(LIGHT)
  await screen.unmount()
})

test('colorScheme="light" keeps one section light on a dark page', async () => {
  const screen = await render(ScopedSchemeFixture, { props: { scheme: 'light' } })
  page('dark')
  await vi.waitFor(() => expect(surface('outside')).toBe(DARK))
  expect(surface('swatch')).toBe(LIGHT)
  expect(style('swatch').colorScheme).toBe('light')
  await screen.unmount()
})

const theme = {
  surface: '#f3edf7',
  vars: { '--app-well': '#eeeeee' },
  dark: { surface: '#102030', vars: { '--app-well': '#151b23' } },
  button: { root: { color: 'rgb(1, 1, 1)', dark: { color: 'rgb(2, 2, 2)' } } },
} satisfies UiTheme

async function themed(props: Record<string, unknown>) {
  const screen = await render(ScopedSchemeFixture, { props: { theme, ...props } })
  // Colours and parts are their own chunk: they land once it has loaded.
  await vi.waitFor(() =>
    expect(document.querySelector('body style')?.textContent ?? '').toContain('ui-button'),
  )
  return screen
}

test('a theme’s dark colours, variables and part styles follow the section’s scheme', async () => {
  const screen = await themed({ scheme: 'dark' })
  page('light')
  await vi.waitFor(() => expect(surface('swatch')).toBe('rgb(16, 32, 48)'))
  expect(style('swatch').getPropertyValue('--app-well').trim()).toBe('#151b23')
  expect(style('button').color).toBe('rgb(2, 2, 2)')
  await screen.unmount()
})

test('a light section on a dark page keeps the theme’s light colours and part styles', async () => {
  const screen = await themed({ scheme: 'light' })
  page('dark')
  await vi.waitFor(() => expect(surface('swatch')).toBe('rgb(243, 237, 247)'))
  expect(style('swatch').getPropertyValue('--app-well').trim()).toBe('#eeeeee')
  expect(style('button').color).toBe('rgb(1, 1, 1)')
  await screen.unmount()
})

test('a panel teleported out of the section keeps its scheme', async () => {
  const screen = await themed({ scheme: 'dark', open: true })
  page('light')
  await vi.waitFor(() => expect(document.querySelector('[data-testid="panel"]')).not.toBeNull())
  await vi.waitFor(() => expect(surface('panel')).toBe('rgb(16, 32, 48)'))
  await screen.unmount()
})

test('a nested provider’s scheme wins over its parent’s, the theme’s colours with it', async () => {
  const screen = await themed({ scheme: 'dark', inner: 'light' })
  page('dark')
  await vi.waitFor(() => expect(surface('swatch')).toBe('rgb(16, 32, 48)'))
  expect(surface('inner')).toBe('rgb(243, 237, 247)')
  await screen.unmount()
  const flipped = await themed({ scheme: 'light', inner: 'dark' })
  await vi.waitFor(() => expect(surface('inner')).toBe('rgb(16, 32, 48)'))
  expect(surface('swatch')).toBe('rgb(243, 237, 247)')
  await flipped.unmount()
})

// One way to switch: a local useColorScheme drives a section, with every feature of the page's.
const LocalSection = defineComponent({
  props: { initial: String, persist: Object },
  setup(props) {
    const section = useColorScheme({
      local: true,
      initial: props.initial as 'light' | 'dark' | undefined,
      persist: props.persist as never,
    })
    return () =>
      h('div', [
        h('div', { class: 'swatch', 'data-testid': 'outside' }),
        h(ConfigProvider, { colorScheme: section.mode.value }, () =>
          h('div', { class: 'swatch', 'data-testid': 'swatch' }),
        ),
        h('button', { 'data-testid': 'dark', onClick: () => section.setMode('dark') }),
        h('button', { 'data-testid': 'system', onClick: () => section.setMode('system') }),
        h('output', { 'data-testid': 'resolved' }, section.resolvedMode.value),
      ])
  },
})

test('a local useColorScheme switches its section, never the page', async () => {
  const screen = await render(LocalSection)
  page('light')
  await screen.getByTestId('dark').click()
  await vi.waitFor(() => expect(surface('swatch')).toBe(DARK))
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(surface('outside')).toBe(LIGHT)
  await expect.element(screen.getByTestId('resolved')).toHaveTextContent('dark')
  await screen.unmount()
})

test('a local scheme left on system follows the page, whatever sets it', async () => {
  const screen = await render(LocalSection)
  page('dark')
  await vi.waitFor(() => expect(surface('swatch')).toBe(DARK))
  await expect.element(screen.getByTestId('resolved')).toHaveTextContent('dark')
  // On system the section has no scheme of its own to carry.
  expect(document.querySelector('[data-ui-theme]')).toBeNull()
  const pageScheme = useColorSchemeOnPage()
  pageScheme.setMode('light')
  await vi.waitFor(() => expect(surface('swatch')).toBe(LIGHT))
  await expect.element(screen.getByTestId('resolved')).toHaveTextContent('light')
  await screen.unmount()
})

test('a local scheme keeps its own saved choice', async () => {
  let stored: string | null = 'dark'
  const persist = { get: () => stored, set: (m: string | null) => (stored = m) }
  const screen = await render(LocalSection, { props: { persist } })
  page('light')
  await vi.waitFor(() => expect(surface('swatch')).toBe(DARK))
  expect(surface('outside')).toBe(LIGHT)
  expect(document.documentElement.dataset.theme).toBe('light')
  await screen.getByTestId('system').click()
  expect(stored).toBeNull()
  await vi.waitFor(() => expect(surface('swatch')).toBe(LIGHT))
  await screen.unmount()
})

// The page's own switch, as a header would call it.
function useColorSchemeOnPage() {
  let api!: ReturnType<typeof useColorScheme>
  void render({
    setup() {
      api = useColorScheme()
      return () => null
    },
  })
  return { setMode: (mode: 'light' | 'dark') => api.setMode(mode) }
}

// A theme drawn for one scheme is shown in it whole: the library's colours it leaves out included.
const midnight = { colorScheme: 'dark', surface: '#0d1117' } satisfies UiTheme

test('a theme with colorScheme "dark" shows its section dark on a light page', async () => {
  const screen = await render(ScopedSchemeFixture, { props: { theme: midnight } })
  page('light')
  await vi.waitFor(() => expect(surface('swatch')).toBe('rgb(13, 17, 23)'))
  // The text it doesn't set is the library's dark one, not the page's.
  expect(style('swatch').color).toBe('rgb(250, 250, 250)')
  expect(surface('outside')).toBe(LIGHT)
  await screen.unmount()
})

test('the provider’s colorScheme wins over the theme’s', async () => {
  const screen = await render(ScopedSchemeFixture, { props: { theme: midnight, scheme: 'light' } })
  page('light')
  await vi.waitFor(() => expect(surface('swatch')).toBe('rgb(13, 17, 23)'))
  expect(style('swatch').color).toBe('rgb(24, 24, 27)')
  await screen.unmount()
})

test('a local reveal keeps the old scheme until the transition has its picture of it', async () => {
  const doc = document
  const real = doc.startViewTransition
  let update: (() => unknown) | undefined
  doc.startViewTransition = ((cb: () => unknown) => {
    update = cb
    return { ready: new Promise(() => {}), finished: new Promise(() => {}) }
  }) as never
  let api!: ReturnType<typeof useColorScheme>
  const screen = await render({
    setup() {
      api = useColorScheme({ local: true, initial: 'light' })
      return () => null
    },
  })
  try {
    api.setMode('dark', { from: { x: 10, y: 10 }, duration: 300 })
    expect(update).toBeDefined()
    expect(api.mode.value).toBe('light')
    await update!()
    expect(api.mode.value).toBe('dark')
    expect(api.resolvedMode.value).toBe('dark')
  } finally {
    doc.startViewTransition = real
    await screen.unmount()
  }
})
