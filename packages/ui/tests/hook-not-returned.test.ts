// A hook that starts a style-writing animation (as GSAP does) but doesn't return it warns in development.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, withDirectives } from 'vue'
import { runHook } from '../src/motion/hook'
import { vAnimate } from '../src/motion/vAnimate'

test('an enter hook that animates by writing styles, without returning it, is named in a warning', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  // As GSAP does: inline styles written frame by frame, nothing returned.
  const enter = (el: HTMLElement) => {
    let frame = 0
    const step = () => {
      el.style.opacity = String(Math.min(1, ++frame / 10))
      if (frame < 10) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  await render(() => withDirectives(h('p', 'Hello'), [[vAnimate, { enter }]]))
  await vi.waitFor(() =>
    expect(
      warn.mock.calls
        .map((c) => String(c[0]))
        .some((m) => m.includes('still animating when the hook returned')),
    ).toBe(true),
  )
  warn.mockRestore()
})

test('an animation that was playing before the hook ran is not blamed on it', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  // As a list's own hook does, moving its rows.
  await render(() => h('p', 'One'))
  const row = document.querySelector('p')!
  row.animate({ translate: ['20px', '0px'] }, 400)
  await runHook('a list', 'enter', () => {}, new AbortController().signal, [row])
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
  expect(warn.mock.calls.filter((c) => String(c[0]).includes('still animating'))).toEqual([])
  warn.mockRestore()
})

test('nor is one that a list’s own hook starts just after', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(() => h('p', 'Two'))
  const row = document.querySelector('p')!
  void runHook('a later list', 'enter', () => {}, new AbortController().signal, [row])
  // Rows later in its stagger only have their start written so far.
  row.style.opacity = '0'
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
  expect(warn.mock.calls.filter((c) => String(c[0]).includes('still animating'))).toEqual([])
  warn.mockRestore()
})
