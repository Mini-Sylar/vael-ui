// A step that takes the focused button away with it: focus stays in the overlay, not on the page.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import type { Component } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Popover from '../src/components/Popover/Popover.vue'
import { settled } from '../src/motion'

const press = async (step: { value: string }, to: string) => {
  document.querySelector<HTMLElement>('.view button')!.focus()
  step.value = to
  await nextTick()
  await settled()
  await new Promise((done) => setTimeout(done, 60))
}

async function open(overlay: Component, swap: 'sync' | 'wait', motion = true) {
  const step = shallowRef('list')
  await render(
    () =>
      h(ConfigProvider, { motion }, () =>
        h(
          overlay,
          {
            ...((overlay as unknown) === Dialog ? { open: true } : { openOnTriggerClick: true }),
            'aria-label': 'Share',
            motion: { swap },
          },
          {
            trigger: () => h('button', { class: 'opens' }, 'Share'),
            default: () =>
              h(
                'div',
                { key: step.value, class: 'view' },
                step.value === 'field'
                  ? [h('button', 'First'), h('input', { autofocus: '' })]
                  : [h('button', step.value)],
              ),
          },
        ),
      ),
    { global: { stubs: { transition: false } } },
  )
  document.querySelector<HTMLElement>('.opens')?.click()
  await nextTick()
  await settled()
  return step
}

for (const [name, overlay] of [
  ['Dialog', Dialog],
  ['Popover', Popover],
] as unknown as [string, Component][])
  for (const swap of ['sync', 'wait'] as const) {
    test(`${name}, ${swap}: it takes the focus the old view had`, async () => {
      const step = await open(overlay, swap)
      await press(step, 'link')
      expect(document.activeElement).not.toBe(document.body)
      expect(document.activeElement!.textContent).toContain('link')
      expect(document.activeElement!.closest('.view, .ui-dialog')).toBeTruthy()
    })

    test(`${name}, ${swap}: an [autofocus] field takes it first`, async () => {
      const step = await open(overlay, swap)
      await press(step, 'field')
      expect(document.activeElement?.tagName).toBe('INPUT')
    })
  }

test('motion off: the same', async () => {
  const step = await open(Dialog as unknown as Component, 'sync', false)
  await press(step, 'link')
  expect(document.activeElement!.querySelector('.view')?.textContent).toBe('link')
})

test('focus outside the old view stays where it is', async () => {
  const step = await open(Dialog as unknown as Component, 'sync')
  const close = document.querySelector<HTMLElement>('.ui-dialog-close')!
  close.focus()
  step.value = 'link'
  await nextTick()
  await settled()
  expect(document.activeElement).toBe(close)
})
