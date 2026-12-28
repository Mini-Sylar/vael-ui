// Many elements moving at once cost the browser one pass, not one each. Calls are counted, not
// timed, so a busy machine can't fail these.
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import type { ObjectDirective } from 'vue'
import { settled, vAnimate } from '../src/motion'

const N = 100
const directive = vAnimate as ObjectDirective
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const indexes = Array.from({ length: N }, (_, i) => i)
const cell = 'width:12px;height:12px;float:left;margin:0'

type Binding = [value: unknown, arg?: string, modifiers?: Record<string, boolean>]
async function rows(binding: Binding, first: number[] = indexes) {
  const shown = shallowRef(first)
  const renders = shallowRef(0)
  const [value, arg, modifiers = {}] = binding
  await render(
    defineComponent({
      setup: () => () =>
        h(
          'div',
          { 'data-renders': renders.value, style: 'position:relative' },
          shown.value.map((i) =>
            withDirectives(h('p', { key: i, class: 'cell', style: cell }, String(i)), [
              [directive, value, arg as string, modifiers],
            ]),
          ),
        ),
    }),
  )
  return { shown, renders }
}
const cells = () => [...document.querySelectorAll('.cell')]

afterEach(() => vi.restoreAllMocks())

test('a staggered grid comes in on one look at what is animating', async () => {
  const { shown } = await rows([undefined, 'cells', { rise: true, stagger: true }], [])
  const asked = vi.spyOn(Element.prototype, 'getAnimations')
  shown.value = indexes
  await nextTick()
  await nextTick()
  expect(cells()).toHaveLength(N)
  expect(getComputedStyle(cells().at(-1)!).opacity).toBe('0')
  expect(asked.mock.calls.length).toBeLessThan(N / 2)
  await settled()
  await vi.waitFor(() => expect(getComputedStyle(cells().at(-1)!).opacity).toBe('1'))
  expect(document.querySelector('.cell[data-ui-m]')).toBeNull()
})

test('rows under one name are looked through a few times, not once per row', async () => {
  const read = vi.spyOn(WeakRef.prototype, 'deref')
  await rows(
    [undefined, 'many-rows', { rise: true }],
    Array.from({ length: 1000 }, (_, i) => i),
  )
  expect(read.mock.calls.length).toBeLessThan(4000)
})

test('a re-render notes each row that can leave once', async () => {
  const { renders } = await rows([{ exit: { opacity: 0 } }])
  await wait(50)
  const connected = vi.spyOn(Node.prototype, 'isConnected', 'get')
  renders.value++
  await nextTick()
  expect(connected.mock.calls.length).toBeLessThan(N * 6)
})

test('a cleared list leaves together, each row where it was', async () => {
  const { shown } = await rows([{ exit: { opacity: 0 }, duration: 100 }])
  await wait(50)
  const at = () =>
    cells()
      .map((el) => el.getBoundingClientRect())
      .map((r) => `${Math.round(r.left)},${Math.round(r.top)}`)
      .sort()
  const before = at()
  shown.value = []
  await nextTick()
  await new Promise(requestAnimationFrame)
  expect(at()).toEqual(before)
  await vi.waitFor(() => expect(cells()).toHaveLength(0))
})

test('live values following one drag check their direction once a tick', async () => {
  const x = shallowRef(0)
  await rows([{ animate: { x: () => x.value } }])
  await nextTick()
  const styles = vi.spyOn(window, 'getComputedStyle')
  for (let i = 1; i <= 20; i++) x.value = i
  await nextTick()
  expect(cells().every((el) => (el as HTMLElement).style.translate === '20px')).toBe(true)
  expect(styles.mock.calls.length).toBeLessThanOrEqual(N)
})

test('a row whose exit cannot play goes at once, and the others still leave', async () => {
  const { shown } = await rows([{ exit: { opacity: 0 }, duration: 100 }])
  await wait(50)
  const broken = cells()[0]!
  const reported = vi.spyOn(window, 'reportError').mockImplementation(() => {})
  broken.animate = () => {
    throw new TypeError('no')
  }
  shown.value = []
  await nextTick()
  await new Promise(requestAnimationFrame)
  expect(broken.isConnected).toBe(false)
  expect(cells()).toHaveLength(N - 1)
  await vi.waitFor(() => expect(cells()).toHaveLength(0))
  expect(reported).toHaveBeenCalledOnce()
})

for (const [name, value] of [
  ['an exit', { exit: { opacity: 0 }, duration: 100 }],
  ['a layoutId', undefined],
] as const)
  test(`clearing rows with ${name} works the page out a few times, not once per row`, async () => {
    const shown = shallowRef(Array.from({ length: 300 }, (_, i) => i))
    render({
      setup: () => () =>
        h(
          'div',
          shown.value.map((i) =>
            withDirectives(h('div', { key: i, class: 'cell', style: 'height: 4px' }), [
              [vAnimate, value ?? { layoutId: `many-${i}` }],
            ]),
          ),
        ),
    })
    await wait(50)
    // A read after a removal is a layout of its own: counted as a change of kind, removal to read.
    let passes = 0
    let removed = false
    const remove = Node.prototype.removeChild
    vi.spyOn(Node.prototype, 'removeChild').mockImplementation(function (this: Node, child) {
      removed = true
      return remove.call(this, child) as never
    })
    const box = Element.prototype.getBoundingClientRect
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (removed) passes++
      removed = false
      return box.call(this)
    })
    const style = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((...args) => {
      if (removed) passes++
      removed = false
      return style(...args)
    })
    shown.value = []
    await nextTick()
    expect(passes).toBeLessThan(15)
  })

test('rows removed together, not side by side, each leave from where they were', async () => {
  const { shown } = await rows([{ exit: { opacity: 0 }, duration: 100 }])
  await wait(50)
  const goes = (i: number) => i % 3 === 0 || (i > 20 && i < 40)
  const at = (el: Element) => {
    const { left, top } = el.getBoundingClientRect()
    return [Math.round(left), Math.round(top)]
  }
  const leavers = cells().filter((_, i) => goes(i))
  const before = leavers.map(at)
  shown.value = shown.value.filter((_: unknown, i: number) => !goes(i))
  await nextTick()
  await new Promise(requestAnimationFrame)
  expect(leavers.map(at)).toEqual(before)
  await vi.waitFor(() => expect(leavers.some((el) => el.isConnected)).toBe(false))
})
