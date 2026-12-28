// `before` and `after` in a held look or a state: the element's pseudo-elements move, not the element.
import '../src/style.css'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import Input from '../src/components/Input/Input.vue'
import type { InputMotion } from '../src/motion/types'
import { vAnimate } from '../src/motion/vAnimate'
import { settled } from '../src/motion'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const sheet = document.createElement('style')
sheet.textContent =
  '.chip, .ui-input { position: relative } .chip::after, .chip::before, .ui-input::after { content: ""; position: absolute; inset: 0; opacity: 0.2 }'
document.head.append(sheet)
afterEach(() => {
  document.body.innerHTML = ''
})
beforeAll(() => import('../src/motion/states'))

const after = (el: Element) => getComputedStyle(el, '::after')
const pointer = (el: Element, type: string) =>
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerType: 'mouse' }))

test('v-animate holds a look on its pseudo-element, and moves it when the look changes', async () => {
  const on = shallowRef(false)
  render(() =>
    withDirectives(h('div', { class: 'chip' }), [
      [
        vAnimate,
        { animate: { opacity: 0.9, '::after': { opacity: on.value ? 1 : 0.5 } }, duration: 120 },
      ],
    ]),
  )
  const el = document.querySelector('.chip')!
  await vi.waitFor(() => expect(after(el).opacity).toBe('0.5'))
  expect(getComputedStyle(el).opacity).toBe('0.9')
  on.value = true
  await nextTick()
  await wait(40)
  expect(Number(after(el).opacity)).toBeLessThan(1)
  await settled()
  await vi.waitFor(() => expect(after(el).opacity).toBe('1'))
  expect(getComputedStyle(el, '::before').opacity).toBe('0.2')
})

test('a v-animate hover state moves the pseudo-element, and leaving lets it go', async () => {
  render(() =>
    withDirectives(h('button', { class: 'chip', style: 'pointer-events: none' }, 'Chip'), [
      [vAnimate, { states: { hover: { '::after': { opacity: 1, scale: '1.2' } } }, duration: 100 }],
    ]),
  )
  const el = document.querySelector('.chip')!
  await wait(200)
  pointer(el, 'pointerenter')
  // The fade and the move run on their own timings: wait for both.
  await vi.waitFor(() => expect([after(el).scale, after(el).opacity]).toEqual(['1.2', '1']))
  expect(getComputedStyle(el).scale).toBe('none')
  pointer(el, 'pointerleave')
  await vi.waitFor(() => expect([after(el).opacity, after(el).scale]).toEqual(['0.2', 'none']))
})

test('a component state plays keyframes on a part’s pseudo-element', async () => {
  const invalid = shallowRef(false)
  const motion: InputMotion = {
    states: { invalid: { root: { '::after': { opacity: [0.2, 1, 0.2] } } } },
  }
  render({ setup: () => () => h(Input, { invalid: invalid.value, motion }) })
  const root = document.querySelector('.ui-input')!
  await wait(100)
  invalid.value = true
  await vi.waitFor(() => expect(Number(after(root).opacity)).toBeGreaterThan(0.4))
  expect(getComputedStyle(root).opacity).toBe('1')
  await settled()
  expect(after(root).opacity).toBe('0.2')
})

test('progress scrubs a pseudo-element’s keyframes', async () => {
  const at = shallowRef(0.5)
  render(() =>
    withDirectives(h('div', { class: 'chip' }), [
      [vAnimate, { animate: { '::after': { opacity: [0, 1] } }, progress: at.value }],
    ]),
  )
  const el = document.querySelector('.chip')!
  await vi.waitFor(() => expect(after(el).opacity).toBe('0.5'))
  at.value = 1
  await vi.waitFor(() => expect(after(el).opacity).toBe('1'))
  expect(getComputedStyle(el).opacity).toBe('1')
})

test('a held pseudo-element look survives its element being hidden and shown', async () => {
  render(() =>
    withDirectives(h('div', { class: 'chip' }), [
      [vAnimate, { animate: { '::after': { opacity: 0.7 } }, duration: 60 }],
    ]),
  )
  const el = document.querySelector<HTMLElement>('.chip')!
  await vi.waitFor(() => expect(after(el).opacity).toBe('0.7'))
  await settled()
  el.style.display = 'none'
  await new Promise(requestAnimationFrame)
  el.style.display = ''
  await new Promise(requestAnimationFrame)
  expect(after(el).opacity).toBe('0.7')
})

test('a pseudo-element follows a live value through a CSS variable on its element', async () => {
  const pull = shallowRef(0)
  const style = document.createElement('style')
  style.textContent =
    '.puller::after { content: ""; display: block; translate: var(--pull, 0px) 0 }'
  document.head.append(style)
  render(() =>
    withDirectives(h('div', { class: 'puller' }), [
      [vAnimate, { animate: { '--pull': () => `${pull.value}px` } }],
    ]),
  )
  const el = document.querySelector('.puller')!
  pull.value = 24
  await vi.waitFor(() => expect(after(el).translate).toBe('24px'))
  style.remove()
})

test('the docs’ press ping: a theme draws Button’s ::after, its motion plays on each press', async () => {
  const { default: Button } = await import('../src/components/Button/Button.vue')
  const { default: ConfigProvider } =
    await import('../src/components/ConfigProvider/ConfigProvider.vue')
  const theme = {
    button: {
      root: {
        '::after': {
          position: 'absolute',
          inset: 0,
          borderRadius: 'inherit',
          background: 'currentColor',
          opacity: 0,
        },
      },
    },
  } as const
  const motion = {
    states: { active: { root: { '::after': { opacity: [0.2, 0], scale: ['0.6', '1.3'] } } } },
  }
  render(() =>
    h(ConfigProvider, { theme }, () =>
      h(Button, { motion, style: 'pointer-events: none' }, () => 'Save'),
    ),
  )
  const button = document.querySelector('.ui-button')!
  await vi.waitFor(() => expect(after(button).content).toBe('""'))
  expect(after(button).opacity).toBe('0')
  await wait(100)
  for (let press = 0; press < 2; press++) {
    pointer(button, 'pointerdown')
    await vi.waitFor(() => expect(Number(after(button).opacity)).toBeGreaterThan(0))
    window.dispatchEvent(new PointerEvent('pointerup', { button: 0 }))
    await settled()
    await vi.waitFor(() => expect(after(button).opacity).toBe('0'))
  }
})

test('the docs’ press ping on your own element, drawn by a plain CSS class', async () => {
  const css = document.createElement('style')
  css.textContent =
    '.save { position: relative } .save::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: currentColor; opacity: 0; pointer-events: none }'
  document.head.append(css)
  render(() =>
    withDirectives(h('button', { class: 'save', style: 'pointer-events: none' }, 'Save'), [
      [
        vAnimate,
        { states: { active: { '::after': { opacity: [0.2, 0], scale: ['0.6', '1.3'] } } } },
      ],
    ]),
  )
  const el = document.querySelector('.save')!
  await wait(150)
  pointer(el, 'pointerdown')
  await vi.waitFor(() => expect(Number(after(el).opacity)).toBeGreaterThan(0))
  window.dispatchEvent(new PointerEvent('pointerup', { button: 0 }))
  await settled()
  await vi.waitFor(() => expect(after(el).opacity).toBe('0'))
  css.remove()
})

test('a live CSS variable can follow its value on a spring', async () => {
  const x = shallowRef(0)
  render(() =>
    withDirectives(h('div', { class: 'spot' }), [
      [vAnimate, { animate: { '--x': { value: () => x.value, spring: true } } }],
    ]),
  )
  const el = document.querySelector<HTMLElement>('.spot')!
  await wait(100)
  x.value = 200
  const seen: number[] = []
  for (let i = 0; i < 6; i++) {
    await wait(40)
    seen.push(Number(el.style.getPropertyValue('--x')))
  }
  await vi.waitFor(() => expect(el.style.getPropertyValue('--x')).toBe('200'))
  expect(seen.some((v) => v > 0 && v < 200)).toBe(true)
})

test('a live value moves a pseudo-element directly, exactly or on a spring, and stops cleanly', async () => {
  const x = shallowRef(0)
  const on = shallowRef(true)
  render(() =>
    withDirectives(h('div', { class: 'chip' }), [
      [
        vAnimate,
        on.value
          ? {
              animate: {
                '::after': {
                  x: () => x.value,
                  opacity: { value: () => x.value / 100, spring: true },
                },
              },
            }
          : {},
      ],
    ]),
  )
  const el = document.querySelector<HTMLElement>('.chip')!
  await vi.waitFor(() => expect(after(el).translate).toBe('0px'))
  x.value = 50
  await vi.waitFor(() => expect(after(el).translate).toBe('50px'))
  // The spring eases the fade on its way.
  await wait(40)
  expect(Number(after(el).opacity)).toBeLessThan(0.5)
  await vi.waitFor(() => expect(after(el).opacity).toBe('0.5'))
  expect(getComputedStyle(el).translate).toBe('none')
  expect(el.style.translate).toBe('')
  on.value = false
  await vi.waitFor(() => expect(after(el).opacity).toBe('0.2'))
  expect(after(el).translate).toBe('none')
})
