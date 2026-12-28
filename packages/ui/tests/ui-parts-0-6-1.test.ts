// The parts added in 0.6.1: each `ui` key lands on its element, beside the base class.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Select from '../src/components/Select/Select.vue'
import CascadeSelect from '../src/components/CascadeSelect/CascadeSelect.vue'
import TreeSelect from '../src/components/TreeSelect/TreeSelect.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import Field from '../src/components/Field/Field.vue'
import Input from '../src/components/Input/Input.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'
import OtpInput from '../src/components/OtpInput/OtpInput.vue'
import Tour from '../src/components/Tour/Tour.vue'
import FileUpload from '../src/components/FileUpload/FileUpload.vue'
import Progress from '../src/components/Progress/Progress.vue'
import Timeline from '../src/components/Timeline/Timeline.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'
import Dock from '../src/components/Dock/Dock.vue'
import Rating from '../src/components/Rating/Rating.vue'
import Menu from '../src/components/Menu/Menu.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'
import Chart from '../src/components/Chart/Chart.vue'
import Button from '../src/components/Button/Button.vue'
import ContextMenu from '../src/components/ContextMenu/ContextMenu.vue'
import SplitButton from '../src/components/SplitButton/SplitButton.vue'
import InputNumber from '../src/components/InputNumber/InputNumber.vue'
import DatePicker from '../src/components/DatePicker/DatePicker.vue'
import PasswordInput from '../src/components/PasswordInput/PasswordInput.vue'
import ColorPicker from '../src/components/ColorPicker/ColorPicker.vue'
import Knob from '../src/components/Knob/Knob.vue'
import Dial from '../src/components/Dial/Dial.vue'
import Calendar from '../src/components/Calendar/Calendar.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

// Each key gets a class `x-<key>` and a style, then both must reach the part's element.
const uiFor = (keys: string[]) =>
  Object.fromEntries(
    keys.map((key) => [key, { class: `x-${key}`, style: { outlineColor: 'red' } }]),
  ) as never

async function expectParts(keys: string[], base: Record<string, string>) {
  for (const key of keys) {
    await expect.poll(() => document.querySelector(`.x-${key}`), { message: key }).toBeTruthy()
    const el = document.querySelector<HTMLElement | SVGElement>(`.x-${key}`)!
    expect(el.classList.contains(base[key]!), `${key} keeps ${base[key]}`).toBe(true)
    expect(el.style.outlineColor, key).toBe('red')
  }
}

const options = [
  { label: 'Accra', value: 'acc' },
  { label: 'Lagos', value: 'lag' },
]

test('Select: control, placeholder, chips', async () => {
  render(() =>
    h(Select as never, {
      items: options,
      placeholder: 'Pick',
      ui: uiFor(['control', 'placeholder']),
    }),
  )
  await expectParts(['control', 'placeholder'], {
    control: 'ui-select-control',
    placeholder: 'ui-select-placeholder',
  })
  document.body.innerHTML = ''
  render(() =>
    h(Select as never, {
      items: options,
      multiple: true,
      display: 'chip',
      modelValue: ['acc'],
      ui: uiFor(['chips']),
    }),
  )
  await expectParts(['chips'], { chips: 'ui-select-chips' })
})

const places = [
  { label: 'Africa', value: 'africa', children: [{ label: 'Ghana', value: 'gh' }] },
  { label: 'Europe', value: 'europe', children: [{ label: 'Spain', value: 'es' }] },
]

test('CascadeSelect: control, placeholder, chips, path', async () => {
  render(() =>
    h(CascadeSelect as never, {
      items: places,
      placeholder: 'Pick',
      filter: true,
      open: true,
      ui: uiFor(['control', 'placeholder']),
    }),
  )
  await expectParts(['control', 'placeholder'], {
    control: 'ui-cascade-select-control',
    placeholder: 'ui-cascade-select-placeholder',
  })
  document.body.innerHTML = ''
  render(() =>
    h(CascadeSelect as never, {
      items: places,
      multiple: true,
      display: 'chip',
      modelValue: ['gh'],
      ui: uiFor(['chips']),
    }),
  )
  await expectParts(['chips'], { chips: 'ui-cascade-select-chips' })
  document.body.innerHTML = ''
  render(() => h(CascadeSelect as never, { items: places, filter: true, ui: uiFor(['path']) }))
  await userEvent.click(document.querySelector('.ui-cascade-select-control')!)
  await expect.poll(() => document.activeElement?.closest('.ui-cascade-select-filter')).toBeTruthy()
  await userEvent.keyboard('gha')
  await expectParts(['path'], { path: 'ui-cascade-select-path' })
})

test('TreeSelect: control', async () => {
  render(() =>
    h(TreeSelect as never, { items: [{ label: 'Fruits', value: 'f' }], ui: uiFor(['control']) }),
  )
  await expectParts(['control'], { control: 'ui-select-control' })
})

test('Combobox: chips', async () => {
  render(() =>
    h(Combobox as never, {
      items: options,
      multiple: true,
      modelValue: ['acc'],
      ui: uiFor(['chips']),
    }),
  )
  await expectParts(['chips'], { chips: 'ui-combobox-chips' })
})

test('Field: required', async () => {
  render(() =>
    h(Field as never, { label: 'Name', required: true, ui: uiFor(['required']) }, () => h(Input)),
  )
  await expectParts(['required'], { required: 'ui-field-required' })
})

test('Tour: header, title, description, progress, actions, and its buttons', async () => {
  const a = document.createElement('div')
  a.id = 'tour-a'
  document.body.append(a)
  const b = document.createElement('div')
  b.id = 'tour-b'
  document.body.append(b)
  render(() =>
    h(Tour as never, {
      open: true,
      motion: false,
      steps: [
        { target: '#tour-a', title: 'One', description: 'First', group: 'Intro' },
        { target: '#tour-b', title: 'Two', group: 'More' },
      ],
      ui: uiFor(['header', 'title', 'description', 'progress', 'actions', 'back', 'skip', 'next']),
    }),
  )
  await expectParts(['header', 'title', 'description', 'progress', 'actions', 'skip', 'next'], {
    skip: 'ui-tour-skip',
    next: 'ui-tour-next',
    header: 'ui-tour-header',
    title: 'ui-tour-title',
    description: 'ui-tour-description',
    progress: 'ui-tour-progress',
    actions: 'ui-tour-actions',
  })
  await userEvent.click(document.querySelector('.ui-tour-next')!)
  await expectParts(['back'], { back: 'ui-tour-back' })
})

test('FileUpload: text, itemName, itemSize', async () => {
  const file = new File(['hello'], 'notes.txt', { type: 'text/plain' })
  render(() =>
    h(FileUpload as never, { files: [file], ui: uiFor(['text', 'itemName', 'itemSize']) }),
  )
  await expectParts(['text', 'itemName', 'itemSize'], {
    text: 'ui-file-upload-text',
    itemName: 'ui-file-upload-item-name',
    itemSize: 'ui-file-upload-item-size',
  })
})

test('Progress: center, swatch, legendLabel, legendValue', async () => {
  render(() =>
    h(
      Progress,
      {
        type: 'circle',
        value: [
          { value: 40, label: 'Apps' },
          { value: 20, label: 'Photos' },
        ],
        ui: uiFor(['center', 'swatch', 'legendLabel', 'legendValue']),
      },
      { default: () => h('span', 'Used') },
    ),
  )
  await expectParts(['center', 'swatch', 'legendLabel', 'legendValue'], {
    center: 'ui-progress-center',
    swatch: 'ui-progress-swatch',
    legendLabel: 'ui-progress-legend-label',
    legendValue: 'ui-progress-legend-value',
  })
})

test('Timeline: dot', async () => {
  render(() =>
    h(Timeline as never, { items: [{ title: 'Placed' }, { title: 'Sent' }], ui: uiFor(['dot']) }),
  )
  await expectParts(['dot'], { dot: 'ui-timeline-dot' })
})

test('Dock: badge', async () => {
  render(() => h(Dock as never, { items: [{ label: 'Mail', badge: 3 }], ui: uiFor(['badge']) }))
  await expectParts(['badge'], { badge: 'ui-dock-item-badge' })
})

test('Rating: icon on both stars', async () => {
  render(() => h(Rating as never, { modelValue: 2, max: 3, ui: uiFor(['icon']) }))
  await expectParts(['icon'], { icon: 'ui-rating-icon' })
  expect(document.querySelectorAll('.x-icon')).toHaveLength(6)
  expect(document.querySelectorAll('.x-icon.ui-rating-icon--filled')).toHaveLength(3)
})

test('Menu: separator, check', async () => {
  render(() =>
    h(
      Menu as never,
      {
        open: true,
        items: [{ label: 'Bold', checked: true }, { type: 'separator' }, { label: 'Copy' }],
        ui: uiFor(['separator', 'check']),
      },
      { trigger: () => h(Button, { label: 'Format' }) },
    ),
  )
  await expectParts(['separator', 'check'], {
    separator: 'ui-menu-separator',
    check: 'ui-menu-item-check',
  })
  expect(document.querySelector('.x-check')!.classList.contains('ui-tick')).toBe(true)
})

test('MenuList: shortcut', async () => {
  render(() =>
    h(MenuList as never, { items: [{ label: 'Save', shortcut: '⌘S' }], ui: uiFor(['shortcut']) }),
  )
  await expectParts(['shortcut'], { shortcut: 'ui-menu-list-item-shortcut' })
})

test('CommandPalette: itemLabel, itemDescription, itemShortcut', async () => {
  render(() =>
    h(CommandPalette as never, {
      open: true,
      items: [{ label: 'Save', description: 'Write to disk', shortcut: ['⌘', 'S'] }],
      ui: uiFor(['itemLabel', 'itemDescription', 'itemShortcut']),
    }),
  )
  await expectParts(['itemLabel', 'itemDescription', 'itemShortcut'], {
    itemLabel: 'ui-command-palette-item-label',
    itemDescription: 'ui-command-palette-item-description',
    itemShortcut: 'ui-command-palette-item-shortcut',
  })
})

test('Chart: legendItem', async () => {
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  const data = [
    { day: 'Mon', a: 1, b: 2 },
    { day: 'Tue', a: 3, b: 1 },
  ]
  render(
    () =>
      h(Chart as never, {
        chart: { type: 'bar', data, x: 'day', y: ['a', 'b'] } as never,
        motion: false,
        'aria-label': 'Week',
        ui: uiFor(['legendItem']),
      }),
    { container: host },
  )
  await nextTick()
  await expectParts(['legendItem'], { legendItem: 'ui-chart-legend-item' })
  expect(host.querySelectorAll('.x-legendItem')).toHaveLength(2)
})

test('Menu and CommandPalette: body', async () => {
  render(() => h(Menu as never, { open: true, items: options, ui: uiFor(['body']) }))
  await expectParts(['body'], { body: 'ui-menu-body' })
  document.body.innerHTML = ''
  render(() => h(CommandPalette as never, { open: true, items: options, ui: uiFor(['body']) }))
  await expectParts(['body'], { body: 'ui-command-palette-body' })
})

test('Input and Textarea: display. OtpInput: ring', async () => {
  render(() => h(Input as never, { modelValue: 'a', animated: true, ui: uiFor(['display']) }))
  await expectParts(['display'], { display: 'ui-input-display' })
  document.body.innerHTML = ''
  render(() =>
    h(Textarea as never, { modelValue: 'a', ui: uiFor(['display']) }, { display: () => 'a' }),
  )
  await expectParts(['display'], { display: 'ui-textarea-display' })
  render(() => h(OtpInput as never, { ui: uiFor(['ring']) }))
  await expectParts(['ring'], { ring: 'ui-otp-ring' })
})

const Icon = () => h('svg')
const rows = [
  { type: 'group', label: 'File', items: [{ label: 'Open', icon: Icon, shortcut: 'O' }] },
  { type: 'separator' },
  { label: 'Pinned', checked: true },
  { label: 'Old', disabled: true },
  { label: 'More', items: [{ label: 'Rename' }] },
]
const rowParts = {
  body: 'ui-menu-body',
  item: 'ui-menu-item',
  icon: 'ui-menu-item-icon',
  itemLabel: 'ui-menu-item-label',
  shortcut: 'ui-menu-item-shortcut',
  group: 'ui-menu-group',
  groupLabel: 'ui-menu-group-label',
  separator: 'ui-menu-separator',
  check: 'ui-menu-item-check',
}

test.each([
  ['Menu', Menu, { ...rowParts, chevron: 'ui-menu-item-chevron' }],
  ['ContextMenu', ContextMenu, { ...rowParts, chevron: 'ui-menu-item-chevron' }],
  ['SplitButton', SplitButton, rowParts],
])('%s: every part of its rows, and its empty line', async (_, Component, base) => {
  const keys = Object.keys(base)
  render(() => h(Component as never, { open: true, items: rows, ui: uiFor(keys) }))
  await expectParts(keys, base)
  document.body.innerHTML = ''
  render(() => h(Component as never, { open: true, items: [], ui: uiFor(['empty']) }))
  await expectParts(['empty'], { empty: 'ui-menu-empty' })
})

test('MenuList: itemLabel. CascadeSelect: option, optionLabel, empty', async () => {
  render(() => h(MenuList as never, { items: options, ui: uiFor(['itemLabel']) }))
  await expectParts(['itemLabel'], { itemLabel: 'ui-menu-list-item-label' })
  render(() =>
    h(CascadeSelect as never, { open: true, items: options, ui: uiFor(['option', 'optionLabel']) }),
  )
  await expectParts(['option', 'optionLabel'], {
    option: 'ui-menu-item',
    optionLabel: 'ui-menu-item-label',
  })
  document.body.innerHTML = ''
  render(() => h(CascadeSelect as never, { open: true, items: [], ui: uiFor(['empty']) }))
  await expectParts(['empty'], { empty: 'ui-cascade-select-empty' })
})

test.each([
  ['InputNumber', InputNumber, 4],
  ['Combobox', Combobox, null],
  ['DatePicker', DatePicker, null],
  ['PasswordInput', PasswordInput, 'a'],
])('%s: display', async (_, Component, modelValue) => {
  render(() =>
    h(
      Component as never,
      { modelValue, items: options, ui: uiFor(['display']) },
      { display: () => 'a' },
    ),
  )
  await expectParts(['display'], { display: 'ui-input-display' })
})

test('InputNumber: steppers. Knob: face. Dial: value', async () => {
  render(() => h(InputNumber as never, { modelValue: 1, ui: uiFor(['steppers']) }))
  await expectParts(['steppers'], { steppers: 'ui-input-number-steppers' })
  render(() => h(Knob as never, { modelValue: 1, ui: uiFor(['face']) }))
  await expectParts(['face'], { face: 'ui-knob-face' })
  render(() => h(Dial as never, { modelValue: 1, showValue: true, ui: uiFor(['value']) }))
  await expectParts(['value'], { value: 'ui-dial-value' })
})

test('ColorPicker: area, areaThumb, hue, row', async () => {
  const base = {
    area: 'ui-color-picker-area',
    areaThumb: 'ui-color-picker-area-thumb',
    hue: 'ui-color-picker-hue',
    row: 'ui-color-picker-row',
  }
  render(() => h(ColorPicker as never, { open: true, ui: uiFor(Object.keys(base)) }))
  await expectParts(Object.keys(base), base)
})

test.each([
  ['Calendar', Calendar],
  ['DatePicker', DatePicker],
])('%s: weekNumber, monthCell, yearCell', async (_, Component) => {
  const base = {
    weekNumber: 'ui-calendar-week-number',
    monthCell: 'ui-calendar-month-cell',
    yearCell: 'ui-calendar-year-cell',
  }
  render(() =>
    h(Component as never, { open: true, showWeekNumbers: true, ui: uiFor(Object.keys(base)) }),
  )
  await expectParts(['weekNumber'], base)
  for (const key of ['monthCell', 'yearCell']) {
    await userEvent.click(document.querySelector('.ui-calendar-label--button')!)
    await expectParts([key], base)
  }
})

test('a theme styles a ContextMenu’s rows, and their disabled state, apart from a Menu’s', async () => {
  const theme = {
    contextMenu: { item: { color: 'rgb(1, 2, 3)', disabled: { color: 'rgb(4, 5, 6)' } } },
  }
  render(() =>
    h(ConfigProvider, { theme: theme as never }, () => [
      h(ContextMenu as never, { open: true, items: rows }),
      h(Menu as never, { open: true, items: [{ label: 'Plain' }] }),
    ]),
  )
  const color = (text: string) => {
    const row = [...document.querySelectorAll('.ui-menu-item')].find((el) =>
      el.textContent!.includes(text),
    )
    return row && getComputedStyle(row).color
  }
  await expect.poll(() => color('Pinned')).toBe('rgb(1, 2, 3)')
  await expect.poll(() => color('Old')).toBe('rgb(4, 5, 6)')
  expect(color('Plain')).not.toBe('rgb(1, 2, 3)')
})

test('Dialog, Drawer, BottomSheet: root, whose padding is the room around the panel', async () => {
  for (const [component, extra] of [
    [Dialog, ''],
    [Drawer, 'ui-drawer'],
    [BottomSheet, 'ui-bottom-sheet'],
  ] as const) {
    const padding = {
      root: { class: 'x-root', style: { outlineColor: 'red', paddingTop: '77px' } },
    }
    render(() => h(component as never, { open: true, title: 'Hello', ui: padding }))
    await expectParts(['root'], { root: 'ui-dialog' })
    const root = document.querySelector<HTMLElement>('.x-root')!
    if (extra) expect(root.classList.contains(extra)).toBe(true)
    expect(root.classList.contains('ui-dialog--open')).toBe(true)
    expect(getComputedStyle(root).paddingTop).toBe('77px')
    document.body.innerHTML = ''
  }
})

test('Dialog: motion.initial.root moves the box, in and out', async () => {
  const open = shallowRef(false)
  render(
    () =>
      h(Dialog as never, {
        open: open.value,
        title: 'Hello',
        motion: { initial: { root: { opacity: 0 } }, exitOrder: 'reverse', duration: 400 },
      }),
    { global: { stubs: { transition: false } } },
  )
  const moving = () => !!document.querySelector('.ui-dialog')?.getAnimations().length
  await nextTick()
  open.value = true
  await expect.poll(moving, { interval: 10 }).toBe(true)
  await expect.poll(moving).toBe(false)
  open.value = false
  await expect.poll(moving, { interval: 10 }).toBe(true)
  await expect.poll(() => document.querySelector('.ui-dialog')).toBeNull()
})
