import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { defineComponent, effectScope, h, shallowRef } from 'vue'
import { render } from 'vitest-browser-vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import { useColorScheme } from '../src/composables/useColorScheme'

// Its own file: one call per document owns `theme-color`.
const metas = ['(prefers-color-scheme: light)', '(prefers-color-scheme: dark)'].map((media) => {
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  meta.media = media
  meta.content = '#123456'
  document.head.append(meta)
  return meta
})
// The test renderer stubs <Transition>: let the backdrop fade.
const STUBS = { global: { stubs: { transition: false } } }
const content = () => metas[0]!.content

const open = shallowRef(false)
const top = shallowRef('#ffffff')
const seen: string[] = []
new MutationObserver(() => seen.push(content())).observe(metas[0]!, { attributes: true })

const App = defineComponent({
  setup() {
    useColorScheme({ themeColor: top })
    // A section's own scheme never takes the page's status bar.
    useColorScheme({ local: true, themeColor: '#ff0000' })
    return () =>
      h(Dialog as never, {
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
        ariaLabel: 'Settings',
      })
  },
})

test('theme-color follows the colour given, on every scheme meta', async () => {
  seen.length = 0
  await render(App, STUBS)
  await vi.waitFor(() => expect(content()).toBe('rgb(255 255 255)'))
  // No flash: the first value written is the one it rests on.
  expect(seen).toEqual(['rgb(255 255 255)'])
  expect(metas[1]!.content).toBe('rgb(255 255 255)')

  top.value = 'oklch(0.2 0 0)'
  // oklch, read as the browser paints it.
  await vi.waitFor(() => expect(content()).toBe('rgb(22 22 22)'))
  top.value = '#ffffff'
  await vi.waitFor(() => expect(content()).toBe('rgb(255 255 255)'))
})

test('a modal backdrop darkens it as it fades, and it fades back when the dialog closes', async () => {
  await render(App, STUBS)
  await vi.waitFor(() => expect(content()).toBe('rgb(255 255 255)'))
  seen.length = 0
  open.value = true
  // The backdrop's 40% black over white.
  await vi.waitFor(() => expect(content()).toBe('rgb(153 153 153)'))
  const greys = seen.map((value) => Number(/\d+/.exec(value)![0]))
  expect(greys.some((grey) => grey > 153 && grey < 255)).toBe(true)

  seen.length = 0
  open.value = false
  await vi.waitFor(() => expect(content()).toBe('rgb(255 255 255)'))
  const back = seen.map((value) => Number(/\d+/.exec(value)![0]))
  expect(back.some((grey) => grey > 153 && grey < 255)).toBe(true)
})

test('a store made outside any component (in main.ts, a router guard) keeps it too', async () => {
  const store = effectScope(true)
  store.run(() => useColorScheme({ themeColor: '#000000' }))
  await vi.waitFor(() => expect(content()).toBe('rgb(0 0 0)'))
  store.stop()
})
