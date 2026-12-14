// A layout slide inside a scrolled container.
import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const MS = 300

afterEach(() => {
  document.body.innerHTML = ''
  scrollTo(0, 0)
})

test('layout slides by the move, not by how far its scrolling container has scrolled', async () => {
  const items = shallowRef([1, 2, 3])
  render(() =>
    h('div', { class: 'box', style: 'height: 120px; overflow: auto' }, [
      h('div', { style: 'height: 300px' }),
      ...items.value.map((n) =>
        withDirectives(h('div', { key: n, class: `row row-${n}`, style: 'height: 40px' }, `${n}`), [
          [vAnimate, { layout: 'position', duration: MS }],
        ]),
      ),
    ]),
  )
  await wait(100)
  document.querySelector('.box')!.scrollTop = 250
  await wait(100)
  items.value = [0, 1, 2, 3]
  await nextTick()
  await wait(20)
  // Row 1 moved down by one row (40px): it starts from about 40px above its new place.
  const run = document
    .querySelector('.row-1')!
    .getAnimations()
    .find((a) => a.id === 'ui-layout')
  expect(run).toBeDefined()
  const from = (run!.effect as KeyframeEffect).getKeyframes()[0]!.translate as string
  expect(Number.parseFloat(from.split(' ')[1]!)).toBeCloseTo(-40, 0)
})
