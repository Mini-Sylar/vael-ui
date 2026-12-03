// An element with both an entrance (`initial`) and a held look (`animate`) comes in to that look.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'

const frame = () => new Promise(requestAnimationFrame)

test('initial plays into the animate look instead of jumping to it', async () => {
  const show = shallowRef(false)
  const Host = defineComponent(
    () => () =>
      show.value
        ? withDirectives(h('div', { class: 'layer' }, 'Layer'), [
            [
              vAnimate,
              {
                initial: { opacity: 0, scale: '1.2' },
                duration: 800,
                easing: 'linear',
                animate: { scale: 1, opacity: 1 },
              },
            ],
          ])
        : null,
  )
  const screen = await render(Host)
  await frame()
  show.value = true
  await nextTick()
  for (let i = 0; i < 8; i++) await frame()
  const style = getComputedStyle(screen.container.querySelector('.layer')!)
  expect(Number(style.opacity)).toBeLessThan(0.5)
  expect(Number(style.scale)).toBeGreaterThan(1.1)
})
