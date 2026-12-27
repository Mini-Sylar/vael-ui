// The engine puts an element's own inline styles back when it's done, and never takes a look it
// wrote for one of them: a browser stores `-30% 0px` as `-30%`, which read as someone else's.
import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import SheetLevelsFixture from './fixtures/SheetLevelsFixture.vue'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
afterEach(() => {
  document.body.innerHTML = ''
})

test('content of a sheet closed and reopened at once rests in its place', async () => {
  const open = shallowRef(false)
  render(
    () =>
      h(SheetLevelsFixture, {
        open: open.value,
        deep: false,
        'onUpdate:open': (now: boolean) => (open.value = now),
      }),
    { global: { stubs: { transition: false } } },
  )
  const level = () => document.querySelector<HTMLElement>('.level')
  open.value = true
  await expect.poll(() => level()).not.toBeNull()
  await wait(800)
  open.value = false
  // The close holds the look it leaves with; it's reopened before that's done.
  await expect.poll(() => level()?.style.translate, { interval: 5 }).toBe('-30%')
  open.value = true
  await expect.poll(() => level()?.hasAttribute('data-ui-m'), { timeout: 3000 }).toBe(false)
  expect(level()!.style.translate).toBe('')
  expect(getComputedStyle(level()!).translate).toMatch(/^(none|0px)$/)
})

test('a morphing panel kept on the page has no clip left on it, however it was cut short', async () => {
  const open = shallowRef(false)
  render(
    () => [
      h('button', { id: 'from', style: 'width: 80px; height: 40px' }, 'Open'),
      h(
        Dialog as never,
        {
          open: open.value,
          'onUpdate:open': (now: boolean) => (open.value = now),
          forceMount: true,
          title: 'Boats',
          motion: { morph: { from: () => document.querySelector('#from') } },
        },
        () => 'Three free today',
      ),
    ],
    { global: { stubs: { transition: false } } },
  )
  const panel = () => document.querySelector<HTMLElement>('.ui-dialog-panel')
  const settled = () =>
    expect.poll(() => panel()?.hasAttribute('data-ui-m'), { timeout: 3000 }).toBe(false)
  for (const ms of [1200, 1200, 120, 80, 120, 160]) {
    open.value = !open.value
    await wait(ms)
  }
  open.value = true
  await wait(1200)
  await settled()
  expect(panel()!.style.clipPath).toBe('')
  open.value = false
  await wait(1200)
  await settled()
  expect(panel()!.style.clipPath).toBe('')
})
