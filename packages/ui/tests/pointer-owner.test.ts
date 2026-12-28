// A drag around something with a use of its own for the press: a slider, a field, a sorted row,
// another drag. The inner one has it; the outer one stays put.
import { createApp, defineComponent, h, nextTick, shallowRef, useTemplateRef } from 'vue'
import type { VNodeChild } from 'vue'
import { afterEach, expect, test } from 'vitest'
import {
  Button,
  Checkbox,
  Knob,
  Radio,
  RadioGroup,
  Slider,
  Sortable,
  SwipeToReveal,
  Switch,
  useDrag,
  useWheel,
} from '../src'
import type { UseDragOptions, UseDragReturn } from '../src'

const ROWS = [
  { value: 'seed', label: 'Seed' },
  { value: 'leaf', label: 'Leaf' },
]
const cleanups: (() => void)[] = []
afterEach(() => cleanups.splice(0).forEach((done) => done()))

function mount(render: () => unknown, setup?: () => void) {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;inset:0;'
  document.body.append(host)
  const app = createApp(
    defineComponent(() => {
      setup?.()
      return render as never
    }),
  )
  app.mount(host)
  cleanups.push(() => (app.unmount(), host.remove()))
  return host
}
const fire = (el: EventTarget, type: string, x: number, y: number) =>
  el.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      clientX: x,
      clientY: y,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    }),
  )
/** A drag of 60px to the right from the middle of `el`; `during` runs before it's let go. */
function dragFrom(el: Element, during: () => void, dy = 0) {
  // An untrusted pointer can't be captured, and that isn't what's tested here.
  const capture = Element.prototype.setPointerCapture
  Element.prototype.setPointerCapture = () => {}
  const box = el.getBoundingClientRect()
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  fire(el, 'pointerdown', x, y)
  for (let i = 1; i <= 6; i++) fire(window, 'pointermove', x + i * 10, y + (dy * i) / 6)
  during()
  fire(window, 'pointerup', x + 60, y + dy)
  Element.prototype.setPointerCapture = capture
}
function board(content: () => VNodeChild, options: Partial<UseDragOptions> = {}) {
  let drag!: UseDragReturn
  const host = mount(
    () => h('div', { ref: 'board', style: 'width:400px;padding:40px' }, [content()]),
    () => {
      drag = useDrag({ el: useTemplateRef<HTMLElement>('board'), ...options })
    },
  )
  return { host, drag }
}

test('a slider or a knob inside keeps the press; the board around it stays', async () => {
  const value = shallowRef(50)
  const { host, drag } = board(() => [
    h(Slider, {
      modelValue: value.value,
      'onUpdate:modelValue': (v: unknown) => (value.value = v as number),
    }),
    h(Knob, { modelValue: 20 }),
  ])
  await nextTick()
  dragFrom(host.querySelector('.ui-slider-track')!, () => {
    expect(drag.isDragging.value).toBe(false)
    expect(drag.x.value).toBe(0)
  })
  expect(value.value).toBeGreaterThan(50)
  dragFrom(host.querySelector('[role="slider"][aria-valuenow="20"]')!, () =>
    expect(drag.x.value).toBe(0),
  )
})

test('a disabled slider has no use for the press, so the board has it', async () => {
  const { host, drag } = board(() => h(Slider, { modelValue: 50, disabled: true }))
  await nextTick()
  dragFrom(host.querySelector('.ui-slider-track')!, () => expect(drag.x.value).toBeGreaterThan(20))
})

test('text in a field is selected, not dragged; a button or plain text still drags', async () => {
  const { host, drag } = board(() => [
    h('input', { value: 'Alex Morgan' }),
    h('p', { contenteditable: 'true' }, 'Sam Taylor'),
    h(Button, null, () => 'Open'),
    h('b', 'Jordan Lee'),
  ])
  await nextTick()
  dragFrom(host.querySelector('input')!, () => expect(drag.x.value).toBe(0))
  dragFrom(host.querySelector('p')!, () => expect(drag.x.value).toBe(0))
  dragFrom(host.querySelector('button')!, () => expect(drag.x.value).toBeGreaterThan(20))
  drag.reset({ animate: false })
  dragFrom(host.querySelector('b')!, () => expect(drag.x.value).toBeGreaterThan(20))
})

test('a checkbox or a radio only wants the click, so a drag can start on it; a switch drags', async () => {
  const { host, drag } = board(() => [
    h(Checkbox, { class: 'check', label: 'Done' }),
    h(RadioGroup, { modelValue: 'a' }, () => h(Radio, { value: 'a', class: 'radio', label: 'A' })),
    h(Switch, { class: 'switch', label: 'On' }),
  ])
  await nextTick()
  for (const name of ['check', 'radio']) {
    const input = host.querySelector(`.${name} input, input.${name}`)!
    dragFrom(input, () => expect(drag.x.value).toBeGreaterThan(20))
    drag.reset({ animate: false })
  }
  dragFrom(host.querySelector('[role="switch"]')!, () => expect(drag.x.value).toBe(0))
})

test('the element you drag may be a field or a slider of its own', async () => {
  let drag!: UseDragReturn
  const host = mount(
    () => h('div', { ref: 'own', contenteditable: 'true', style: 'width:90px' }, 'Alex'),
    () => {
      drag = useDrag({ el: useTemplateRef<HTMLElement>('own') })
    },
  )
  await nextTick()
  dragFrom(host.querySelector('[contenteditable]')!, () => expect(drag.x.value).toBeGreaterThan(20))
})

test('a drag inside a drag: the inner one moves alone, along its own axis only', async () => {
  let inner!: UseDragReturn
  const Card = defineComponent(() => {
    inner = useDrag({ el: useTemplateRef<HTMLElement>('card'), axis: 'x' })
    return () => h('div', { ref: 'card', class: 'card', style: 'height:80px' })
  })
  const { host, drag } = board(() => h(Card))
  await nextTick()
  const card = host.querySelector('.card')!
  dragFrom(card, () => {
    expect(inner.x.value).toBeGreaterThan(20)
    expect(drag.isDragging.value).toBe(false)
  })
  inner.reset({ animate: false })
  // Across the inner one's axis, it's the outer one's.
  const box = card.getBoundingClientRect()
  fire(card, 'pointerdown', box.x + 20, box.y + 20)
  for (let i = 1; i <= 6; i++) fire(window, 'pointermove', box.x + 20, box.y + 20 + i * 10)
  expect(drag.y.value).toBeGreaterThan(20)
  expect(inner.y.value).toBe(0)
  fire(window, 'pointerup', box.x + 20, box.y + 80)
})

test('a row being sorted stays the list’s; the next press anywhere drags again', async () => {
  const { host, drag } = board(() => [
    h(Sortable as never, { items: ROWS, handle: 'item' }),
    h('b', 'Board'),
  ])
  await nextTick()
  dragFrom(host.querySelector('[data-sortable-item]')!, () => expect(drag.x.value).toBe(0))
  dragFrom(host.querySelector('b')!, () => expect(drag.x.value).toBeGreaterThan(20))
})

test('a slider on a sorted card slides, and the card stays', async () => {
  const value = shallowRef(50)
  const host = mount(() =>
    h(
      Sortable as never,
      { items: ROWS, handle: 'item', style: 'width:300px' },
      {
        item: () =>
          h(Slider, {
            modelValue: value.value,
            'onUpdate:modelValue': (v: unknown) => (value.value = v as number),
          }),
      },
    ),
  )
  await nextTick()
  const track = host.querySelector('.ui-slider-track')!
  dragFrom(track, () => expect(host.querySelector('[data-dragging]')).toBe(null), 40)
  await new Promise((done) => setTimeout(done, 60))
  expect(value.value).toBeGreaterThan(50)
})

test('a carousel and a swiped row leave a slider in them alone', async () => {
  let wheel!: ReturnType<typeof useWheel>
  const index = shallowRef(0)
  const host = mount(
    () => [
      h('div', { ref: 'reel', style: 'width:300px;height:60px' }, [
        h(Slider, { modelValue: 10, class: 'in-reel' }),
      ]),
      h(SwipeToReveal, null, {
        default: () => h(Slider, { modelValue: 10, class: 'in-row' }),
        trailing: () => h(Button, null, () => 'Remove'),
      }),
    ],
    () => {
      wheel = useWheel(index, {
        el: useTemplateRef<HTMLElement>('reel'),
        count: 5,
        orientation: 'horizontal',
      })
    },
  )
  await nextTick()
  dragFrom(host.querySelector('.in-reel .ui-slider-track, .in-reel.ui-slider-track')!, () =>
    expect(wheel.isDragging.value).toBe(false),
  )
  dragFrom(host.querySelector('.in-row .ui-slider-track, .in-row.ui-slider-track')!, () =>
    expect(host.querySelector('.ui-swipe-to-reveal [data-dragging]')).toBe(null),
  )
})
