import '../src/layers.css'
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick } from 'vue'
import type { VNode } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Accordion from '../src/components/Accordion/Accordion.vue'
import AccordionItem from '../src/components/AccordionItem/AccordionItem.vue'
import Button from '../src/components/Button/Button.vue'
import Card from '../src/components/Card/Card.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import Radio from '../src/components/Radio/Radio.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Select from '../src/components/Select/Select.vue'
import Stepper from '../src/components/Stepper/Stepper.vue'
import Switch from '../src/components/Switch/Switch.vue'
import TreeSelect from '../src/components/TreeSelect/TreeSelect.vue'
import { defOf } from '../src/themeParts'
import { REGISTRY } from '../src/theme/generated/registry'
import type { UiTheme } from '../src/theme'
import registrySource from '../src/theme/generated/registry.ts?raw'
import { SPECS } from './utils/themeSpecs'
import type { Spec } from './utils/themeSpecs'

// Each component's part names, as a theme's autocomplete offers them.
const PARTS: Record<string, string[]> = {}
const STATES: Record<string, Record<string, string[]>> = {}
for (const m of registrySource.matchAll(/^\s+(\w+)\?: ThemedComponent<\{ (.*) \}, /gm)) {
  const parts = [...m[2]!.matchAll(/(\w+): ([^;]+)/g)]
  PARTS[m[1]!] = parts.map((x) => x[1]!)
  STATES[m[1]!] = Object.fromEntries(
    parts.map((x) => [x[1]!, [...x[2]!.matchAll(/'(\w+)'/g)].map((y) => y[1]!)]),
  )
}

// A property of its own per part, not inherited, so it lands only on the element the part names.
const probe = (component: string, part: string) => `--probe-${component}-${part}`
for (const [component, parts] of Object.entries(PARTS))
  for (const part of parts)
    try {
      CSS.registerProperty({ name: probe(component, part), syntax: '*', inherits: false })
    } catch {}
const probeTheme = (components: string[]) =>
  Object.fromEntries(
    components.map((c) => [
      c,
      Object.fromEntries(PARTS[c]!.map((p) => [p, { [probe(c, p)]: '1' }])),
    ]),
  )

async function mount(theme: object, content: () => VNode | VNode[]) {
  const Harness = defineComponent(() => () => h(ConfigProvider, { theme }, content))
  const screen = await render(Harness)
  await vi.waitFor(() =>
    expect(document.querySelector('body style')?.textContent ?? '').toContain('.ui-'),
  )
  return screen
}
const settle = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60)))
// Which parts reach an element, and the elements they reach.
function reached(components: string[]) {
  const hits: Record<string, Element[]> = {}
  for (const el of document.body.querySelectorAll('*')) {
    const style = getComputedStyle(el)
    for (const c of components)
      for (const p of PARTS[c]!)
        if (style.getPropertyValue(probe(c, p)) === '1') (hits[`${c}.${p}`] ??= []).push(el)
  }
  return hits
}

test('the registry and the specs name the same components', () => {
  expect(Object.keys(PARTS).sort()).toEqual(Object.keys(REGISTRY).sort())
  expect(Object.keys(SPECS).sort()).toEqual(Object.keys(REGISTRY).sort())
})

// Pairs of parts found in a place the registry says they can't have: a theme would skip that rule.
function misplaced(name: string): string[] {
  const def = defOf(name)!
  const out: string[] = []
  for (const owner of new Set(Object.values(def.owners).flat()))
    for (const part of PARTS[name]!) {
      if (part === owner) continue
      const [inside, around, after] = def.can(owner, part)
      const [a, b] = [def.part(owner), def.part(part)]
      const at = {
        in: !inside && `${a} ${b}`,
        around: !around && `${b} ${a}`,
        // After an outermost element comes another instance, never styled from this one. One inside
        // a later owner (a row in the next group) answers to that owner.
        after:
          !after &&
          !def.outer.includes(owner) &&
          `${a} ~ ${b}, ${a} ~ :not(${a}) ${b}:not(${a} ~ * ${a} ${b})`,
      }
      for (const [place, selector] of Object.entries(at))
        if (selector && document.querySelector(selector))
          out.push(`${name}: ${part} ${place} ${owner}`)
    }
  return out
}

const specsOf = (name: string) => ([] as Spec[]).concat(SPECS[name]!)

test('every part of every component reaches an element, and no two parts name the same one', async () => {
  const dead: string[] = []
  const twins: string[] = []
  const wrong: string[] = []
  for (const name of Object.keys(PARTS)) {
    // Each part's elements, by their place in the page, over every mount.
    const where: Record<string, string> = {}
    for (const [index, spec] of specsOf(name).entries()) {
      const screen = await mount(probeTheme([name]), spec.render)
      await spec.open?.()
      await nextTick()
      await settle()
      wrong.push(...misplaced(name))
      const all = [...document.body.querySelectorAll('*')]
      for (const [key, els] of Object.entries(reached([name])))
        where[key] = `${where[key] ?? ''}${index}:${els.map((el) => all.indexOf(el)).join()};`
      await screen.unmount()
    }
    const seen = new Map<string, string>()
    for (const part of PARTS[name]!) {
      const key = where[`${name}.${part}`]
      // Only Chromium has an eyedropper, so only there is its button drawn.
      if (part === 'eyedropper' && !('EyeDropper' in window)) continue
      if (!key) dead.push(`${name}.${part}`)
      else if (seen.has(key)) twins.push(`${name}.${part} = ${name}.${seen.get(key)}`)
      else seen.set(key, part)
    }
  }
  expect(dead.join('\n')).toBe('')
  expect(twins.join('\n')).toBe('')
  expect(wrong.join('\n')).toBe('')
}, 120_000)

test('a teleported panel’s outermost element, which carries the scope itself, is styled', async () => {
  for (const [name, part] of [
    ['popover', 'positioner'],
    ['dialog', 'root'],
    ['select', 'positioner'],
    ['toaster', 'root'],
  ] as const) {
    const spec = specsOf(name)[0]!
    const screen = await mount(probeTheme([name]), spec.render)
    await spec.open?.()
    await settle()
    expect(reached([name])[`${name}.${part}`], `${name}.${part}`).toBeDefined()
    await screen.unmount()
  }
})

test('a Select’s parts stay off Combobox and TreeSelect, and theirs off a Select', async () => {
  const items = [{ label: 'Alex Morgan', value: 'a' }]
  const tree = [{ label: 'Sam Taylor', value: 's' }]
  const family = ['select', 'combobox', 'treeSelect', 'datePicker']
  const each = [
    ['select', () => h(Select as never, { items, open: true, modelValue: 'a', clearable: true })],
    [
      'combobox',
      () => h(Combobox as never, { items, open: true, modelValue: 'a', clearable: true }),
    ],
    [
      'treeSelect',
      () => h(TreeSelect as never, { items: tree, open: true, modelValue: 's', clearable: true }),
    ],
  ] as const
  for (const [name, content] of each) {
    const screen = await mount(probeTheme(family), content)
    await settle()
    const leaks = Object.keys(reached(family)).filter((key) => !key.startsWith(`${name}.`))
    expect(leaks, name).toEqual([])
    await screen.unmount()
  }
})

test('a Pagination part never reaches a Button outside a Pagination', async () => {
  const screen = await mount(probeTheme(['pagination']), () => h(Button, null, () => 'Save'))
  expect(reached(['pagination'])).toEqual({})
  await screen.unmount()
})

test('an instance’s `ui` class, in a layer after the library’s, wins over the theme', async () => {
  const sheet = document.createElement('style')
  sheet.textContent = '@layer utilities { .outline-mine { outline-color: rgb(1, 2, 3) } }'
  document.head.append(sheet)
  const screen = await mount({ card: { root: { outline: '2px solid rgb(9, 9, 9)' } } }, () => [
    h(Card, { 'data-testid': 'mine', ui: { root: 'outline-mine' } }),
    h(Card, { 'data-testid': 'plain' }),
  ])
  const color = (id: string) =>
    getComputedStyle(document.querySelector(`[data-testid="${id}"]`)!).outlineColor
  expect(color('plain')).toBe('rgb(9, 9, 9)')
  expect(color('mine')).toBe('rgb(1, 2, 3)')
  sheet.remove()
  await screen.unmount()
})

// A state carried by another element (the root, the trigger, a sibling input) stays in its own
// instance: two side by side, the first in the state, the second not.
const pairs: [component: string, part: string, state: string, make: (on: boolean) => VNode][] = [
  ['switch', 'track', 'checked', (on) => h(Switch, { modelValue: on, label: 'Alex Morgan' })],
  ['switch', 'thumb', 'disabled', (on) => h(Switch, { disabled: on, label: 'Alex Morgan' })],
  ['checkbox', 'box', 'checked', (on) => h(Checkbox, { modelValue: on, label: 'Sam Taylor' })],
  ['checkbox', 'box', 'disabled', (on) => h(Checkbox, { disabled: on, label: 'Sam Taylor' })],
  ['radio', 'dot', 'checked', (on) => h(Radio, { value: on ? 'a' : 'b', label: 'Alex Morgan' })],
  [
    'accordionItem',
    'body',
    'open',
    (on) => h(AccordionItem, { value: on ? 'a' : 'b', title: 'Sam Taylor' }, () => 'Body'),
  ],
  [
    'select',
    'chevron',
    'open',
    (on) => h(Select as never, { items: [{ label: 'Alex Morgan', value: 'a' }], open: on }),
  ],
]
test.each(pairs)('%s.%s.%s stays on the instance in that state', async (c, part, state, make) => {
  const theme = { [c]: { [part]: { [state]: { [probe(c, part)]: '1' } } } }
  const screen = await mount(theme, () =>
    h(RadioGroup, { modelValue: 'a' }, () =>
      h(Accordion as never, { value: 'a' }, () => [make(true), make(false)]),
    ),
  )
  await settle()
  // The two instances are the accordion's children, side by side.
  const [on, off] = [...document.querySelector('.ui-accordion')!.children]
  const hits = reached([c])[`${c}.${part}`] ?? []
  expect(hits.some((el) => on!.contains(el))).toBe(true)
  expect(hits.filter((el) => off!.contains(el))).toEqual([])
  await screen.unmount()
})

test('a value that leaves a bracket or quote open, or loads an image, is left out', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  for (const bad of [
    'calc(1px',
    'attr(x',
    '"Alex Morgan',
    "image-set('https://example.com/x.png' 1x)",
  ]) {
    const theme = {
      card: { root: { backgroundImage: bad }, footer: { [probe('card', 'footer')]: '1' } },
      button: { root: { [probe('button', 'root')]: '1' } },
    }
    const screen = await mount(theme, () =>
      h(Card, null, { default: () => 'Sam Taylor', footer: () => h(Button, null, () => 'Save') }),
    )
    expect(document.querySelector('body style')!.textContent, bad).not.toContain(bad)
    expect(Object.keys(reached(['card', 'button'])).sort(), bad).toEqual([
      'button.root',
      'card.footer',
    ])
    await screen.unmount()
  }
  warn.mockRestore()
})

test('a token value can’t close the provider’s block and style the page', async () => {
  const escape = `red } body { ${probe('button', 'root')}: 1 } x { color: red`
  for (const theme of [
    { radius: escape },
    { fontSize: escape },
    { background: escape },
    { fontFamily: escape },
    { colorScheme: escape as 'dark' },
    { dark: { text: escape } },
    { vars: { '--x': escape } },
    { dark: { vars: { '--x': escape } } },
  ]) {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const screen = await render(
      defineComponent(
        () => () => h(ConfigProvider, { theme }, () => h(Button, null, () => 'Save')),
      ),
    )
    await settle()
    const key = Object.keys(theme)[0]
    expect(getComputedStyle(document.body).getPropertyValue(probe('button', 'root')), key).toBe('')
    await screen.unmount()
    warn.mockRestore()
  }
})

test('a state the part only holds is read through it: the current step, not the others', async () => {
  const items = [{ label: 'Alex Morgan' }, { label: 'Sam Taylor' }, { label: 'Done' }]
  const theme = { stepper: { step: { current: { [probe('stepper', 'step')]: '1' } } } }
  const screen = await mount(theme, () => h(Stepper as never, { items, modelValue: 1 }))
  await settle()
  const steps = [...document.querySelectorAll('.ui-stepper-step')]
  expect(reached(['stepper'])['stepper.step']).toEqual([steps[1]])
  await screen.unmount()
})

test('a state a row carries reaches its own cells, not the rows after it', async () => {
  const { default: DataTable } = await import('../src/components/DataTable/DataTable.vue')
  const data = [
    { id: 1, name: 'Alex Morgan' },
    { id: 2, name: 'Sam Taylor' },
    { id: 3, name: 'Riley Chen' },
  ]
  const theme = { dataTable: { td: { selected: { [probe('dataTable', 'td')]: '1' } } } }
  const screen = await mount(theme, () =>
    h(
      DataTable as never,
      { data, rowKey: 'id', selectable: true, selectionMode: 'row' },
      {
        columns: ({ Column }: { Column: never }) => h(Column, { field: 'name', label: 'Name' }),
      },
    ),
  )
  await settle()
  const rows = () => [...document.querySelectorAll('.ui-datatable-tbody .ui-datatable-tr')]
  ;(rows()[0] as HTMLElement).click()
  await nextTick()
  await settle()
  const hits = reached(['dataTable'])['dataTable.td'] ?? []
  expect(hits.length).toBeGreaterThan(0)
  expect(hits.every((el) => rows()[0]!.contains(el))).toBe(true)
  await screen.unmount()
})

test('a tree’s selected row is themed, in Tree and in TreeSelect’s panel', async () => {
  const { default: Tree } = await import('../src/components/Tree/Tree.vue')
  const items = [
    { value: 'a', label: 'Alex Morgan' },
    { value: 'b', label: 'Sam Taylor' },
  ]
  for (const [name, render] of [
    ['tree', () => h(Tree as never, { items, modelValue: 'a', selectionMode: 'single' })],
    ['treeSelect', () => h(TreeSelect as never, { items, modelValue: 'a', open: true })],
  ] as const) {
    const theme = { [name]: { node: { selected: { [probe(name, 'node')]: '1' } } } }
    // The row's states are offered by name, as its own.
    void ({
      tree: { node: { selected: {} } },
      treeSelect: { node: { selected: {} } },
    } satisfies UiTheme)
    const screen = await mount(theme, render)
    await settle()
    const hits = reached([name])[`${name}.node`] ?? []
    expect(hits.length, name).toBe(1)
    expect(hits[0]!.getAttribute('aria-selected'), name).toBe('true')
    await screen.unmount()
  }
})

test('a Select’s value is themed while the field has keyboard focus', async () => {
  const items = [{ label: 'Alex Morgan', value: 'a' }]
  const theme = { select: { value: { focus: { [probe('select', 'value')]: '1' } } } }
  const screen = await mount(theme, () => h(Select as never, { items, modelValue: 'a' }))
  await settle()
  expect(reached(['select'])['select.value']).toBeUndefined()
  await userEvent.tab()
  await settle()
  expect(reached(['select'])['select.value']?.length).toBe(1)
  await screen.unmount()
})

test('a Select’s highlighted option, which its script marks, is themed', async () => {
  void ({ select: { option: { highlighted: {} } } } satisfies UiTheme)
  const items = [
    { label: 'Alex Morgan', value: 'a' },
    { label: 'Sam Taylor', value: 's' },
  ]
  const theme = { select: { option: { highlighted: { [probe('select', 'option')]: '1' } } } }
  const screen = await mount(theme, () => h(Select as never, { items, open: true }))
  await settle()
  const hits = reached(['select'])['select.option'] ?? []
  expect(hits.length).toBe(1)
  expect(hits[0]!.hasAttribute('data-active')).toBe(true)
  await screen.unmount()
})
