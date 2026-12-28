// A search box morphing into a pill in a header row: the header's other items hold still while it
// flies (it moves by transform, not by size), and it lands where it ends up, without a jump.
import '../src/style.css'
import { expect, test } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import Button from '../src/components/Button/Button.vue'
import Input from '../src/components/Input/Input.vue'
import { vAnimate } from '../src/motion/vAnimate'

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

test('a box morphing into a header pill moves nothing else in the header and lands still', async () => {
  await page.viewport(820, 260)
  const docked = shallowRef(false)
  const flight = { layoutId: 'ask', duration: 400 }
  await render(() =>
    h('div', { style: 'width: 800px' }, [
      h('header', { style: 'display: flex; align-items: center; gap: 8px; height: 48px' }, [
        h('nav', { class: 'nav', style: 'flex: 1 1 auto; min-width: 0' }, 'Home Projects Inbox'),
        docked.value
          ? withDirectives(
              h(Button as never, { class: 'pill', size: 'sm', pill: true }, () => 'Ask'),
              [[vAnimate, flight]],
            )
          : null,
        h('span', { class: 'avatar', style: 'flex: none; width: 28px; height: 28px' }),
      ]),
      docked.value
        ? null
        : withDirectives(
            h(
              'div',
              { style: 'margin: 40px auto; width: 560px; padding: 8px; border-radius: 16px' },
              [h(Input as never, { placeholder: 'Ask anything' })],
            ),
            [[vAnimate, flight]],
          ),
    ]),
  )
  await new Promise((resolve) => setTimeout(resolve, 200))
  docked.value = true
  await nextTick()
  await frame()
  const nav = () => document.querySelector('.nav')!.getBoundingClientRect().width
  const avatar = () => document.querySelector('.avatar')!.getBoundingClientRect().left
  const pill = () => document.querySelector('.pill')!.getBoundingClientRect()
  const navAt = nav()
  const avatarAt = avatar()
  const widths: number[] = []
  const end = performance.now() + 600
  while (performance.now() < end) {
    expect(nav()).toBe(navAt)
    expect(avatar()).toBe(avatarAt)
    widths.push(pill().width)
    await frame()
  }
  // It flew: it started far wider than it lands.
  expect(widths[0]).toBeGreaterThan(widths.at(-1)! * 3)
  const landed = pill()
  await new Promise((resolve) => setTimeout(resolve, 200))
  const still = pill()
  expect([still.left, still.top, still.width]).toEqual([landed.left, landed.top, landed.width])
})
