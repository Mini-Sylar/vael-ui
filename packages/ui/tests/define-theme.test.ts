import { expect, test, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'

// The lazy chunk never arrives here: a theme from defineTheme must not need it.
const gate = vi.hoisted(() => ({ loaded: undefined as unknown, requests: 0, hints: 0 }))
vi.mock('../src/themeExtrasLazy', () => ({
  loadedThemeExtras: () => gate.loaded,
  loadThemeExtras: () => (gate.requests++, new Promise(() => {})),
  provideThemeExtras: (module: unknown) => (gate.loaded ??= module),
  hintDefineTheme: () => gate.hints++,
}))

const { defineTheme } = await import('../src/defineTheme')
const { default: ConfigProvider } =
  await import('../src/components/ConfigProvider/ConfigProvider.vue')

test('a theme from defineTheme paints themed on the first render, with nothing to download', async () => {
  const theme = defineTheme({
    background: 'rgb(1, 2, 3)',
    dark: { background: 'rgb(4, 5, 6)' },
    button: { root: { letterSpacing: '0.02em' } },
  })
  const host = document.createElement('div')
  document.body.append(host)
  createApp({
    render: () => h(ConfigProvider, { theme }, () => h('p', { class: 'content' }, 'Hi')),
  }).mount(host)
  await nextTick()
  const content = host.querySelector('.content')!
  expect(getComputedStyle(content).visibility).toBe('visible')
  expect(getComputedStyle(content).getPropertyValue('--ui-background').trim()).toBe('rgb(1, 2, 3)')
  expect(host.querySelector('style[data-ui-style]')!.textContent).toContain('letter-spacing')
  expect(gate.requests).toBe(0)
  expect(gate.hints).toBe(0)
  host.remove()
})

test('defineTheme returns the theme as written', () => {
  const theme = { primary: '#0a7d4f', radius: '0px' }
  expect(defineTheme(theme)).toBe(theme)
})

test('a misspelt key fails type checking, as with satisfies UiTheme', () => {
  // @ts-expect-error `primry` is not a theme key
  defineTheme({ primary: '#0a7d4f', primry: '#0a7d4f' })
  // @ts-expect-error `fill` is not a Button part
  defineTheme({ button: { fill: { color: 'red' } } })
})
