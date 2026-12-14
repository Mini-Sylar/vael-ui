import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { animate } from '../src/motion/animate'
import { settled } from '../src/motion'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const sheet = document.createElement('style')
sheet.textContent =
  '.chip { position: relative; width: 80px; height: 30px } .chip::after { content: ""; position: absolute; inset: 0; opacity: 0.2; background: red }'
document.head.append(sheet)
afterEach(() => {
  document.body.innerHTML = ''
})

function chip() {
  const el = document.createElement('div')
  el.className = 'chip'
  document.body.append(el)
  return el
}
const after = (el: Element) => getComputedStyle(el, '::after')

test('it animates the pseudo-element, not the element, and the end stays', async () => {
  const el = chip()
  await animate(el, { opacity: 1, scale: '1.5' }, { duration: 150, pseudoElement: '::after' })
  await wait(50)
  expect(after(el).opacity).toBe('1')
  expect(after(el).scale).toBe('1.5')
  expect(getComputedStyle(el).opacity).toBe('1')
  expect(el.style.opacity).toBe('')
})

test('it starts from the pseudo-element’s value on screen', async () => {
  const el = chip()
  void animate(el, { opacity: 1 }, { duration: 400, easing: 'linear', pseudoElement: '::after' })
  await wait(40)
  // From the stylesheet's 0.2, not from the element's 1.
  expect(Number(after(el).opacity)).toBeLessThan(0.45)
})

test('a new call mid-way carries on from where the last one is, and replaces it', async () => {
  const el = chip()
  const opts = { duration: 400, easing: 'linear', pseudoElement: '::after' } as const
  void animate(el, { opacity: 1 }, opts)
  await wait(200)
  const mid = Number(after(el).opacity)
  expect(mid).toBeGreaterThan(0.4)
  void animate(el, { opacity: 0 }, opts)
  await wait(20)
  expect(Math.abs(Number(after(el).opacity) - mid)).toBeLessThan(0.1)
  await wait(450)
  expect(after(el).opacity).toBe('0')
  // At rest the end is held by a rule, and the runs are gone.
  expect(
    document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target === el),
  ).toHaveLength(0)
})

test('the end stays when the element is hidden and shown again, or moved', async () => {
  const el = chip()
  await animate(el, { opacity: 0.7 }, { duration: 60, pseudoElement: '::after' })
  ;(el as HTMLElement).style.display = 'none'
  await new Promise(requestAnimationFrame)
  ;(el as HTMLElement).style.display = ''
  await new Promise(requestAnimationFrame)
  expect(after(el).opacity).toBe('0.7')
  document.body.prepend(el)
  await new Promise(requestAnimationFrame)
  expect(after(el).opacity).toBe('0.7')
})

test('a run started before the element is in the page still lands', async () => {
  const el = document.createElement('div')
  el.className = 'chip'
  const run = animate(el, { opacity: 0.6 }, { duration: 60, pseudoElement: '::after' })
  document.body.append(el)
  await run
  expect(after(el).opacity).toBe('0.6')
})

test('your hover rule for the pseudo-element doesn’t undo where it ended, as inline wouldn’t', async () => {
  const el = chip()
  el.id = 'held'
  const rule = document.createElement('style')
  rule.textContent = '#held.chip::after { opacity: 0.4 }'
  document.head.append(rule)
  await animate(el, { opacity: 0.9 }, { duration: 60, pseudoElement: '::after' })
  expect(after(el).opacity).toBe('0.9')
  rule.remove()
})

test('x and y move the pseudo-element', async () => {
  const el = chip()
  await animate(el, { x: 20, y: 10 }, { duration: 100, pseudoElement: '::after' })
  expect(after(el).translate).toBe('20px 10px')
  expect(getComputedStyle(el).translate).toBe('none')
})

test('a sequence step can name a pseudo-element, and its end stays when the sequence ends', async () => {
  const el = chip()
  await animate([
    [el, { opacity: 0.5 }, { duration: 100 }],
    [el, { opacity: 1 }, { duration: 100, pseudoElement: '::after' }],
  ])
  await wait(50)
  expect(el.style.opacity).toBe('0.5')
  expect(after(el).opacity).toBe('1')
})

test('settled() waits for it', async () => {
  const el = chip()
  void animate(el, { opacity: 1 }, { duration: 200, pseudoElement: '::after' })
  await settled()
  expect(after(el).opacity).toBe('1')
})

test('with motion off it lands at once', async () => {
  render(() => h(ConfigProvider, { motion: false }, () => h('div', { class: 'chip', id: 'off' })))
  await nextTick()
  const el = document.getElementById('off')!
  const start = performance.now()
  await animate(el, { opacity: 0.9, x: 10 }, { duration: 400, pseudoElement: '::after' })
  expect(performance.now() - start).toBeLessThan(200)
  expect(after(el).opacity).toBe('0.9')
  expect(after(el).translate).toBe('10px')
})
