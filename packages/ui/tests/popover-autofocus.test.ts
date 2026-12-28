import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h } from 'vue'
import Button from '../src/components/Button/Button.vue'
import Popover from '../src/components/Popover/Popover.vue'
import PopoverHost from '../src/components/PopoverHost/PopoverHost.vue'
import { openPopover } from '../src/composables/usePopoverService'
import { clickAndFocus } from './utils/keys'

const Form = defineComponent({
  setup: () => () => [h('button', 'Colour'), h('input', { autofocus: true, 'aria-label': 'Name' })],
})

test('openPopover: an [autofocus] field takes focus once the panel shows', async () => {
  await render(() => [
    h(PopoverHost),
    h(
      Button,
      {
        onClick: (e: MouseEvent) =>
          openPopover(Form, { triggerEl: e.currentTarget as HTMLElement }),
      },
      () => 'Tag',
    ),
  ])
  await userEvent.click(page.getByRole('button', { name: 'Tag' }))
  await vi.waitFor(() => expect(document.activeElement).toBe(page.getByLabelText('Name').element()))
})

test('Popover: [autofocus] wins on each open, and nothing moves without it', async () => {
  const screen = await render(() =>
    h(
      Popover,
      { openOnTriggerClick: true },
      {
        trigger: () => h(Button, () => 'Edit'),
        default: () => h(Form),
      },
    ),
  )
  const trigger = screen.getByRole('button', { name: 'Edit' })
  for (let i = 0; i < 2; i++) {
    await userEvent.click(trigger)
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(page.getByLabelText('Name').element()),
    )
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(document.querySelector('input[aria-label="Name"]')).toBeNull())
  }
})

test('Popover: with no [autofocus], focus stays on the trigger', async () => {
  const screen = await render(() =>
    h(
      Popover,
      { openOnTriggerClick: true },
      { trigger: () => h(Button, () => 'Info'), default: () => h('p', 'Details') },
    ),
  )
  await clickAndFocus(screen.getByRole('button', { name: 'Info' }).element())
  await expect.element(page.getByText('Details')).toBeVisible()
  await new Promise((r) => setTimeout(r, 300))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Info' }).element())
})
