// Each component's live effects (watchers, computeds, render effects) across its whole subtree, as
// mounted closed and untouched: a change that adds one to every instance fails here. Lower a
// budget when a change saves one; raise it only with a reason in the commit.
import '../src/style.css'
import { expect, test } from 'vitest'
import { createApp, h } from 'vue'
import type { Component, ComponentInternalInstance, VNode } from 'vue'
import * as ui from '../src/index'

type Case = [name: string, props?: Record<string, unknown>, slot?: () => unknown]
const CASES: Case[] = [
  [
    'Accordion',
    {},
    () => [
      h(ui.AccordionItem, { value: 'a', title: 'A' }, () => 'x'),
      h(ui.AccordionItem, { value: 'b', title: 'B' }, () => 'y'),
    ],
  ],
  ['Avatar', { name: 'Alex Morgan' }],
  ['Badge', { count: 3 }],
  ['Breadcrumb', { items: [{ label: 'Home' }, { label: 'Docs' }] }],
  ['Button', {}, () => 'Save'],
  ['Card', {}, () => 'x'],
  ['Checkbox', { label: 'A' }],
  ['Chip', {}, () => 'x'],
  ['Collapsible', {}, () => 'x'],
  ['Combobox', { items: ['A', 'B'] }],
  [
    'DataTable',
    { rowKey: 'id', data: [1, 2, 3].map((id) => ({ id, name: `Row ${id}` })) },
    () => [
      h(ui.Column, { field: 'id', header: 'ID' }),
      h(ui.Column, { field: 'name', header: 'Name' }),
    ],
  ],
  ['DatePicker', {}],
  ['Dialog', {}],
  ['Drawer', {}],
  ['Field', { label: 'Name' }, () => 'x'],
  ['Input', {}],
  ['InputNumber', {}],
  ['Menu', { items: [{ label: 'A' }] }],
  ['Message', {}, () => 'x'],
  ['Pagination', { total: 100 }],
  ['PasswordInput', {}],
  ['Popover', {}],
  ['Progress', { value: 40 }],
  [
    'RadioGroup',
    {},
    () => [h(ui.Radio, { value: 'a', label: 'A' }), h(ui.Radio, { value: 'b', label: 'B' })],
  ],
  ['Rating', {}],
  ['ScrollArea', {}, () => 'x'],
  ['Select', { items: ['A', 'B'] }],
  ['SelectButton', { items: ['A', 'B'] }],
  ['Slider', {}],
  ['Switch', {}],
  ['Tabs', { items: ['A', 'B', 'C'], active: 'A' }],
  ['Tag', {}, () => 'x'],
  ['Textarea', {}],
  ['Tooltip', { content: 'x' }, () => 'x'],
  ['Tree', { items: [{ label: 'A', value: 'a' }] }],
  // Four rows, so a row's own cost shows four times over.
  ['Tree:rows', { items: [1, 2, 3, 4].map((n) => ({ label: `Row ${n}`, value: n })) }],
  ['TreeSelect', { items: [{ label: 'A', value: 'a' }] }],
]

// Effects in a scope: the scope's own list, plus each component below it.
function count(vnode: VNode | null | undefined, seen = new Set<object>()): number {
  if (!vnode || seen.has(vnode)) return 0
  seen.add(vnode)
  let n = 0
  const inst = vnode.component as ComponentInternalInstance | null
  if (inst) {
    for (
      let link = (inst as unknown as { scope: { deps?: { nextDep?: unknown } } }).scope.deps as any;
      link;
      link = link.nextDep
    )
      n++
    n += count(inst.subTree, seen)
  }
  if (Array.isArray(vnode.children))
    for (const child of vnode.children) n += count(child as VNode, seen)
  return n
}

function measure(name: string, props: object = {}, slot?: () => unknown): number {
  const el = document.createElement('div')
  document.body.append(el)
  let root: VNode | undefined
  const app = createApp({
    render: () =>
      (root = h(
        (ui as unknown as Record<string, Component>)[name.split(':')[0]!],
        props,
        slot ? { default: slot } : undefined,
      )),
  })
  app.mount(el)
  const n = count(root)
  app.unmount()
  el.remove()
  return n
}

const BUDGET: Record<string, number> = {
  Accordion: 5,
  Avatar: 1,
  Badge: 1,
  Breadcrumb: 5,
  Button: 1,
  Card: 2,
  Checkbox: 1,
  Chip: 1,
  Collapsible: 3,
  Combobox: 7,
  DataTable: 11,
  DatePicker: 6,
  Dialog: 1,
  Drawer: 2,
  Field: 2,
  Input: 1,
  InputNumber: 2,
  Menu: 2,
  Message: 2,
  Pagination: 12,
  PasswordInput: 3,
  Popover: 3,
  Progress: 1,
  RadioGroup: 3,
  Rating: 1,
  ScrollArea: 2,
  Select: 4,
  SelectButton: 2,
  Slider: 1,
  Switch: 1,
  Tabs: 2,
  Tag: 1,
  Textarea: 2,
  Tooltip: 2,
  Tree: 16,
  'Tree:rows': 22,
  TreeSelect: 5,
}

test('every component stays within its effect budget', () => {
  const counts = Object.fromEntries(
    CASES.map(([name, props, slot]) => [name, measure(name, props, slot)]),
  )
  const over = Object.entries(counts).filter(([name, n]) => n > (BUDGET[name] ?? 0))
  expect(over, 'effects over budget (name, count)').toEqual([])
})
