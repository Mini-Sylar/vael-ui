// Props that arrive or change after the first render still work.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import Collapsible from '../src/components/Collapsible/Collapsible.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'
import { caretAnchor, triggerWord } from '../src/composables/menuInput'

test('a Menu whose field is undefined on the first render still opens on its trigger', async () => {
  const field = shallowRef<HTMLElement>()
  await render(
    defineComponent(() => () => [
      h('textarea', { id: 'late', 'aria-label': 'Note' }),
      h(Menu as never, {
        items: [{ label: 'Alex Morgan' }],
        triggerEl: field.value,
        trigger: '@',
        'aria-label': 'People',
      }),
    ]),
  )
  field.value = document.getElementById('late')!
  await nextTick()
  field.value.focus()
  await userEvent.keyboard('@')
  await vi.waitFor(() => expect(document.querySelectorAll('[role="option"]')).toHaveLength(1))
})

test('openOnTriggerHover turned on after mount hovers the triggerEl', async () => {
  const hover = shallowRef(false)
  const open = shallowRef(false)
  const el = shallowRef<HTMLElement | null>(null)
  await render(
    defineComponent(() => () => [
      h('button', { ref: el, id: 'hovered', style: 'margin: 80px' }, 'Name'),
      h(
        Popover as never,
        {
          triggerEl: el.value,
          openOnTriggerHover: hover.value,
          openDelay: 0,
          open: open.value,
          'onUpdate:open': (value: boolean) => (open.value = value),
        },
        { default: () => 'Card' },
      ),
    ]),
  )
  hover.value = true
  await nextTick()
  await userEvent.hover(document.getElementById('hovered')!)
  await vi.waitFor(() => expect(open.value).toBe(true))
})

test('a Collapsible closed from code takes focus only when it was inside', async () => {
  const open = shallowRef(true)
  await render(
    defineComponent(
      () => () =>
        h(
          Collapsible as never,
          { open: open.value, 'onUpdate:open': (value: boolean) => (open.value = value) },
          { trigger: () => h('button', { id: 'toggle' }, 'More'), default: () => h('input') },
        ),
    ),
  )
  ;(document.activeElement as HTMLElement | null)?.blur()
  open.value = false
  await new Promise((resolve) => setTimeout(resolve, 400))
  expect(document.activeElement).toBe(document.body)
  open.value = true
  await new Promise((resolve) => setTimeout(resolve, 400))
  document.querySelector('input')!.focus()
  open.value = false
  await vi.waitFor(() => expect(document.activeElement!.id).toBe('toggle'))
})

function field(tag: 'input' | 'textarea', css: string, value: string) {
  const el = document.createElement(tag)
  el.style.cssText = `position:absolute;left:0;top:0;padding:0;border:0;font:16px monospace;${css}`
  document.body.append(el)
  el.value = value
  el.focus()
  el.setSelectionRange(value.length, value.length)
  return el
}

test('the menu opens at the word in a tall input, centred text and an unwrapped textarea', () => {
  const at = (tag: 'input' | 'textarea', css: string, value: string) => {
    const el = field(tag, css, value)
    const rect = caretAnchor(el)!.getBoundingClientRect()
    el.remove()
    return rect
  }
  const tall = at('input', 'width:300px;height:60px', 'hi @a')
  expect(tall.top + tall.height / 2).toBeCloseTo(30, 0)
  const centred = at('input', 'width:300px;height:20px;text-align:center', 'hi @a')
  expect(centred.left).toBeGreaterThan(140)
  expect(at('textarea', 'width:300px;height:60px;text-align:right', 'hi @a').left).toBeGreaterThan(
    270,
  )
  expect(at('textarea', 'width:100px;height:60px;white-space:pre', 'aaaaaaaaaaaaaaaa @b').top).toBe(
    0,
  )
})

test('a RegExp trigger without `$` finds the word being typed, not the first', () => {
  const el = field('textarea', '', '@a hi @b')
  expect(triggerWord(el, /@(\w*)/)).toMatchObject({ start: 6, query: 'b', prefix: '@' })
  el.remove()
})
