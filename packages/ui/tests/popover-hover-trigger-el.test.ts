import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { Popover } from '../src'

describe('Popover openOnTriggerHover with triggerEl', () => {
  it('hovers your element, and a swap to the one under the pointer keeps it open', async () => {
    const a = document.createElement('span')
    const b = document.createElement('span')
    a.textContent = 'a'
    b.textContent = 'b'
    document.body.append(a, b)
    const target = shallowRef<HTMLElement>(a)
    const open = shallowRef(false)
    const screen = await render(
      defineComponent(
        () => () =>
          h(
            Popover as never,
            {
              triggerEl: target.value,
              openOnTriggerHover: true,
              openDelay: 0,
              closeDelay: 50,
              open: open.value,
              'onUpdate:open': (v: boolean) => (open.value = v),
              'aria-label': 'Card',
            },
            () => 'card',
          ),
      ),
    )
    a.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await vi.waitFor(() => expect(open.value).toBe(true))
    // Off a, onto b: the leave starts the close, the swap to b cancels it.
    a.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    target.value = b
    await nextTick()
    b.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await new Promise((r) => setTimeout(r, 120))
    expect(open.value).toBe(true)
    // a no longer drives it.
    a.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    b.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    await vi.waitFor(() => expect(open.value).toBe(false))
    screen.unmount()
    a.remove()
    b.remove()
  })

  it('opens when the first trigger it is given is already under the pointer', async () => {
    const el = document.createElement('button')
    el.textContent = 'a'
    el.style.cssText = 'position: fixed; inset: 40px auto auto 40px; width: 80px; height: 40px'
    document.body.append(el)
    const target = shallowRef<HTMLElement | null>(null)
    const open = shallowRef(false)
    const screen = await render(
      defineComponent(
        () => () =>
          h(
            Popover as never,
            {
              triggerEl: target.value,
              openOnTriggerHover: true,
              openDelay: 0,
              open: open.value,
              'onUpdate:open': (v: boolean) => (open.value = v),
              'aria-label': 'Card',
            },
            () => 'card',
          ),
      ),
    )
    el.addEventListener('pointerenter', () => (target.value = el))
    await userEvent.hover(el)
    await vi.waitFor(() => expect(open.value).toBe(true))
    screen.unmount()
    el.remove()
  })
})
