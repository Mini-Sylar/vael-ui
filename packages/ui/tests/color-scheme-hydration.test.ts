import { afterEach, expect, test, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import { useColorScheme } from '../src/composables/useColorScheme'

let host: HTMLElement | undefined
afterEach(() => {
  host?.remove()
  delete document.documentElement.dataset.theme
  vi.restoreAllMocks()
})

test('hydrates on what the server rendered, then shows the real scheme', async () => {
  let api!: ReturnType<typeof useColorScheme>
  const renders: string[] = []
  const Toggle = defineComponent(() => {
    api = useColorScheme({ persist: { get: () => 'dark', set: () => {} } })
    return () => {
      renders.push(api.resolvedMode.value)
      return h('button', { 'aria-pressed': api.resolvedMode.value === 'dark' }, api.mode.value)
    }
  })
  host = document.createElement('div')
  // What a server renders with no choice given: light.
  host.innerHTML =
    '<button aria-pressed="false">system</button><button aria-pressed="false">system</button>'
  document.body.append(host)
  const button = host.querySelector('button')!
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

  // One already on the page has the shared state dark before the other hydrates.
  const first = document.createElement('div')
  first.append(host.lastElementChild!)
  const one = createSSRApp(Toggle)
  one.mount(first)
  await nextTick()
  expect(first.firstElementChild!.getAttribute('aria-pressed')).toBe('true')

  renders.length = 0
  const two = createSSRApp(Toggle)
  two.mount(host)
  expect(renders[0]).toBe('light')
  await nextTick()
  expect(host.querySelector('button')).toBe(button)
  expect(button.getAttribute('aria-pressed')).toBe('true')
  expect(button.textContent).toBe('dark')
  expect([...error.mock.calls, ...warn.mock.calls].flat().join(' ')).not.toMatch(/hydrat/i)

  api.setMode('light')
  await nextTick()
  expect(button.getAttribute('aria-pressed')).toBe('false')
  api.setMode('system')
  one.unmount()
  two.unmount()
})
