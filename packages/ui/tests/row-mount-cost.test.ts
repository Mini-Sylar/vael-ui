// What a list row of a ghost Button and a Checkbox costs to mount, counted: the setup a native
// <button> doesn't need stays out until a feature asks for it.
import '../src/style.css'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import Field from '../src/components/Field/Field.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import TaskRows from './fixtures/TaskRowsFixture.vue'

// Every reactive primitive and lifecycle hook a component asks Vue for while it sets up.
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
const settled = () => new Promise((resolve) => setTimeout(resolve, 50))

let listeners: string[] = []
let reads = 0
// Only what the rows add while they mount, not the test runner's own.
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
})
afterEach(() => {
  EventTarget.prototype.addEventListener = addEventListener
  window.getComputedStyle = getComputedStyle
  Element.prototype.getBoundingClientRect = rect
  document.body.innerHTML = ''
})

// The watchers and render effect a component's scope holds.
function effectsOf(instance: ComponentPublicInstance) {
  let count = 0
  const scope = (instance.$ as unknown as { scope: { deps?: { nextDep?: unknown } } }).scope
  for (let link = scope.deps; link; link = link.nextDep as typeof link) count++
  return count
}
let instances: ComponentPublicInstance[] = []
const named = (name: string) =>
  instances.filter((i) => (i.$options as { __name?: string }).__name === name)

async function mount(root: () => unknown) {
  instances = []
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp({ render: root })
  app.mixin({
    beforeMount(this: ComponentPublicInstance) {
      instances.push(this)
    },
  })
  capturing = true
  try {
    app.mount(host)
  } finally {
    capturing = false
  }
  await settled()
  return host
}
const perRow = (count: number | undefined) => (count ?? 0) / ROWS

test('a row of a ghost Button and a Checkbox, in a scoped parent, sets up only what it uses', async () => {
  const host = await mount(() => h(TaskRows, { count: ROWS }))
  expect(host.querySelectorAll('.ui-button')).toHaveLength(ROWS)
  // Both components together. Was 37 computeds, 11 template refs, 3 watchers and a watchEffect.
  expect(perRow(created.computed)).toBeLessThanOrEqual(13)
  expect(perRow(created.useTemplateRef)).toBeLessThanOrEqual(6)
  expect(perRow(created.watch)).toBeLessThanOrEqual(2)
  expect(created.watchEffect ?? 0).toBe(0)
  expect(perRow(created.onMounted)).toBeLessThanOrEqual(2)
  // One tick clears every checkbox's first-paint guard (was one each).
  expect(created.nextTick ?? 0).toBeLessThanOrEqual(2)
  expect(document.querySelectorAll('[data-fresh]')).toHaveLength(0)
  // The button's click, the checkbox's change, and its click for the row's `@click.stop`. Was 7:
  // focus, blur, focusin and focusout too, for a Field and `@focus`/`@blur` that weren't there.
  expect(listeners.length / ROWS).toBe(3)
  expect(new Set(listeners)).toEqual(new Set(['click', 'change']))
  // Nothing measured while mounting.
  expect(reads).toBe(0)
  // The spinner mounts the first time a button loads, not before.
  expect(host.querySelectorAll('.ui-loader')).toHaveLength(0)
  expect(host.querySelectorAll('.ui-button-loader')).toHaveLength(ROWS)
  // Was 4 each: a haptics watcher with no provider, and the indeterminate watchEffect.
  expect(effectsOf(named('Button')[0]!)).toBeLessThanOrEqual(3)
  expect(effectsOf(named('Checkbox')[0]!)).toBeLessThanOrEqual(3)
  expect(named('LoaderMark')).toHaveLength(0)
})

test("the row's handlers still run: the title's click, and the check toggles without it", async () => {
  const host = await mount(() => h(TaskRows, { count: 3 }))
  const opened = () => Number(host.querySelector('.rows')!.getAttribute('data-opened'))
  host.querySelector<HTMLElement>('.ui-button')!.click()
  await nextTick()
  expect(opened()).toBe(1)
  const input = host.querySelectorAll<HTMLInputElement>('.ui-checkbox-input')[1]!
  expect(input.checked).toBe(false)
  input.click()
  await nextTick()
  expect(input.checked).toBe(true)
  expect(input.closest('.ui-checkbox')!.getAttribute('data-state')).toBe('checked')
  expect(opened()).toBe(1)
})

test('a checkbox hears focus for a Field, and for your @focus and @blur, only when there is one', async () => {
  const onFocus = vi.fn()
  const onBlur = vi.fn()
  await mount(() => [
    h(Field, { label: 'Done' }, () => h(Checkbox, { modelValue: false })),
    h(Checkbox, { modelValue: false, onFocus, onBlur, 'data-testid': 'own' }),
  ])
  const [inField, own] = document.querySelectorAll<HTMLInputElement>('.ui-checkbox-input')
  inField!.focus()
  await vi.waitFor(() =>
    expect(inField!.closest('.ui-field')!.getAttribute('data-focused')).toBe('true'),
  )
  own!.focus()
  expect(onFocus).toHaveBeenCalledTimes(1)
  own!.blur()
  expect(onBlur).toHaveBeenCalledTimes(1)
})

test('an indeterminate checkbox sets its input from the binding, without a watcher', async () => {
  await mount(() => h(Checkbox, { modelValue: false, indeterminate: true }))
  expect(document.querySelector<HTMLInputElement>('.ui-checkbox-input')!.indeterminate).toBe(true)
  expect(created.watchEffect ?? 0).toBe(0)
})
