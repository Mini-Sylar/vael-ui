// A list hidden with v-show (a force-mounted drawer's menu) keeps its indicator where it was.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, withDirectives, vShow } from 'vue'
import MenuList from '../src/components/MenuList/MenuList.vue'

const frame = () => new Promise(requestAnimationFrame)

test('an indicator hidden with its list returns at its size, not growing from nothing', async () => {
  const shown = shallowRef(true)
  await render(
    defineComponent({
      setup: () => () =>
        withDirectives(
          h('div', { style: 'width: 300px' }, [
            h(MenuList as never, {
              items: [
                { label: 'One', value: 'one' },
                { label: 'Two', value: 'two' },
              ],
              active: 'two',
            }),
          ]),
          [[vShow, shown.value]],
        ),
    }),
  )
  const indicator = () =>
    document.querySelector<HTMLElement>(
      '.ui-menu-list-indicator, [class*="menu-list"][class*="indicator"]:not(.ui-menu-list-hover)',
    )!
  await vi.waitFor(() => expect(indicator().getBoundingClientRect().height).toBeGreaterThan(10))
  const settled = indicator().getBoundingClientRect().height

  shown.value = false
  await nextTick()
  await frame()
  await frame()
  shown.value = true
  await nextTick()
  // The very first frame back: already its full size.
  expect(indicator().getBoundingClientRect().height).toBeCloseTo(settled, 0)
  await frame()
  expect(indicator().getBoundingClientRect().height).toBeCloseTo(settled, 0)
})
