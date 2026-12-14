import '../src/style.css'
import { afterEach, expect, test, vi, beforeAll } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef, withDirectives, nextTick } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import { vAnimate } from '../src/motion/vAnimate'
import { catchAnimations, runsOn } from './utils/startedAnimations'

beforeAll(catchAnimations)
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const real = { global: { stubs: { transition: false } } }
const frame = () => new Promise(requestAnimationFrame)
const opacity = (el: Element | null) => (el ? Number(getComputedStyle(el).opacity) : NaN)

afterEach(() => {
  document.body.innerHTML = ''
})

async function framesOf(get: () => Element | null, count = 12) {
  const seen: number[] = []
  for (let i = 0; i < count; i++) {
    await frame()
    seen.push(opacity(get()))
  }
  return seen
}

function noteDialog(shown: { value: boolean }, events: string[]) {
  render(
    {
      setup: () => () =>
        h(
          Dialog as never,
          {
            open: true,
            title: 'Saving',
            motion: { targets: { note: { initial: { opacity: 0, y: 6 } } } },
            onAfterEnter: () => events.push('after-enter'),
          },
          () =>
            shown.value
              ? withDirectives(h('p', { class: 'note' }, 'Saved'), [[vAnimate, undefined, 'note']])
              : null,
        ),
    },
    real,
  )
}

test('an element that appears inside an open dialog plays its appearance (a v-if turning true)', async () => {
  const shown = shallowRef(false)
  const events: string[] = []
  noteDialog(shown, events)
  await vi.waitFor(() => expect(events).toContain('after-enter'), { timeout: 3000 })
  shown.value = true
  const seen = await framesOf(() => document.querySelector('.note'))
  // It came in: part-way at some frame, fully there at the end. The dialog's `targets.note` was used.
  expect(seen.some((o) => o > 0 && o < 1)).toBe(true)
  await vi.waitFor(() => expect(opacity(document.querySelector('.note'))).toBe(1))
})

test('one that mounts mid-opening appears once the dialog is open, and only once', async () => {
  const shown = shallowRef(false)
  const events: string[] = []
  noteDialog(shown, events)
  await frame()
  await frame()
  shown.value = true
  const seen = await framesOf(() => document.querySelector('.note'), 40)
  expect(events).toEqual(['after-enter'])
  // Faded in once: never back down once it started rising.
  const rising = seen.findIndex((o) => o > 0 && o < 1)
  expect(rising).toBeGreaterThanOrEqual(0)
  for (let i = rising + 1; i < seen.length; i++)
    expect(seen[i]!).toBeGreaterThanOrEqual(seen[i - 1]! - 0.01)
  await vi.waitFor(() => expect(opacity(document.querySelector('.note'))).toBe(1))
})

test('after-enter and after-leave fire once per open and close', async () => {
  const open = shallowRef(true)
  const events: string[] = []
  render(
    {
      setup: () => () =>
        h(Dialog as never, {
          open: open.value,
          title: 'Once',
          onAfterEnter: () => events.push('after-enter'),
          onAfterLeave: () => events.push('after-leave'),
        }),
    },
    real,
  )
  await vi.waitFor(() => expect(events).toContain('after-enter'), { timeout: 3000 })
  open.value = false
  await vi.waitFor(() => expect(events).toContain('after-leave'), { timeout: 3000 })
  await new Promise((r) => setTimeout(r, 300))
  expect(events).toEqual(['after-enter', 'after-leave'])
})

test('v-animate outside any component appears on its own; siblings under one name stagger', async () => {
  render({
    setup: () => () =>
      h(
        'div',
        [0, 1, 2].map((i) =>
          withDirectives(h('div', { class: `card card-${i}` }, `Card ${i}`), [
            [vAnimate, { initial: { opacity: 0 }, duration: 200, stagger: 0.1 }, 'cards'],
          ]),
        ),
      ),
  })
  await frame()
  const first: number[] = []
  const last: number[] = []
  for (let i = 0; i < 10; i++) {
    first.push(opacity(document.querySelector('.card-0')))
    last.push(opacity(document.querySelector('.card-2')))
    await frame()
  }
  // The first is on its way while the last (200 ms later) hasn't started yet.
  const i = first.findIndex((o) => o > 0.2 && o < 1)
  expect(i).toBeGreaterThanOrEqual(0)
  expect(last[i]).toBeLessThan(first[i]!)
  await vi.waitFor(() => expect(opacity(document.querySelector('.card-2'))).toBe(1), {
    timeout: 2000,
  })
})

test('a fade beside a move lands with it; a fade on its own eases quickly', async () => {
  render({
    setup: () => () =>
      h('div', [
        withDirectives(h('div', { class: 'moves' }, 'A'), [
          [vAnimate, { initial: { opacity: 0, y: 8 } }],
        ]),
        withDirectives(h('div', { class: 'fades' }, 'B'), [
          [vAnimate, { initial: { opacity: 0 } }],
        ]),
      ]),
  })
  await frame()
  // "<duration> <easing>" of one property in the inline transition.
  const timingOf = (selector: string, prop: string) =>
    new RegExp(`${prop} (\\d+ms (?:[a-z-]+\\([^)]*\\)|[^ ,]+))`).exec(
      document.querySelector<HTMLElement>(selector)!.style.transition,
    )?.[1]
  expect(timingOf('.moves', 'opacity')).toMatch(/^\d+ms linear\(/)
  expect(timingOf('.moves', 'opacity')).toBe(timingOf('.moves', 'translate'))
  expect(timingOf('.fades', 'opacity')).toMatch(/^\d+ms cubic-bezier\(/)
})

test('a v-animate preset on its own plays from the nearest ConfigProvider style', async () => {
  const { default: ConfigProvider } =
    await import('../src/components/ConfigProvider/ConfigProvider.vue')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  render(
    {
      setup: () => () =>
        h(
          ConfigProvider as never,
          { motion: { version: 1, presets: { rise: { initial: { opacity: 0, y: 12 } } } } },
          () => withDirectives(h('p', { class: 'risen' }, 'Hello'), [[vAnimate, 'rise']]),
        ),
    },
    real,
  )
  const seen = await framesOf(() => document.querySelector('.risen'), 6)
  // It came in from the preset's look, not straight to rest.
  expect(Math.min(...seen)).toBeLessThan(0.9)
  await vi.waitFor(() => expect(opacity(document.querySelector('.risen'))).toBe(1))
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})

test("appear: 'once' plays a name's entrance once per page load, stagger included, and never again", async () => {
  const shown = shallowRef(false)
  const rows = shallowRef<string[]>([])
  const screen = await render(() =>
    shown.value
      ? h(
          'ul',
          rows.value.map((id) =>
            withDirectives(h('li', { class: 'row', key: id }, id), [
              [vAnimate, { initial: { opacity: 0 }, appear: 'once', duration: 120 }, 'rows:once'],
            ]),
          ),
        )
      : null,
  )
  shown.value = true
  await nextTick()
  // The rows arrive after the first render, as loaded data does: they still come in, together.
  rows.value = ['a', 'b']
  await nextTick()
  await frame()
  const first = [...screen.container.querySelectorAll<HTMLElement>('.row')]
  expect(first).toHaveLength(2)
  for (const row of first) expect(runsOn(row).length).toBeGreaterThan(0)
  // Past the name's first entrance (600 ms).
  await sleep(700)
  // Mounted again under the same name (the group collapsed and reopened): shown at once.
  shown.value = false
  await nextTick()
  shown.value = true
  await nextTick()
  await frame()
  for (const row of screen.container.querySelectorAll<HTMLElement>('.row')) {
    expect(runsOn(row)).toHaveLength(0)
    expect(getComputedStyle(row).opacity).toBe('1')
  }
})

test("appear: 'once': rows arriving in two batches under one name both come in", async () => {
  const a = shallowRef<string[]>([])
  const b = shallowRef<string[]>([])
  const list = (ids: string[], cls: string) =>
    h(
      'ul',
      ids.map((id) =>
        withDirectives(h('li', { class: cls, key: id }, id), [
          [vAnimate, { initial: { opacity: 0 }, appear: 'once', duration: 120 }, 'zz-two-batch'],
        ]),
      ),
    )
  const screen = await render(() => [list(a.value, 'fav'), list(b.value, 'proj')])
  a.value = ['f1', 'f2']
  await nextTick()
  await sleep(80)
  b.value = ['p1', 'p2', 'p3']
  await nextTick()
  // Each row starts an entrance (frames run slowly while other test files run).
  await vi.waitFor(() =>
    expect(
      [...screen.container.querySelectorAll('li')].map(
        (li) => `${li.textContent}:${runsOn(li).length > 0}`,
      ),
    ).toEqual(['f1:true', 'f2:true', 'p1:true', 'p2:true', 'p3:true']),
  )
})

test('appear: a scroll in one box leaves entrances elsewhere on the page alone', async () => {
  const rows = shallowRef<string[]>([])
  const screen = await render(() => [
    h('div', { class: 'zz-box', style: 'height: 40px; overflow: auto' }, [
      h('div', { style: 'height: 400px' }),
    ]),
    h(
      'ul',
      rows.value.map((id) =>
        withDirectives(h('li', { key: id }, id), [
          [vAnimate, { initial: { opacity: 0 }, duration: 120 }],
        ]),
      ),
    ),
  ])
  screen.container.querySelector('.zz-box')!.scrollTop = 100
  await sleep(20)
  rows.value = ['a', 'b']
  await nextTick()
  await vi.waitFor(() => {
    const items = [...screen.container.querySelectorAll('li')]
    expect(items.map((li) => runsOn(li).length > 0)).toEqual([true, true])
  })
})
