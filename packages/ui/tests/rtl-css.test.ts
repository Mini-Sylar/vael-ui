import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Slider from '../src/components/Slider/Slider.vue'

// How far along its track the thumb is, from the left.
async function shareIn(...dirs: string[]) {
  const slider = () =>
    h(Slider as never, { modelValue: 25, 'aria-label': 'Volume', style: 'inline-size: 200px' })
  const tree = dirs.reduceRight<() => unknown>(
    (child, dir) => () => h('div', { dir }, [child() as never]),
    slider,
  )
  const { container } = await render({ render: tree as never })
  const track = container.querySelector('.ui-slider')!.getBoundingClientRect()
  const thumb = container.querySelector('.ui-slider-thumb')!.getBoundingClientRect()
  return (thumb.left + thumb.width / 2 - track.left) / track.width > 0.5 ? 'right' : 'left'
}

test('the nearest dir decides, whatever the language', async () => {
  document.documentElement.lang = 'en'
  expect(await shareIn('ltr')).toBe('left')
  expect(await shareIn('rtl')).toBe('right')
  expect(await shareIn('rtl', 'ltr')).toBe('left')
  expect(await shareIn('ltr', 'rtl')).toBe('right')
  expect(await shareIn('ltr', 'rtl', 'ltr')).toBe('left')
  document.documentElement.lang = 'ar'
  expect(await shareIn('rtl', 'ltr')).toBe('left')
  document.documentElement.lang = 'en'
})

test('no :dir() is left for a bundler to rewrite', () => {
  const css = [...document.styleSheets].flatMap((sheet) =>
    [...sheet.cssRules].map((rule) => rule.cssText),
  )
  expect(css.join()).toContain('[dir="rtl"]')
  expect(css.join()).not.toContain(':dir(')
})
