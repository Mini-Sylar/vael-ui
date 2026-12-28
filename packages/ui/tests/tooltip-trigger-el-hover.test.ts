// One Tooltip for many targets: `triggerEl` is pointed at the one under the pointer as it's entered.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import { Tooltip } from '../src'

function target(left: number) {
  const el = document.createElement('button')
  el.textContent = `At ${left}`
  el.style.cssText = `position: fixed; left: ${left}px; top: 200px; width: 90px; height: 30px`
  document.body.append(el)
  return el
}

test('opens on a triggerEl that is already under the pointer, and again on the next', async () => {
  await page.viewport(900, 600)
  const [a, b] = [target(100), target(500)]
  const trigger = shallowRef<HTMLElement | null>(null)
  const open = shallowRef(false)
  const screen = await render(() =>
    h(Tooltip as never, {
      triggerEl: trigger.value,
      content: 'Hint',
      openDelay: 0,
      open: open.value,
      'onUpdate:open': (value: boolean) => (open.value = value),
    }),
  )
  for (const el of [a, b]) el.addEventListener('pointerenter', () => (trigger.value = el))
  const under = (el: HTMLElement) => {
    const box = document.querySelector('.ui-tooltip-positioner')!.getBoundingClientRect()
    const at = el.getBoundingClientRect()
    return Math.abs(box.x + box.width / 2 - at.x - at.width / 2)
  }
  await userEvent.hover(a)
  await vi.waitFor(() => expect(open.value).toBe(true))
  await userEvent.hover(b)
  await vi.waitFor(() => {
    expect(open.value).toBe(true)
    expect(under(b)).toBeLessThan(2)
  })
  await userEvent.unhover(b)
  await vi.waitFor(() => expect(open.value).toBe(false))
  screen.unmount()
  a.remove()
  b.remove()
})
