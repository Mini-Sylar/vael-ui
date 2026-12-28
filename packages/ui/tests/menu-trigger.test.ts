import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'
import type { MenuItemData } from '../src/components/Menu/menuTypes'
import { isWebKit } from './utils/keys'

const people: MenuItemData[] = [
  { label: 'Alex Morgan', value: 'alex' },
  { label: 'Sam Taylor', value: 'sam' },
  { label: 'Jordan Lee', value: 'jordan' },
]
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
const textarea = () => document.querySelector<HTMLTextAreaElement>('.field textarea')!

// What an app does: keep the word after the trigger and pass the rows that match.
const byQuery = (items: MenuItemData[], query: string) =>
  items.filter((item) => item.label!.toLowerCase().includes(query.toLowerCase()))

function mount(menu: Record<string, unknown> = {}, filter = true) {
  const text = shallowRef('')
  const query = shallowRef('')
  const queries: string[] = []
  const picked: MenuItemData[] = []
  const field = shallowRef<HTMLElement | null>(null)
  render(
    defineComponent(() => () => [
      h(Textarea, {
        ref: field,
        class: 'field',
        'aria-label': 'Note',
        modelValue: text.value,
        'onUpdate:modelValue': (v: string) => (text.value = v),
      }),
      h(Menu as never, {
        items: filter ? byQuery(people, query.value) : people,
        triggerEl: field.value,
        trigger: '@',
        'aria-label': 'People',
        'onUpdate:query': (q: string) => {
          query.value = q
          queries.push(q)
        },
        onSelect: (item: MenuItemData) => picked.push(item),
        ...menu,
      }),
    ]),
  )
  textarea().focus()
  return { text, queries, picked }
}

test('the word after the trigger opens it, filtered; Enter puts the pick in its place', async () => {
  const { text, picked } = mount()
  await userEvent.keyboard('Hi ')
  await wait(100)
  expect(options()).toHaveLength(0)
  await userEvent.keyboard('@')
  await expect.poll(() => options().length).toBe(3)
  await userEvent.keyboard('sa')
  await expect.poll(() => options().map((o) => o.textContent)).toEqual(['Sam Taylor'])
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => text.value).toBe('Hi @Sam Taylor ')
  expect(textarea().selectionStart).toBe('Hi @Sam Taylor '.length)
  expect(picked.map((p) => p.value)).toEqual(['sam'])
  await wait(100)
  expect(options()).toHaveLength(0)
})

// Safari's undo takes the whole run of typing, the pick with it, as it does in any field.
test('Cmd+Z takes the pick back to what was typed', async () => {
  const { text } = mount()
  await userEvent.keyboard('@jo')
  await expect.poll(() => options().length).toBe(1)
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => text.value).toBe('@Jordan Lee ')
  await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}')
  await expect.poll(() => textarea().value).toBe(isWebKit ? '' : '@jo')
})

test('a word that matches nothing says so; a space ends the word and closes it', async () => {
  mount()
  await userEvent.keyboard('@zz')
  await expect
    .poll(() => document.querySelector('.ui-menu-body .ui-menu-empty')?.textContent)
    .toBe('No results')
  await userEvent.keyboard(' ')
  await expect.poll(() => document.querySelector('[role="listbox"]')).toBeNull()
})

test('Escape keeps it closed for this word; the next word opens it again', async () => {
  mount()
  await userEvent.keyboard('@a')
  await expect.poll(() => options().length).toBeGreaterThan(0)
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => document.querySelector('[role="listbox"]')).toBeNull()
  await userEvent.keyboard('l')
  await wait(150)
  expect(document.querySelector('[role="listbox"]')).toBeNull()
  await userEvent.keyboard(' @')
  await expect.poll(() => options().length).toBe(3)
})

test('the trigger only counts at the start or after a space', async () => {
  mount()
  await userEvent.keyboard('mail@sa')
  await wait(150)
  expect(document.querySelector('[role="listbox"]')).toBeNull()
})

test('items show as passed, and update:query says what is typed after the trigger', async () => {
  const { queries } = mount({}, false)
  await userEvent.keyboard('@zz')
  await expect.poll(() => options().length).toBe(3)
  expect(queries).toEqual(['', 'z', 'zz'])
})

test('insertText decides what a pick becomes', async () => {
  const { text } = mount({ insertText: (item: MenuItemData) => `@${item.value} ` })
  await userEvent.keyboard('Ask @s')
  await expect.poll(() => options().length).toBe(1)
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => text.value).toBe('Ask @sam ')
})

test('@select runs once the pick is in, so it can move the caret inside it', async () => {
  const { text } = mount({
    insertText: (item: MenuItemData) => `[[${item.value}]]`,
    onSelect: () => {
      const at = textarea().selectionEnd - 2
      textarea().setSelectionRange(at, at)
    },
  })
  await userEvent.keyboard('Ask @s')
  await expect.poll(() => options().length).toBe(1)
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => text.value).toBe('Ask [[sam]]')
  await userEvent.keyboard('!')
  await expect.poll(() => text.value).toBe('Ask [[sam!]]')
})

// The field outlives the Menu: what it listens on the field goes with it, or with `trigger`.
for (const ending of ['menu removed', 'trigger off', 'removed before the code loads'] as const)
  test(`the field keeps no listener of the trigger's: ${ending}`, async () => {
    const shown = shallowRef(true)
    const trigger = shallowRef<string | undefined>('@')
    const field = shallowRef<HTMLElement | null>(null)
    const queries: string[] = []
    let el: HTMLTextAreaElement | null = null
    const live = new Set<EventListenerOrEventListenerObject>()
    render(
      defineComponent(() => () => [
        h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
        shown.value
          ? h(Menu as never, {
              items: people,
              triggerEl: field.value,
              trigger: trigger.value,
              'aria-label': 'People',
              'onUpdate:query': (q: string) => queries.push(q),
            })
          : null,
      ]),
    )
    el = textarea()
    const add = el.addEventListener.bind(el)
    const remove = el.removeEventListener.bind(el)
    el.addEventListener = (type: string, fn: EventListenerOrEventListenerObject, o?: never) => {
      live.add(fn)
      add(type, fn, o)
    }
    el.removeEventListener = (type: string, fn: EventListenerOrEventListenerObject, o?: never) => {
      live.delete(fn)
      remove(type, fn, o)
    }
    if (ending === 'removed before the code loads') {
      // A fresh Menu whose chunk is still loading when it goes.
      shown.value = false
      await nextTick()
      shown.value = true
      await nextTick()
      shown.value = false
    } else {
      await expect.poll(() => live.size).toBeGreaterThan(0)
      if (ending === 'menu removed') shown.value = false
      else trigger.value = undefined
    }
    await wait(100)
    expect(live.size).toBe(0)
    el.focus()
    await userEvent.keyboard('@a')
    await wait(100)
    expect(options()).toHaveLength(0)
    expect(queries).toEqual([])
  })

test('a word typed before the Menu listens opens it once it does', async () => {
  const shown = shallowRef(false)
  const query = shallowRef('')
  const field = shallowRef<HTMLElement | null>(null)
  render(
    defineComponent(() => () => [
      h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
      shown.value
        ? h(Menu as never, {
            items: byQuery(people, query.value),
            'onUpdate:query': (q: string) => (query.value = q),
            triggerEl: field.value,
            trigger: '@',
            'aria-label': 'People',
          })
        : null,
    ]),
  )
  textarea().focus()
  await userEvent.keyboard('@sa')
  shown.value = true
  await expect.poll(() => options().map((o) => o.textContent)).toEqual(['Sam Taylor'])
})
