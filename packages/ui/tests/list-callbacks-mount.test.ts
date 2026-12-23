// A list's `onAfterEnter` is per item: mounting the component itself never runs it.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { h } from 'vue'
import SpeedDial from '../src/components/SpeedDial/SpeedDial.vue'

test('SpeedDial mounts with onAfterEnter set, and runs it once per action', async () => {
  const entered = vi.fn((_parts: unknown, { index }: { index: number }) => index)
  const screen = await render(
    () =>
      h(SpeedDial as never, {
        ariaLabel: 'Add',
        items: [{ label: 'One' }, { label: 'Two' }],
        motion: { onAfterEnter: entered },
      }),
    { global: { stubs: { transition: false, 'transition-group': false } } },
  )
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(entered).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Add' }))
  await vi.waitFor(() => expect(entered).toHaveBeenCalledTimes(2), { timeout: 3000 })
  expect(entered.mock.results.map((r) => r.value).sort()).toEqual([0, 1])
})
