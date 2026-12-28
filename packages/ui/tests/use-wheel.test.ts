// useWheel's ticks: a click for each row that passes, one for the row it lands on, none for a bounce.
import { effectScope, nextTick, shallowRef, watchEffect } from 'vue'
import { afterEach, expect, test } from 'vitest'
import { useWheel } from '../src/composables/useWheel'
import type { UseWheelOptions, UseWheelReturn } from '../src/composables/useWheel'

const scopes: ReturnType<typeof effectScope>[] = []
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()))

function setup(start: number, options: Partial<UseWheelOptions> = {}) {
  const el = document.createElement('div')
  for (let i = 0; i < 24; i++) el.append(document.createElement('div'))
  document.body.append(el)
  const model = shallowRef(start)
  const ticks: number[] = []
  let wheel!: UseWheelReturn
  const settled = new Promise<number>((resolve) => {
    const scope = effectScope()
    scopes.push(scope)
    scope.run(() => {
      wheel = useWheel(model, {
        el: shallowRef(el),
        count: 24,
        size: 36,
        onTick: (i) => ticks.push(i),
        onSettle: resolve,
        ...options,
      })
    })
  })
  return { el, model, ticks, settled, wheel }
}

test('going to a row ticks each row on the way, ending on the one it lands on', async () => {
  const { ticks, settled, wheel } = setup(0)
  wheel.goTo(4)
  expect(await settled).toBe(4)
  expect(ticks).toEqual([1, 2, 3, 4])
})

test('a looping wheel takes the short way round, and ticks wrapped rows', async () => {
  const { ticks, settled, wheel } = setup(1, { loop: true })
  wheel.goTo(22)
  expect(await settled).toBe(22)
  expect(ticks).toEqual([0, 23, 22])
})

test('stepping one row ticks once', async () => {
  const { ticks, settled, wheel } = setup(10)
  wheel.step(1)
  await settled
  expect(ticks).toEqual([11])
})

test('going to the row it is already on does not tick', async () => {
  const { ticks, settled, wheel } = setup(5)
  wheel.goTo(5)
  await settled
  expect(ticks).toEqual([])
})

test('a list that does not loop clamps goTo and never ticks past its ends', async () => {
  const { ticks, settled, wheel } = setup(21)
  wheel.goTo(40)
  expect(await settled).toBe(23)
  expect(ticks).toEqual([22, 23])
})

test('the rows near the centre are given their distance from it', async () => {
  const { el, settled, wheel } = setup(3)
  wheel.goTo(3, { animate: false })
  await settled
  const offset = (i: number) =>
    (el.children[i] as HTMLElement).style.getPropertyValue('--ui-wheel-offset')
  expect(offset(3)).toBe('0')
  expect(offset(4)).toBe('1')
  expect(offset(2)).toBe('-1')
  // Past the reach the row is never written (the stylesheet's default hides it).
  expect(offset(20)).toBe('')
})

test('a getter that reads progressOf follows every frame, as v-animate needs', async () => {
  const { settled, wheel } = setup(0)
  const seen: number[] = []
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => watchEffect(() => seen.push(wheel.progressOf(2))))
  wheel.goTo(2)
  await settled
  // Many frames between rest at row 0 (row 2 is 2 rows off: 5/6) and rest on it (1/2).
  expect(seen.length).toBeGreaterThan(5)
  expect(seen[0]).toBeCloseTo(5 / 6, 5)
  expect(seen.at(-1)).toBeCloseTo(0.5, 5)
})

test('when the count changes it stays on its item, and clamps when its item is gone', async () => {
  const el = document.createElement('div')
  for (let i = 0; i < 24; i++) el.append(document.createElement('div'))
  document.body.append(el)
  const model = shallowRef(10)
  const count = shallowRef(24)
  let wheel!: UseWheelReturn
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => (wheel = useWheel(model, { el: shallowRef(el), count, size: 36 })))
  count.value = 30
  await nextTick()
  expect(wheel.position.value).toBe(10)
  count.value = 5
  await nextTick()
  expect(wheel.index.value).toBe(4)
  expect(wheel.position.value).toBe(4)
})

test('a vertical mouse wheel over a horizontal wheel is left to the page', async () => {
  const { el, wheel } = setup(3, { orientation: 'horizontal' })
  const down = new WheelEvent('wheel', { deltaY: 120, cancelable: true, bubbles: true })
  el.dispatchEvent(down)
  expect(down.defaultPrevented).toBe(false)
  expect(wheel.position.value).toBe(3)
  // A new gesture, once the last one has gone quiet.
  await new Promise((resolve) => setTimeout(resolve, 200))
  const across = new WheelEvent('wheel', { deltaX: 120, cancelable: true, bubbles: true })
  el.dispatchEvent(across)
  expect(across.defaultPrevented).toBe(true)
  await expect.poll(() => wheel.position.value).toBeGreaterThan(3)
})

test('at an end, pushing further on is left to the page', () => {
  const { el } = setup(0)
  const up = new WheelEvent('wheel', { deltaY: -120, cancelable: true, bubbles: true })
  el.dispatchEvent(up)
  expect(up.defaultPrevented).toBe(false)
})

test('the keys step along the axis, and leave the other axis alone', async () => {
  const { el, wheel, settled } = setup(5)
  const key = (k: string) => {
    const e = new KeyboardEvent('keydown', { key: k, cancelable: true })
    wheel.onKeydown(e)
    return e.defaultPrevented
  }
  expect(key('ArrowLeft')).toBe(false)
  expect(key('ArrowDown')).toBe(true)
  expect(await settled).toBe(6)
  void el
})

test('the model changes as soon as the item is chosen, not when the spring rests', async () => {
  const { model, settled, wheel } = setup(2)
  wheel.goTo(7)
  // Chosen, still moving.
  expect(model.value).toBe(7)
  expect(wheel.position.value).toBeLessThan(7)
  expect(await settled).toBe(7)
})

test('a wheel gesture stays the wheel’s: a sideways or empty event inside it never scrolls the page', () => {
  const { el, wheel } = setup(5, { loop: true })
  const send = (deltaX: number, deltaY: number) => {
    const event = new WheelEvent('wheel', { deltaX, deltaY, cancelable: true, bubbles: true })
    el.dispatchEvent(event)
    return event.defaultPrevented
  }
  // A trackpad: mostly vertical, with a sideways twitch and an empty event part way.
  expect([send(1, 30), send(6, 2), send(0, 0), send(2, 25)]).toEqual([true, true, true, true])
  expect(wheel.position.value).toBeGreaterThan(5)
})

const frames = (n: number) =>
  new Promise<void>((resolve) => {
    const next = (left: number) => (left ? requestAnimationFrame(() => next(left - 1)) : resolve())
    next(n)
  })
const pointer = (target: EventTarget, type: string, y: number) =>
  target.dispatchEvent(
    new PointerEvent(type, { pointerId: 7, button: 0, clientX: 0, clientY: y, bubbles: true }),
  )

test('a tap that catches it mid-flight still lets it rest on an item', async () => {
  const { el, settled, wheel, model } = setup(0)
  wheel.goTo(12)
  await frames(4)
  pointer(el, 'pointerdown', 100)
  pointer(window, 'pointerup', 100)
  const at = await Promise.race([settled, frames(90).then(() => -1)])
  expect(at).not.toBe(-1)
  expect(wheel.position.value).toBe(Math.round(wheel.position.value))
  expect(model.value).toBe(wheel.position.value)
})

test('a cancelled touch that catches it mid-flight still lets it rest on an item', async () => {
  const { el, settled, wheel } = setup(0)
  wheel.goTo(12)
  await frames(4)
  pointer(el, 'pointerdown', 100)
  pointer(window, 'pointercancel', 100)
  const at = await Promise.race([settled, frames(90).then(() => -1)])
  expect(at).not.toBe(-1)
  expect(wheel.position.value).toBe(Math.round(wheel.position.value))
})

test('a tap at rest does not report a settle', async () => {
  let settles = 0
  const { el } = setup(4, { onSettle: () => settles++ })
  pointer(el, 'pointerdown', 100)
  pointer(window, 'pointerup', 100)
  await frames(20)
  expect(settles).toBe(0)
})

test('a tap leaves the element’s own user-select alone', () => {
  const { el } = setup(4)
  el.style.userSelect = 'text'
  pointer(el, 'pointerdown', 100)
  pointer(window, 'pointerup', 100)
  expect(el.style.userSelect).toBe('text')
})

test('stopped mid-drag, it gives the element its own user-select back', () => {
  const { el } = setup(4)
  el.style.userSelect = 'text'
  pointer(el, 'pointerdown', 100)
  pointer(window, 'pointermove', 60)
  expect(el.style.userSelect).toBe('none')
  scopes.splice(0).forEach((scope) => scope.stop())
  expect(el.style.userSelect).toBe('text')
})

test('a key pressed while a mouse wheel scroll is still settling is not undone by it', async () => {
  const { el, settled, wheel } = setup(5)
  el.dispatchEvent(new WheelEvent('wheel', { deltaY: 20, cancelable: true, bubbles: true }))
  wheel.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }))
  expect(await settled).toBe(7)
  await new Promise((resolve) => setTimeout(resolve, 120))
  expect(wheel.index.value).toBe(7)
})

test('a drag that starts while a mouse wheel scroll is settling is not taken over by it', async () => {
  const { el, wheel } = setup(5)
  el.dispatchEvent(new WheelEvent('wheel', { deltaY: 20, cancelable: true, bubbles: true }))
  pointer(el, 'pointerdown', 100)
  pointer(window, 'pointermove', 80)
  pointer(window, 'pointermove', 60)
  const held = wheel.position.value
  await new Promise((resolve) => setTimeout(resolve, 150))
  // Still under the finger: the wheel's snap doesn't pull it away.
  expect(wheel.position.value).toBe(held)
  pointer(window, 'pointerup', 60)
})

test('one mouse wheel notch settles once, after it has come to rest', async () => {
  const settles: number[] = []
  const { el, wheel, model } = setup(5, { onSettle: (i) => settles.push(i) })
  el.dispatchEvent(new WheelEvent('wheel', { deltaY: 20, cancelable: true, bubbles: true }))
  // Still moving: nothing has settled, and the model is where it was.
  expect(settles).toEqual([])
  expect(model.value).toBe(5)
  await new Promise((resolve) => setTimeout(resolve, 800))
  expect(settles).toEqual([wheel.index.value])
})

test('an element already there when it starts is measured before the rows are placed', async () => {
  const el = document.createElement('div')
  el.style.cssText = 'width: 300px; height: 40px'
  for (let i = 0; i < 6; i++) el.append(document.createElement('div'))
  document.body.append(el)
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() =>
    useWheel(shallowRef(3), {
      el: shallowRef(el),
      count: 6,
      size: 'auto',
      orientation: 'horizontal',
    }),
  )
  await nextTick()
  await frames(2)
  const distance = (i: number) =>
    (el.children[i] as HTMLElement).style.getPropertyValue('--ui-wheel-distance')
  expect(distance(3)).toBe('0px')
  expect(distance(4)).toBe('300px')
})

test('a mouse notch over large items moves one item, either way, where a trackpad stays 1:1', async () => {
  const notch = async (deltaY: number, size: number) => {
    const { el, settled } = setup(5, { size, loop: true })
    el.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true }))
    return settled
  }
  expect(await notch(100, 250)).toBe(6)
  expect(await notch(-100, 250)).toBe(4)
  // A small trackpad nudge over the same items rounds back to where it was.
  expect(await notch(20, 250)).toBe(5)
})

test('a flick over large items moves one item, either way, and a slow drag as short goes back', async () => {
  const drag = async (by: number, ms: number, options: Partial<UseWheelOptions> = {}) => {
    const { el, settled } = setup(5, { size: 1000, ...options })
    pointer(el, 'pointerdown', 500)
    for (let i = 1; i <= 5; i++) {
      await new Promise((resolve) => setTimeout(resolve, ms))
      pointer(window, 'pointermove', 500 + (by / 5) * i)
    }
    pointer(window, 'pointerup', 500 + by)
    return settled
  }
  expect(await drag(-90, 16)).toBe(6)
  expect(await drag(90, 16)).toBe(4)
  expect(await drag(-90, 60)).toBe(5)
  // A page of three at a time goes a page, and a small item as far as it is thrown.
  expect(await drag(-90, 16, { slidesToScroll: 3 })).toBe(6)
  expect(await drag(-90, 16, { size: 36 })).toBeGreaterThan(7)
})

test('attrs give a picker its spinbutton role and values', async () => {
  const { wheel } = setup(3, { valueText: (i) => `${i} o'clock`, onSettle: undefined })
  expect(wheel.attrs.value).toEqual({
    role: 'spinbutton',
    'aria-valuenow': 3,
    'aria-valuemin': 0,
    'aria-valuemax': 23,
    'aria-valuetext': "3 o'clock",
    'aria-disabled': undefined,
    tabindex: 0,
  })
  wheel.goTo(5, { animate: false })
  await nextTick()
  expect(wheel.attrs.value['aria-valuenow']).toBe(5)
})

test('a mouse notch glides, and the next goes on from where that one is heading', async () => {
  const { el, wheel, model } = setup(2, { size: 40 })
  const seen: number[] = []
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => watchEffect(() => seen.push(wheel.position.value)))
  const notch = () =>
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true, bubbles: true }))
  notch()
  expect(wheel.position.value).toBe(2)
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    notch()
  }
  await expect.poll(() => wheel.position.value, { timeout: 3000 }).toBe(10)
  expect(model.value).toBe(10)
  const steps = seen.slice(1).map((at, i) => at - seen[i]!)
  // Never back, and never a row and a half in one frame.
  expect(Math.min(...steps)).toBeGreaterThan(-0.05)
  expect(Math.max(...steps)).toBeLessThan(1)
})

test('a fast trackpad flick moves it at once, as a slow one does, and loses no distance', async () => {
  const { el, wheel } = setup(0, { count: 60, size: 40 })
  const flick = [8, 30, 60, 90, 120, 90, 60, 40, 28, 16, 8]
  let px = 0
  for (const deltaY of flick) {
    el.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true }))
    px += deltaY <= 30 ? deltaY : 30 + (deltaY - 30) * 0.45
    // Already there on the frame of its own event.
    expect(wheel.position.value).toBeCloseTo(px / 40, 1)
    await new Promise(requestAnimationFrame)
  }
  await expect.poll(() => wheel.position.value, { timeout: 3000 }).toBe(Math.round(px / 40))
})
