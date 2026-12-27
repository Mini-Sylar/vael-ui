import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { h, nextTick, shallowRef } from 'vue'
import { render } from 'vitest-browser-vue'
import Button from '../src/components/Button/Button.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { useColorScheme } from '../src/composables/useColorScheme'

// The page's own listener is installed by the first provider, so the stand-in goes in first.
const system = new EventTarget()
const realMatchMedia = window.matchMedia.bind(window)
window.matchMedia = ((query: string) =>
  query === '(prefers-color-scheme: dark)'
    ? Object.assign(system, { matches: false, media: query })
    : realMatchMedia(query)) as typeof window.matchMedia

const frames = async (n: number) => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}
// Colour transitions running on the button (its fill is drawn by ::before).
const fading = (el: Element) =>
  el
    .getAnimations({ subtree: true })
    .filter((a) => a instanceof CSSTransition && /color/.test(a.transitionProperty)).length

afterEach(() => {
  delete document.documentElement.dataset.theme
})

async function mountButton(
  theme = shallowRef<object | undefined>(),
  scheme = shallowRef<'light' | 'dark'>('light'),
) {
  const screen = await render({
    render: () =>
      h(ConfigProvider, { theme: theme.value as never, colorScheme: scheme.value }, () =>
        h(Button, { 'data-testid': 'b' }, () => 'Save'),
      ),
  })
  const el = screen.getByTestId('b').element() as HTMLElement
  // A pointer left over it by earlier tests would show the hover fill instead of the theme's.
  el.style.pointerEvents = 'none'
  await frames(3)
  return { el, theme, scheme }
}

test('a provider scheme flip lands at once: no colour fade starts', async () => {
  const { el, scheme } = await mountButton()
  scheme.value = 'dark'
  await nextTick()
  await frames(1)
  expect(fading(el)).toBe(0)
})

test('a theme swap lands at once, and colours fade again once it has painted', async () => {
  const { el, theme } = await mountButton()
  theme.value = { primary: '#0a7d4f' }
  await nextTick()
  await frames(1)
  expect(fading(el)).toBe(0)
  // A loaded run can land the theme later than a few frames: wait for it and the hold's end.
  await expect.poll(() => getComputedStyle(el, '::before').backgroundColor).toBe('rgb(10, 125, 79)')
  await expect.poll(() => document.querySelector('[data-ui-switching]')).toBeNull()
  // Not a switch: a colour changed under the provider, so it fades as before.
  el.parentElement!.style.setProperty('--ui-primary', 'rgb(200, 0, 0)')
  // Read at once: a slow frame could outlast the fade itself.
  void getComputedStyle(el, '::before').backgroundColor
  expect(fading(el)).toBeGreaterThan(0)
})

test('movement keeps its timing while colours land at once', async () => {
  const { el, scheme } = await mountButton()
  scheme.value = 'dark'
  await nextTick()
  const fill = getComputedStyle(el, '::before')
  const durations = fill.transitionDuration.split(', ')
  const properties = fill.transitionProperty.split(', ')
  expect(durations[properties.indexOf('background-color')]).toBe('0s')
  expect(durations[properties.indexOf('scale')]).not.toBe('0s')
})

test("the page's switch, from the composable or the system, lands at once", async () => {
  let scheme!: ReturnType<typeof useColorScheme>
  const screen = await render({
    setup() {
      scheme = useColorScheme()
      return () => h(ConfigProvider, null, () => h(Button, { 'data-testid': 'b' }, () => 'Save'))
    },
  })
  await frames(3)
  const el = screen.getByTestId('b').element()
  await scheme.setMode('dark', { motion: false })
  await frames(1)
  expect(fading(el)).toBe(0)
  await frames(3)
  expect(document.documentElement.hasAttribute('data-ui-switching')).toBe(false)
  system.dispatchEvent(new Event('change'))
  expect(document.documentElement.hasAttribute('data-ui-switching')).toBe(true)
})

test('a data-theme the app sets on <html> itself lands at once too', async () => {
  await mountButton()
  const root = document.documentElement
  await frames(3)
  root.dataset.theme = 'dark'
  // Observed before the frame renders: its colour fades are held for it.
  await Promise.resolve()
  expect(root.hasAttribute('data-ui-switching')).toBe(true)
  await frames(3)
  expect(root.hasAttribute('data-ui-switching')).toBe(false)
})

test('a switch that animates gives colour fades back once it is over, not mid-way', async () => {
  let api: ReturnType<typeof useColorScheme> | undefined
  await render({
    setup() {
      api = useColorScheme()
      return () => null
    },
  })
  const root = document.documentElement
  api!.setMode('light')
  await frames(3)
  const { ready, finished } = api!.setMode('dark', { from: { x: 5, y: 5 }, duration: 250 })
  await ready
  await frames(5)
  expect(root.dataset.theme).toBe('dark')
  expect(root.hasAttribute('data-ui-switching')).toBe(true)
  await finished
  await frames(4)
  expect(root.hasAttribute('data-ui-switching')).toBe(false)
})
