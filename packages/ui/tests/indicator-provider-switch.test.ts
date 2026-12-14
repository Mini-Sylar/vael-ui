// A provider's indicator changed at runtime reaches a mounted Tabs, which keeps no watcher for it.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Tabs from '../src/components/Tabs/Tabs.vue'
import type { IndicatorMode } from '../src/composables/useTabIndicator'

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

test('a provider switched to a spring after mount moves the next tab change on it', async () => {
  const mode = shallowRef<IndicatorMode>('glide')
  const active = shallowRef('One')
  const screen = await render(() =>
    h(ConfigProvider as never, { indicator: mode.value }, () =>
      h(Tabs as never, {
        items: ['One', 'Two', 'Three'],
        active: active.value,
        'onUpdate:active': (value: string) => (active.value = value),
      }),
    ),
  )
  const selected = () => document.querySelector<HTMLElement>('.ui-tabs-indicator')!
  await vi.waitFor(() => expect(selected().style.insetInlineStart).not.toBe(''))
  mode.value = { damping: 0.4, response: 0.3 }
  await new Promise((resolve) => setTimeout(resolve, 150))
  await userEvent.click(screen.getByRole('tab', { name: 'Three' }))
  await frame()
  await frame()
  // The spring owns position and size from the first move; only the fade is left to CSS.
  expect(selected().style.transitionProperty).toBe('opacity')
})
