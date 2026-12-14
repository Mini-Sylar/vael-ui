import { afterEach, expect, test, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { UiTheme } from '../src/theme'

// The extras chunk arrives only when the test lets it, as a slow network would deliver it.
const gate = vi.hoisted(() => {
  const state: {
    open?: () => void
    loaded?: unknown
    request?: Promise<unknown>
    hints: number
  } = { hints: 0 }
  return state
})
vi.mock('../src/themeExtrasLazy', async () => {
  const real = await vi.importActual<typeof import('../src/themeExtras')>('../src/themeExtras')
  return {
    loadedThemeExtras: () => gate.loaded,
    loadThemeExtras: () =>
      (gate.request ??= new Promise((resolve) => {
        gate.open = () => resolve((gate.loaded = real))
      })),
    provideThemeExtras: () => {},
    hintDefineTheme: () => gate.hints++,
  }
})

const { default: ConfigProvider } =
  await import('../src/components/ConfigProvider/ConfigProvider.vue')

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
const hosts: HTMLElement[] = []
function mount(theme: () => UiTheme | undefined) {
  const host = document.createElement('div')
  document.body.append(host)
  hosts.push(host)
  const app = createApp({
    render: () => h(ConfigProvider, { theme: theme() }, () => h('p', { class: 'content' }, 'Hi')),
  })
  app.mount(host)
  return host
}
const visibility = (host: HTMLElement) =>
  getComputedStyle(host.querySelector('.content')!).visibility
const background = (host: HTMLElement) =>
  getComputedStyle(host.querySelector('.content')!).getPropertyValue('--ui-background').trim()

afterEach(() => {
  for (const host of hosts.splice(0)) host.remove()
})

test('a client-only theme with colours paints nothing until its extras arrive, then paints themed', async () => {
  const host = mount(() => ({ primary: '#e11d48', background: 'rgb(1, 2, 3)' }))
  await nextTick()
  await frame()
  // Held: no default look on screen while the chunk is on its way.
  expect(visibility(host)).toBe('hidden')
  expect(background(host)).not.toBe('rgb(1, 2, 3)')
  // Development points at defineTheme while it waits.
  expect(gate.hints).toBeGreaterThan(0)

  gate.open!()
  await nextTick()
  await nextTick()
  // Shown and themed in the same render.
  expect(visibility(host)).toBe('visible')
  expect(background(host)).toBe('rgb(1, 2, 3)')
})

test('a theme of seeds alone is never held', async () => {
  const host = mount(() => ({ primary: '#e11d48' }))
  await nextTick()
  expect(visibility(host)).toBe('visible')
})

test('once loaded, a later provider renders with its extras at once', async () => {
  // The first test opened the gate; the module is cached.
  const host = mount(() => ({ background: 'rgb(4, 5, 6)' }))
  await nextTick()
  expect(visibility(host)).toBe('visible')
  expect(background(host)).toBe('rgb(4, 5, 6)')
})

test('switching to a theme that needs extras keeps the old theme on screen, never a partial one', async () => {
  // As if the extras had never loaded.
  gate.loaded = undefined
  gate.request = undefined
  const Fresh = ConfigProvider
  const theme = shallowRef<UiTheme>({ primary: 'rgb(10, 20, 30)' })
  const host = document.createElement('div')
  document.body.append(host)
  hosts.push(host)
  createApp({
    render: () => h(Fresh, { theme: theme.value }, () => h('p', { class: 'content' }, 'Hi')),
  }).mount(host)
  await nextTick()
  const primary = () =>
    getComputedStyle(host.querySelector('.content')!).getPropertyValue('--ui-primary').trim()
  const before = primary()
  expect(before).not.toBe('')

  theme.value = { primary: 'rgb(200, 0, 0)', background: 'rgb(7, 8, 9)' }
  await nextTick()
  await frame()
  // Still the old theme, still visible.
  expect(visibility(host)).toBe('visible')
  expect(primary()).toBe(before)

  gate.open!()
  await nextTick()
  await nextTick()
  expect(background(host)).toBe('rgb(7, 8, 9)')
})
