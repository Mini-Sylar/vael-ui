import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import ComboboxFixture from './fixtures/ComboboxFixture.vue'
import ComboboxFormFixture from './fixtures/ComboboxFormFixture.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import Field from '../src/components/Field/Field.vue'

beforeEach(() => {
  // Teleported positioners can outlive a fixture torn down mid-transition.
  for (const el of document.querySelectorAll('.ui-select-positioner')) el.remove()
})

test('typing filters the list, diacritic- and case-insensitively', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'cran')
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  await vi.waitFor(() => {
    const labels = [...document.querySelectorAll('.ui-select-option-label')].map(
      (el) => el.textContent,
    )
    expect(labels).toEqual(['Cranberry'])
  })

  await userEvent.clear(input)
  await userEvent.type(input, 'CRAN')
  await vi.waitFor(() => {
    const labels = [...document.querySelectorAll('.ui-select-option-label')].map(
      (el) => el.textContent,
    )
    expect(labels).toEqual(['Cranberry'])
  })
})

test('filter=false never filters locally and update:query fires on every keystroke', async () => {
  const screen = await render(ComboboxFixture, { props: { filter: false } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'xyz')

  await expect.element(screen.getByTestId('query')).toHaveTextContent('xyz')
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
  await vi.waitFor(() => {
    expect(document.querySelectorAll('.ui-select-option-label').length).toBe(5)
  })
})

test('selecting an option commits the model and syncs query to its label', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  await input.click() // openOnFocus (now the default) opens with Apple already active
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"apple"')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Apple')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

function optionTexts(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).map(
    (el) => el.textContent?.trim() ?? '',
  )
}
function activeOptionText(): string | undefined {
  return document.querySelector<HTMLElement>('[role="option"][data-active]')?.textContent?.trim()
}

test('allowCustom: with nothing matching, the Create row is the active option and Enter commits it', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Elderberry')
  await vi.waitFor(() => expect(optionTexts()).toEqual(['Create "Elderberry"']))
  expect(activeOptionText()).toBe('Create "Elderberry"')

  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"Elderberry"')
  await expect.element(screen.getByTestId('create-log')).toHaveTextContent('Elderberry')
  await expect.element(screen.getByTestId('create-reasons')).toHaveTextContent('option')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Elderberry')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('allowCustom: text that partially matches an item still gets a Create row, reachable by keyboard', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ran')
  await vi.waitFor(() => expect(optionTexts()).toEqual(['Cranberry', 'Create "ran"']))
  expect(activeOptionText()).toBe('Cranberry')

  await userEvent.keyboard('{ArrowDown}')
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"ran"')
})

test('allowCustom: Enter on a partial match still picks the highlighted item, not the typed text', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ran')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Cranberry'))
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"cranberry"')
  await expect.element(screen.getByTestId('create-log')).toHaveTextContent('')
})

test('allowCustom: clicking the Create row commits it', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Kiwi')
  await screen.getByRole('option', { name: 'Create "Kiwi"' }).click()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"Kiwi"')
})

test('allowCustom: no Create row when the text already is an item label (case-insensitive); that item is highlighted', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'BANANA')
  await vi.waitFor(() => expect(optionTexts()).toEqual(['Banana']))
  expect(activeOptionText()).toBe('Banana')
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"banana"')
  await expect.element(screen.getByTestId('create-log')).toHaveTextContent('')
})

test('a disabled first match does not swallow Enter: the first enabled row is active', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Che')
  await vi.waitFor(() => expect(optionTexts()).toEqual(['Cherry', 'Create "Che"']))
  expect(activeOptionText()).toBe('Create "Che"')
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"Che"')
})

test('createOption=false: no Create row, Enter with nothing matching still commits (reason "enter")', async () => {
  const screen = await render(ComboboxFixture, {
    props: { allowCustom: true, createOption: false },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Elderberry')
  await vi.waitFor(() => expect(optionTexts()).toEqual([]))
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"Elderberry"')
  await expect.element(screen.getByTestId('create-reasons')).toHaveTextContent('enter')
})

test('#create slot replaces the Create row content, the row still commits', async () => {
  const screen = await render(ComboboxFixture, {
    props: { allowCustom: true, withCreateSlot: true },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Kiwi')
  await expect.element(screen.getByTestId('custom-create')).toHaveTextContent('add Kiwi')
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"Kiwi"')
})

test('create is cancelable: details.cancel() leaves the model untouched', async () => {
  const screen = await render(ComboboxFixture, {
    props: { allowCustom: true, minCreateLength: 5 },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'abc')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Create "abc"'))
  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('create-reasons')).toHaveTextContent('option')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('null')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('abc')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

test('allowCustom: leaving the field does not commit by default, the text reverts', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Elderberry')
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('null')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('')
  await expect.element(screen.getByTestId('create-log')).toHaveTextContent('')
})

test('commitOnBlur: leaving the field commits the raw text and keeps it visible', async () => {
  const screen = await render(ComboboxFixture, {
    props: { allowCustom: true, commitOnBlur: true },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ran')
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"ran"')
  await expect.element(screen.getByTestId('create-reasons')).toHaveTextContent('blur')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('ran')
})

test('Tab by default only moves focus: the highlighted row is not picked', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ran')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Cranberry'))
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('null')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('')
})

test('tabBehavior="select": Tab picks the highlighted row after typing', async () => {
  const screen = await render(ComboboxFixture, { props: { tabBehavior: 'select' } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ran')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Cranberry'))
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"cranberry"')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Cranberry')
})

test('tabBehavior="select": Tab picks the row reached with the arrow keys', async () => {
  const screen = await render(ComboboxFixture, { props: { tabBehavior: 'select' } })
  const input = screen.getByRole('combobox')
  await input.click()
  await vi.waitFor(() => expect(activeOptionText()).toBe('Apple'))
  await userEvent.keyboard('{ArrowDown}')
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"banana"')
})

test('tabBehavior="select": just tabbing through the field picks nothing', async () => {
  const screen = await render(ComboboxFixture, { props: { tabBehavior: 'select' } })
  const input = screen.getByRole('combobox')
  await input.click()
  await vi.waitFor(() => expect(activeOptionText()).toBe('Apple'))
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('null')
})

test('tabBehavior="select" on the Create row commits it with reason "tab"', async () => {
  const screen = await render(ComboboxFixture, {
    props: { allowCustom: true, tabBehavior: 'select' },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ran')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Cranberry'))
  await userEvent.keyboard('{ArrowDown}')
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"ran"')
  await expect.element(screen.getByTestId('create-reasons')).toHaveTextContent('tab')
})

test('tabBehavior="create": Tab commits the typed text even when it partially matches', async () => {
  const screen = await render(ComboboxFixture, {
    props: { allowCustom: true, tabBehavior: 'create' },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ran')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Cranberry'))
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"ran"')
  await expect.element(screen.getByTestId('create-reasons')).toHaveTextContent('tab')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('ran')
})

test('tabBehavior="create": text that exactly names an item picks that item instead of duplicating it', async () => {
  const screen = await render(ComboboxFixture, {
    props: { allowCustom: true, tabBehavior: 'create' },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'banana')
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"banana"')
  await expect.element(screen.getByTestId('create-log')).toHaveTextContent('')
})

test('multiple + tabBehavior="select": Tab adds the highlighted row but never removes an already-selected one', async () => {
  const screen = await render(ComboboxFixture, {
    props: { multiple: true, tabBehavior: 'select' },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'ban')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Banana'))
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["banana"]')

  await input.click()
  await userEvent.type(input, 'ban')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Banana'))
  expect(document.querySelector('[role="option"][data-active][data-selected]')).toBeTruthy()
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["banana"]')
})

for (const multiple of [false, true]) {
  test(`Tab away closes the panel (multiple=${multiple})`, async () => {
    const screen = await render(ComboboxFixture, { props: { multiple } })
    const input = screen.getByRole('combobox')
    await input.click()
    await userEvent.type(input, 'ban')
    await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
    await userEvent.tab()
    await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
  })
}

test('a committed custom value stays visible after the field loses focus again', async () => {
  const screen = await render(ComboboxFixture, { props: { allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Kiwi')
  await userEvent.keyboard('{Enter}')
  await userEvent.tab()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"Kiwi"')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Kiwi')
})

test('Escape discards uncommitted typing and restores the selected label', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.keyboard('{Enter}') // Apple
  await input.click()
  await userEvent.type(input, 'xyz')
  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Apple')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"apple"')
})

test('without allowCustom, blur with unmatched text reverts the query to the selected label', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  await input.click() // openOnFocus (now the default) opens with Apple already active
  await userEvent.keyboard('{Enter}') // commits Apple
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Apple')

  await userEvent.type(input, 'garbage')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Applegarbage')

  await userEvent.tab() // blur
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Apple')
})

test('revertOnBlur false keeps typed search text when focus leaves, and the value stays put', async () => {
  const screen = await render(ComboboxFixture, { props: { revertOnBlur: false } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.keyboard('{Enter}') // commits Apple
  await userEvent.type(input, 'garbage')
  await userEvent.tab() // blur
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Applegarbage')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('"apple"')
  // Escape still discards it.
  await input.click()
  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('Apple')
})

test('loading renders a loader row and aria-busy on the listbox', async () => {
  const screen = await render(ComboboxFixture, { props: { loading: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  const listbox = document.querySelector<HTMLElement>('[role="listbox"]')!
  expect(listbox.getAttribute('aria-busy')).toBe('true')
})

test('aria-activedescendant tracks arrow navigation while focus stays in the input', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  const before = input.element().getAttribute('aria-activedescendant')
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => {
    expect(input.element().getAttribute('aria-activedescendant')).not.toBe(before)
  })
  expect(document.activeElement).toBe(input.element())
  expect(document.activeElement?.getAttribute('role')).toBe('combobox')
})

test('outside detection: a pointerdown inside the panel does not close it (focus-out containment)', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  const option = document.querySelector<HTMLElement>('[role="option"]')!
  // A plain, non-focusable option row: clicking it must not blur the input
  // or register as an "outside" pointerdown (usePopover's containment
  // check treats the whole positioner subtree as "inside").
  option.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

test('openOnFocus defaults to true when filter=false, opening before any typing', async () => {
  const screen = await render(ComboboxFixture, { props: { filter: false } })
  const input = screen.getByRole('combobox')
  ;(input.element() as HTMLElement).focus()
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
})

test('openOnFocus defaults to true in local-filter mode too — focusing an empty field shows every option with nothing typed', async () => {
  const screen = await render(ComboboxFixture)
  const input = screen.getByRole('combobox')
  ;(input.element() as HTMLElement).focus()
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
  await vi.waitFor(() => {
    expect(document.querySelectorAll('.ui-select-option-label').length).toBe(5)
  })
  await expect.element(screen.getByTestId('query')).toHaveTextContent('')
})

test('openOnFocus="false" opts back out — focusing alone does not open the panel', async () => {
  const screen = await render(ComboboxFixture, { props: { openOnFocus: false } })
  const input = screen.getByRole('combobox')
  ;(input.element() as HTMLElement).focus()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('the chevron button is a standalone open/close toggle, independent of focus/typing', async () => {
  const screen = await render(ComboboxFixture, { props: { openOnFocus: false } })
  const chevron = screen.getByRole('button', { name: 'Toggle options' })

  await chevron.click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
  await vi.waitFor(() => {
    expect(document.querySelectorAll('.ui-select-option-label').length).toBe(5)
  })

  await chevron.click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('a preselected value deep in a long list opens centered, not flush against the panel edge — matching Select', async () => {
  const items = Array.from({ length: 200 }, (_, i) => ({ label: `Item ${i}`, value: i }))
  const screen = await render(Combobox, {
    props: { items, modelValue: 100, virtualize: { itemSize: 32 } },
  })
  const input = screen.getByRole('combobox')
  await input.click()
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  await vi.waitFor(() => {
    const active = document.querySelector('[role="option"][data-active]')
    expect(active?.textContent).toContain('Item 100')
  })

  // Measured on screen, relative to the list's own box.
  await vi.waitFor(() => {
    const list = document.querySelector<HTMLElement>('.ui-select-body')!
    const activeRow = document.querySelector<HTMLElement>('[role="option"][data-active]')!
    const listRect = list.getBoundingClientRect()
    const rowRect = activeRow.getBoundingClientRect()
    const rowMidpoint = rowRect.top + rowRect.height / 2 - listRect.top
    // Flush against an edge ('nearest', the bug) puts the row within a row-
    // height of 0 or the panel's own height; centered leaves real margin on
    // both sides.
    expect(rowMidpoint).toBeGreaterThan(40)
    expect(rowMidpoint).toBeLessThan(listRect.height - 40)
  })
})

test('multiple: selecting options renders removable chips in the input area; the × removes just that one, and the panel stays open the whole time', async () => {
  const screen = await render(ComboboxFixture, { props: { multiple: true } })
  const input = screen.getByRole('combobox')
  await input.click() // openOnFocus opens with Apple already active
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  await userEvent.keyboard('{Enter}') // apple
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await userEvent.keyboard('{ArrowDown}')
  await userEvent.keyboard('{Enter}') // banana
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["apple","banana"]')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  // Query clears after each pick so the next keystroke starts a fresh search.
  await expect.element(screen.getByTestId('query')).toHaveTextContent('')

  const chips = document.querySelectorAll('.ui-chip')
  expect(chips.length).toBe(2)
  expect(chips[0]!.textContent).toContain('Apple')

  const removeApple = chips[0]!.querySelector<HTMLButtonElement>('.ui-chip-remove')!
  await userEvent.click(removeApple)
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["banana"]')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

test('motion=false disables the chip transition, including its move (reflow) animation', async () => {
  const screen = await render(Combobox, {
    props: {
      items: [
        { label: 'Apple', value: 'apple' },
        { label: 'Banana', value: 'banana' },
      ],
      multiple: true,
      modelValue: ['apple', 'banana'],
      motion: false,
    },
    global: { stubs: { 'transition-group': false } },
  })
  const chips = screen.container.querySelector<HTMLElement>('.ui-combobox-chips')!
  expect(chips.getAttribute('data-motion')).toBe('off')

  const probe = document.createElement('span')
  probe.className = 'ui-chip-item-move'
  chips.appendChild(probe)
  const duration = getComputedStyle(probe).transitionDuration
  probe.remove()
  expect(duration).toBe('0s')
})

test('multiple: clicking an already-selected row in the panel toggles it back off (filterable and re-toggleable, matching Select)', async () => {
  const screen = await render(ComboboxFixture, { props: { multiple: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

  await userEvent.keyboard('{Enter}') // apple
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["apple"]')

  const appleOption = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) =>
    el.textContent?.includes('Apple'),
  )!
  expect(appleOption.getAttribute('aria-selected')).toBe('true')
  await userEvent.click(appleOption)
  await expect.element(screen.getByTestId('model')).toHaveTextContent('[]')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

test('multiple: Backspace on an empty query removes the last chip', async () => {
  const screen = await render(ComboboxFixture, { props: { multiple: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.keyboard('{Enter}') // apple
  await userEvent.keyboard('{ArrowDown}')
  await userEvent.keyboard('{Enter}') // banana
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["apple","banana"]')

  await userEvent.keyboard('{Backspace}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["apple"]')
})

test('multiple: Backspace with text still in the query edits the text, not the chips', async () => {
  const screen = await render(ComboboxFixture, { props: { multiple: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.keyboard('{Enter}') // apple

  await userEvent.type(input, 'x')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('x')
  await userEvent.keyboard('{Backspace}')
  await expect.element(screen.getByTestId('query')).toHaveTextContent('')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["apple"]')
})

test('multiple + allowCustom: Enter on the Create row adds the raw text as a new chip and keeps the panel open', async () => {
  const screen = await render(ComboboxFixture, { props: { multiple: true, allowCustom: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'Elderberry')
  await vi.waitFor(() => expect(activeOptionText()).toBe('Create "Elderberry"'))

  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toHaveTextContent('["Elderberry"]')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  // `items` doesn't list it, and it still shows, and comes out like any other.
  const chip = () => document.querySelector('.ui-combobox-chips .ui-chip')
  expect(chip()?.textContent).toContain('Elderberry')
  chip()!.querySelector('button')!.click()
  await expect.element(screen.getByTestId('model')).toHaveTextContent('[]')
})

test('header and footer slots render around the listbox only when provided, with a live count in header', async () => {
  const screen = await render(ComboboxFixture, { props: { withHeader: true, withFooter: true } })
  const input = screen.getByRole('combobox')
  await input.click()
  await expect.element(screen.getByRole('listbox')).toBeInTheDocument()
  await expect.element(screen.getByTestId('combobox-header')).toHaveTextContent('5 of 5')
  await expect.element(screen.getByTestId('combobox-footer')).toBeInTheDocument()

  await userEvent.type(input, 'ban')
  await expect.element(screen.getByTestId('combobox-header')).toHaveTextContent('1 of 5')

  await screen.unmount()

  const bare = await render(ComboboxFixture)
  await bare.getByRole('combobox').click()
  await expect.element(bare.getByRole('listbox')).toBeInTheDocument()
  expect(document.querySelector('.ui-select-header')).toBeNull()
  expect(document.querySelector('.ui-select-footer')).toBeNull()
})

test('hidden inputs carry the selection into FormData; multiple repeats the name', async () => {
  const screen = await render(ComboboxFormFixture)
  const form = screen.getByTestId('form').element() as HTMLFormElement
  const trigger = form.querySelector('[role="combobox"]') as HTMLElement
  trigger.focus() // openOnFocus opens with Apple already active
  await userEvent.keyboard('{Enter}')

  await vi.waitFor(() => {
    const data = new FormData(form)
    expect(data.get('fruit')).toBe('apple')
  })

  await screen.unmount()
  const multi = await render(ComboboxFormFixture, { props: { multiple: true } })
  const multiForm = multi.getByTestId('form').element() as HTMLFormElement
  const multiTrigger = multiForm.querySelector('[role="combobox"]') as HTMLElement
  multiTrigger.focus()
  await userEvent.keyboard('{Enter}') // apple
  await userEvent.keyboard('{ArrowDown}')
  await userEvent.keyboard('{Enter}') // banana
  await vi.waitFor(() => {
    const data = new FormData(multiForm)
    expect(data.getAll('fruit')).toEqual(['apple', 'banana'])
  })
})

test('multiple without maxLabels wraps its chips inside the field', async () => {
  const { h } = await import('vue')
  const items = Array.from({ length: 10 }, (_, i) => ({ label: `Item ${i + 1}`, value: i + 1 }))
  const screen = await render(() =>
    h('div', { style: 'inline-size: 380px' }, [
      h(Combobox as never, { items, multiple: true, modelValue: items.map((i) => i.value) }),
    ]),
  )
  const field = screen.container.querySelector<HTMLElement>('.ui-input')!.getBoundingClientRect()
  const chips = [...screen.container.querySelectorAll<HTMLElement>('.ui-chip')].map((chip) =>
    chip.getBoundingClientRect(),
  )
  expect(chips).toHaveLength(10)
  for (const chip of chips) {
    expect(chip.left).toBeGreaterThanOrEqual(field.left - 1)
    expect(chip.right).toBeLessThanOrEqual(field.right + 1)
  }
  expect(new Set(chips.map((chip) => Math.round(chip.top))).size).toBeGreaterThan(1)
})

test('multiple keeps one chip, the text and the chevron on one line when they fit', async () => {
  const items = [{ label: 'Alex Morgan', value: 'a' }]
  const screen = await render(() =>
    h('div', { style: 'inline-size: 18rem' }, [
      h(Combobox as never, {
        items,
        multiple: true,
        size: 'sm',
        modelValue: ['a'],
        placeholder: 'Choose staff',
      }),
    ]),
  )
  const top = (selector: string) =>
    screen.container.querySelector<HTMLElement>(selector)!.getBoundingClientRect()
  const chip = top('.ui-chip')
  const chevron = top('.ui-combobox-chevron')
  const input = top('.ui-input-el')
  expect(Math.abs(chevron.top + chevron.height / 2 - (chip.top + chip.height / 2))).toBeLessThan(2)
  expect(Math.abs(input.top + input.height / 2 - (chip.top + chip.height / 2))).toBeLessThan(2)
})

test('the keyboard key reads Enter by default, so a phone sends Enter to pick the match', async () => {
  const items = [{ label: 'Apple', value: 'apple' }]
  const screen = await render(Combobox, { props: { items } })
  const input = screen.getByRole('combobox').element() as HTMLInputElement
  expect(input.getAttribute('enterkeyhint')).toBe('enter')
  await screen.unmount()

  const custom = await render(Combobox, { props: { items }, attrs: { enterkeyhint: 'go' } })
  const customInput = custom.getByRole('combobox').element() as HTMLInputElement
  expect(customInput.getAttribute('enterkeyhint')).toBe('go')
})

test('multiple: content in #start stays at the start of the field, before the chips', async () => {
  const value = shallowRef<number[]>([])
  await render(() =>
    h(
      Combobox as never,
      {
        items: [
          { label: 'No error', value: 1 },
          { label: 'Fixed', value: 2 },
        ],
        multiple: true,
        modelValue: value.value,
        placeholder: 'Outcome',
      },
      { start: () => h('span', { class: 'test-flag' }, '⚑') },
    ),
  )
  const flag = () => document.querySelector<HTMLElement>('.test-flag')!.getBoundingClientRect()
  const input = () => document.querySelector<HTMLElement>('input')!.getBoundingClientRect()
  await vi.waitFor(() => expect(flag().width).toBeGreaterThan(0))
  // No chips: nothing between the icon and the text but the field's own gap.
  const emptyGap = input().left - flag().right
  value.value = [1]
  await vi.waitFor(() => expect(document.querySelector('.ui-chip')).not.toBeNull())
  const chip = document.querySelector<HTMLElement>('.ui-chip')!.getBoundingClientRect()
  expect(flag().right).toBeLessThanOrEqual(chip.left)
  expect(chip.right).toBeLessThanOrEqual(input().left)
  expect(emptyGap).toBeLessThan(12)
})

test('a picked option crossfades in over the typed text, like Select, and typing takes over again', async () => {
  // Real transitions, so the crossfade's classes show.
  const screen = await render(ComboboxFixture, { global: { stubs: { transition: false } } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'cran')
  await expect.element(screen.getByRole('option', { name: 'Cranberry' })).toBeVisible()
  await screen.getByRole('option', { name: 'Cranberry' }).click()
  // The picked label comes in through the overlay's crossfade, from the typed text.
  await vi.waitFor(() =>
    expect(
      document.querySelector('.ui-input-display .ui-animated-text-enter-active'),
    ).not.toBeNull(),
  )
  await vi.waitFor(() => expect(input.element()).toHaveValue('Cranberry'))
  await vi.waitFor(() =>
    expect(document.querySelector('.ui-input-display')?.textContent).toContain('Cranberry'),
  )
  // Typing again shows the field's own text, with no overlay over it.
  input.element().focus()
  await userEvent.type(input, 'x')
  await vi.waitFor(() => expect(document.querySelector('.ui-input-display')).toBeNull())
})

test('the first pick crossfades in from the empty field too', async () => {
  const screen = await render(ComboboxFixture, { global: { stubs: { transition: false } } })
  const input = screen.getByRole('combobox')
  await input.click()
  await screen.getByRole('option', { name: 'Cranberry' }).click()
  await vi.waitFor(() =>
    expect(
      document.querySelector('.ui-input-display .ui-animated-text-enter-active'),
    ).not.toBeNull(),
  )
})

test('with no placeholder and no value, nothing is drawn over the field, and the first pick still fades in', async () => {
  const items = [
    { label: 'Apple', value: 'apple' },
    { label: 'Cranberry', value: 'cranberry' },
  ]
  const screen = await render(Combobox, {
    props: { items, 'aria-label': 'Fruit' },
    global: { stubs: { transition: false } },
  })
  // Nothing to show: no overlay to mount or measure.
  expect(document.querySelector('.ui-input-display')).toBeNull()
  const input = screen.getByRole('combobox')
  await input.click()
  await screen.getByRole('option', { name: 'Cranberry' }).click()
  await vi.waitFor(() =>
    expect(
      document.querySelector('.ui-input-display .ui-animated-text-enter-active'),
    ).not.toBeNull(),
  )
  await vi.waitFor(() =>
    expect(document.querySelector('.ui-input-display')?.textContent).toContain('Cranberry'),
  )
})

test('with motion off a pick writes the label straight into the field', async () => {
  const items = [
    { label: 'Apple', value: 'apple' },
    { label: 'Cranberry', value: 'cranberry' },
  ]
  const screen = await render(Combobox, { props: { items, motion: false, 'aria-label': 'Fruit' } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'cran')
  await screen.getByRole('option', { name: 'Cranberry' }).click()
  await vi.waitFor(() => expect(input.element()).toHaveValue('Cranberry'))
  expect(document.querySelector('.ui-input-display')).toBeNull()
})

test('nothing matching what you typed says what: "No results for …"; no query, just "No results"', async () => {
  const items = [
    { label: 'Apple', value: 'apple' },
    { label: 'Banana', value: 'banana' },
  ]
  const screen = await render(Combobox, { props: { items, 'aria-label': 'Fruit' } })
  const input = screen.getByRole('combobox')
  await input.click()
  await userEvent.type(input, 'kiwi')
  await vi.waitFor(() =>
    expect(document.querySelector('.ui-select-empty')?.textContent?.trim()).toBe(
      'No results for "kiwi"',
    ),
  )
  // Closed first: its empty row now covers the next field.
  screen.unmount()
  const none = await render(Combobox, { props: { items: [], 'aria-label': 'Empty' } })
  await none.getByRole('combobox', { name: 'Empty' }).click()
  await vi.waitFor(() =>
    expect(
      [...document.querySelectorAll('.ui-select-empty')].map((el) => el.textContent?.trim()),
    ).toContain('No results'),
  )
})

test('a Combobox a Drawer focuses on open stays closed, so the first Escape closes the drawer', async () => {
  const { default: Drawer } = await import('../src/components/Drawer/Drawer.vue')
  const open = shallowRef(false)
  await render({
    setup: () => () =>
      h(
        Drawer,
        { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Filters' },
        {
          default: () => h(Combobox as never, { items: ['Accra', 'Lagos'], 'aria-label': 'City' }),
        },
      ),
  })
  open.value = true
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('combobox'))
  await new Promise((r) => setTimeout(r, 100))
  expect(document.activeElement!.getAttribute('aria-expanded')).toBe('false')

  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(open.value).toBe(false))
})

test('multiple: with chips on several lines, the text stays inside the field in a grid form', async () => {
  const items = ['Apple', 'Banana', 'Cherry', 'Cranberry'].map((label) => ({ label, value: label }))
  await render(() =>
    h('form', { style: 'display: grid; width: 230px' }, [
      h(Field, { label: 'Fruit' }, () =>
        h(Combobox as any, { items, multiple: true, modelValue: items.map((item) => item.value) }),
      ),
    ]),
  )
  const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
  expect(box('.ui-input-el').bottom).toBeLessThanOrEqual(box('.ui-input').bottom)
})
