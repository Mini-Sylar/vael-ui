// Popover, openPopover and Tooltip opened at a rect (a Range on a word), as Menu already can.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import PopoverHost from '../src/components/PopoverHost/PopoverHost.vue'
import Tooltip from '../src/components/Tooltip/Tooltip.vue'
import { openPopover } from '../src/composables/usePopoverService'

afterEach(() => {
  document.body.innerHTML = ''
})

// An editor that scrolls, with a word far enough down to scroll it.
function editor() {
  const scroller = document.createElement('div')
  scroller.style.cssText =
    'position:fixed;top:40px;left:40px;width:320px;height:200px;overflow:auto'
  scroller.innerHTML =
    '<div contenteditable="true" class="editor" style="height:800px;padding-top:60px">let <span class="word">answer</span> = 42</div>'
  document.body.append(scroller)
  const word = scroller.querySelector('.word')!.firstChild!
  const range = document.createRange()
  range.setStart(word, 0)
  range.setEnd(word, 6)
  return { scroller, range, editor: scroller.querySelector<HTMLElement>('.editor')! }
}

const panel = () => document.querySelector<HTMLElement>('.ui-popover-positioner')
const tooltip = () => document.querySelector<HTMLElement>('.ui-tooltip-positioner')
const top = (el: HTMLElement | null) => el!.getBoundingClientRect().top

test('a Popover opens under a word, keeps focus in the editor and follows its scroll', async () => {
  const { scroller, range, editor: field } = editor()
  field.focus()
  const open = ref(true)
  const App = defineComponent(
    () => () =>
      h(
        Popover as never,
        {
          open: open.value,
          'onUpdate:open': (value: boolean) => (open.value = value),
          triggerEl: range,
          side: 'bottom',
          motion: false,
          'aria-label': 'Preview',
        },
        () => h('img', { alt: 'answer', width: 40, height: 40 }),
      ),
  )
  render(App)
  const word = range.getBoundingClientRect()
  await vi.waitFor(() => expect(panel()?.style.visibility).toBe('visible'))
  expect(top(panel())).toBeCloseTo(word.bottom + 8, 0)
  expect(document.activeElement).toBe(field)

  scroller.scrollTop = 30
  await vi.waitFor(() => expect(top(panel())).toBeCloseTo(word.bottom + 8 - 30, 0))

  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(open.value).toBe(false))
  expect(document.activeElement).toBe(field)
})

test('openPopover takes a rect too', async () => {
  const { range, editor: field } = editor()
  field.focus()
  render(PopoverHost)
  const Preview = defineComponent(() => () => h('p', 'answer: number'))
  const handle = openPopover(Preview, { triggerEl: range, motion: false })
  await vi.waitFor(() => expect(panel()?.style.visibility).toBe('visible'))
  expect(top(panel())).toBeCloseTo(range.getBoundingClientRect().bottom + 8, 0)
  expect(document.activeElement).toBe(field)
  handle.close()
})

test('a Tooltip opens above a word you point it at', async () => {
  const { range } = editor()
  const App = defineComponent(
    () => () =>
      h(Tooltip as never, { open: true, triggerEl: range, motion: false }, () => 'const answer'),
  )
  render(App)
  await vi.waitFor(() => expect(tooltip()?.style.visibility).toBe('visible'))
  const box = tooltip()!.getBoundingClientRect()
  expect(box.bottom).toBeCloseTo(range.getBoundingClientRect().top - 8, 0)
})

test('a Popover on a Range stays put while the text under it is rewritten, then follows the new one', async () => {
  const { range, editor: field } = editor()
  const at = shallowRef(range)
  render(
    defineComponent(
      () => () =>
        h(
          Popover as never,
          { open: true, triggerEl: at.value, side: 'top', motion: false, 'aria-label': 'Format' },
          () => 'Tools',
        ),
    ),
  )
  await vi.waitFor(() => expect(panel()?.style.visibility).toBe('visible'))
  const before = panel()!.getBoundingClientRect()
  const seen = new Set<string>()
  const watching = setInterval(() => {
    const { x, y } = panel()!.getBoundingClientRect()
    seen.add(`${Math.round(x)},${Math.round(y)}`)
  }, 4)

  // Bold, as an editor does it: the picked text is replaced, and the old Range has no box.
  const word = field.querySelector('.word')!
  word.replaceWith(Object.assign(document.createElement('b'), { textContent: 'answer' }))
  expect(range.getClientRects().length).toBe(0)
  window.dispatchEvent(new Event('resize'))
  await new Promise((done) => setTimeout(done, 120))
  expect([...seen]).toEqual([`${Math.round(before.x)},${Math.round(before.y)}`])

  const next = document.createRange()
  next.selectNodeContents(field.querySelector('b')!)
  at.value = next
  await nextTick()
  await vi.waitFor(() =>
    expect(panel()!.getBoundingClientRect().bottom).toBeCloseTo(
      next.getBoundingClientRect().top - 8,
      0,
    ),
  )
  clearInterval(watching)
})
