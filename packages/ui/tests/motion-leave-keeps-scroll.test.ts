import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'

const frame = () => new Promise(requestAnimationFrame)

afterEach(() => {
  document.body.innerHTML = ''
})

// Put back to play its exit, an element is re-inserted: the browser resets every scroll inside it.
test('a scrolled element leaves from where it was scrolled, itself and inside', async () => {
  const shown = shallowRef(true)
  const wide = { style: { display: 'flex', inlineSize: '2000px', blockSize: '2000px' } }
  render({
    setup: () => () =>
      shown.value
        ? withDirectives(
            h(
              'div',
              {
                class: 'outer',
                style: { inlineSize: '200px', blockSize: '200px', overflow: 'auto' },
              },
              [
                h(
                  'div',
                  {
                    class: 'inner',
                    style: { inlineSize: '100px', blockSize: '100px', overflow: 'auto' },
                  },
                  [h('div', wide, 'Wide')],
                ),
                h('div', wide, 'Tall'),
              ],
            ),
            [[vAnimate, { exit: { opacity: 0 }, duration: 600 }]],
          )
        : null,
  })
  await frame()
  const outer = document.querySelector<HTMLElement>('.outer')!
  const inner = document.querySelector<HTMLElement>('.inner')!
  outer.scrollTop = 300
  inner.scrollLeft = 250
  await frame()
  shown.value = false
  await nextTick()
  await frame()
  await frame()
  expect(outer.isConnected).toBe(true)
  expect(outer.scrollTop).toBe(300)
  expect(inner.scrollLeft).toBe(250)
})

// Reading a scroll position lays its element out: a screen of skipped tiles was laid out whole.
test('leaving asks nothing of what inside it never scrolled', async () => {
  const shown = shallowRef(true)
  render({
    setup: () => () =>
      shown.value
        ? withDirectives(h('div', { class: 'screen' }, [h('p', { class: 'still' }, 'Still')]), [
            [vAnimate, { exit: { opacity: 0 }, duration: 600 }],
          ])
        : null,
  })
  await frame()
  let asked = 0
  Object.defineProperty(document.querySelector('.still')!, 'scrollTop', {
    get: () => (asked++, 0),
  })
  shown.value = false
  await nextTick()
  await frame()
  expect(document.querySelector('.screen')).not.toBeNull()
  expect(asked).toBe(0)
})
