// The 0.5.9 gaps an app reached into .ui-* classes for: parts, a label slot, variables and roles.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Radio from '../src/components/Radio/Radio.vue'
import OtpInput from '../src/components/OtpInput/OtpInput.vue'
import Tree from '../src/components/Tree/Tree.vue'
import TreeSelect from '../src/components/TreeSelect/TreeSelect.vue'
import Resizable from '../src/components/Resizable/Resizable.vue'
import Popover from '../src/components/Popover/Popover.vue'
import Input from '../src/components/Input/Input.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import DatePicker from '../src/components/DatePicker/DatePicker.vue'
import PasswordInput from '../src/components/PasswordInput/PasswordInput.vue'
import InputNumber from '../src/components/InputNumber/InputNumber.vue'
import Editable from '../src/components/Editable/Editable.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'

const nodes = [
  { label: 'Fruits', value: 'fruits', children: [{ label: 'Apple', value: 'apple' }] },
  { label: 'Bread', value: 'bread' },
]

test('Radio: ui.frame and ui.dot reach the circle box and the dot, for a colour swatch', async () => {
  const screen = await render(() =>
    h(RadioGroup, { modelValue: 'red', 'aria-label': 'Colour' }, () =>
      h(Radio, {
        value: 'red',
        'aria-label': 'Red',
        ui: {
          frame: { class: 'swatch', style: { inlineSize: '28px', blockSize: '28px' } },
          control: { style: { background: 'rgb(220, 38, 38)' } },
          dot: { style: { background: 'rgb(255, 255, 255)' } },
        },
      }),
    ),
  )
  const frame = screen.container.querySelector<HTMLElement>('.ui-radio-frame')!
  expect(frame).toHaveClass('swatch')
  expect(frame.getBoundingClientRect().width).toBe(28)
  const dot = screen.container.querySelector<HTMLElement>('.ui-radio-dot')!
  expect(getComputedStyle(dot).backgroundColor).toBe('rgb(255, 255, 255)')
})

test('OtpInput: ui.cells reaches the row that holds the cells', async () => {
  const screen = await render(OtpInput, {
    props: { 'aria-label': 'Code', ui: { cells: { class: 'roomy', style: { gap: '20px' } } } },
  })
  const cells = screen.container.querySelector<HTMLElement>('.ui-otp-cells')!
  expect(cells).toHaveClass('roomy')
  expect(getComputedStyle(cells).columnGap).toBe('20px')
})

test('Tree: #label replaces the text and keeps the chevron; ui.branch and ui.group reach the wrappers', async () => {
  const screen = await render(() =>
    h(
      Tree as never,
      {
        items: nodes,
        filterable: false,
        motion: false,
        'aria-label': 'Food',
        ui: { branch: { class: 'my-branch' }, group: { class: 'my-group' } },
      },
      { label: ({ node }: { node: { label: string } }) => h('b', `${node.label}!`) },
    ),
  )
  const fruits = screen.container.querySelector<HTMLElement>('[data-tree-value="fruits"]')!
  expect(fruits.querySelector('.ui-tree-label b')?.textContent).toBe('Fruits!')
  expect(fruits.querySelector('.ui-tree-chevron')).not.toBeNull()
  expect(screen.container.querySelectorAll('.ui-tree-node.my-branch')).toHaveLength(2)
  fruits.querySelector<HTMLElement>('.ui-tree-chevron')!.click()
  await vi.waitFor(() =>
    expect(screen.container.querySelector('.ui-tree-rows.my-group')).not.toBeNull(),
  )
  // The tree's own list of rows is not a folder's group.
  expect(screen.container.querySelector('.ui-tree-list > .ui-tree-rows')).not.toHaveClass(
    'my-group',
  )
})

test('Tree: --ui-tree-selected-bg recolours the selected row', async () => {
  const screen = await render(Tree, {
    props: {
      items: nodes,
      modelValue: 'bread',
      filterable: false,
      motion: false,
      'aria-label': 'Food',
      style: { '--ui-tree-selected-bg': 'rgb(1, 2, 3)' },
    },
  })
  const highlight = screen.container.querySelector<HTMLElement>(
    '[data-tree-value="bread"] .ui-tree-row-highlight',
  )!
  expect(getComputedStyle(highlight).backgroundColor).toBe('rgb(1, 2, 3)')
})

test('TreeSelect: #label replaces a row’s text and keeps its chevron', async () => {
  render(() =>
    h(
      TreeSelect as never,
      { items: nodes, open: true, motion: false, 'aria-label': 'Food' },
      { label: ({ node }: { node: { label: string } }) => h('i', node.label.toUpperCase()) },
    ),
  )
  await vi.waitFor(() =>
    expect(document.querySelector('[data-tree-value="fruits"] .ui-tree-label i')).not.toBeNull(),
  )
  const fruits = document.querySelector<HTMLElement>('[data-tree-value="fruits"]')!
  expect(fruits.querySelector('.ui-tree-label')!.textContent).toBe('FRUITS')
  expect(fruits.querySelector('.ui-tree-chevron')).not.toBeNull()
})

test('Resizable: --ui-resizable-handle-color colours the handle line while it is active', async () => {
  const screen = await render(() =>
    h('div', { style: { display: 'flex', '--ui-resizable-handle-color': 'rgb(4, 5, 6)' } }, [
      h(Resizable, { size: 200 }, () => 'Panel'),
    ]),
  )
  const handle = screen.container.querySelector<HTMLElement>('.ui-resizable-handle')!
  handle.setAttribute('data-active', '')
  expect(getComputedStyle(handle, '::after').backgroundColor).toBe('rgb(4, 5, 6)')
})

test('Popover: the panel is a non-modal dialog named by its trigger, with data-state', async () => {
  const open = shallowRef(false)
  const screen = await render(() =>
    h(
      Popover as never,
      { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), motion: false },
      {
        trigger: ({ setTriggerEl }: { setTriggerEl: (el: unknown) => void }) =>
          h('button', { ref: setTriggerEl, onClick: () => (open.value = !open.value) }, 'Filters'),
        default: () => h('button', 'Apply'),
      },
    ),
  )
  await screen.getByRole('button', { name: 'Filters' }).click()
  await expect.element(screen.getByRole('dialog', { name: 'Filters' })).toBeVisible()
  const panel = document.querySelector<HTMLElement>('.ui-popover-panel')!
  expect(panel).toHaveAttribute('aria-modal', 'false')
  expect(panel).toHaveAttribute('data-state', 'open')
})

test('Popover: your own role and name win, and a closed force-mounted panel says closed', async () => {
  render(() =>
    h(
      Popover as never,
      { open: false, forceMount: true, role: 'region', 'aria-label': 'Help' },
      { default: () => 'Help' },
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-popover-panel')).not.toBeNull())
  const panel = document.querySelector<HTMLElement>('.ui-popover-panel')!
  expect(panel).toHaveAttribute('role', 'region')
  expect(panel).not.toHaveAttribute('aria-modal')
  expect(panel).not.toHaveAttribute('aria-labelledby')
  expect(panel).toHaveAttribute('data-state', 'closed')
})

test('Input: variant="ghost" drops the frame, fills on hover and keeps the red border when invalid', async () => {
  const screen = await render(() => [
    h(Input, { variant: 'ghost', 'aria-label': 'Ghost', 'data-testid': 'ghost' }),
    h(Input, { variant: 'ghost', invalid: true, 'aria-label': 'Bad', 'data-testid': 'bad' }),
  ])
  const frame = (id: string) =>
    (screen.getByTestId(id).element() as HTMLElement).closest<HTMLElement>('.ui-input')!
  expect(getComputedStyle(frame('ghost')).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(frame('ghost')).borderTopColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(frame('bad')).borderTopColor).not.toBe('rgba(0, 0, 0, 0)')
  await screen.getByTestId('ghost').hover()
  await vi.waitFor(() =>
    expect(getComputedStyle(frame('ghost')).backgroundColor).not.toBe('rgba(0, 0, 0, 0)'),
  )
})

test('Combobox, DatePicker and PasswordInput pass variant="ghost" to their Input frame', async () => {
  const screen = await render(() => [
    h(Combobox as never, {
      variant: 'ghost',
      items: [],
      'aria-label': 'Combo',
      'data-testid': 'combo',
    }),
    h(DatePicker, { variant: 'ghost', 'aria-label': 'Date', 'data-testid': 'date' }),
    h(PasswordInput, { variant: 'ghost', 'aria-label': 'Password', 'data-testid': 'pass' }),
  ])
  expect(screen.container.querySelectorAll('.ui-input--ghost')).toHaveLength(3)
})

test('InputNumber and Editable pass variant="ghost" to their Input frame', async () => {
  const screen = await render(() => [
    h(InputNumber, { variant: 'ghost', 'aria-label': 'Count' }),
    h(Editable, { variant: 'ghost', editing: true, modelValue: 'Name', 'aria-label': 'Name' }),
  ])
  await vi.waitFor(() =>
    expect(screen.container.querySelectorAll('.ui-input--ghost')).toHaveLength(2),
  )
})

test('Textarea: variant="ghost" drops the frame and keeps the red border when invalid', async () => {
  const screen = await render(() => [
    h(Textarea, { variant: 'ghost', 'aria-label': 'Notes', 'data-testid': 'ghost' }),
    h(Textarea, { variant: 'ghost', invalid: true, 'aria-label': 'Bad', 'data-testid': 'bad' }),
  ])
  const frame = (id: string) =>
    (screen.getByTestId(id).element() as HTMLElement).closest<HTMLElement>('.ui-textarea')!
  expect(getComputedStyle(frame('ghost')).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(frame('ghost')).borderTopColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(frame('bad')).borderTopColor).not.toBe('rgba(0, 0, 0, 0)')
})
