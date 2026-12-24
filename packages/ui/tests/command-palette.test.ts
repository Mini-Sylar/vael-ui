import '../src/style.css'
import { defineComponent, h, ref, shallowRef } from 'vue'
import { page, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'
import type { CommandPaletteItem } from '../src/components/CommandPalette/CommandPalette.vue'
import { WEBKIT } from '../src/composables/dom'
import { SHOWN_IN } from '../src/motion/smooth'

const items: CommandPaletteItem[] = [
  { id: 'new-file', label: 'New File', keywords: ['create'] },
  { id: 'new-folder', label: 'New Folder' },
  { id: 'settings', label: 'Open Settings', disabled: true },
]

test('open renders a dialog with the search input and every item as an option', async () => {
  await render(CommandPalette, { props: { open: true, items } })
  await expect.element(page.getByRole('dialog')).toBeVisible()
  await expect.element(page.getByRole('combobox')).toBeVisible()
  expect(page.getByRole('option').all()).toHaveLength(3)
})

test('typing filters the list by label and keywords', async () => {
  await render(CommandPalette, { props: { open: true, items } })
  await userEvent.type(page.getByRole('combobox'), 'folder')
  const options = page.getByRole('option')
  expect(options.all()).toHaveLength(1)
  await expect.element(options.first()).toHaveTextContent('New Folder')
})

test('filters while a phone keyboard is still composing the word', async () => {
  await render(CommandPalette, { props: { open: true, items } })
  const input = page.getByRole('combobox').element() as HTMLInputElement
  input.focus()
  // Android keyboards wrap each word in a composition until the space bar.
  input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
  input.value = 'fold'
  input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
  await vi.waitFor(() => expect(page.getByRole('option').all()).toHaveLength(1))
  await expect.element(page.getByRole('option').first()).toHaveTextContent('New Folder')
})

test('the keyboard key reads Go, so a phone sends Enter to run the match', async () => {
  await render(CommandPalette, { props: { open: true, items } })
  const input = page.getByRole('combobox').element() as HTMLInputElement
  expect(input.getAttribute('enterkeyhint')).toBe('go')
})

test('no matches shows the empty message', async () => {
  await render(CommandPalette, { props: { open: true, items } })
  await userEvent.type(page.getByRole('combobox'), 'zzz-nothing-matches')
  // The list's row, not the hidden status that reads it out.
  await expect.element(page.getByRole('listbox').getByText('No results')).toBeVisible()
})

test('ArrowDown then Enter selects the active item and closes (closeOnSelect default)', async () => {
  const open = ref(true)
  const selected: CommandPaletteItem[] = []
  const Wrapper = {
    render: () =>
      h(CommandPalette as any, {
        items,
        open: open.value,
        'onUpdate:open': (v: boolean) => (open.value = v),
        onSelect: (item: CommandPaletteItem) => selected.push(item),
      }),
  }
  await render(Wrapper)
  const input = page.getByRole('combobox')
  await userEvent.click(input)
  await userEvent.keyboard('{ArrowDown}{Enter}')
  expect(selected.map((i) => i.id)).toEqual(['new-folder'])
  await vi.waitFor(() => expect(open.value).toBe(false))
})

test('a disabled item is never the active/selected one', async () => {
  await render(CommandPalette, { props: { open: true, items } })
  const input = page.getByRole('combobox')
  await userEvent.click(input)
  // 3 ArrowDown presses would land on "settings" if it were selectable; it's
  // disabled, so activeIndex should never advance onto it.
  await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
  const settingsOption = document.querySelector('[data-disabled]')!
  expect(settingsOption.hasAttribute('data-active')).toBe(false)
})

test('shortcut prop toggles open on the configured global hotkey', async () => {
  const open = ref(false)
  const Wrapper = {
    render: () =>
      h(CommandPalette as any, {
        items,
        shortcut: 'mod+k',
        open: open.value,
        'onUpdate:open': (v: boolean) => (open.value = v),
      }),
  }
  await render(Wrapper)
  expect(open.value).toBe(false)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
  await vi.waitFor(() => expect(open.value).toBe(true))
})

// Real transitions, not Vue Test Utils' TransitionGroup stub.
const realTransitions = { global: { stubs: { 'transition-group': false } } }

test('rows change at once while typing, and the list eases to its new height', async () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }))
  await render(CommandPalette, { props: { open: true, items: many }, ...realTransitions })
  const list = document.querySelector<HTMLElement>('.ui-command-palette-list')!
  // The transition's own start event, not sampled frames: under load the frames can miss it.
  let eased = false
  list.addEventListener('transitionstart', (event) => {
    if (event.propertyName === 'block-size' || event.propertyName === 'height') eased = true
  })
  await userEvent.type(page.getByRole('combobox'), 'Item 1')

  expect(document.querySelector('.ui-command-palette-row-enter-active')).toBeNull()
  for (const leaving of document.querySelectorAll('.ui-command-palette-row-leave-active')) {
    expect(getComputedStyle(leaving).display).toBe('none')
  }
  await vi.waitFor(() => {
    expect(eased).toBe(true)
    expect(list.style.blockSize).toBe('')
    expect(list.hasAttribute('data-resizing')).toBe(false)
  })
})

test('motion hooks: rows that appear and disappear go through your enter and leave', async () => {
  const entered: Element[] = []
  const left: Element[] = []
  await render(CommandPalette, {
    props: {
      open: true,
      items,
      motion: {
        items: {
          enter: ({ item }: { item: HTMLElement }) => void entered.push(item),
          leave: ({ item }: { item: HTMLElement }) => {
            left.push(item)
            // Long enough to see it held, however busy the machine.
            return item.animate([{ opacity: 1 }, { opacity: 0 }], 800)
          },
        },
      },
    },
    ...realTransitions,
  })
  const input = page.getByRole('combobox')
  await userEvent.type(input, 'folder')
  await vi.waitFor(() => expect(left.length).toBe(2))
  // Held while their leave plays, then gone.
  expect(page.getByText('New File').query()).not.toBeNull()
  await vi.waitFor(() => expect(page.getByText('New File').query()).toBeNull(), { timeout: 2000 })

  await userEvent.clear(input)
  await vi.waitFor(() => expect(entered.length).toBe(2))
  expect(document.querySelector('.ui-command-palette-row-enter-active')).toBeNull()
})

test('`items.appear`: each opening enters the rows, top first; without it they show at once', async () => {
  for (const appear of [true, false]) {
    const open = shallowRef(false)
    const entered: string[] = []
    const screen = await render(
      () =>
        h(CommandPalette as never, {
          open: open.value,
          items,
          motion: {
            items: {
              appear,
              enter: ({ item }: { item: HTMLElement }, { index }: { index: number }) => {
                entered[index] = item.textContent!.trim()
              },
            },
          },
        }),
      realTransitions,
    )
    open.value = true
    await expect.element(page.getByRole('dialog')).toBeVisible()
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    expect(entered).toEqual(appear ? ['New File', 'New Folder', 'Open Settings'] : [])
    screen.unmount()
  }
})

test('motion hooks at the top move the dialog itself; the rows keep their own look', async () => {
  const left: HTMLElement[] = []
  const open = shallowRef(true)
  await render(
    () =>
      h(CommandPalette as never, {
        open: open.value,
        'onUpdate:open': (v: boolean) => (open.value = v),
        items,
        motion: {
          leave: ({ panel }: { panel: HTMLElement }) => {
            left.push(panel)
            return panel.animate([{ opacity: 1 }, { opacity: 0 }], 300)
          },
        },
      }),
    { global: { stubs: { transition: false, 'transition-group': false } } },
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog-panel')).not.toBeNull())
  const panel = document.querySelector<HTMLElement>('.ui-dialog-panel')!
  open.value = false
  await vi.waitFor(() => expect(left).toEqual([panel]))
  expect(panel.isConnected).toBe(true)
  await vi.waitFor(() => expect(panel.isConnected).toBe(false), { timeout: 1000 })
})

test('the dialog has a name, which an aria-label can replace', async () => {
  const screen = await render(CommandPalette, { props: { open: true, items } })
  await expect.element(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible()
  await screen.unmount()

  await render(CommandPalette, { props: { open: true, items }, attrs: { 'aria-label': 'Go to' } })
  await expect.element(page.getByRole('dialog', { name: 'Go to' })).toBeVisible()
})

test('a footer slot sits under the list and knows the highlighted item', async () => {
  const Wrapper = {
    render: () =>
      h(
        CommandPalette as any,
        { open: true, items },
        {
          footer: ({ activeItem }: { activeItem?: CommandPaletteItem }) =>
            h('span', { 'data-testid': 'hint' }, activeItem ? `on ${activeItem.label}` : 'none'),
        },
      ),
  }
  await render(Wrapper)
  await expect.element(page.getByTestId('hint')).toHaveTextContent('on New File')
  await userEvent.click(page.getByRole('combobox'))
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(page.getByTestId('hint')).toHaveTextContent('on New Folder')
  expect(document.querySelector('.ui-command-palette-footer')).not.toBeNull()
})

test('its highlight glides as long as other wide lists, however far the pointer goes', async () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ id: String(i), label: `Item ${i}` }))
  render(defineComponent({ setup: () => () => h(CommandPalette as never, { open: true, items }) }))
  await new Promise((resolve) => setTimeout(resolve, 600))
  const rows = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  const highlight = document.querySelector<HTMLElement>('.ui-command-palette-indicator')!
  const glide = () =>
    highlight
      .getAnimations()
      .find((run) =>
        run instanceof CSSTransition ? run.transitionProperty === 'translate' && !WEBKIT : WEBKIT,
      )
  await userEvent.hover(rows[1]!)
  await vi.waitFor(() => expect(highlight.getAnimations()).toHaveLength(0))
  // Six rows at once: a jump from the keys, a glide under the pointer.
  rows[6]!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
  await vi.waitFor(() => expect(glide()).toBeDefined())
  expect(glide()!.effect!.getTiming().duration).toBeCloseTo(WEBKIT ? 200 + SHOWN_IN : 200, 1)
})

test('the highlight shows as it glides across a heading; one with rows passing under it is filled', async () => {
  const items = Array.from({ length: 24 }, (_, i) => ({
    id: String(i),
    label: `Item ${i}`,
    group: i < 3 ? undefined : i < 12 ? 'Go to' : 'Projects',
  }))
  render(defineComponent({ setup: () => () => h(CommandPalette as never, { open: true, items }) }))
  await vi.waitFor(() => expect(document.querySelectorAll('[role="group"]')).toHaveLength(2))
  const list = document.querySelector<HTMLElement>('.ui-command-palette-list')!
  const [goTo, projects] = [...document.querySelectorAll<HTMLElement>('[role="group"]')]
  const clear = (el: HTMLElement) => getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)'
  expect(clear(goTo!)).toBe(true)
  expect(clear(projects!)).toBe(true)

  list.scrollTop = goTo!.offsetTop + 40
  await vi.waitFor(() => expect(clear(goTo!)).toBe(false))
  expect(clear(projects!)).toBe(true)
  // The next heading slides over the stuck one, so it's filled by the time they touch.
  list.scrollTop = projects!.offsetTop - goTo!.offsetHeight
  await vi.waitFor(() => expect(clear(projects!)).toBe(false))
  list.scrollTop = 0
  await vi.waitFor(() => expect(clear(goTo!)).toBe(true))
  expect(clear(projects!)).toBe(true)
})
