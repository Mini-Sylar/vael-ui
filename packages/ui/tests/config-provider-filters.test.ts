import { h } from 'vue'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'

test('a crisp filter draws the source back over the goo; a plain one stays blur and contrast', async () => {
  const screen = await render(
    () =>
      h(
        ConfigProvider,
        {
          motion: {
            version: 1,
            filters: {
              goo: { blur: 8, contrast: [20, -9], crisp: true },
              plain: { blur: 8, contrast: [20, -9] },
            },
          },
        },
        () => h('div'),
      ),
    {},
  )
  const goo = screen.container.querySelector('filter#goo')!
  // Dark colours come out as they went in.
  expect(goo.getAttribute('color-interpolation-filters')).toBe('sRGB')
  const last = goo.lastElementChild!
  expect(last.localName).toBe('feComposite')
  expect(last.getAttribute('in')).toBe('SourceGraphic')
  expect(screen.container.querySelector('filter#plain feComposite')).toBeNull()
})
