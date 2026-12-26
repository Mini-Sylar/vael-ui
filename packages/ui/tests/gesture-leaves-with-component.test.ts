// A gesture inside the component that leaves: Vue ends its scope before the element's exit is read,
// and the exit still has to start where the hand left it, at the speed it was going.
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, useTemplateRef, withDirectives } from 'vue'
import type { Directive } from 'vue'
import { useDrag } from '../src/composables/useDrag'
import { usePanZoom } from '../src/composables/usePanZoom'
import { vAnimate } from '../src/motion/vAnimate'

const frame = () => new Promise(requestAnimationFrame)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const box = 'width: 200px; height: 80px'
afterEach(() => document.querySelectorAll('[data-leaving]').forEach((el) => el.remove()))

async function leaves(Inside: ReturnType<typeof defineComponent>) {
  const shown = shallowRef(true)
  const screen = await render(() =>
    h('div', { style: 'position: relative; width: 600px; height: 200px' }, [
      shown.value ? h(Inside, { onGone: () => (shown.value = false) }) : null,
    ]),
  )
  const card = () => screen.container.querySelector<HTMLElement>('[data-p]')!
  // Where the exit has it `ms` in, held there so timing can't blur it.
  const at = (ms: number) => {
    for (const run of card().getAnimations()) {
      run.pause()
      run.currentTime = ms
    }
    return parseFloat(getComputedStyle(card()).translate) || 0
  }
  return { screen, shown, card, at }
}

test('a card that owns its drag leaves from where it was let go, at the speed of the throw', async () => {
  const Card = defineComponent({
    emits: ['gone'],
    setup(_, { emit }) {
      useDrag({ el: useTemplateRef<HTMLElement>('el'), axis: 'x', onRelease: () => emit('gone') })
      const exit = { x: { value: 600, spring: 'smooth' } }
      return () =>
        withDirectives(h('div', { ref: 'el', 'data-p': '', style: box }), [
          [vAnimate as Directive, { exit }],
        ])
    },
  })
  const thrown = async (hold: number) => {
    const { screen, card, at } = await leaves(Card)
    const send = (type: string, clientX: number, to: EventTarget = window) =>
      to.dispatchEvent(
        new PointerEvent(type, { clientX, clientY: 20, pointerId: 1, button: 0, bubbles: true }),
      )
    send('pointerdown', 20, card())
    for (let i = 1; i <= 8; i++) {
      await frame()
      send('pointermove', 20 + i * 20)
    }
    await wait(hold)
    const held = parseFloat(card().style.translate)
    send('pointerup', 180)
    await nextTick()
    await frame()
    expect(card().hasAttribute('data-leaving')).toBe(true)
    const out = { held, start: at(0), later: at(40) }
    screen.unmount()
    return out
  }
  const flick = await thrown(0)
  const still = await thrown(200)
  expect(flick.held).toBeGreaterThan(100)
  expect(flick.start).toBeCloseTo(flick.held, 0)
  expect(still.start).toBeCloseTo(still.held, 0)
  expect(flick.later - flick.start).toBeGreaterThan(still.later - still.start + 5)
})

test('a photo that owns its zoom fades out as it was zoomed', async () => {
  let zoom!: ReturnType<typeof usePanZoom>
  const Photo = defineComponent({
    setup() {
      zoom = usePanZoom({ el: useTemplateRef<HTMLElement>('el') })
      return () =>
        withDirectives(
          h('div', { ref: 'el', 'data-p': '', style: box }, [
            h('i', { style: 'display: block; ' + box }),
          ]),
          [[vAnimate as Directive, { exit: { opacity: 0, duration: 400 } }]],
        )
    },
  })
  const { screen, shown, card } = await leaves(Photo)
  await frame()
  zoom.zoomTo(2)
  await wait(900)
  const looked = () => getComputedStyle(card().firstElementChild!).scale
  expect(looked()).toBe('2')
  shown.value = false
  await nextTick()
  await frame()
  expect(card().hasAttribute('data-leaving')).toBe(true)
  expect(looked()).toBe('2')
  screen.unmount()
})

test('another element under the same ref: the one before it goes back home', async () => {
  const [a, b] = [document.createElement('div'), document.createElement('div')]
  document.body.append(a, b)
  const el = shallowRef(a)
  let drag!: ReturnType<typeof useDrag>
  const screen = await render(
    defineComponent(() => {
      drag = useDrag({ el })
      return () => null
    }),
  )
  drag.throwTo({ x: 80, y: 0 })
  await wait(900)
  expect(a.style.translate).toBe('80px')
  el.value = b
  await nextTick()
  expect(a.style.translate).toBe('')
  screen.unmount()
  a.remove()
  b.remove()
})
