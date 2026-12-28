// A custom `motion` the bundled engine can't play needs the runtime: fetched as the overlay mounts,
// or its first open waits for it, held unseen, with whatever it covers already gone.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'

const fetched = () =>
  performance.getEntriesByType('resource').some(({ name }) => /motion\/runner\.ts/.test(name))

test('a closed overlay fetches the runtime its motion needs, and only then', async () => {
  const plain = [Dialog, Popover, Menu].flatMap((each) =>
    [undefined, false, { spring: 'gentle' }, { initial: { panel: { opacity: 0, y: 8 } } }].map(
      (motion) => h(each as never, { open: false, items: [], motion }),
    ),
  )
  await render(() => plain)
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(fetched()).toBe(false)
  await render(() => h(Dialog as never, { open: false, motion: { enter: () => {} } }))
  await vi.waitFor(() => expect(fetched()).toBe(true))
})
