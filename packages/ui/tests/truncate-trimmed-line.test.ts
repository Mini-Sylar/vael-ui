import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, withDirectives } from 'vue'
import Button from '../src/components/Button/Button.vue'
import Tag from '../src/components/Tag/Tag.vue'
import { vTruncate } from '../src/directives/vTruncate'

for (const [name, component] of [
  ['Button', Button],
  ['Tag', Tag],
  ['Your own trimmed box', 'div'],
] as const)
  test(`${name}: truncated text sits on the line plain text does`, async () => {
    const text = (cut: boolean) => {
      const el = h('span', { class: 'text' }, 'Up next')
      return cut ? withDirectives(el, [[vTruncate]]) : el
    }
    const box = (cut: boolean) =>
      h(
        component as never,
        { 'data-cut': cut, style: 'line-height: 1.5; text-box: trim-both cap alphabetic' },
        component === 'div' ? [text(cut)] : { default: () => text(cut) },
      )
    const Page = defineComponent(() => () => h('div', [box(false), h('hr'), box(true)]))
    const { container } = await render(Page)
    await expect.poll(() => container.querySelector('[data-ui-truncate-inline]')).toBeTruthy()
    const [plain, cut] = [false, true].map((is) => {
      const el = container.querySelector(`[data-cut="${is}"]`)!
      const range = document.createRange()
      range.selectNodeContents(el.querySelector('.text')!)
      return range.getBoundingClientRect().top - el.getBoundingClientRect().top
    })
    expect(Math.abs(cut! - plain!)).toBeLessThan(0.75)
  })
