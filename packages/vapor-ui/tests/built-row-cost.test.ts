// Run `pnpm build` before this test — it consumes the built output, not source.
// A list row of a ghost Button and a Checkbox in Vapor sets up only what it uses, as in VDOM.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createVaporApp, nextTick } from 'vue'
import RowCostVaporRoot from './fixtures/RowCostVaporRoot.vue'

// Every reactive primitive and hook the built components ask Vue for while they set up.
const created: Record<string, number> = {}
vi.mock('vue', async (importOriginal) => {
  const vue = await importOriginal<typeof import('vue')>()
  const counted = <F extends (...args: never[]) => unknown>(name: string, fn: F) =>
    ((...args: Parameters<F>) => {
      created[name] = (created[name] ?? 0) + 1
      return fn(...args)
    }) as F
  const names = ['computed', 'watch', 'watchEffect', 'useTemplateRef', 'onMounted', 'nextTick']
  return {
    ...vue,
    ...Object.fromEntries(names.map((name) => [name, counted(name, vue[name as 'watch'])])),
  }
})

const ROWS = 100
let host: HTMLElement
let unmount = () => {}
let listeners: string[] = []
let reads = 0
let capturing = false
const addEventListener = EventTarget.prototype.addEventListener
const getComputedStyle = window.getComputedStyle
const rect = Element.prototype.getBoundingClientRect
beforeEach(() => {
  for (const key in created) delete created[key]
  listeners = []
  reads = 0
  EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest) {
    if (capturing && this instanceof Element) listeners.push(type)
    return addEventListener.call(this, type, ...(rest as [EventListener]))
  } as typeof addEventListener
  window.getComputedStyle = ((...args: Parameters<typeof getComputedStyle>) => (
    reads++,
    getComputedStyle(...args)
  )) as typeof getComputedStyle
  Element.prototype.getBoundingClientRect = function (this: Element) {
    reads++
    return rect.call(this)
  }
  host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(RowCostVaporRoot, { count: ROWS })
  capturing = true
  try {
    app.mount(host)
  } finally {
    capturing = false
  }
  unmount = () => app.unmount()
})
afterEach(() => {
  EventTarget.prototype.addEventListener = addEventListener
  window.getComputedStyle = getComputedStyle
  Element.prototype.getBoundingClientRect = rect
  unmount()
  host.remove()
})

test('a row sets up only what it uses, and nothing measures while it mounts', async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(host.querySelectorAll('.ui-button')).toHaveLength(ROWS)
  // Was 37 computeds, 11 template refs, 3 watchers and a watchEffect per row.
  expect(created.computed! / ROWS).toBeLessThanOrEqual(13)
  expect(created.useTemplateRef! / ROWS).toBeLessThanOrEqual(6)
  expect(created.watch! / ROWS).toBeLessThanOrEqual(2)
  expect(created.watchEffect ?? 0).toBe(0)
  expect(created.nextTick ?? 0).toBeLessThanOrEqual(2)
  // The button's click, the checkbox's change, and its click for `@click.stop`. Was 7.
  expect(listeners.length / ROWS).toBe(3)
  expect(new Set(listeners)).toEqual(new Set(['click', 'change']))
  expect(reads).toBe(0)
  expect(host.querySelectorAll('.ui-loader')).toHaveLength(0)
  expect(host.querySelectorAll('[data-fresh]')).toHaveLength(0)
})

test("the title's click runs, and the check toggles without reaching the row", async () => {
  host.querySelector<HTMLElement>('.ui-button')!.click()
  await nextTick()
  expect(host.querySelector('.rows')!.getAttribute('data-opened')).toBe('1')
  const input = host.querySelectorAll<HTMLInputElement>('.ui-checkbox-input')[1]!
  input.click()
  await nextTick()
  expect(input.checked).toBe(true)
  expect(input.closest('.ui-checkbox')!.getAttribute('data-state')).toBe('checked')
  expect(input.closest('.ui-checkbox')!.querySelector('svg')).not.toBeNull()
  expect(host.querySelector('.rows')!.getAttribute('data-opened')).toBe('1')
})
