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

  it.each([
    [false, true],
    [true, true],
    // Without motion the panel is gone before the focus moves, so it comes from the page.
    [true, false],
  ])(
    'stays closed on Escape from inside, as focus goes back to the trigger (own element: %s, motion: %s)',
    async (own, motion) => {
      const el = document.createElement('button')
      el.textContent = 'a'
      document.body.append(el)
      const open = shallowRef(false)
      const screen = await render(
        defineComponent(
          () => () =>
            h(
              Popover as never,
              {
                triggerEl: own ? el : undefined,
                openOnTriggerHover: true,
                openDelay: 0,
                motion,
                open: open.value,
                'onUpdate:open': (v: boolean) => (open.value = v),
                'aria-label': 'Card',
              },
              {
                trigger: own ? undefined : () => h('button', { id: 'slot-trigger' }, 'b'),
                default: () => h('button', { id: 'inside' }, 'inside'),
              },
            ),
        ),
      )
      const trigger = own ? el : document.querySelector<HTMLElement>('#slot-trigger')!
      // Tab first, so the browser counts the focus as the keyboard's.
      await userEvent.keyboard('{Tab}')
      trigger.focus()
      await vi.waitFor(() => expect(open.value).toBe(true))
      await vi.waitFor(() => {
        const inside = document.querySelector<HTMLElement>('#inside')!
        inside.focus()
        expect(document.activeElement).toBe(inside)
      })
      await userEvent.keyboard('{Escape}')
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger))
      await new Promise((r) => setTimeout(r, 150))
      expect(open.value).toBe(false)
      // Focus arriving from elsewhere still opens it.
      trigger.blur()
      trigger.focus()
      await vi.waitFor(() => expect(open.value).toBe(true))
      screen.unmount()
      el.remove()
    },
  )

  // Safari doesn't focus a checkbox you press, and no browser focuses plain text.
  it.each(['#check', '#text'])(
    'stays open when a press on %s inside takes the focus nowhere, and closes on leaving',
    async (pressed) => {
      const open = shallowRef(false)
      const screen = await render(
        defineComponent(
          () => () =>
            h(
              Popover as never,
              {
                openOnTriggerHover: true,
                openDelay: 0,
                closeDelay: 50,
                open: open.value,
                'onUpdate:open': (v: boolean) => (open.value = v),
                'aria-label': 'Sound',
              },
              {
                trigger: () => h('button', { id: 'sound' }, 'Sound'),
                default: () => [
                  h('input', { id: 'field' }),
                  h('input', { id: 'check', type: 'checkbox' }),
                  h('p', { id: 'text' }, 'Volume'),
                ],
              },
            ),
        ),
      )
      const find = (id: string) => document.querySelector<HTMLElement>(id)!
      await userEvent.hover(find('#sound'))
      await vi.waitFor(() => expect(open.value).toBe(true))
      await userEvent.click(find('#field'))
      expect(document.activeElement).toBe(find('#field'))
      await userEvent.click(find(pressed))
      await new Promise((r) => setTimeout(r, 150))
      expect(open.value).toBe(true)
      await userEvent.unhover(find(pressed))
      await vi.waitFor(() => expect(open.value).toBe(false))
      screen.unmount()
    },
  )
})
