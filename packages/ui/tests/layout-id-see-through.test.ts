// A flight's copy is as see-through as the element it stands for: a disabled button stays dimmed.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import Button from '../src/components/Button/Button.vue'
import { vAnimate } from '../src/motion/vAnimate'

test('a disabled button keeps its dimmed look while it slides', async () => {
  const low = shallowRef(false)
  const button = (at: string) =>
    h('div', { style: `position: fixed; left: 40px; top: ${at}; overflow: hidden` }, [
      withDirectives(
        h(Button as never, { disabled: true }, () => 'Reply'),
        [[vAnimate, { layoutId: 'see-through', duration: 300 }]],
      ),
    ])
  await render(() => h('div', [low.value ? h('i', [button('240px')]) : h('b', [button('40px')])]))
  await new Promise((resolve) => setTimeout(resolve, 100))
  low.value = true
  await nextTick()
  const looks = new Set<string>()
  const until = performance.now() + 250
  while (performance.now() < until) {
    await new Promise(requestAnimationFrame)
    const copy = document.querySelector('button[popover]')
    if (copy) looks.add(getComputedStyle(copy).opacity)
  }
  expect([...looks]).toEqual(['0.5'])
})
