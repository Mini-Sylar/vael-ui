import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { h } from 'vue'
import type { VNode } from 'vue'
import { render } from 'vitest-browser-vue'
import {
  Accordion,
  AccordionItem,
  BottomSheet,
  Card,
  Checkbox,
  Dialog,
  Drawer,
  Field,
  Input,
  Message,
  Popover,
  PopoverHost,
  Radio,
  RadioGroup,
  Switch,
  Timeline,
  Toaster,
  Tooltip,
  Tour,
  closeAllDialogs,
  closeAllPopovers,
  confirmAction,
  toast,
} from '../src/index'

// A link pasted into a text: nothing in it to break at.
const link = `https://docs.example.com/${'reports2026quarter'.repeat(8)}`

const boxes: [name: string, box: string, texts: number, draw: () => VNode, open?: () => void][] = [
  ['Toaster', '.ui-toast', 2, () => h(Toaster), () => toast(link, { description: link })],
  ['Message', '.ui-message', 1, () => h(Message, null, () => link)],
  [
    'Field',
    '.ui-field',
    3,
    () => h(Field, { label: link, description: link, error: link }, () => h(Input)),
  ],
  ['Checkbox', '#frame', 1, () => h(Checkbox, { label: link })],
  [
    'Radio',
    '#frame',
    2,
    () => h(RadioGroup, null, () => h(Radio, { value: 'a', label: link, description: link })),
  ],
  ['Switch', '#frame', 1, () => h(Switch, { label: link })],
  [
    'AccordionItem',
    '#frame',
    2,
    () =>
      h(Accordion, { modelValue: 'a' }, () =>
        h(AccordionItem, { value: 'a', title: link }, () => link),
      ),
  ],
  ['Card', '.ui-card', 3, () => h(Card, { title: link, description: link }, () => link)],
  ['Timeline', '#frame', 1, () => h(Timeline, { items: [{ id: 1 }] }, { item: () => link })],
  [
    'Dialog',
    '.ui-dialog-panel',
    3,
    () => h(Dialog, { open: true, title: link, description: link }, () => link),
  ],
  [
    'Drawer',
    '.ui-dialog-panel',
    3,
    () => h(Drawer, { open: true, title: link, description: link }, () => link),
  ],
  [
    'BottomSheet',
    '.ui-dialog-panel',
    2,
    () => h(BottomSheet, { open: true, title: link }, () => link),
  ],
  [
    'Popover',
    '.ui-popover-panel',
    1,
    () => h(Popover, { open: true }, { trigger: () => h('i', 'x'), default: () => link }),
  ],
  [
    'confirmAction',
    '.ui-popover-panel',
    2,
    () => h(PopoverHost),
    () =>
      void confirmAction({
        title: link,
        description: link,
        surface: 'popover',
        triggerEl: document.getElementById('frame')!,
      }),
  ],
  [
    'Tooltip',
    '.ui-tooltip-panel',
    1,
    () => h(Tooltip, { open: true }, { trigger: () => h('i', 'x'), default: () => link }),
  ],
  [
    'Tour',
    '.ui-popover-panel',
    2,
    () =>
      h(Tour, {
        open: true,
        id: 'long-text',
        steps: [{ target: '#frame', title: link, description: link }],
      }),
  ],
]

afterEach(() => {
  closeAllDialogs()
  closeAllPopovers()
  toast.dismiss()
})

/** Every run of text holding the link, and how far it runs past its box. */
function past(selector: string): number[] {
  const box = document.querySelector(selector)
  if (!box) return []
  const edge = box.getBoundingClientRect().right
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const found: number[] = []
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent!.includes(link)) continue
    if (walker.currentNode.parentElement!.closest('.ui-sr-only')) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    found.push(Math.max(0, Math.round(range.getBoundingClientRect().right - edge)))
  }
  return found
}

test.for(boxes)('%s keeps a long link inside its box', async ([, box, texts, draw, open]) => {
  await render({
    render: () => h('div', { id: 'frame', style: 'inline-size: 20rem' }, [draw()]),
  })
  open?.()
  await expect.poll(() => past(box)).toEqual(Array(texts).fill(0))
})

test('a label in a tight row still keeps its words whole', async () => {
  await render({
    render: () =>
      h('div', { style: 'display: flex; inline-size: 9rem' }, [
        h(Checkbox, { label: 'Notifications' }),
        h('div', { style: 'flex: 1 0 6rem' }),
      ]),
  })
  const label = document.querySelector('.ui-checkbox-label')!
  const range = document.createRange()
  range.selectNodeContents(label)
  expect(range.getClientRects()).toHaveLength(1)
})
