// useDragSelect: a band across empty space selects what it touches, the modifiers combine, and an
// elastic band trails the pointer yet selects only what it covers.
import { effectScope, shallowRef, watch } from 'vue'
import { afterEach, expect, test, vi } from 'vitest'
import { server } from 'vitest/browser'
import { useDragSelect } from '../src/composables/useDragSelect'
import { takePointer } from '../src/composables/pointerOwner'
import type { UseDragSelectOptions, UseDragSelectReturn } from '../src/composables/useDragSelect'

const scopes: ReturnType<typeof effectScope>[] = []
afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop())
  document.body.replaceChildren()
})

// A 4 x 2 grid of 50 px cards, 10 px apart, in a box with 20 px of empty padding.
function setup(options: Partial<UseDragSelectOptions> = {}) {
  const box = document.createElement('div')
  box.style.cssText =
    'position: relative; display: grid; grid-template-columns: repeat(4, 50px); gap: 10px; padding: 20px; width: 270px; margin: 20px'
  for (let i = 0; i < 8; i++) {
    const card = document.createElement('div')
    card.style.height = '50px'
    box.append(card)
  }
  document.body.append(box)
  let select!: UseDragSelectReturn
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => {
    select = useDragSelect({ el: shallowRef(box), ...options })
  })
  const at = (x: number, y: number) => {
    const r = box.getBoundingClientRect()
    return { clientX: r.left + x, clientY: r.top + y }
  }
  const fire = (type: string, target: EventTarget, point: object, init: object = {}) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        ...point,
        ...init,
      }),
    )
  const drag = (a: [number, number], b: [number, number], init: object = {}) => {
    fire('pointerdown', box, at(...a), init)
    fire('pointermove', window, at(...b), init)
    fire('pointerup', window, at(...b), init)
  }
  return { box, select, at, fire, drag }
}

test('a band across empty space selects the cards it touches', () => {
  const { select, drag } = setup()
  // From the padding, over the first two cards of the first row.
  drag([5, 5], [100, 50])
  expect(select.selected.value).toEqual([0, 1])
})

test('shift adds, ctrl toggles, and a plain drag replaces', () => {
  const { select, drag } = setup()
  drag([5, 5], [100, 50])
  drag([195, 5], [230, 50], { shiftKey: true })
  expect(select.selected.value).toEqual([0, 1, 3])
  drag([5, 5], [100, 50], { ctrlKey: true })
  expect(select.selected.value).toEqual([3])
  drag([5, 85], [60, 120])
  expect(select.selected.value).toEqual([4])
})

test('a click on empty space clears, and a press on a card is not ours', () => {
  const { box, select, drag, fire, at } = setup()
  drag([5, 5], [100, 50])
  fire('pointerdown', box.children[7]!, at(230, 100))
  fire('pointerup', window, at(230, 100))
  expect(select.selected.value).toEqual([0, 1])
  fire('pointerdown', box, at(262, 5))
  fire('pointerup', window, at(262, 5))
  expect(select.selected.value).toEqual([])
})

test('a touch is left to scroll the page', () => {
  const { select, drag } = setup()
  drag([5, 5], [100, 50], { pointerType: 'touch' })
  expect(select.selected.value).toEqual([])
})

test('Escape during a drag puts the selection back', () => {
  const { box, select, at, fire, drag } = setup()
  drag([5, 5], [100, 50])
  fire('pointerdown', box, at(195, 5))
  fire('pointermove', window, at(230, 50))
  expect(select.selected.value).toEqual([3])
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  expect(select.selected.value).toEqual([0, 1])
})

test('an elastic band trails the pointer, selects only what it covers, then settles on it', async () => {
  const { select, at, fire, box } = setup({ spring: true })
  fire('pointerdown', box, at(5, 5))
  fire('pointermove', window, at(100, 50))
  // The corner has not caught up yet: the band is still short of the pointer.
  expect(select.x.value + select.width.value).toBeLessThan(105)
  const covered = (right: number) => [0, 1, 2, 3].filter((i) => 20 + i * 60 < right).length
  expect(select.selected.value.length).toBeLessThanOrEqual(
    covered(select.x.value + select.width.value),
  )
  fire('pointerup', window, at(100, 50))
  await new Promise<void>((resolve) => {
    const poll = () => (select.isDragging.value ? requestAnimationFrame(poll) : resolve())
    poll()
  })
  expect(select.selected.value).toEqual([0, 1])
})

test('a new band shows at its press, not where the last one ended', async () => {
  const { select, at, fire, box } = setup({ spring: true })
  const settled = () =>
    new Promise<void>((resolve) => {
      const poll = () => (select.isDragging.value ? requestAnimationFrame(poll) : resolve())
      poll()
    })
  fire('pointerdown', box, at(5, 5))
  fire('pointermove', window, at(100, 50))
  fire('pointerup', window, at(100, 50))
  await settled()
  // As it appears, from the far corner up and back.
  const seen: number[][] = []
  const stop = watch(
    select.isDragging,
    (on) => on && seen.push([select.x.value, select.y.value, select.width.value]),
    { flush: 'sync' },
  )
  fire('pointerdown', box, at(265, 135))
  fire('pointermove', window, at(150, 60))
  stop()
  expect(seen).toEqual([[265, 135, 0]])
  fire('pointerup', window, at(150, 60))
  await settled()
})

test('a press near an edge scrolls only once the drag heads toward it', async () => {
  const { select, at, fire, box } = setup()
  box.style.height = '90px'
  box.style.overflow = 'auto'
  const frames = (n: number) =>
    new Promise<void>((resolve) => {
      const step = () => (n-- ? requestAnimationFrame(step) : resolve())
      step()
    })
  // Pressed just above the bottom edge, dragged up and left: nothing scrolls, the band starts there.
  fire('pointerdown', box, at(265, 105))
  fire('pointermove', window, at(200, 100))
  await frames(10)
  expect(box.scrollTop).toBe(0)
  expect(select.y.value + select.height.value).toBe(105)
  fire('pointerup', window, at(200, 100))
  // Dragged down toward that edge: it scrolls.
  fire('pointerdown', box, at(265, 60))
  fire('pointermove', window, at(265, 105))
  await frames(10)
  expect(box.scrollTop).toBeGreaterThan(0)
  fire('pointerup', window, at(265, 105))
})

test('stretch is how far the corner is behind the pointer: zero for an exact band, positive for a sprung one', async () => {
  const exact = setup()
  exact.fire('pointerdown', exact.box, exact.at(5, 5))
  exact.fire('pointermove', window, exact.at(100, 50))
  expect(exact.select.stretch.value).toEqual({ x: 0, y: 0 })
  exact.fire('pointerup', window, exact.at(100, 50))

  const sprung = setup({ spring: 'bouncy' })
  sprung.fire('pointerdown', sprung.box, sprung.at(5, 5))
  sprung.fire('pointermove', window, sprung.at(100, 50))
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  expect(sprung.select.stretch.value.x).toBeGreaterThan(0)
  expect(sprung.select.stretch.value.y).toBeGreaterThan(0)
  sprung.fire('pointerup', window, sprung.at(100, 50))
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('a touch that holds still, then drags, draws a band', async () => {
  const { select, box, at, fire } = setup()
  const touch = { pointerType: 'touch' }
  fire('pointerdown', box, at(5, 5), touch)
  // Nothing yet: it is still deciding whether this is a scroll.
  expect(select.isDragging.value).toBe(false)
  await wait(420)
  expect(select.isDragging.value).toBe(true)
  fire('pointermove', window, at(100, 50), touch)
  expect(select.selected.value).toEqual([0, 1])
  fire('pointerup', window, at(100, 50), touch)
  expect(select.selected.value).toEqual([0, 1])
})

test('a touch that moves before the hold ends is a scroll: no band', async () => {
  const { select, box, at, fire } = setup()
  const touch = { pointerType: 'touch' }
  fire('pointerdown', box, at(5, 5), touch)
  fire('pointermove', window, at(5, 40), touch)
  await wait(420)
  fire('pointermove', window, at(100, 50), touch)
  expect(select.isDragging.value).toBe(false)
  expect(select.selected.value).toEqual([])
})

test('a quick tap on empty space clears, as a click does', async () => {
  const { select, box, at, fire, drag } = setup()
  drag([5, 5], [100, 50])
  expect(select.selected.value).toEqual([0, 1])
  const touch = { pointerType: 'touch' }
  fire('pointerdown', box, at(5, 5), touch)
  fire('pointerup', window, at(5, 5), touch)
  expect(select.selected.value).toEqual([])
})

// Firefox on a computer has no TouchEvent.

test.skipIf(server.browser === 'firefox')(
  'while a touch is held the page does not scroll under it',
  async () => {
    const { box, at, fire } = setup()
    const touch = { pointerType: 'touch' }
    fire('pointerdown', box, at(5, 5), touch)
    await wait(420)
    const move = new TouchEvent('touchmove', { bubbles: true, cancelable: true })
    window.dispatchEvent(move)
    expect(move.defaultPrevented).toBe(true)
    fire('pointerup', window, at(5, 5), touch)
    const after = new TouchEvent('touchmove', { bubbles: true, cancelable: true })
    window.dispatchEvent(after)
    expect(after.defaultPrevented).toBe(false)
  },
)

// A board: two 100 px columns, each a scroller of 50 px cards three levels down.
function board() {
  const box = document.createElement('div')
  box.style.cssText = 'display: flex; gap: 20px; padding: 20px; margin: 20px; width: 300px'
  for (let c = 0; c < 2; c++) {
    const column = document.createElement('section')
    column.style.cssText = 'width: 100px; height: 130px; overflow-y: auto'
    const list = document.createElement('ul')
    list.style.cssText = 'margin: 0; padding: 0; list-style: none'
    for (let i = 0; i < 4; i++) {
      const card = document.createElement('li')
      card.className = 'card'
      card.style.cssText = 'height: 50px; margin-bottom: 10px'
      list.append(card)
    }
    column.append(list)
    box.append(column)
  }
  document.body.append(box)
  let select!: UseDragSelectReturn
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => {
    select = useDragSelect({ el: shallowRef(box), items: '.card' })
  })
  const at = (x: number, y: number) => {
    const r = box.getBoundingClientRect()
    return { clientX: r.left + x, clientY: r.top + y, bubbles: true, pointerId: 1, button: 0 }
  }
  const drag = (from: EventTarget, a: [number, number], b: [number, number]) => {
    from.dispatchEvent(new PointerEvent('pointerdown', at(...a)))
    window.dispatchEvent(new PointerEvent('pointermove', at(...b)))
    window.dispatchEvent(new PointerEvent('pointerup', at(...b)))
  }
  return { box, select, drag, cards: [...box.querySelectorAll('.card')] }
}

test('items: cards deep inside columns are hit, across columns, in document order', () => {
  const { box, select, drag } = board()
  // From the column's own empty space is fine too; here from the board's padding.
  drag(box, [5, 5], [180, 90])
  // Column 1: cards 0 and 1 (0–50, 60–110); column 2: cards 4 and 5.
  expect(select.selected.value).toEqual([0, 1, 4, 5])
})

test('items: a press on a card is the card’s own, a press in a column’s empty space starts a band', () => {
  const { select, drag, cards, box } = board()
  drag(cards[0]!, [30, 30], [180, 80])
  expect(select.isDragging.value).toBe(false)
  expect(select.selected.value).toEqual([])
  // Between cards 1 and 2, down onto the strip of card 2 still in view.
  drag(box.querySelector('ul')!, [30, 135], [60, 145])
  expect(select.selected.value).toEqual([2])
})

test('items: a card scrolled out of its column is not selected', () => {
  const { box, select, drag } = board()
  // Below both columns (they end at 150): cards 2 and 3 sit there, clipped.
  box.style.height = '260px'
  drag(box, [5, 155], [250, 255])
  expect(select.selected.value).toEqual([])
})

test('a click while an elastic band is still settling ends that band', async () => {
  const { select, at, fire, box } = setup({ spring: true })
  fire('pointerdown', box, at(5, 5))
  fire('pointermove', window, at(250, 130))
  fire('pointerup', window, at(250, 130))
  expect(select.isDragging.value).toBe(true)
  // A click on empty space before the band has caught up.
  fire('pointerdown', box, at(265, 5))
  fire('pointerup', window, at(265, 5))
  await new Promise((resolve) => setTimeout(resolve, 600))
  expect(select.isDragging.value).toBe(false)
  expect(select.selected.value).toEqual([])
})

const frames = (n: number) =>
  new Promise<void>((resolve) => {
    const step = () => (n-- ? requestAnimationFrame(step) : resolve())
    step()
  })

test('a column that scrolls by itself keeps what went past, and lets go of what the band leaves', () => {
  const { box, select } = board()
  const column = box.querySelector('section')!
  const at = (x: number, y: number) => {
    const r = box.getBoundingClientRect()
    return { clientX: r.left + x, clientY: r.top + y, bubbles: true, pointerId: 1, button: 0 }
  }
  box.dispatchEvent(new PointerEvent('pointerdown', at(5, 25)))
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 100)))
  expect(select.selected.value).toEqual([0, 1])
  // The column scrolls a card's height: card 0 is out of view, card 2 comes under the band.
  column.scrollTop = 60
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 100)))
  expect(select.selected.value).toEqual([0, 1, 2])
  // Back up: card 2 is in view and no longer covered; card 0, out of view, still is.
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 30)))
  expect(select.selected.value).toEqual([0, 1])
  window.dispatchEvent(new PointerEvent('pointerup', at(60, 30)))
})

test('near the edge of a column that scrolls by itself, that column scrolls', async () => {
  const { box, select } = board()
  const column = box.querySelector('section')!
  const at = (x: number, y: number) => {
    const r = box.getBoundingClientRect()
    return { clientX: r.left + x, clientY: r.top + y, bubbles: true, pointerId: 1, button: 0 }
  }
  box.dispatchEvent(new PointerEvent('pointerdown', at(5, 25)))
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 148)))
  await frames(30)
  expect(column.scrollTop).toBe(column.scrollHeight - column.clientHeight)
  expect(select.selected.value).toEqual([0, 1, 2, 3])
  window.dispatchEvent(new PointerEvent('pointerup', at(60, 148)))
})

test('getKey: selected holds your ids, typed as you return them, and the modifiers work on them', () => {
  const selected = shallowRef<number[]>([])
  const { box, select, drag } = setup({
    getKey: (el) => Number((el as HTMLElement).dataset.id),
    selected,
  })
  ;[...box.children].forEach((card, i) => ((card as HTMLElement).dataset.id = String(100 + i)))
  drag([5, 5], [100, 50])
  expect(select.selected).toBe(selected)
  expect(selected.value).toEqual([100, 101])
  // Set from outside, then ctrl toggles against it.
  selected.value = [101, 103]
  drag([5, 5], [100, 50], { ctrlKey: true })
  expect(selected.value).toEqual([100, 103])
})

// A list that draws only some rows: 30 px rows placed by `top`, removed as a virtual list would.
function virtual(withKey = true) {
  const box = document.createElement('div')
  box.style.cssText = 'position: relative; width: 200px; height: 150px; margin: 20px'
  for (let i = 0; i < 5; i++) {
    const row = document.createElement('div')
    row.dataset.id = `r${i}`
    row.style.cssText = `position: absolute; left: 20px; top: ${i * 30}px; width: 100px; height: 30px`
    box.append(row)
  }
  document.body.append(box)
  let select!: UseDragSelectReturn<string>
  const scope = effectScope()
  scopes.push(scope)
  scope.run(() => {
    select = useDragSelect<string>({
      el: shallowRef(box),
      getKey: withKey ? (el) => (el as HTMLElement).dataset.id! : undefined,
    })
  })
  const at = (x: number, y: number) => {
    const r = box.getBoundingClientRect()
    return { clientX: r.left + x, clientY: r.top + y, bubbles: true, pointerId: 1, button: 0 }
  }
  return { box, select, at }
}

test('a row a virtual list stops drawing stays selected while the band covers where it was', () => {
  const { box, select, at } = virtual()
  box.dispatchEvent(new PointerEvent('pointerdown', at(150, 100)))
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 5)))
  expect(select.selected.value).toEqual(['r0', 'r1', 'r2', 'r3'])
  box.querySelector('[data-id="r0"]')!.remove()
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 6)))
  expect(select.selected.value).toEqual(['r0', 'r1', 'r2', 'r3'])
  // The band pulls back off where r0 was.
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 45)))
  expect(select.selected.value).toEqual(['r1', 'r2', 'r3'])
  window.dispatchEvent(new PointerEvent('pointerup', at(60, 45)))
})

test('without getKey, rows removed during a drag warn once that positions cannot say which is which', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { box, at } = virtual(false)
  box.dispatchEvent(new PointerEvent('pointerdown', at(150, 100)))
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 5)))
  box.firstElementChild!.remove()
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 6)))
  window.dispatchEvent(new PointerEvent('pointermove', at(60, 7)))
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.calls[0]![0]).toContain('getKey')
  window.dispatchEvent(new PointerEvent('pointerup', at(60, 7)))
  warn.mockRestore()
})

test('a scaled box: the band is in the box’s own px and still selects what it covers', () => {
  const { box, select, drag } = setup()
  box.style.transform = 'scale(0.5)'
  box.style.transformOrigin = '0 0'
  drag([2.5, 2.5], [50, 25])
  expect(select.selected.value).toEqual([0, 1])
  expect(select.x.value).toBeCloseTo(5)
  expect(select.width.value).toBeCloseTo(95)
})

test('the window losing focus ends the band, and the next press starts a new one', () => {
  const { box, select, at, fire, drag } = setup()
  fire('pointerdown', box, at(5, 5))
  fire('pointermove', window, at(100, 50))
  window.dispatchEvent(new Event('blur'))
  expect(select.isDragging.value).toBe(false)
  expect(select.selected.value).toEqual([0, 1])
  drag([195, 5], [230, 50])
  expect(select.selected.value).toEqual([3])
})

test('a press on the box’s border or scrollbar is not a band', () => {
  const { box, select, at, fire } = setup()
  box.style.border = '10px solid'
  fire('pointerdown', box, at(3, 3))
  fire('pointermove', window, at(120, 70))
  expect(select.isDragging.value).toBe(false)
  fire('pointerup', window, at(120, 70))
})

test('a press on a control inside the box is the control’s own, its empty space still starts a band', () => {
  const { box, select, drag } = board()
  const column = box.querySelector('ul')!
  for (const control of ['button', 'a', 'input', 'span']) {
    const el = document.createElement(control)
    if (control === 'a') el.setAttribute('href', '#')
    if (control === 'span') el.setAttribute('role', 'button')
    el.style.cssText = 'display: block; height: 20px'
    column.prepend(el)
    drag(el, [30, 30], [180, 140])
    expect(select.isDragging.value).toBe(false)
    expect(select.selected.value).toEqual([])
    el.remove()
  }
  drag(box, [5, 5], [180, 90])
  expect(select.selected.value).toEqual([0, 1, 4, 5])
})

// A multi-select list: the same grid, its cards are options that are only there to be picked.
function listbox(options: Partial<UseDragSelectOptions> = {}) {
  const all = setup(options)
  all.box.setAttribute('role', 'listbox')
  all.box.setAttribute('aria-multiselectable', 'true')
  for (const card of all.box.children) card.setAttribute('role', 'option')
  const dragFrom = (el: Element, a: [number, number], b: [number, number], init: object = {}) => {
    all.fire('pointerdown', el, all.at(...a), init)
    all.fire('pointermove', window, all.at(...b), init)
    all.fire('pointerup', window, all.at(...b), init)
  }
  return { ...all, dragFrom, cards: [...all.box.children] }
}

test.each([undefined, '[role=option]'])(
  'options of a multi-select list: a drag starts on one and picks it too (items: %s)',
  (items) => {
    const { select, dragFrom, cards } = listbox({ items })
    dragFrom(cards[0]!, [40, 40], [100, 50])
    expect(select.selected.value).toEqual([0, 1])
    dragFrom(cards[2]!, [160, 40], [165, 100], { shiftKey: true })
    expect(select.selected.value).toEqual([0, 1, 2, 6])
  },
)

// Rows that are checkboxes, 30 px each, the box itself first.
function checkRows() {
  const all = setup({ items: 'label' })
  all.box.style.cssText = 'position: relative; width: 200px; margin: 20px'
  const rows = Array.from({ length: 4 }, () => {
    const row = document.createElement('label')
    row.style.cssText = 'display: flex; height: 30px'
    const input = document.createElement('input')
    input.type = 'checkbox'
    row.append(input, 'Row')
    return row
  })
  all.box.replaceChildren(...rows)
  const stop = watch(
    all.select.selected,
    (on) => rows.forEach((row, i) => ((row.control as HTMLInputElement).checked = on.includes(i))),
    { flush: 'sync' },
  )
  scopes.push({ stop } as never)
  return { ...all, rows }
}

test('checkboxes: a drag from one ticks the rest it touches, and from a ticked one unticks them', () => {
  const { select, at, fire, rows } = checkRows()
  const drag = (el: Element, a: [number, number], b: [number, number]) => {
    fire('pointerdown', el, at(...a))
    fire('pointermove', window, at(...b))
    fire('pointerup', window, at(...b))
  }
  // From the row's words, then from the box itself: the second adds to the first.
  drag(rows[0]!, [90, 15], [90, 45])
  expect(select.selected.value).toEqual([0, 1])
  drag(rows[3]!.control!, [6, 99], [6, 117])
  expect(select.selected.value).toEqual([0, 1, 3])
  drag(rows[1]!, [90, 45], [90, 105])
  expect(select.selected.value).toEqual([0])
  // A press that doesn't move is the checkbox's own.
  drag(rows[2]!, [90, 75], [90, 75])
  expect(select.selected.value).toEqual([0])
  ;(rows[2]!.control as HTMLInputElement).disabled = true
  drag(rows[2]!, [90, 75], [90, 105])
  expect(select.selected.value).toEqual([0])
})

test('a touch where nothing scrolls draws a band at once, without a hold', () => {
  const { select, at, fire, rows } = checkRows()
  const touch = { pointerType: 'touch' }
  const input = rows[0]!.control!
  fire('pointerdown', input, at(6, 15), touch)
  fire('pointermove', window, at(6, 75), touch)
  fire('pointerup', window, at(6, 75), touch)
  expect(select.selected.value).toEqual([])
  input.style.touchAction = 'none'
  fire('pointerdown', input, at(6, 15), touch)
  fire('pointermove', window, at(6, 75), touch)
  fire('pointerup', window, at(6, 75), touch)
  expect(select.selected.value).toEqual([0, 1, 2])
})

test('options of a multi-select list: a plain press leaves the selection to the list', () => {
  const { select, dragFrom, cards } = listbox()
  dragFrom(cards[0]!, [40, 40], [100, 50])
  dragFrom(cards[7]!, [225, 110], [225, 110])
  expect(select.selected.value).toEqual([0, 1])
  const click = new MouseEvent('click', { bubbles: true, cancelable: true })
  cards[7]!.dispatchEvent(click)
  expect(click.defaultPrevented).toBe(false)
})

test('options of a multi-select list: one that drags, or a button in it, keeps its press', () => {
  const { select, dragFrom, cards } = listbox()
  cards[0]!.setAttribute('draggable', 'true')
  dragFrom(cards[0]!, [40, 40], [100, 50])
  const button = document.createElement('button')
  cards[1]!.append(button)
  dragFrom(button, [100, 40], [160, 50])
  expect(select.selected.value).toEqual([])
})

test('options of a multi-select list: a drag inside that took the press keeps it', () => {
  const { select, dragFrom, cards } = listbox()
  cards[0]!.addEventListener('pointerdown', () =>
    window.addEventListener('pointermove', (e) => takePointer(e, cards[0]), { once: true }),
  )
  dragFrom(cards[0]!, [40, 40], [100, 50])
  expect(select.isDragging.value).toBe(false)
  expect(select.selected.value).toEqual([])
})

test('options of a multi-select list: the browser does not drag a picture in one', () => {
  const { at, fire, cards } = listbox()
  const start = () => {
    const event = new Event('dragstart', { bubbles: true, cancelable: true })
    cards[0]!.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(start()).toBe(false)
  fire('pointerdown', cards[0]!, at(40, 40))
  expect(start()).toBe(true)
  fire('pointerup', window, at(40, 40))
  expect(start()).toBe(false)
})

test('options of a multi-select list: a finger that holds still on one starts there', async () => {
  const { select, at, fire, cards } = listbox()
  const touch = { pointerType: 'touch' }
  fire('pointerdown', cards[0]!, at(40, 40), touch)
  await wait(420)
  fire('pointermove', window, at(100, 50), touch)
  fire('pointerup', window, at(100, 50), touch)
  expect(select.selected.value).toEqual([0, 1])
})
