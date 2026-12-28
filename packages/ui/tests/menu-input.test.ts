// Menu driven from a field (`triggerEl`): an @-mention or `/` command list.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { triggerWord } from '../src/composables/menuInput'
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
        triggerEl: options.caret ? caret : field.value,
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
        triggerEl: field.value,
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
  const App = defineComponent(() => () => [
    // A field near the bottom: eight rows only fit above its caret.
    h(Textarea, {
      ref: field,
      class: 'field',
      'aria-label': 'Note',
      style: 'position: fixed; left: 200px; top: calc(100vh - 140px)',
    }),
    h(Menu as never, {
      open: true,
      items: items.value,
      triggerEl: field.value,
      'aria-label': 'People',
      motion: false,
    }),
  ])
  render(App)
  fieldEl().focus()
  const list = () => document.querySelector('[role="listbox"]')!.getBoundingClientRect()
  // Above the field's first line, the only side eight rows fit.
  await vi.waitFor(() =>
    expect(list().bottom).toBeLessThan(fieldEl().getBoundingClientRect().top + 24),
  )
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
      triggerEl: field.value,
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

test('with a field it opens at the word the caret is in, and holds there as you type', async () => {
  const open = shallowRef(false)
  const text = shallowRef('Ask ')
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(Textarea, {
      ref: field,
      class: 'field',
      'aria-label': 'Note',
      modelValue: text.value,
      'onUpdate:modelValue': (v: string) => (text.value = v),
      style: 'inline-size: 30rem',
    }),
    h(Menu as never, {
      open: open.value,
      items: people,
      triggerEl: field.value,
      'aria-label': 'People',
    }),
  ])
  render(App)
  const el = fieldEl() as HTMLTextAreaElement
  el.focus()
  el.setSelectionRange(4, 4)
  await userEvent.keyboard('@')
  open.value = true
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await new Promise((resolve) => setTimeout(resolve, 300))
  const panel = () => document.querySelector('.ui-menu-panel')!.getBoundingClientRect()
  const box = el.getBoundingClientRect()
  const first = panel()
  // Past "Ask ", not at the field's own edge.
  expect(first.left).toBeGreaterThan(box.left + 20)
  expect(first.top).toBeLessThan(box.bottom)
  await userEvent.keyboard('sam')
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(panel().left).toBe(first.left)
})

test('an editable element opens it at the word the caret is in too', async () => {
  const open = shallowRef(false)
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(
      'div',
      { ref: field, class: 'field', contenteditable: 'true', style: 'inline-size: 30rem' },
      'Ask @sa',
    ),
    h(Menu as never, {
      open: open.value,
      items: people,
      triggerEl: field.value,
      'aria-label': 'People',
    }),
  ])
  render(App)
  const el = fieldEl()
  el.focus()
  const text = el.firstChild!
  getSelection()!.setBaseAndExtent(text, 7, text, 7)
  const at = document.createRange()
  at.setStart(text, 4)
  const word = at.getBoundingClientRect()
  open.value = true
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await new Promise((resolve) => setTimeout(resolve, 300))
  const panel = document.querySelector('.ui-menu-panel')!.getBoundingClientRect()
  expect(Math.abs(panel.left - word.left)).toBeLessThan(12)
  expect(panel.top).toBeGreaterThanOrEqual(word.bottom)
})

test('a fresh array of the same rows on each key keeps the highlight where the arrows put it', async () => {
  const items = shallowRef<MenuItemData[]>(people.map((p) => ({ ...p })))
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(Textarea, {
      ref: field,
      class: 'field',
      'aria-label': 'Note',
      // As an app recomputing its matches on every keyup does.
      onKeyup: () => (items.value = people.map((p) => ({ ...p }))),
    }),
    h(Menu as never, {
      open: true,
      items: items.value,
      triggerEl: field.value,
      'aria-label': 'People',
    }),
  ])
  render(App)
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await userEvent.keyboard('{ArrowDown}')
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(options()[1]!.getAttribute('aria-selected')).toBe('true')
  expect(fieldEl().getAttribute('aria-activedescendant')).toBe(options()[1]!.id)
})

test('Escape puts it away and leaves the caret in the field', async () => {
  const open = shallowRef(true)
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
    h(Menu as never, {
      open: open.value,
      'onUpdate:open': (value: boolean) => (open.value = value),
      items: people,
      triggerEl: field.value,
      'aria-label': 'People',
    }),
  ])
  render(App)
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(open.value).toBe(false))
  expect(document.activeElement).toBe(fieldEl())
})

test('clicking in the field keeps it open; picking a row closes it', async () => {
  const open = shallowRef(true)
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note', modelValue: 'Ask @' }),
    h(Menu as never, {
      open: open.value,
      'onUpdate:open': (value: boolean) => (open.value = value),
      items: people,
      triggerEl: field.value,
      'aria-label': 'People',
    }),
  ])
  render(App)
  fieldEl().focus()
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await new Promise((resolve) => setTimeout(resolve, 300))
  await userEvent.click(fieldEl())
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(open.value).toBe(true)
  await userEvent.keyboard('{Enter}')
  await vi.waitFor(() => expect(open.value).toBe(false))
  expect(document.activeElement).toBe(fieldEl())
})

test('opening from a field far down the page leaves the page where it is', async () => {
  const open = shallowRef(false)
  const field = shallowRef<HTMLElement | null>(null)
  const App = defineComponent(() => () => [
    h('div', { style: 'block-size: 3000px' }),
    h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
    h(Menu as never, {
      open: open.value,
      items: people,
      triggerEl: field.value,
      'aria-label': 'People',
    }),
    h('div', { style: 'block-size: 3000px' }),
  ])
  render(App)
  fieldEl().focus()
  fieldEl().scrollIntoView({ block: 'center' })
  const before = window.scrollY
  expect(before).toBeGreaterThan(2000)
  open.value = true
  await vi.waitFor(() => expect(options()).toHaveLength(3))
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(window.scrollY).toBe(before)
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
      triggerEl: field.value,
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
      { open: true, items: items.value, triggerEl: field.value, 'aria-label': 'People' },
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

// A trigger given as a RegExp, or a menu opened by hand: one field, the caller's rules.
function mountWith(props: Record<string, unknown>, open = ref(false)) {
  const picked: MenuItemData[] = []
  // What an app does: keep the word and pass the rows that match.
  const query = shallowRef('')
  const App = defineComponent(() => {
    const field = shallowRef<HTMLElement | null>(null)
    return () => [
      h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
      h(Menu as never, {
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
        items: people.filter((p) => p.label!.toLowerCase().includes(query.value.toLowerCase())),
        'onUpdate:query': (q: string) => (query.value = q),
        triggerEl: field.value,
        'aria-label': 'People',
        motion: false,
        onSelect: (item: MenuItemData) => picked.push(item),
        ...props,
      }),
    ]
  })
  const screen = render(App)
  return { picked, open, screen }
}
const value = () => (fieldEl() as HTMLTextAreaElement).value
const labels = () => options().map((row) => row.textContent?.trim())

test('a RegExp trigger takes a query with spaces and replaces its whole match', async () => {
  mountWith({ trigger: /\[\[([^\]]*)$/, insertText: (item: MenuItemData) => `[[${item.label}]]` })
  fieldEl().focus()
  await userEvent.keyboard('See [[[[Sam Ta')
  await vi.waitFor(() => expect(labels()).toEqual(['Sam Taylor']))
  await userEvent.keyboard('{Enter}')
  expect(value()).toBe('See [[Sam Taylor]]')
})

test('a RegExp trigger reads the caret line only, so ^ is the line start', async () => {
  const open = ref(false)
  mountWith({ trigger: /^\/(\S*)$/ }, open)
  fieldEl().focus()
  await userEvent.keyboard('hello /')
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(open.value).toBe(false)
  await userEvent.keyboard('{Shift>}{Enter}{/Shift}/Al')
  await vi.waitFor(() => expect(labels()).toEqual(['Alex Morgan']))
  await userEvent.keyboard('{Enter}')
  expect(value()).toBe('hello /\n/Alex Morgan ')
})

test('opened by a shortcut, it filters by the word at the caret and replaces it', async () => {
  const open = ref(false)
  const query = shallowRef('')
  const App = defineComponent(() => {
    const field = shallowRef<HTMLElement | null>(null)
    // What an app writes with VueUse: Ctrl+Space opens it.
    onKeyStroke(
      (event) => event.ctrlKey && event.code === 'Space',
      (event) => {
        event.preventDefault()
        open.value = true
      },
    )
    return () => [
      h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
      h(Menu as never, {
        open: open.value,
        'onUpdate:open': (next: boolean) => (open.value = next),
        items: people.filter((p) => p.label!.toLowerCase().includes(query.value.toLowerCase())),
        'onUpdate:query': (q: string) => (query.value = q),
        triggerEl: field.value,
        trigger: '@',
        'aria-label': 'People',
        motion: false,
      }),
    ]
  })
  render(App)
  fieldEl().focus()
  await userEvent.keyboard('hi Sa')
  await userEvent.keyboard('{Control>} {/Control}')
  await vi.waitFor(() => expect(labels()).toEqual(['Sam Taylor']))
  await userEvent.keyboard('m')
  await vi.waitFor(() => expect(labels()).toEqual(['Sam Taylor']))
  expect(open.value).toBe(true)
  await userEvent.keyboard('{Enter}')
  expect(value()).toBe('hi @Sam Taylor ')

  // Put away with Escape, the shortcut still opens it on that word.
  await userEvent.keyboard('Al{Escape}')
  await vi.waitFor(() => expect(open.value).toBe(false))
  await userEvent.keyboard('{Control>} {/Control}')
  await vi.waitFor(() => expect(labels()).toEqual(['Alex Morgan']))
  await userEvent.keyboard('e')
  expect(open.value).toBe(true)
  // A space ends the word, and the menu with it.
  await userEvent.keyboard(' ')
  await vi.waitFor(() => expect(open.value).toBe(false))
})

test('an inline RegExp, new each render, keeps one set of listeners and drops them on unmount', async () => {
  const add = vi.spyOn(HTMLTextAreaElement.prototype, 'addEventListener')
  const remove = vi.spyOn(HTMLTextAreaElement.prototype, 'removeEventListener')
  const tick = ref(0)
  const App = defineComponent(() => {
    const field = shallowRef<HTMLElement | null>(null)
    return () => [
      h(Textarea, { ref: field, class: 'field', 'aria-label': `Note ${tick.value}` }),
      h(Menu as never, {
        items: people,
        triggerEl: field.value,
        trigger: new RegExp('@(\\S*)$'),
        'aria-label': 'People',
        motion: false,
      }),
    ]
  })
  const screen = await render(App)
  fieldEl().focus()
  await userEvent.keyboard('x')
  const inputAdds = () => add.mock.calls.filter(([type]) => type === 'input').length
  const before = inputAdds()
  for (let i = 0; i < 5; i++) {
    tick.value++
    await nextTick()
  }
  expect(inputAdds()).toBe(before)
  await screen.unmount()
  // Menu's own: the Textarea's v-model listener goes with its element.
  const menus = (calls: unknown[][]) =>
    calls.filter(([type, fn]) => type === 'input' && (fn as () => void).name === 'syncWord')
  expect(menus(add.mock.calls)).toHaveLength(1)
  expect(menus(remove.mock.calls)).toHaveLength(1)
  add.mockRestore()
  remove.mockRestore()
})

test('a RegExp trigger on a long pasted line stays fast: it reads only the end of it', () => {
  const field = document.createElement('textarea')
  document.body.append(field)
  // Fails at every '[[' after a scan to the ']': about 280 ms a key over the whole line.
  field.value = `${'[['.repeat(20_000)}]x`
  field.setSelectionRange(field.value.length, field.value.length)
  const started = performance.now()
  expect(triggerWord(field, /\[\[([^\]]*)$/)).toBeNull()
  expect(performance.now() - started).toBeLessThan(20)
  // A `^` pattern can't match at the cut, only at the line's real start.
  field.value = `${'y'.repeat(400)}/x`
  field.setSelectionRange(field.value.length, field.value.length)
  expect(triggerWord(field, /^\/(\S*)$/)).toBeNull()
  field.value = `${'y'.repeat(400)}\n/x`
  field.setSelectionRange(field.value.length, field.value.length)
  expect(triggerWord(field, /^\/(\S*)$/)?.query).toBe('x')
})

test('a pick that still matches its pattern leaves the menu closed until the next word', async () => {
  const open = ref(false)
  mountWith({ trigger: /\b(\w{2,})$/, insertText: (item: MenuItemData) => item.label! }, open)
  fieldEl().focus()
  await userEvent.keyboard('Sa')
  await vi.waitFor(() => expect(labels()).toEqual(['Sam Taylor']))
  await userEvent.keyboard('{Enter}')
  await new Promise((resolve) => setTimeout(resolve, 150))
  expect(value()).toBe('Sam Taylor')
  expect(open.value).toBe(false)
  await userEvent.keyboard(' Jo')
  await vi.waitFor(() => expect(labels()).toEqual(['Jordan Lee']))
})

test('a function trigger decides from the text before the caret', async () => {
  const open = ref(false)
  const seen: string[] = []
  // Mentions anywhere outside a ``` block.
  mountWith(
    {
      trigger: (before: string) => {
        seen.push(before)
        return before.split('```').length % 2 ? '@' : null
      },
    },
    open,
  )
  fieldEl().focus()
  await userEvent.keyboard('```{Shift>}{Enter}{/Shift}@Sa')
  await new Promise((resolve) => setTimeout(resolve, 150))
  expect(open.value).toBe(false)
  await userEvent.keyboard('{Shift>}{Enter}{/Shift}```{Shift>}{Enter}{/Shift}@Sa')
  await vi.waitFor(() => expect(labels()).toEqual(['Sam Taylor']))
  await userEvent.keyboard('{Enter}')
  expect(value()).toBe('```\n@Sa\n```\n@Sam Taylor ')
  expect(seen.at(-1)).toContain('```\n@Sa\n```\n@Sa')
})

test('a click or an arrow into a word never opens it; typing does', async () => {
  const open = ref(false)
  mountWith({ trigger: /\b(\w{2,})$/ }, open)
  const el = fieldEl() as HTMLTextAreaElement
  el.focus()
  // Ends on "1", too short to match: closed once it's typed.
  await userEvent.keyboard('const count = 1')
  await vi.waitFor(() => expect(open.value).toBe(false))
  // Into "count" by a click, then by ArrowLeft: it stays closed.
  el.setSelectionRange(9, 9)
  el.dispatchEvent(new MouseEvent('click'))
  await userEvent.keyboard('{ArrowLeft}')
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(open.value).toBe(false)
  // Typing in it opens it.
  await userEvent.keyboard('o')
  await vi.waitFor(() => expect(open.value).toBe(true))
})
