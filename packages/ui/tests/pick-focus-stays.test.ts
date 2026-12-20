// A pick handler that moves focus elsewhere keeps it there: the closing picker doesn't take it back.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref } from 'vue'
import Select from '../src/components/Select/Select.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'
import DatePicker from '../src/components/DatePicker/DatePicker.vue'
import { settled } from '../src/motion'

afterEach(() => {
  document.body.innerHTML = ''
})
const frames = (n: number) =>
  new Promise<void>((r) => {
    const s = () => (n-- ? requestAnimationFrame(s) : r())
    s()
  })
const title = () => document.querySelector<HTMLInputElement>('#title')!

test('Menu, by pointer', async () => {
  await render({
    setup: () => () => [
      h('input', { id: 'title' }),
      h(
        Menu as never,
        { items: [{ label: 'A' }, { label: 'B' }], onSelect: () => title().focus() },
        { trigger: () => h('button', { id: 't' }, 'P') },
      ),
    ],
  })
  await userEvent.click(document.querySelector('#t')!)
  await frames(3)
  await userEvent.click([...document.querySelectorAll<HTMLElement>('[role=menuitem]')][1]!)
  await settled()
  await frames(10)
  expect(document.activeElement?.id).toBe('title')
})
test('Menu, by keyboard', async () => {
  await render({
    setup: () => () => [
      h('input', { id: 'title' }),
      h(
        Menu as never,
        { items: [{ label: 'A' }, { label: 'B' }], onSelect: () => title().focus() },
        { trigger: () => h('button', { id: 't' }, 'P') },
      ),
    ],
  })
  document.querySelector<HTMLElement>('#t')!.focus()
  await userEvent.keyboard('{Enter}')
  await frames(3)
  await userEvent.keyboard('{Enter}')
  await settled()
  await frames(10)
  expect(document.activeElement?.id).toBe('title')
})
test('Select, by pointer', async () => {
  const v = ref<string | null>(null)
  await render({
    setup: () => () => [
      h('input', { id: 'title' }),
      h(Select as never, {
        items: [
          { value: 'a', label: 'Alex' },
          { value: 'b', label: 'Sam' },
        ],
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => {
          v.value = x
          title().focus()
        },
      }),
    ],
  })
  await userEvent.click(document.querySelector('[role=combobox]')!)
  await frames(3)
  await userEvent.click([...document.querySelectorAll<HTMLElement>('[role=option]')][1]!)
  await settled()
  await frames(10)
  expect(document.activeElement?.id).toBe('title')
})
test('Select, by keyboard', async () => {
  const v = ref<string | null>(null)
  await render({
    setup: () => () => [
      h('input', { id: 'title' }),
      h(Select as never, {
        items: [
          { value: 'a', label: 'Alex' },
          { value: 'b', label: 'Sam' },
        ],
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => {
          v.value = x
          title().focus()
        },
      }),
    ],
  })
  document.querySelector<HTMLElement>('[role=combobox]')!.focus()
  await userEvent.keyboard('{Enter}')
  await frames(3)
  await userEvent.keyboard('{ArrowDown}{Enter}')
  await settled()
  await frames(10)
  expect(document.activeElement?.id).toBe('title')
})
test('Popover closed from a button inside', async () => {
  const open = ref(false)
  await render({
    setup: () => () => [
      h('input', { id: 'title' }),
      h(
        Popover as never,
        {
          openOnTriggerClick: true,
          open: open.value,
          'onUpdate:open': (o: boolean) => (open.value = o),
        },
        {
          trigger: () => h('button', { id: 't' }, 'P'),
          default: () =>
            h(
              'button',
              {
                id: 'pick',
                onClick: () => {
                  open.value = false
                  title().focus()
                },
              },
              'pick',
            ),
        },
      ),
    ],
  })
  await userEvent.click(document.querySelector('#t')!)
  await frames(3)
  await userEvent.click(document.querySelector('#pick')!)
  await settled()
  await frames(10)
  expect(document.activeElement?.id).toBe('title')
})
test('DatePicker', async () => {
  const v = ref<Date | null>(null)
  await render({
    setup: () => () => [
      h('input', { id: 'title' }),
      h(DatePicker as never, {
        modelValue: v.value,
        'onUpdate:modelValue': (x: Date) => {
          v.value = x
          title().focus()
        },
      }),
    ],
  })
  await userEvent.click(
    [...document.querySelectorAll<HTMLElement>('input')].find((i) => i.id !== 'title')!,
  )
  await frames(10)
  const day = [...document.querySelectorAll<HTMLElement>('[role=gridcell]')].find(
    (c) => c.textContent?.trim() === '15',
  )
  await userEvent.click(day!)
  await settled()
  await frames(10)
  expect(document.activeElement?.id).toBe('title')
})
