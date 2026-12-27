// Server-rendered in one language, day or time zone, opened in another. In production hydration
// mends text and elements only, so what's drawn by class or attribute must be put right.
import '../src/style.css'
import { createSSRApp, h, nextTick, shallowRef } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, expect, test, vi } from 'vitest'
import AnimatedNumber from '../src/components/AnimatedNumber/AnimatedNumber.vue'
import Calendar from '../src/components/Calendar/Calendar.vue'

type Props = Record<string, unknown>
const cleanups: (() => void)[] = []
afterEach(() => {
  while (cleanups.length) cleanups.pop()!()
})

// A browser can't drop `document`, which is how the stamp knows it's on a server.
let serving = false
vi.mock('../src/composables/useServerStamp', async (original) => {
  const { useServerStamp } = await original<typeof import('../src/composables/useServerStamp')>()
  return {
    useServerStamp: (...args: Parameters<typeof useServerStamp>) =>
      serving ? { 'data-ui-served': args[1]() } : useServerStamp(...args),
  }
})
async function serve(component: Component, props: Props) {
  serving = true
  try {
    return await renderToString(createSSRApp({ render: () => h(component, props) }))
  } finally {
    serving = false
  }
}
async function open(html: string, component: Component, props: Props) {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  const current = shallowRef(props)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const app = createSSRApp({ render: () => h(component, current.value) })
  app.mount(host)
  await nextTick()
  const said = [...warn.mock.calls, ...error.mock.calls].map((args) => args.map(String).join(' '))
  warn.mockRestore()
  error.mockRestore()
  cleanups.push(() => (app.unmount(), host.remove()))
  return { host, said, current }
}
const drawn = (host: Element) =>
  [...host.querySelectorAll<HTMLElement>('.ui-animated-number-chars > *')].map((el) =>
    [
      el.className,
      el.style.getPropertyValue('--ui-digit'),
      el.dataset.glyph,
      ...[...el.children].map((child) => (child as HTMLElement).dataset.glyph),
    ].join('|'),
  )
const cells = (host: Element) =>
  [...host.querySelectorAll('[role="gridcell"]')].map((el) =>
    [
      el.textContent!.trim(),
      el.className,
      el.getAttribute('tabindex'),
      el.getAttribute('aria-label'),
      el.getAttribute('aria-selected'),
      el.getAttribute('data-date'),
    ].join('|'),
  )

const price = { value: 1234.5, format: { style: 'currency', currency: 'EUR' } }

for (const [from, to] of [
  ['en-US', 'de-DE'],
  ['de-DE', 'en-US'],
  ['en-US', 'ar-EG'],
])
  test(`a number served in ${from} is drawn in ${to}`, async () => {
    const html = await serve(AnimatedNumber, { ...price, locale: from })
    const { host, current } = await open(html, AnimatedNumber, { ...price, locale: to })
    const fresh = await open('', AnimatedNumber, { ...price, locale: to })
    expect(drawn(host)).toEqual(drawn(fresh.host))
    expect(host.innerHTML).not.toContain('data-ui-served')
    // Vue still owns it: a new value lands as usual.
    current.value = { ...price, value: 9876.5, locale: to }
    fresh.current.value = current.value
    await nextTick()
    await vi.waitFor(() => expect(drawn(host)).toEqual(drawn(fresh.host)))
  })

test('a number served as the visitor reads it is left alone, with nothing to warn about', async () => {
  const props = { ...price, locale: 'en-US' }
  const html = await serve(AnimatedNumber, props)
  const { host, said } = await open(html, AnimatedNumber, props)
  expect(said).toEqual([])
  expect(host.innerHTML).not.toContain('data-ui-served')
})

const day = (month: number, date: number) => new Date(2026, month, date)
for (const [name, from, to] of [
  ['language', { locale: 'en-US' }, { locale: 'de-DE' }],
  ['picked day', { modelValue: day(11, 27) }, { modelValue: day(11, 28) }],
  ['month', { modelValue: day(10, 30) }, { modelValue: day(11, 1) }],
  ['closed days', { disabledDates: [day(11, 9)] }, { disabledDates: [day(11, 10)] }],
  [
    'language, in the month grid',
    { locale: 'en-US', view: 'month' },
    { locale: 'de-DE', view: 'month' },
  ],
] as [string, Props, Props][])
  test(`a calendar served with another ${name} is redrawn, without an animation`, async () => {
    const base = { modelValue: day(11, 27), locale: 'en-US' }
    const html = await serve(Calendar, { ...base, ...from })
    const { host } = await open(html, Calendar, { ...base, ...to })
    const fresh = await open('', Calendar, { ...base, ...to })
    expect(cells(host)).toEqual(cells(fresh.host))
    expect(host.querySelectorAll('[role="grid"]')).toHaveLength(1)
    expect(host.querySelector('.ui-calendar-body')!.getAnimations({ subtree: true })).toEqual([])
    expect(host.innerHTML).not.toContain('data-ui-served')
  })

for (const modelValue of [day(11, 27), null])
  test(`a calendar served as the visitor sees it keeps its cells (${modelValue ? 'a day' : 'nothing'} picked)`, async () => {
    const props = { modelValue, locale: 'en-US' }
    const html = await serve(Calendar, props)
    const host = document.createElement('div')
    host.innerHTML = html
    document.body.append(host)
    const before = [...host.querySelectorAll('[role="gridcell"]')]
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const app = createSSRApp({ render: () => h(Calendar, props) })
    app.mount(host)
    cleanups.push(() => (app.unmount(), host.remove()))
    await nextTick()
    expect(warn.mock.calls).toEqual([])
    warn.mockRestore()
    expect([...host.querySelectorAll('[role="gridcell"]')]).toEqual(before)
    expect(before.every((cell) => cell.isConnected)).toBe(true)
  })
