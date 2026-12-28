import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'

afterEach(() => {
  document.body.innerHTML = ''
})

// Its box right before it's removed, and once it's back on the page to play its exit.
async function leave(style: Record<string, string>) {
  const shown = shallowRef(true)
  render({
    setup: () => () =>
      h('div', { style: 'padding: 60px' }, [
        shown.value
          ? withDirectives(
              h('div', { class: 'card', style: { width: '120.5px', height: '80px', ...style } }),
              [[vAnimate, { exit: { opacity: 0 }, duration: 400 }]],
            )
          : null,
      ]),
  })
  await nextTick()
  const at = () => {
    const { x, y, width, height } = document.querySelector('.card')!.getBoundingClientRect()
    return [x, y, width, height]
  }
  const before = at()
  shown.value = false
  await nextTick()
  await new Promise(requestAnimationFrame)
  const after = at()
  return { before, after }
}

for (const [name, style] of Object.entries({
  still: {},
  turned: { rotate: '20deg' },
  'turned and moved': { rotate: '-12deg', translate: '40px 10px' },
  'moved by a share of itself': { translate: '50% -25%' },
  scaled: { scale: '0.6 1.4' },
  'scaled and turned': { scale: '0.7', rotate: '30deg' },
  'turned by transform': { transform: 'translate(10px, 5px) rotate(15deg) skewX(10deg)' },
  'turned from a corner': { rotate: '20deg', transformOrigin: '0 0' },
}))
  test(`leaves from where it was painted: ${name}`, async () => {
    const { before, after } = await leave(style as Record<string, string>)
    after.forEach((value, i) => expect(Math.abs(value - before[i]!)).toBeLessThan(0.75))
  })
