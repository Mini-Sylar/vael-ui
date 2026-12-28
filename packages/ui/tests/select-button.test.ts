import '../src/style.css'
import { h, nextTick, type Component } from 'vue'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import SelectButtonFixture from './fixtures/SelectButtonFixture.vue'
import Field from '../src/components/Field/Field.vue'
import SelectButton from '../src/components/SelectButton/SelectButton.vue'
import { clickAndFocus, isWebKit } from './utils/keys'

test('single select via click', async () => {
  const screen = await render(SelectButtonFixture, {})
  const grid = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="single"] input[value="grid"]',
  )!
  await userEvent.click(grid)
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('grid')
})

test('arrow keys move selection and skip the disabled option, wrapping', async () => {
  const screen = await render(SelectButtonFixture, {})
  const list = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="single"] input[value="list"]',
  )!
  // Click first so focus and checked state agree (list starts pre-checked by
  // the fixture already, but a real click keeps the premise unambiguous).
  await clickAndFocus(list)

  await userEvent.keyboard('{ArrowRight}')
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('grid')

  // "board" is disabled: native roving skips it and wraps back to "list". Safari's radios stop at the end.
  await userEvent.keyboard(isWebKit ? '{ArrowLeft}' : '{ArrowRight}')
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('list')
})

test('allowEmpty clears the model on re-clicking the active option', async () => {
  const screen = await render(SelectButtonFixture, {})
  const list = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="single"] input[value="list"]',
  )!
  await userEvent.click(list)
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('null')
})

test('allowEmpty: the same option can be re-selected after being cleared', async () => {
  const screen = await render(SelectButtonFixture, {})
  const list = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="single"] input[value="list"]',
  )!
  await userEvent.click(list)
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('null')
  await userEvent.click(list)
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('list')
})

test('allowEmpty=false keeps the active option selected on re-click', async () => {
  const screen = await render(SelectButtonFixture, { props: { allowEmpty: false } })
  const list = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="single"] input[value="list"]',
  )!
  await userEvent.click(list)
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('list')
})

test('multiple mode toggles options independently', async () => {
  const screen = await render(SelectButtonFixture, {})
  const listInput = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="multi"] input[value="list"]',
  )!
  const gridInput = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="multi"] input[value="grid"]',
  )!
  await userEvent.click(listInput)
  await expect.element(screen.getByTestId('multi-value')).toHaveTextContent('["list"]')
  await userEvent.click(gridInput)
  await expect.element(screen.getByTestId('multi-value')).toHaveTextContent('["list","grid"]')
  await userEvent.click(listInput)
  await expect.element(screen.getByTestId('multi-value')).toHaveTextContent('["grid"]')
})

test('disabled option cannot be selected', async () => {
  const screen = await render(SelectButtonFixture, {})
  const board = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="single"] input[value="board"]',
  )!
  expect(board.disabled).toBe(true)
})

test('indicator lands on the checked option and is suppressed on first mount', async () => {
  const screen = await render(SelectButton, {
    props: {
      items: [
        { label: 'List', value: 'list' },
        { label: 'Grid', value: 'grid' },
      ],
      modelValue: 'grid',
    },
  })
  await nextTick()
  const indicator = screen.container.querySelector<HTMLElement>('.ui-select-button-indicator')!
  // Real insetInlineStart/inlineSize (useTabIndicator's sizing: 'bounds'),
  // not translate/scale — SelectButton needs an actual layout width for its
  // border-radius to render correctly on the scaled axis (see
  // useTabIndicator.ts's own doc on the option).
  expect(indicator.style.insetInlineStart).not.toBe('')
  expect(indicator.style.inlineSize).not.toBe('')
  expect(indicator.style.transitionDuration).toBe('0ms')
})

test('indicator mounted on a later option appears there without sliding in', async () => {
  const screen = await render(SelectButton, {
    props: {
      items: [
        { label: 'AM', value: 'AM' },
        { label: 'PM', value: 'PM' },
      ],
      modelValue: 'PM',
    },
  })
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
  await frame()
  await frame()
  const indicator = screen.container.querySelector<HTMLElement>('.ui-select-button-indicator')!
  expect(indicator.style.transitionDuration).toBe('0ms')
  expect(getComputedStyle(indicator).insetInlineStart).toBe(indicator.style.insetInlineStart)
})

test('FormData carries selections for single and multiple modes', async () => {
  const screen = await render(SelectButtonFixture, {})
  const form = screen.container.querySelector<HTMLFormElement>('[data-testid="form"]')!
  const data = new FormData(form)
  expect(data.get('single-choice')).toBe('list')
  expect(data.getAll('multi-choice')).toEqual(['list', 'grid'])
})

test('Field label wires aria-labelledby on the group, and Field disabled disables every option', async () => {
  const screen = await render(Field, {
    props: { label: 'View', disabled: true },
    slots: {
      default: () =>
        h(SelectButton as Component, {
          modelValue: null,
          items: [
            { label: 'List', value: 'list' },
            { label: 'Grid', value: 'grid' },
          ],
        }),
    },
  })
  const group = screen.container.querySelector('.ui-select-button')!
  const label = screen.container.querySelector('.ui-field-label')!
  expect(group.getAttribute('role')).toBe('radiogroup')
  expect(group.getAttribute('aria-labelledby')).toBe(label.id)
  expect(group.getAttribute('data-invalid')).toBeNull()
  for (const input of screen.container.querySelectorAll<HTMLInputElement>(
    '.ui-select-button-input',
  )) {
    expect(input.disabled).toBe(true)
  }
})

test('Field error flips data-invalid on the group', async () => {
  const screen = await render(Field, {
    props: { label: 'View', error: 'Required' },
    slots: {
      default: () =>
        h(SelectButton as Component, {
          modelValue: null,
          items: [{ label: 'List', value: 'list' }],
        }),
    },
  })
  const group = screen.container.querySelector('.ui-select-button')!
  expect(group.hasAttribute('data-invalid')).toBe(true)
})

test('multiple mode gets role="group", not role="radiogroup"', async () => {
  const screen = await render(SelectButton, {
    props: {
      multiple: true,
      modelValue: [],
      items: [{ label: 'List', value: 'list' }],
    },
  })
  expect(screen.container.querySelector('.ui-select-button')!.getAttribute('role')).toBe('group')
})

test('a narrow column never clips its options', async () => {
  const SelectButton = (await import('../src/components/SelectButton/SelectButton.vue')).default
  const { h } = await import('vue')
  const { render } = await import('vitest-browser-vue')
  render(() =>
    h('div', { style: 'display: grid; grid-template-columns: 120px' }, [
      h(SelectButton as never, {
        modelValue: 'gentle',
        'aria-label': 'Spring',
        items: ['snappy', 'smooth', 'bouncy', 'gentle'].map((value) => ({ label: value, value })),
      }),
    ]),
  )
  const root = document.querySelector<HTMLElement>('.ui-select-button')!
  expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth + 1)
})

// A pointer drag on the single SelectButton, in viewport px.
function pointer(target: Element, type: string, x: number, init: PointerEventInit = {}) {
  const y = target.getBoundingClientRect().top + 4
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      composed: true,
      pointerId: 7,
      isPrimary: true,
      pointerType: 'mouse',
      button: 0,
      clientX: x,
      clientY: y,
      ...init,
    }),
  )
}
const centerOf = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.left + r.width / 2
}
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

test('dragging the selected option to another selects it once, on release', async () => {
  const changes: unknown[] = []
  const screen = await render(SelectButton, {
    props: {
      items: [
        { label: 'Day', value: 'day' },
        { label: 'Week', value: 'week' },
        { label: 'Month', value: 'month' },
      ],
      modelValue: 'day',
      onChange: (value: unknown) => changes.push(value),
    },
  })
  await frame()
  const root = screen.container.querySelector<HTMLElement>('.ui-select-button')!
  const [day, week, month] = [...root.querySelectorAll<HTMLElement>('.ui-select-button-option')]
  const input = day!.querySelector('input')!
  const indicator = root.querySelector<HTMLElement>('.ui-select-button-indicator')!
  pointer(input, 'pointerdown', centerOf(day!))
  expect(root.hasAttribute('data-pressed')).toBe(true)
  pointer(window.document.body, 'pointermove', centerOf(week!))
  expect(root.hasAttribute('data-dragging')).toBe(true)
  // It follows the pointer, less the 3px that started the drag, as wide as the option under it.
  const box = indicator.getBoundingClientRect()
  expect(Math.abs(box.left + box.width / 2 + 3 - centerOf(week!))).toBeLessThan(1)
  expect(week!.hasAttribute('data-over')).toBe(true)
  pointer(window.document.body, 'pointermove', centerOf(month!))
  expect(changes).toEqual([])
  pointer(window.document.body, 'pointerup', centerOf(month!) + 6)
  expect(changes).toEqual(['month'])
  expect(root.hasAttribute('data-dragging')).toBe(false)
  expect(root.hasAttribute('data-pressed')).toBe(false)
  expect(month!.hasAttribute('data-over')).toBe(false)
  // The click a real release fires is not a click on the option under it.
  input.click()
  expect(changes).toEqual(['month'])
})

test('a drag let go over where it started changes nothing, and never clears', async () => {
  const changes: unknown[] = []
  const screen = await render(SelectButton, {
    props: {
      items: [
        { label: 'Day', value: 'day' },
        { label: 'Week', value: 'week' },
      ],
      modelValue: 'day',
      onChange: (value: unknown) => changes.push(value),
    },
  })
  await frame()
  const root = screen.container.querySelector<HTMLElement>('.ui-select-button')!
  const [day, week] = [...root.querySelectorAll<HTMLElement>('.ui-select-button-option')]
  const input = day!.querySelector('input')!
  pointer(input, 'pointerdown', centerOf(day!))
  pointer(window.document.body, 'pointermove', centerOf(week!))
  pointer(window.document.body, 'pointermove', centerOf(day!) + 2)
  pointer(window.document.body, 'pointerup', centerOf(day!) + 2)
  input.click()
  expect(changes).toEqual([])
  // It goes back to the selection.
  await frame()
  await frame()
  const indicator = root.querySelector<HTMLElement>('.ui-select-button-indicator')!
  expect(indicator.style.transitionDuration).toBe('')
})

test('a drag lands on the nearest option that is not disabled, and only starts on the selected one', async () => {
  const screen = await render(SelectButtonFixture, {})
  const root = screen.container.querySelector<HTMLElement>('[data-testid="single"]')!
  const [list, grid, board] = [...root.querySelectorAll<HTMLElement>('.ui-select-button-option')]
  // From an option that isn't selected nothing slides.
  pointer(grid!.querySelector('input')!, 'pointerdown', centerOf(grid!))
  expect(root.hasAttribute('data-pressed')).toBe(false)
  pointer(window.document.body, 'pointerup', centerOf(grid!))

  pointer(list!.querySelector('input')!, 'pointerdown', centerOf(list!))
  pointer(window.document.body, 'pointermove', centerOf(board!) + 40)
  expect(board!.hasAttribute('data-over')).toBe(false)
  expect(grid!.hasAttribute('data-over')).toBe(true)
  pointer(window.document.body, 'pointerup', centerOf(board!) + 40)
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('grid')
})

test('Escape mid-drag puts it back and changes nothing', async () => {
  const screen = await render(SelectButtonFixture, {})
  const root = screen.container.querySelector<HTMLElement>('[data-testid="single"]')!
  const [list, grid] = [...root.querySelectorAll<HTMLElement>('.ui-select-button-option')]
  pointer(list!.querySelector('input')!, 'pointerdown', centerOf(list!))
  pointer(window.document.body, 'pointermove', centerOf(grid!))
  const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  window.document.body.dispatchEvent(escape)
  expect(escape.defaultPrevented).toBe(true)
  expect(root.hasAttribute('data-dragging')).toBe(false)
  pointer(window.document.body, 'pointerup', centerOf(grid!))
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('list')
})

test('a cancelled drag changes nothing', async () => {
  const screen = await render(SelectButtonFixture, {})
  const root = screen.container.querySelector<HTMLElement>('[data-testid="single"]')!
  const [list, grid] = [...root.querySelectorAll<HTMLElement>('.ui-select-button-option')]
  pointer(list!.querySelector('input')!, 'pointerdown', centerOf(list!))
  pointer(window.document.body, 'pointermove', centerOf(grid!))
  pointer(window.document.body, 'pointercancel', centerOf(grid!))
  expect(root.hasAttribute('data-dragging')).toBe(false)
  await expect.element(screen.getByTestId('single-value')).toHaveTextContent('list')
})

test('multiple mode does not drag', async () => {
  const screen = await render(SelectButtonFixture, {})
  const root = screen.container.querySelector<HTMLElement>('[data-testid="multi"]')!
  const [list] = [...root.querySelectorAll<HTMLElement>('.ui-select-button-option')]
  await userEvent.click(list!.querySelector('input')!)
  pointer(list!.querySelector('input')!, 'pointerdown', centerOf(list!))
  expect(root.hasAttribute('data-pressed')).toBe(false)
  pointer(window.document.body, 'pointerup', centerOf(list!))
})
