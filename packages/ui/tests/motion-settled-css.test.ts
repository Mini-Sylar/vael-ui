// settled() waits for what the CSS engine plays: a v-animate entrance, a component opening.
import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import { vAnimate } from '../src/motion/vAnimate'
import { settled } from '../src/motion/settled'

afterEach(() => {
  document.body.innerHTML = ''
})

test('settled() waits for a v-animate entrance to play', async () => {
  const screen = await render(() =>
    withDirectives(h('div', { 'data-p': '', style: 'height: 20px' }, 'Alex Morgan'), [
      [vAnimate, { initial: { opacity: 0 }, duration: 400 }],
    ]),
  )
  const el = screen.container.querySelector<HTMLElement>('[data-p]')!
  await new Promise(requestAnimationFrame)
  await settled()
  expect(getComputedStyle(el).opacity).toBe('1')
})

test('settled() waits for a dialog to open', async () => {
  const open = shallowRef(false)
  await render(() => h(Dialog as never, { open: open.value, title: 'Sam Taylor' }), {
    global: { stubs: { transition: false } },
  })
  open.value = true
  await nextTick()
  await settled()
  const panel = document.querySelector<HTMLElement>('.ui-dialog-panel')!
  expect(panel.getAnimations({ subtree: true })).toHaveLength(0)
  expect(getComputedStyle(panel).opacity).toBe('1')
})
