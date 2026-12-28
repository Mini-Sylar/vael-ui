// A swap's leaving view: a value with its own timing leaves on it, as a list item's does.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, vShow, withDirectives } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import { vAnimate } from '../src/motion/vAnimate'

test('swap: the old view fades on its own time while it still moves', async () => {
  const step = shallowRef(1)
  const exit = { x: -200, opacity: { value: 0, duration: 80 } }
  await render(
    () =>
      h(Dialog as never, { open: true, title: 'Steps', motion: { swap: 'sync' } }, () =>
        withDirectives(h('section', { key: step.value, class: `stage s${step.value}` }), [
          [vAnimate, { initial: { opacity: 0 }, exit, duration: 400 }],
        ]),
      ),
    { global: { stubs: { transition: false } } },
  )
  await new Promise((resolve) => setTimeout(resolve, 800))
  const old = document.querySelector('.s1')!
  step.value = 2
  await nextTick()
  const runs = old.getAnimations().map((run) => {
    const frames = (run.effect as KeyframeEffect).getKeyframes()
    return [frames.some((f) => 'opacity' in f), run.effect!.getTiming().duration]
  })
  expect(runs).toContainEqual([true, 80])
  expect(runs).toContainEqual([false, 400])
  // Faded, it stays unseen until the move is over, then goes.
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(old.isConnected).toBe(true)
  expect(Number(getComputedStyle(old).opacity)).toBe(0)
  await expect.poll(() => old.isConnected).toBe(false)
})

test('swap: a view that is hidden, not removed, shows again when it comes back', async () => {
  const shown = shallowRef(true)
  await render(
    () =>
      h(Dialog as never, { open: true, title: 'Steps', motion: { swap: 'sync' } }, () =>
        withDirectives(h('section', { class: 'kept' }, 'View'), [[vShow, shown.value]]),
      ),
    { global: { stubs: { transition: false } } },
  )
  await new Promise((resolve) => setTimeout(resolve, 600))
  const view = document.querySelector<HTMLElement>('.kept')!
  shown.value = false
  await expect.poll(() => view.style.display).toBe('none')
  shown.value = true
  await new Promise((resolve) => setTimeout(resolve, 900))
  expect(Number(getComputedStyle(view).opacity)).toBe(1)
  // And back in the flow, not where it was pinned to leave.
  expect(getComputedStyle(view).position).toBe('static')
})
