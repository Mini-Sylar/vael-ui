// A mouse wheel over a row of tabs that scrolls: it moves the row, and gives the page back its ends.
import { afterEach, expect, test } from 'vitest'
import { cleanup, render } from 'vitest-browser-vue'
import '../src/style.css'
import Tabs from '../src/components/Tabs/Tabs.vue'

afterEach(cleanup)
const items = Array.from({ length: 12 }, (_, i) => `Section ${i}`)
async function setup(width: number, dir = 'ltr') {
  const { container } = await render(Tabs, { props: { items, active: items[0]!, motion: false } })
  container.style.inlineSize = `${width}px`
  container.setAttribute('dir', dir)
  const row = container.querySelector<HTMLElement>('.ui-tabs')!
  // Tabs measures whether it fits.
  await new Promise((resolve) => setTimeout(resolve, 60))
  const wheel = (init: WheelEventInit) => {
    const event = new WheelEvent('wheel', { cancelable: true, bubbles: true, ...init })
    row.dispatchEvent(event)
    return event.defaultPrevented
  }
  return { row, wheel }
}
const quiet = () => new Promise((resolve) => setTimeout(resolve, 350))

test('a notch scrolls a row that overflows, until its end', async () => {
  const { row, wheel } = await setup(300)
  expect(wheel({ deltaY: 100 })).toBe(true)
  expect(row.scrollLeft).toBe(100)
  expect(wheel({ deltaY: 100 })).toBe(true)
  expect(row.scrollLeft).toBe(200)
  wheel({ deltaY: 5000 })
  const end = row.scrollLeft
  // The run that got it there doesn't spill onto the page; the next one is the page's.
  expect(wheel({ deltaY: 100 })).toBe(true)
  await quiet()
  expect(wheel({ deltaY: 100 })).toBe(false)
  expect(row.scrollLeft).toBe(end)
})

test('right to left, down still goes on through the tabs', async () => {
  const { row, wheel } = await setup(300, 'rtl')
  expect(wheel({ deltaY: 100 })).toBe(true)
  expect(row.scrollLeft).toBe(-100)
})

test('a trackpad, a row that fits and a pinch are left alone', async () => {
  const { row, wheel } = await setup(300)
  expect(wheel({ deltaY: 4 })).toBe(false)
  expect(wheel({ deltaY: 60 })).toBe(false)
  await quiet()
  expect(wheel({ deltaY: 100, ctrlKey: true })).toBe(false)
  expect(row.scrollLeft).toBe(0)
  expect((await setup(3000)).wheel({ deltaY: 100 })).toBe(false)
})
