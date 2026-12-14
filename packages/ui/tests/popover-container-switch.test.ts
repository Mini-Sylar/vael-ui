import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import Button from '../src/components/Button/Button.vue'

test('a container changed after mounting is where the panel opens, made a positioning context', async () => {
  const first = document.createElement('div')
  const second = document.createElement('div')
  document.body.append(first, second)
  const container = shallowRef<HTMLElement>(first)
  const open = shallowRef(false)
  await render(() =>
    h(
      Popover as never,
      {
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
        container: container.value,
        openOnTriggerClick: true,
      },
      { trigger: () => h(Button as never, null, () => 'Open'), default: () => 'Panel' },
    ),
  )
  container.value = second
  await vi.waitFor(() => expect(second.style.position).toBe('relative'))
  open.value = true
  await vi.waitFor(() => expect(second.querySelector('.ui-popover-panel')).not.toBeNull())
  expect(first.querySelector('.ui-popover-panel')).toBeNull()
  first.remove()
  second.remove()
})
