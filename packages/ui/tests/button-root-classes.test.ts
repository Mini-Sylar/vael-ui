// Layout and truncation classes on a Button's root (Tailwind's justify-* and truncate) reach its parts.
import '../src/style.css'
import { beforeAll, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Button from '../src/components/Button/Button.vue'

const LONG = 'A very long label that cannot fit in the button at all'

beforeAll(() => {
  const style = document.createElement('style')
  // Tailwind's utilities, unlayered so they beat ui-components like Tailwind's later layer does.
  style.textContent = `body { font-family: system-ui, sans-serif }
    .justify-start { justify-content: flex-start } .justify-between { justify-content: space-between }
    .truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
    .w-200 { inline-size: 200px } .w-120 { inline-size: 120px }`
  document.head.appendChild(style)
})

async function mount(props: Record<string, unknown>, slots: Record<string, () => unknown> = {}) {
  const { container } = await render({
    render: () => h(Button, rest(props), { default: () => props.label ?? 'Save', ...slots }),
  })
  const root = container.querySelector<HTMLElement>('.ui-button')!
  const label = root.querySelector<HTMLElement>('.ui-button-label')!
  return { root, label, r: root.getBoundingClientRect(), l: label.getBoundingClientRect() }
}

// `label` is the test's own, the slot text.
const rest = ({ label: _, ...props }: Record<string, unknown>) => props

const padStart = (el: HTMLElement) => parseFloat(getComputedStyle(el).paddingInlineStart)

test('by default the label stays centred in a wide button', async () => {
  const { r, l } = await mount({ class: 'w-200' })
  expect(Math.abs(l.left + l.width / 2 - (r.left + r.width / 2))).toBeLessThan(1)
})

test('justify-start on the root puts the label at the start', async () => {
  const { root, r, l } = await mount({ class: 'w-200 justify-start' })
  expect(l.left - r.left).toBeCloseTo(padStart(root), 0)
})

test('justify-between on the root puts the trailing icon at the end', async () => {
  const { root, r, l } = await mount(
    { class: 'w-200 justify-between' },
    { trailing: () => h('span', { class: 'icon' }, '>') },
  )
  const t = root.querySelector('.ui-button-trailing')!.getBoundingClientRect()
  expect(l.left - r.left).toBeCloseTo(padStart(root), 0)
  expect(r.right - t.right).toBeCloseTo(parseFloat(getComputedStyle(root).paddingInlineEnd), 0)
})

test('truncate on the root ends a long label with an ellipsis inside the button', async () => {
  const { label, r, l } = await mount({ class: 'w-120 truncate', label: LONG })
  expect(r.width).toBe(120)
  expect(l.right).toBeLessThanOrEqual(r.right)
  expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
  expect(getComputedStyle(label).textOverflow).toBe('ellipsis')
})

test('truncate lets a button in a flex row shrink', async () => {
  const { container } = await render({
    render: () =>
      h('div', { style: 'display: flex; inline-size: 150px' }, [
        h(Button, { class: 'truncate' }, () => LONG),
      ]),
  })
  const root = container.querySelector<HTMLElement>('.ui-button')!
  expect(root.getBoundingClientRect().width).toBeLessThanOrEqual(150)
})

test('without truncate the parts do not clip', async () => {
  const { label } = await mount({})
  for (const el of [label, label.parentElement!, label.parentElement!.parentElement!])
    expect(getComputedStyle(el).overflow).toBe('visible')
})

test('justify-between with a leading icon keeps the icon and label together at the start', async () => {
  const { root, r, l } = await mount(
    { class: 'w-200 justify-between' },
    { leading: () => h('span', '*'), trailing: () => h('span', '>') },
  )
  const lead = root.querySelector('.ui-button-leading')!.getBoundingClientRect()
  const t = root.querySelector('.ui-button-trailing')!.getBoundingClientRect()
  expect(lead.left - r.left).toBeCloseTo(padStart(root), 0)
  expect(l.left - lead.right).toBeLessThan(12)
  expect(r.right - t.right).toBeCloseTo(parseFloat(getComputedStyle(root).paddingInlineEnd), 0)
})

test('by default a leading icon and label stay centred together', async () => {
  const { root, r, l } = await mount({ class: 'w-200' }, { leading: () => h('span', '*') })
  const lead = root.querySelector('.ui-button-leading')!.getBoundingClientRect()
  const mid = (lead.left + l.right) / 2
  expect(Math.abs(mid - (r.left + r.width / 2))).toBeLessThan(1.5)
})
