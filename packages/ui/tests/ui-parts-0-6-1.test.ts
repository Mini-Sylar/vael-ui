// The parts added in 0.6.1: each `ui` key lands on its element, beside the base class.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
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
import Dock from '../src/components/Dock/Dock.vue'
import Rating from '../src/components/Rating/Rating.vue'
import Menu from '../src/components/Menu/Menu.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'
import Chart from '../src/components/Chart/Chart.vue'
import Button from '../src/components/Button/Button.vue'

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

test('Tour: header, title, description, progress, actions', async () => {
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
      ui: uiFor(['header', 'title', 'description', 'progress', 'actions']),
    }),
  )
  await expectParts(['header', 'title', 'description', 'progress', 'actions'], {
    header: 'ui-tour-header',
    title: 'ui-tour-title',
    description: 'ui-tour-description',
    progress: 'ui-tour-progress',
    actions: 'ui-tour-actions',
  })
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
