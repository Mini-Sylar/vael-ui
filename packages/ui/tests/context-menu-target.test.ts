// While a context menu is open, the element it's for is marked and its row keeps the highlight.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref, withDirectives } from 'vue'
import type { Ref } from 'vue'
import ContextMenu from '../src/components/ContextMenu/ContextMenu.vue'
import { vHoverIndicator } from '../src/directives/vHoverIndicator'
import { tab } from './utils/keys'

type Exposed = { openAt: (x: number, y: number, el?: Element) => Promise<void>; close: () => void }

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!
const lit = () =>
  [...document.querySelectorAll<HTMLElement>('.row[data-indicated]')].map((el) => el.id)
const marked = () => [...document.querySelectorAll('[data-context-open]')].map((el) => el.id)
const menuOpen = () => document.querySelectorAll('[role="menu"]').length

let menu: Exposed
async function mount(group?: string, held?: Ref<boolean>) {
  const list = (name: string) =>
    withDirectives(
      h(
        'ul',
        { style: 'list-style:none;margin:0;padding:0;width:200px' },
        [1, 2, 3].map((n) =>
          h('li', { id: `${name}${n}`, class: 'row', style: 'height:32px' }, [
            h('button', { id: `${name}${n}-button` }, `${name}${n}`),
          ]),
        ),
      ),
      [[vHoverIndicator, { itemSelector: '.row', group }]],
    )
  await render(
    () => [
      list('a'),
      list('b'),
      h(ContextMenu as never, {
        ref: (el: unknown) => (menu = el as Exposed),
        ...(held && { open: held.value, 'onUpdate:open': (now: boolean) => (held.value = now) }),
        items: [
          { label: 'Copy', value: 'copy' },
          { label: 'Paste', value: 'paste' },
        ],
      }),
    ],
    { global: { stubs: { transition: false } } },
  )
}
afterEach(async () => {
  menu?.close()
  await userEvent.unhover(document.body)
})

/** Right-clicks `el`; it opens to the right, so the rows around stay in reach of the pointer. */
async function openFor(el: HTMLElement) {
  const box = el.getBoundingClientRect()
  const open = (event: Event) => {
    event.preventDefault()
    void menu.openAt(box.right + 40, box.top, el)
  }
  el.addEventListener('contextmenu', open, { once: true })
  await userEvent.click(el, { button: 'right' })
  await vi.waitFor(() => expect(menuOpen()).toBe(1))
}

for (const group of [undefined, 'lists'])
  test(`the row keeps its highlight while the pointer is on the menu${group ? ' (grouped lists)' : ''}`, async () => {
    await mount(group)
    await userEvent.hover($('#a2'))
    await vi.waitFor(() => expect(lit()).toEqual(['a2']))
    await openFor($('#a2'))
    expect(marked()).toEqual(['a2'])

    await userEvent.hover($('[role="menuitem"]'))
    await wait(400)
    expect(lit()).toEqual(['a2'])
    // The menu's own rows still highlight.
    expect(document.querySelectorAll('.ui-menu-item[data-indicated]').length).toBe(1)
    // Nor do the rows it passes over take it, in this list or the next.
    await userEvent.hover($('#a1'))
    await userEvent.hover($('#b2'))
    await wait(100)
    expect(lit()).toEqual(['a2'])

    // Closed, the highlight is where the pointer is.
    menu.close()
    await vi.waitFor(() => expect(lit()).toEqual(['b2']))
    expect(marked()).toEqual([])
  })

test('closed with the pointer away from the rows, the highlight goes', async () => {
  await mount()
  await userEvent.hover($('#a2'))
  await openFor($('#a2'))
  await userEvent.hover($('[role="menuitem"]'))
  await userEvent.click($('[role="menuitem"]'))
  await vi.waitFor(() => expect(marked()).toEqual([]))
  await vi.waitFor(() => expect(lit()).toEqual([]))
})

test('reopened for another row, the mark and the highlight move to it, and so does focus', async () => {
  await mount()
  await userEvent.hover($('#a1'))
  await openFor($('#a1-button'))
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('menuitem'))
  await openFor($('#a3-button'))
  await wait(50)
  expect(marked()).toEqual(['a3-button'])
  expect(lit()).toEqual(['a3'])
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('menuitem'))
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('a3-button'))
  expect(marked()).toEqual([])
})

test('from the keyboard, the focused row stays highlighted through opening and closing', async () => {
  await mount()
  await userEvent.unhover(document.body)
  for (let i = 0; i < 5 && document.activeElement?.id !== 'a1-button'; i++) await tab()
  await vi.waitFor(() => expect(lit()).toEqual(['a1']))
  const box = $('#a1-button').getBoundingClientRect()
  await menu.openAt(box.right + 40, box.top, $('#a1-button'))
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('menuitem'))
  await wait(100)
  expect(lit()).toEqual(['a1'])
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(marked()).toEqual([]))
  expect(document.activeElement?.id).toBe('a1-button')
  expect(lit()).toEqual(['a1'])
})

test('with v-model:open the row is marked too, and so is the next one it opens for', async () => {
  const held = ref(false)
  await mount(undefined, held)
  await userEvent.hover($('#a1'))
  await openFor($('#a1'))
  await vi.waitFor(() => expect(marked()).toEqual(['a1']))
  await userEvent.hover($('[role="menuitem"]'))
  await wait(100)
  expect(lit()).toEqual(['a1'])
  await openFor($('#a3'))
  await vi.waitFor(() => expect(marked()).toEqual(['a3']))
  expect(lit()).toEqual(['a3'])
  held.value = false
  await vi.waitFor(() => expect(marked()).toEqual([]))
})
