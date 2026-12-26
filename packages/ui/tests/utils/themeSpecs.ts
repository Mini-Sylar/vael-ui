// Every themed component mounted open, filled and in reach of each part (tests/theme-registry.test.ts).
import { h } from 'vue'
import type { VNode } from 'vue'
import * as ui from '../../src/index'
import { Chart } from '../../src/chart'

const StarIcon = { render: () => h('svg', { viewBox: '0 0 1 1', width: 12, height: 12 }) }
const fruit = [
  { label: 'Alex Morgan', value: 'alex' },
  { label: 'Sam Taylor', value: 'sam' },
  { label: 'Jordan Lee', value: 'jordan', disabled: true },
]
const grouped = [
  { label: 'Team', items: fruit.slice(0, 2) },
  { label: 'Guests', items: [{ label: 'Riley Chen', value: 'riley' }] },
]
const tree = [
  {
    label: 'Docs',
    value: 'docs',
    children: [
      { label: 'Alex Morgan', value: 'alex' },
      { label: 'Sam Taylor', value: 'sam' },
    ],
  },
  { label: 'Notes', value: 'notes' },
]
const menu = [
  { label: 'Edit', value: 'edit', icon: StarIcon, shortcut: '⌘E' },
  { label: 'Pinned', value: 'pin', type: 'checkbox', checked: true },
  { type: 'separator' },
  { label: 'More', value: 'more', items: [{ label: 'Archive', value: 'archive' }] },
  { label: 'Delete', value: 'delete', disabled: true },
]
const groupedMenu = [
  ...menu,
  { type: 'group', label: 'Recent', icon: StarIcon, items: [{ label: 'Alex Morgan' }] },
]
const text = (s: string) => () => s

export interface Spec {
  render: () => VNode | VNode[]
  /** Runs after mount: opens, focuses, fills. */
  open?: () => Promise<void> | void
}
const C = ui as unknown as Record<string, Parameters<typeof h>[0]>
const n = (name: string, props: Record<string, unknown> = {}, slots?: unknown) =>
  h(C[name] as never, props, slots as never)
// Types into a field the way a person does, so a component's own filtering runs.
const type = async (selector: string, value: string) => {
  const input = document.querySelector<HTMLInputElement>(selector)
  if (!input) return
  input.focus()
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((r) => setTimeout(r, 50))
}

// Chart: drawn once TanStack has measured it, in a box of its own width.
const week = [
  { day: 'Mon', suites: 4, doubles: 7 },
  { day: 'Tue', suites: 3, doubles: 6 },
  { day: 'Wed', suites: 5, doubles: 8 },
]
const chart = (config: object, open?: () => Promise<void>): Spec => ({
  render: () =>
    h('div', { style: 'width: 480px' }, [
      h(Chart as never, { chart: config, motion: false, 'aria-label': 'Nights' }),
    ]),
  async open() {
    for (let i = 0; i < 60 && !document.querySelector('.ui-chart-layer--marks > *'); i++)
      await new Promise((r) => setTimeout(r, 50))
    await open?.()
  },
})
// Arrow keys focus a column: its band, dots and tooltip.
const focusFirst = async () => {
  document.querySelector<SVGElement>('.ui-chart-plot')?.focus()
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
  )
  await new Promise((r) => setTimeout(r, 120))
}

export const SPECS: Record<string, Spec | Spec[]> = {
  chart: [
    chart(
      {
        type: 'area',
        data: week,
        x: 'day',
        y: ['suites', 'doubles'],
        referenceLines: [{ y: 5, label: 'Average' }],
      },
      focusFirst,
    ),
    chart({ type: 'bar', data: week, x: 'day', y: 'suites' }),
    chart({
      type: 'box',
      data: Array.from({ length: 30 }, (_, i) => ({
        room: i % 2 ? 'Suite' : 'Double',
        rate: 80 + ((i * 37) % 90),
      })),
      value: 'rate',
      by: 'room',
    }),
    chart({
      type: 'treemap',
      data: [
        { region: 'Europe', country: 'Portugal', guests: 40 },
        { region: 'Europe', country: 'Spain', guests: 30 },
        { region: 'Asia', country: 'Japan', guests: 50 },
      ],
      path: ['region', 'country'],
      value: 'guests',
    }),
  ],
  accordion: {
    render: () =>
      n('Accordion', { value: 'a' }, () => [
        n('AccordionItem', { value: 'a', title: 'Alex Morgan' }, text('Body')),
        n('AccordionItem', { value: 'b', title: 'Sam Taylor', disabled: true }, text('Body')),
      ]),
  },
  accordionItem: {
    render: () =>
      n('Accordion', { value: 'a' }, () => [
        n('AccordionItem', { value: 'a', title: 'Alex Morgan' }, text('Body')),
        n('AccordionItem', { value: 'b', title: 'Sam Taylor' }, text('Body')),
      ]),
  },
  animatedNumber: { render: () => n('AnimatedNumber', { value: 1234.5 }) },
  animatedText: {
    render: () => [
      n('AnimatedText', { value: 'Alex Morgan' }),
      n('AnimatedText', { value: 'Sam Taylor', split: 'letters' }),
    ],
  },
  avatar: {
    render: () => [
      n('Avatar', { name: 'Alex Morgan', size: 'sm' }, { badge: text('1') }),
      n('Avatar', { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', alt: 'Sam Taylor' }),
    ],
  },
  avatarGroup: {
    render: () =>
      n('AvatarGroup', { overflowCount: 3 }, () => [
        n('Avatar', { name: 'Alex Morgan' }),
        n('Avatar', { name: 'Sam Taylor' }),
      ]),
  },
  badge: { render: () => [n('Badge', {}, text('New')), n('Badge', { count: 4 })] },
  bottomSheet: {
    render: () => n('BottomSheet', { open: true, title: 'Alex Morgan' }, { default: text('Body') }),
  },
  breadcrumb: {
    render: () =>
      n('Breadcrumb', {
        items: [{ label: 'Home', icon: StarIcon, attrs: { href: '#' } }, { label: 'Alex Morgan' }],
      }),
  },
  breadcrumbItem: {
    render: () =>
      n('Breadcrumb', {}, () => [
        n('BreadcrumbItem', { href: '#' }, text('Home')),
        n('BreadcrumbSeparator'),
        n('BreadcrumbItem', { current: true }, text('Alex Morgan')),
      ]),
  },
  breadcrumbSeparator: {
    render: () =>
      n('Breadcrumb', {}, () => [
        n('BreadcrumbItem', { href: '#' }, text('Home')),
        n('BreadcrumbSeparator'),
        n('BreadcrumbItem', { current: true }, text('Alex Morgan')),
      ]),
  },
  button: {
    render: () => [
      n(
        'Button',
        { variant: 'primary' },
        { leading: text('L'), default: text('Save'), trailing: text('T') },
      ),
      n('Button', { variant: 'secondary', loading: true }, text('Saving')),
      n('Button', { hold: true }, text('Hold')),
      n('Button', { badge: 3 }, { default: text('Inbox'), badge: text('3') }),
    ],
  },
  buttonGroup: {
    render: () =>
      n('ButtonGroup', {}, () => [n('Button', {}, text('A')), n('Button', {}, text('B'))]),
  },
  calendar: {
    render: () => [
      n('Calendar', { modelValue: new Date(2026, 0, 15), showWeekNumbers: true, locale: 'en-US' }),
      n('Calendar', { view: 'month', locale: 'en-US' }),
      n('Calendar', { view: 'year', locale: 'en-US' }),
      n('Calendar', { months: 2, locale: 'en-US' }),
      n('Calendar', { locale: 'en-US' }, { day: ({ date }: { date: Date }) => date.getDate() }),
    ],
  },
  card: {
    render: () =>
      n(
        'Card',
        { title: 'Alex Morgan', description: 'Designer' },
        { default: text('Body'), footer: text('Foot') },
      ),
  },
  // One panel at a time: each list of specs mounts in turn.
  cascadeSelect: [
    {
      render: () => [
        n(
          'CascadeSelect',
          { items: tree, open: true, filter: true, clearable: true, modelValue: 'alex' },
          { header: text('Head'), footer: text('Foot'), start: text('S'), end: text('E') },
        ),
        n('CascadeSelect', {
          items: tree,
          multiple: true,
          modelValue: ['alex', 'sam'],
          placeholder: 'Pick',
        }),
        n('CascadeSelect', { items: tree, placeholder: 'Pick' }),
      ],
      open: () => type('.ui-cascade-select-filter input', 'Sam'),
    },
    { render: () => n('CascadeSelect', { items: [], open: true }) },
  ],
  checkbox: { render: () => [n('Checkbox', { modelValue: true, label: 'Alex Morgan' })] },
  chip: { render: () => n('Chip', { label: 'Alex Morgan', removable: true }) },
  collapsible: {
    render: () =>
      n('Collapsible', { open: true }, { trigger: text('Toggle'), default: text('Body') }),
  },
  colorPicker: {
    render: () => [
      n('ColorPicker', {
        modelValue: '#336699',
        open: true,
        presets: ['#ff0000', '#00ff00'],
        showEyeDropper: true,
      }),
      n('ColorPicker', {
        modelValue: '#336699',
        presets: ['#ff0000'],
        presetsPlacement: 'inline',
        label: 'Colour',
      }),
    ],
  },
  combobox: [
    {
      render: () => [
        n(
          'Combobox',
          { items: grouped, open: true, clearable: true, modelValue: 'alex' },
          { header: text('Head'), footer: text('Foot') },
        ),
        n('Combobox', { items: fruit, multiple: true, modelValue: ['alex', 'sam'] }),
      ],
    },
    {
      render: () =>
        n('Combobox', { items: fruit, allowCustom: true, createOption: true, 'data-probe': '' }),
      open: () => type('[data-probe]', 'Riley Chen'),
    },
    {
      render: () => n('Combobox', { items: fruit, 'data-probe': '' }),
      open: () => type('[data-probe]', 'zzz'),
    },
  ],
  commandPalette: [
    {
      render: () =>
        n(
          'CommandPalette',
          {
            open: true,
            items: [
              {
                id: 1,
                label: 'Alex Morgan',
                description: 'Designer',
                icon: StarIcon,
                shortcut: ['⌘', 'A'],
                group: 'People',
              },
              { id: 2, label: 'Sam Taylor', group: 'People' },
            ],
          },
          { footer: text('Foot') },
        ),
    },
    { render: () => n('CommandPalette', { open: true, items: [], loading: true }) },
  ],
  dataTable: {
    render: () => [
      n(
        'DataTable',
        { data: [], rowKey: 'id', loading: true },
        {
          columns: ({ Column }: { Column: never }) => [h(Column, { field: 'name', label: 'Name' })],
        },
      ),
      n(
        'DataTable',
        {
          data: [
            { id: 1, name: 'Alex Morgan', age: 31 },
            { id: 2, name: 'Sam Taylor', age: 28 },
          ],
          rowKey: 'id',
          selectable: true,
          resizableColumns: true,
          reorderableColumns: true,
          scrollHeight: '120px',
        },
        {
          columns: ({ Column }: { Column: never }) => [
            h(Column, { field: 'name', label: 'Name', sortable: true, expander: true }),
            h(Column, { field: 'age', label: 'Age', sortable: true }),
          ],
          toolbar: text('Tools'),
          expansion: text('More'),
          footer: text('Foot'),
        },
      ),
    ],
    open: () => {
      document
        .querySelector<HTMLElement>(
          '.ui-datatable-expand-chevron, .ui-datatable-cell-expander button',
        )
        ?.click()
    },
  },
  datePicker: {
    render: () => [
      n('DatePicker', {
        open: true,
        modelValue: new Date(2026, 0, 15),
        showTime: true,
        hourFormat: '12',
        showButtonBar: true,
        locale: 'en-US',
      }),
      n('DatePicker', { modelValue: new Date(2026, 0, 15), locale: 'en-US', clearable: true }),
    ],
  },
  dial: { render: () => n('Dial', { modelValue: 30, showValue: true, min: 0, max: 100 }) },
  contextMenu: [
    {
      render: () =>
        n(
          'ContextMenu',
          { items: groupedMenu },
          { default: text('Right-click'), header: text('Head'), footer: text('Foot') },
        ),
      open: () => {
        const trigger = document.querySelector<HTMLElement>('.ui-context-menu-trigger')
        trigger?.dispatchEvent(
          new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            clientX: 40,
            clientY: 40,
          }),
        )
      },
    },
    // Nothing in `items`: the empty line.
    { render: () => n('ContextMenu', { items: [], open: true }, text('Right-click')) },
  ],
  drawer: {
    render: () =>
      n(
        'Drawer',
        { open: true, title: 'Alex Morgan', description: 'Profile', maximizable: true },
        { default: text('Body'), footer: text('Foot') },
      ),
  },
  dialog: {
    render: () =>
      n(
        'Dialog',
        { open: true, title: 'Alex Morgan', description: 'Profile', maximizable: true },
        { default: text('Body'), footer: text('Foot') },
      ),
  },
  dock: {
    render: () =>
      n('Dock', {
        items: [
          { label: 'Alex Morgan', value: 'a', icon: StarIcon, badge: 2 },
          { label: 'Sam Taylor', value: 's', icon: StarIcon },
        ],
      }),
  },
  editable: {
    render: () => [
      n('Editable', { modelValue: 'Alex Morgan' }),
      n(
        'Editable',
        { modelValue: 'Sam Taylor', editing: true },
        { actions: () => n('Button', {}, text('Save')) },
      ),
    ],
  },
  field: {
    render: () =>
      n(
        'Field',
        { label: 'Name', description: 'Full name', error: 'Required', required: true },
        {
          default: () => n('Input', { modelValue: 'Alex Morgan' }),
          prepend: text('@'),
          append: text('.com'),
        },
      ),
  },
  fileUpload: {
    render: () => n('FileUpload', { files: [new File(['x'], 'alex-morgan.txt')] }),
  },
  input: {
    render: () => [
      n(
        'Input',
        { modelValue: 'Alex Morgan', clearable: true, loading: true },
        { start: text('S'), end: text('E') },
      ),
      n('Input', { modelValue: '', animated: true, placeholder: 'Name' }),
    ],
  },
  inputNumber: { render: () => n('InputNumber', { modelValue: 3, animated: true }) },
  kbd: { render: () => n('Kbd', {}, text('K')) },
  knob: { render: () => n('Knob', { modelValue: 30 }) },
  loader: { render: () => [n('Loader', { label: 'Loading' }), n('Loader', { type: 'dots' })] },
  menu: [
    {
      render: () =>
        n(
          'Menu',
          {
            items: [...groupedMenu],
            open: true,
          },
          {
            trigger: () => n('Button', {}, text('Open')),
            header: text('Head'),
            footer: text('Foot'),
          },
        ),
    },
    // Nothing in `items`: the empty line.
    {
      render: () =>
        n('Menu', { items: [], open: true }, { trigger: () => n('Button', {}, text('Open')) }),
    },
  ],
  menuList: { render: () => n('MenuList', { items: menu, active: 'edit' }) },
  message: {
    render: () =>
      n(
        'Message',
        { title: 'Alex Morgan', closable: true },
        { default: text('Body'), actions: () => n('Button', {}, text('Ok')) },
      ),
  },
  otpInput: {
    render: () => [
      n('OtpInput', { modelValue: '12', groups: 2 }),
      n('OtpInput', { variant: 'field' }),
    ],
  },
  pagination: { render: () => n('Pagination', { total: 200, page: 5, pageSizeOptions: [10, 20] }) },
  passwordInput: {
    render: () => [
      n('PasswordInput', {
        modelValue: 'abc',
        hintPlacement: 'inline',
        rules: [{ label: 'Eight letters', test: (v: string) => v.length >= 8 }],
      }),
      n('PasswordInput', { modelValue: 'abc' }, { display: text('abc') }),
    ],
  },
  popover: {
    render: () =>
      n(
        'Popover',
        { open: true },
        { trigger: () => n('Button', {}, text('Open')), default: text('Body') },
      ),
  },
  progress: {
    render: () => [
      n('Progress', { value: 40, label: 'Upload' }),
      n('Progress', { value: null }),
      n('Progress', {
        value: [
          { value: 40, label: 'Photos' },
          { value: 25, label: 'Video' },
        ],
        legend: true,
      }),
      n('Progress', { type: 'circle', value: 72 }, text('72%')),
    ],
  },
  pullToRefresh: { render: () => n('PullToRefresh', { onRefresh: () => {} }, text('List')) },
  radio: {
    render: () =>
      n('RadioGroup', { modelValue: 'a' }, () => [
        n('Radio', { value: 'a', label: 'Alex Morgan', description: 'Designer' }),
        n('Radio', { value: 'b', label: 'Sam Taylor' }),
      ]),
  },
  radioGroup: {
    render: () =>
      n('RadioGroup', { modelValue: 'a' }, () => [
        n('Radio', { value: 'a', label: 'Alex Morgan' }),
      ]),
  },
  rating: { render: () => n('Rating', { modelValue: 3 }) },
  resizable: { render: () => n('Resizable', { size: 200 }, text('Pane')) },
  scrollArea: {
    render: () =>
      n('ScrollArea', { style: 'block-size: 50px' }, () =>
        h('div', { style: 'block-size: 300px' }, 'Tall'),
      ),
  },
  select: [
    {
      render: () => [
        n(
          'Select',
          { items: grouped, open: true, filter: true, clearable: true, modelValue: 'alex' },
          { header: text('Head'), footer: text('Foot'), start: text('S'), end: text('E') },
        ),
        n('Select', { items: fruit, multiple: true, modelValue: ['alex', 'sam'] }),
        n('Select', { items: fruit, placeholder: 'Pick' }),
      ],
    },
    { render: () => n('Select', { items: [], open: true, loading: true }) },
    { render: () => n('Select', { items: fruit, open: true, loading: true }) },
    { render: () => n('Select', { items: [], open: true }) },
    // An #item that renders nothing falls back to the row with its tick element (the built-in rows
    // draw theirs on the option's ::after).
    {
      render: () =>
        n('Select', { items: fruit, open: true, modelValue: 'alex' }, { item: () => [] }),
    },
  ],
  selectButton: { render: () => n('SelectButton', { items: fruit, modelValue: 'alex' }) },
  separator: { render: () => [n('Separator'), n('Separator', {}, text('or'))] },
  skeleton: {
    render: () => [
      n('Skeleton', { loading: true }, text('Alex Morgan')),
      n('Skeleton', {}, text('Sam Taylor')),
      n('Skeleton', { variant: 'circle' }),
    ],
  },
  slider: { render: () => n('Slider', { modelValue: 40 }) },
  sortable: {
    render: () =>
      n('Sortable', {
        items: [
          { id: 1, label: 'Alex Morgan' },
          { id: 2, label: 'Sam Taylor' },
        ],
        itemKey: 'id',
        labelKey: 'label',
        variant: 'card',
      }),
  },
  speedDial: {
    render: () =>
      n('SpeedDial', {
        open: true,
        items: [
          { label: 'Alex Morgan', value: 'a', icon: StarIcon },
          { label: 'Sam Taylor', value: 's' },
        ],
      }),
  },
  splitButton: [
    { render: () => n('SplitButton', { items: groupedMenu, open: true }, text('Save')) },
    // Nothing in `items`: the empty line.
    { render: () => n('SplitButton', { items: [], open: true }, text('Save')) },
  ],
  stepper: {
    render: () =>
      n('Stepper', {
        items: [
          { label: 'Alex Morgan', description: 'One' },
          { label: 'Sam Taylor' },
          { label: 'Done', disabled: true },
        ],
        modelValue: 1,
      }),
  },
  swipeToReveal: {
    render: () =>
      n(
        'SwipeToReveal',
        { open: true },
        { default: text('Row'), 'trailing-actions': () => n('Button', {}, text('Delete')) },
      ),
  },
  switch: { render: () => n('Switch', { modelValue: true, label: 'Alex Morgan' }) },
  tabs: {
    render: () => n('Tabs', { items: ['Alex Morgan', 'Sam Taylor'], active: 'Alex Morgan' }),
  },
  tag: { render: () => n('Tag', {}, { icon: () => h(StarIcon), default: text('Alex Morgan') }) },
  textarea: {
    render: () => [
      n(
        'Textarea',
        { modelValue: 'Alex Morgan' },
        { start: text('S'), end: text('E'), 'bottom-start': text('BS'), 'bottom-end': text('BE') },
      ),
      n(
        'Textarea',
        { modelValue: 'Sam Taylor' },
        { display: ({ text: t }: { text: string }) => t },
      ),
    ],
  },
  timeline: {
    render: () =>
      n(
        'Timeline',
        { items: ['Alex Morgan', 'Sam Taylor'], current: 0 },
        { opposite: text('Jan') },
      ),
  },
  toaster: {
    render: () => n('Toaster'),
    open: () => {
      // A status toast, so the icon part shows: a plain one has none.
      ui.toast.success('Alex Morgan', {
        description: 'Saved',
        action: { label: 'Undo', onClick: () => {} },
      })
    },
  },
  toolbar: {
    render: () =>
      h('div', { style: 'inline-size: 120px' }, [
        n(
          'Toolbar',
          { 'aria-label': 'Tools', overflowLabel: 'More' },
          {
            start: () =>
              ['A', 'B', 'C', 'D'].map((l) =>
                n('Button', { 'data-toolbar-overflow': '' }, text(`Alex ${l}`)),
              ),
            end: () => n('Button', {}, text('Sam')),
          },
        ),
      ]),
  },
  tooltip: {
    render: () =>
      n(
        'Tooltip',
        { open: true, content: 'Alex Morgan', shortcut: ['⌘', 'K'] },
        { default: () => n('Button', {}, text('Hover')) },
      ),
  },
  tour: {
    render: () => [
      h('div', { id: 'tour-a', style: 'margin: 40px; height: 40px' }, 'Alex Morgan'),
      h('div', { id: 'tour-b', style: 'margin: 40px; height: 40px' }, 'Sam Taylor'),
      n('Tour', {
        open: true,
        steps: [
          { target: '#tour-a', title: 'Profile', description: 'Your details', group: 'Start' },
          { target: '#tour-b', title: 'Team', description: 'Your team', group: 'Next' },
        ],
      }),
    ],
    // On the second step, so Back shows too.
    open: async () => {
      await new Promise((r) => setTimeout(r, 100))
      document.querySelector<HTMLElement>('.ui-tour-next')?.click()
      await new Promise((r) => setTimeout(r, 400))
    },
  },
  tree: {
    render: () => [
      n('Tree', { items: tree, filterable: true, selectionMode: 'checkbox', node: tree[0] }),
      n('Tree', { items: tree, selectionMode: 'single', modelValue: 'notes' }),
      n('Tree', { items: tree, filterable: true, query: 'zzz' }),
      n('Tree', { items: tree, showLines: true, expanded: ['docs'] }),
    ],
  },
  treeSelect: [
    {
      render: () =>
        n(
          'TreeSelect',
          { items: tree, open: true, filterable: true, clearable: true, modelValue: 'notes' },
          { header: text('Head'), footer: text('Foot'), start: text('S'), end: text('E') },
        ),
    },
    { render: () => n('TreeSelect', { items: [], open: true }) },
  ],
}
