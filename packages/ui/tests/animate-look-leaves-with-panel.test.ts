// What `v-animate` holds on an element stays on it while the panel around it plays its exit.
import '../src/style.css'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import { vAnimate } from '../src/motion'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

test('a live value and a held look keep their place as a dialog closes', async () => {
  const open = shallowRef(true)
  const spin = shallowRef(90)
  const exit = { panel: { opacity: { value: 0, duration: 1000 } } }
  render(
    {
      setup: () => () =>
        h(
          Dialog as never,
          { open: open.value, motion: { exit } },
          {
            default: () => [
              withDirectives(h('i', { id: 'live', style: 'display: block' }), [
                [vAnimate, { animate: { rotate: () => spin.value, x: () => 30 } }],
              ]),
              withDirectives(h('i', { id: 'held', style: 'display: block' }), [
                [vAnimate, { animate: { rotate: spin.value, x: 30 } }],
              ]),
            ],
          },
        ),
    },
    { global: { stubs: { transition: false } } },
  )
  const els = await vi.waitUntil(() => {
    const found = ['#live', '#held'].map((id) => document.querySelector(id))
    return found.every(Boolean) && (found as Element[])
  })
  const looks = () =>
    els.map((el) => [getComputedStyle(el).rotate, getComputedStyle(el).translate].join(' '))
  await vi.waitFor(() => expect(looks()).toEqual(['90deg 30px', '90deg 30px']))
  // Moved while it was open: it leaves from there, not from the look it came in with.
  spin.value = 120
  await vi.waitFor(() => expect(looks()).toEqual(['120deg 30px', '120deg 30px']), 3000)
  await wait(600)
  open.value = false
  await nextTick()
  await wait(400)
  expect(els.every((el) => el.isConnected)).toBe(true)
  expect(looks()).toEqual(['120deg 30px', '120deg 30px'])
  // Nothing follows it any more.
  spin.value = 180
  await nextTick()
  expect(looks()[0]).toBe('120deg 30px')
})
