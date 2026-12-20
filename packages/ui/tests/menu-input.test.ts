// Menu driven from a field (`input`): an @-mention or `/` command list.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'
import type { MenuItemData } from '../src/components/Menu/Menu.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

const people: MenuItemData[] = [
  { label: 'Alex Morgan', value: 'alex' },
  { label: 'Sam Taylor', value: 'sam' },
  { label: 'Jordan Lee', value: 'jordan' },
]

function mount(options: { editable?: boolean; caret?: boolean; history?: boolean } = {}) {
  const picked: MenuItemData[] = []
  const open = ref(true)
  const items = shallowRef(people)
  const editorKeys: string[] = []
  const App = defineComponent(() => {
    const field = shallowRef<HTMLElement | null>(null)
    const caret = { getBoundingClientRect: () => new DOMRect(200, 100, 0, 16) }
    return () => [
      options.editable
        ? h('div', {
            ref: field,
            contenteditable: 'true',
            class: 'field',
            onKeydown: (event: KeyboardEvent) => editorKeys.push(event.key),
          })
        : h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
      h(Menu as never, {
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
        items: items.value,
        input: field.value,
        triggerEl: options.caret ? caret : undefined,
        closeOnHistoryBack: options.history,
        'aria-label': 'People',
        motion: false,
        onSelect: (item: MenuItemData) => picked.push(item),
      }),
    ]
  })
  render(App)
  return { picked, open, items, editorKeys }
}

const fieldEl = () =>
  document.querySelector<HTMLElement>('.field textarea, [contenteditable].field')!
const options = () => [
  ...document.querySelectorAll<HTMLElement>('[role="listbox"] [role="option"]'),
]
const activeLabel = () =>
  document
    .getElementById(fieldEl().getAttribute('aria-activedescendant') ?? '')
    ?.textContent?.trim()

test('the field keeps focus and names the first option; the list reads as a listbox', async () => {
  mount()
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await vi.waitFor(() => expect(activeLabel()).toBe('Alex Morgan'))
  expect(document.activeElement).toBe(fieldEl())
  const list = document.querySelector('[role="listbox"]')!
  expect(fieldEl().getAttribute('aria-controls')).toBe(list.id)
  expect(fieldEl().getAttribute('aria-autocomplete')).toBe('list')
  expect(list.getAttribute('aria-label')).toBe('People')
  expect(options()[0]!.getAttribute('aria-selected')).toBe('true')
})

test('arrows move the active option, Enter picks it and closes, and the field is left as it was', async () => {
  const { picked, open } = mount()
  fieldEl().focus()
  await vi.waitFor(() => expect(activeLabel()).toBe('Alex Morgan'))
  await userEvent.keyboard('{ArrowDown}')
  expect(activeLabel()).toBe('Sam Taylor')
  await userEvent.keyboard('{ArrowUp}{ArrowUp}')
  expect(activeLabel()).toBe('Jordan Lee')
  await userEvent.keyboard('{Enter}')
  expect(picked.map((p) => p.value)).toEqual(['jordan'])
  await vi.waitFor(() => expect(open.value).toBe(false))
  expect((fieldEl() as HTMLTextAreaElement).value).toBe('')
  expect(document.activeElement).toBe(fieldEl())
  for (const name of ['aria-controls', 'aria-autocomplete', 'aria-activedescendant'])
    expect(fieldEl().hasAttribute(name)).toBe(false)
})

test('letters and the other keys stay with the field', async () => {
  mount()
  fieldEl().focus()
  await vi.waitFor(() => expect(activeLabel()).toBe('Alex Morgan'))
  await userEvent.keyboard('sa')
  expect((fieldEl() as HTMLTextAreaElement).value).toBe('sa')
  expect(activeLabel()).toBe('Alex Morgan')
})

test('a click picks an option without taking focus from the field', async () => {
  const { picked } = mount()
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await userEvent.click(options()[1]!)
  expect(picked.map((p) => p.value)).toEqual(['sam'])
  expect(document.activeElement).toBe(fieldEl())
})

test('the pointer moves the active option, so Enter picks what it points at', async () => {
  const { picked } = mount()
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await userEvent.hover(options()[2]!)
  await vi.waitFor(() => expect(activeLabel()).toBe('Jordan Lee'))
  await userEvent.keyboard('{Enter}')
  expect(picked.map((p) => p.value)).toEqual(['jordan'])
})

test('new items while open start again from the first match', async () => {
  const { items } = mount()
  fieldEl().focus()
  await vi.waitFor(() => expect(activeLabel()).toBe('Alex Morgan'))
  await userEvent.keyboard('{ArrowDown}')
  items.value = [people[2]!, people[1]!]
  await vi.waitFor(() => expect(activeLabel()).toBe('Jordan Lee'))
})

test("an editor's own key handling doesn't see the keys the list used", async () => {
  const { editorKeys, picked } = mount({ editable: true })
  fieldEl().focus()
  await vi.waitFor(() => expect(activeLabel()).toBe('Alex Morgan'))
  await userEvent.keyboard('{ArrowDown}{Enter}')
  expect(picked.map((p) => p.value)).toEqual(['sam'])
  expect(editorKeys).toEqual([])
  await userEvent.keyboard('x')
  expect(editorKeys).toEqual(['x'])
})

test('a rect for triggerEl places the panel at it', async () => {
  mount({ caret: true })
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await nextTick()
  await vi.waitFor(() => {
    const panel = document.querySelector('.ui-menu-panel')!.getBoundingClientRect()
    expect(Math.round(panel.left)).toBe(200)
    expect(panel.top).toBeGreaterThan(116)
    expect(panel.top).toBeLessThan(130)
  })
})

test('with nothing to show, the arrows move the caret as usual', async () => {
  const { items } = mount()
  items.value = []
  fieldEl().focus()
  await userEvent.keyboard('ab{ArrowLeft}c')
  expect((fieldEl() as HTMLTextAreaElement).value).toBe('acb')
})

test('keys typed as it first opens already move the rows', async () => {
  const picked: MenuItemData[] = []
  const App = defineComponent(() => {
    const field = shallowRef<HTMLElement | null>(null)
    const open = ref(false)
    return () => [
      h(Textarea, {
        ref: field,
        class: 'field',
        'aria-label': 'Note',
        onInput: () => (open.value = true),
      }),
      h(Menu as never, {
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
        items: people,
        input: field.value,
        'aria-label': 'People',
        onSelect: (item: MenuItemData) => picked.push(item),
      }),
    ]
  })
  render(App)
  // Menu fetches the input chunk at setup; an app has it long before anyone types.
  await import('../src/composables/menuInput')
  fieldEl().focus()
  await userEvent.keyboard('@{ArrowDown}{Enter}')
  await vi.waitFor(() => expect(picked.map((p) => p.value)).toEqual(['sam']))
})

test('Tab picks the active option too, and Shift+Tab is left alone', async () => {
  const { picked } = mount()
  fieldEl().focus()
  await vi.waitFor(() => expect(activeLabel()).toBe('Alex Morgan'))
  await userEvent.keyboard('{ArrowDown}{Tab}')
  expect(picked.map((p) => p.value)).toEqual(['sam'])
  expect(document.activeElement).toBe(fieldEl())
})

test('closed by the app while typing goes on, its history entry goes too', async () => {
  history.replaceState({ page: 'notes' }, '')
  const { open } = mount({ history: true })
  fieldEl().focus()
  await vi.waitFor(() => expect(history.state?.__uiDialog).toBeTruthy())
  // The keyboard went down: the app puts the list away, focus still in the field.
  open.value = false
  await vi.waitFor(() => expect(history.state?.page).toBe('notes'))
})

test('filtered while open, the list keeps its side and the edge at the text', async () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ label: `Person ${i}`, value: `p${i}` }))
  const items = shallowRef<MenuItemData[]>(many)
  const field = shallowRef<HTMLElement | null>(null)
  // A caret near the bottom: eight rows only fit above it.
  const caret = { getBoundingClientRect: () => new DOMRect(200, innerHeight - 140, 0, 16) }
  const App = defineComponent(() => () => [
    h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
    h(Menu as never, {
      open: true,
      items: items.value,
      input: field.value,
      triggerEl: caret,
      'aria-label': 'People',
      motion: false,
    }),
  ])
  render(App)
  fieldEl().focus()
  const list = () => document.querySelector('[role="listbox"]')!.getBoundingClientRect()
  await vi.waitFor(() => expect(list().bottom).toBeLessThan(innerHeight - 140))
  const bottom = list().bottom
  // Two rows would fit below too; it stays where it is.
  items.value = many.slice(0, 2)
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(list().bottom).toBeCloseTo(bottom, 0)
  items.value = many.slice(0, 6)
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(list().bottom).toBeCloseTo(bottom, 0)
})

test('nothing found says so, and the field hears it', async () => {
  const { items } = mount()
  fieldEl().focus()
  const status = () => document.querySelector('.ui-menu-panel [role="status"]')
  const line = () => document.querySelector('.ui-menu-body .ui-menu-empty')
  await vi.waitFor(() => expect(status()).not.toBeNull())
  expect(status()!.textContent!.trim()).toBe('')
  expect(line()).toBeNull()
  items.value = []
  await vi.waitFor(() => expect(status()!.textContent!.trim()).toBe('No results'))
  // The visible line sits in the list, so it moves as the list eases.
  expect(line()!.textContent).toBe('No results')
  expect(line()!.getAttribute('aria-hidden')).toBe('true')
  items.value = people
  await vi.waitFor(() => expect(status()!.textContent!.trim()).toBe(''))
  expect(line()).toBeNull()
})

test('the empty slot replaces the line', async () => {
  const App = defineComponent(
    () => () =>
      h(
        Menu as never,
        { open: true, items: [], 'aria-label': 'People', motion: false },
        { empty: () => 'Nobody by that name' },
      ),
  )
  render(App)
  await vi.waitFor(() =>
    expect(document.querySelector('.ui-menu-empty')?.textContent).toBe('Nobody by that name'),
  )
})

test('typing through it eases the list to its new height, rows swapping at once', async () => {
  const items = shallowRef(people)
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
    h(Menu as never, {
      open: true,
      items: items.value,
      input: field.value,
      'aria-label': 'People',
    }),
  ])
  render(App)
  fieldEl().focus()
  const list = () => document.querySelector<HTMLElement>('[role="listbox"]')!
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await new Promise((resolve) => setTimeout(resolve, 300))
  const tall = list().getBoundingClientRect().height
  items.value = people.slice(0, 1)
  await vi.waitFor(() => expect(list().dataset.resizing).toBeDefined())
  // The new rows are in already; the box is still on its way down.
  expect(options()).toHaveLength(1)
  const midway = list().getBoundingClientRect().height
  await vi.waitFor(() => expect(list().dataset.resizing).toBeUndefined(), { timeout: 1000 })
  const settled = list().getBoundingClientRect().height
  expect(midway).toBeGreaterThan(settled + 4)
  expect(settled).toBeLessThan(tall - 20)
})

test('a list that grows into a scroll keeps its scroll fade the whole way', async () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ label: `Person ${i}`, value: `p${i}` }))
  const items = shallowRef<MenuItemData[]>(people)
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
    h(Menu as never, {
      open: true,
      items: items.value,
      input: field.value,
      maxPanelHeight: 200,
      'aria-label': 'People',
    }),
  ])
  render(App)
  fieldEl().focus()
  const list = () => document.querySelector<HTMLElement>('[role="listbox"]')!
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await new Promise((resolve) => setTimeout(resolve, 300))
  items.value = many
  await vi.waitFor(() => expect(list().dataset.resizing).toBe('scroll'))
  // Checked every frame until a frame after it settles: never a frame without the fade.
  let frames = 0
  while (list().dataset.resizing !== undefined || frames++ < 3) {
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(list().classList.contains('scroll-fade')).toBe(true)
  }
})

test('filtering moves rows with their items: no avatar rewritten, the highlight held', async () => {
  const pick = (labels: string[]) => people.filter((p) => labels.includes(p.label))
  const items = shallowRef(people)
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
    h(
      Menu as never,
      { open: true, items: items.value, input: field.value, 'aria-label': 'People' },
      {
        item: ({ item }: { item: MenuItemData }) =>
          h('img', { class: 'avatar', alt: '', 'data-for': item.value, width: 16, height: 16 }),
      },
    ),
  ])
  render(App)
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await new Promise((resolve) => setTimeout(resolve, 300))
  const sams = document.querySelector('.avatar[data-for="sam"]')
  items.value = pick(['Sam Taylor', 'Jordan Lee'])
  await vi.waitFor(() => expect(options()).toHaveLength(2))
  // The same element moved up, not Alex's rewritten to Sam.
  expect(document.querySelector('.avatar[data-for="sam"]')).toBe(sams)
  const activeFor = () =>
    document
      .getElementById(fieldEl().getAttribute('aria-activedescendant') ?? '')
      ?.querySelector<HTMLElement>('.avatar')?.dataset.for
  await vi.waitFor(() => expect(activeFor()).toBe('sam'))
  items.value = pick(['Jordan Lee'])
  await vi.waitFor(() => expect(activeFor()).toBe('jordan'))
})
