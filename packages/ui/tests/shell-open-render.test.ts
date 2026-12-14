// Opening a popover re-renders its panel, not the lazy shell around it, unless the trigger reads `open`.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import Tooltip from '../src/components/Tooltip/Tooltip.vue'

type Shell = { $: { u: (() => void)[] | null } }

const cases: [string, unknown, Record<string, unknown>, string][] = [
  ['Popover', Popover, { openOnTriggerClick: true }, '.ui-popover-panel'],
]

for (const [name, component, props, panel] of cases) {
  test(`a second open of a ${name} doesn't re-render the shell`, async () => {
    const shell = shallowRef<Shell>()
    await render(() =>
      h(
        component as never,
        { ref: shell, motion: false, ...props },
        {
          trigger: () => h('button', { type: 'button', 'data-t': '' }, 'Open'),
          default: () => 'Body',
        },
      ),
    )
    const trigger = document.querySelector<HTMLElement>('[data-t]')!
    const toggle = async (shown: boolean) => {
      trigger.click()
      await vi.waitFor(() => expect(!!document.querySelector(panel)).toBe(shown))
      await nextTick()
    }
    await toggle(true)
    await toggle(false)
    let renders = 0
    ;(shell.value!.$.u ??= []).push(() => renders++)
    await toggle(true)
    await toggle(false)
    expect(renders).toBe(0)
  })

  test(`a ${name} trigger that reads open still follows it`, async () => {
    await render(() =>
      h(
        component as never,
        { motion: false, ...props },
        {
          trigger: ({ open }: { open: boolean }) =>
            h('button', { type: 'button', 'data-t': '' }, open ? 'Shown' : 'Hidden'),
          default: () => 'Body',
        },
      ),
    )
    const trigger = document.querySelector<HTMLElement>('[data-t]')!
    expect(trigger.textContent).toBe('Hidden')
    trigger.click()
    await vi.waitFor(() => expect(trigger.textContent).toBe('Shown'))
  })
}

test('a tooltip trigger that reads open still follows it', async () => {
  const open = shallowRef(false)
  await render(() =>
    h(
      Tooltip as never,
      {
        content: 'Tip',
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
        motion: false,
      },
      {
        trigger: ({ open: shown }: { open: boolean }) =>
          h('button', { type: 'button', 'data-t': '' }, shown ? 'Shown' : 'Hidden'),
      },
    ),
  )
  const trigger = document.querySelector<HTMLElement>('[data-t]')!
  open.value = true
  await vi.waitFor(() => expect(trigger.textContent).toBe('Shown'))
})
