// A Tab we handle ourselves shows the ring, in Safari too, and Option+Tab counts as Tab.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { h } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Popover from '../src/components/Popover/Popover.vue'
import { clickAndFocus, tab } from './utils/keys'

const at = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

test('Dialog: Tab past the last control wraps to the first, with a ring', async () => {
  await render(() =>
    h(
      Dialog as never,
      { open: true, motion: false, title: 'Edit' },
      { default: () => h('button', { 'data-testid': 'save' }, 'Save') },
    ),
  )
  await vi.waitFor(() => expect(at('save')).not.toBeNull())
  // As a click leaves it: focused, no ring.
  await userEvent.click(at('save')!)
  at('save')!.focus()
  await tab()
  const now = document.activeElement!
  expect(now).not.toBe(at('save'))
  expect(now.closest('[role="dialog"]')).not.toBeNull()
  expect(now.matches(':focus-visible')).toBe(true)
})

test('Popover: Option+Tab steps into the panel, with a ring', async () => {
  await render(() => [
    h(
      Popover as never,
      { openOnTriggerClick: true, motion: false },
      {
        trigger: () => h('button', { 'data-testid': 'open' }, 'Open'),
        default: () => h('button', { 'data-testid': 'inside' }, 'Inside'),
      },
    ),
    h('button', 'After'),
  ])
  await clickAndFocus(at('open')!)
  await vi.waitFor(() => expect(at('inside')).not.toBeNull())
  await userEvent.keyboard('{Alt>}{Tab}{/Alt}')
  expect(document.activeElement).toBe(at('inside'))
  expect(at('inside')!.matches(':focus-visible')).toBe(true)
})
