// Cut text shows whole in the shared tooltip: with `.tooltip`, and for a marquee that can't slide
// at its own speed. Nothing is added when the text fits.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref, withDirectives } from 'vue'
import AnimatedText from '../src/components/AnimatedText/AnimatedText.vue'
import Button from '../src/components/Button/Button.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import TooltipHost from '../src/components/TooltipHost/TooltipHost.vue'
import { vTooltip } from '../src/directives/vTooltip'
import { vTruncate } from '../src/directives/vTruncate'
import { tab } from './utils/keys'

const LONG = 'Prepare the quarterly planning report for the leadership review and send it out'
const frame = () => new Promise(requestAnimationFrame)
const tip = () => document.querySelector<HTMLElement>('[role="tooltip"]')
const away = document.createElement('div')
away.style.cssText = 'position: fixed; bottom: 0; right: 0; width: 20px; height: 20px'
document.body.append(away)

afterEach(async () => {
  await userEvent.hover(away)
})

function mount(
  text: string,
  width: number,
  modifiers: Record<string, boolean> = {},
  value?: object,
  host = true,
) {
  render(() =>
    h('div', [
      host ? h(TooltipHost as never, { openDelay: 0 }) : null,
      h('div', { style: { width: `${width}px` } }, [
        withDirectives(h('span', { 'data-testid': 'text' }, text), [
          [vTruncate, value, '', modifiers],
        ]),
      ]),
    ]),
  )
  return document.querySelector<HTMLElement>('[data-testid="text"]')!
}

test('cut text shows whole in the tooltip on hover, without describing it twice', async () => {
  const el = mount(LONG, 160, { tooltip: true })
  await frame()
  await userEvent.hover(el)
  await vi.waitFor(() => expect(tip()?.textContent).toBe(LONG))
  // The text is in the page already: a description would read it twice.
  expect(el.hasAttribute('aria-describedby')).toBe(false)
  expect(el.hasAttribute('title')).toBe(false)
})

test('without .tooltip, cut text shows none and no host is asked for', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const el = mount(LONG, 160, {}, undefined, false)
  await frame()
  await userEvent.hover(el)
  await new Promise((resolve) => setTimeout(resolve, 150))
  expect(el.hasAttribute('data-ui-tooltip')).toBe(false)
  expect(warn.mock.calls.some(([message]) => String(message).includes('v-truncate'))).toBe(false)
  warn.mockRestore()
})

test('text that fits shows no tooltip', async () => {
  const el = mount('Short', 300, { tooltip: true })
  await frame()
  await userEvent.hover(el)
  await new Promise((resolve) => setTimeout(resolve, 150))
  expect(tip()).toBeNull()
  expect(el.hasAttribute('data-ui-tooltip')).toBe(false)
})

test('.middle shows the whole name while it is cut', async () => {
  const el = mount('quarterly-report-final-version-two-reviewed.pdf', 140, {
    middle: true,
    tooltip: true,
  })
  await frame()
  await userEvent.hover(el)
  await vi.waitFor(() =>
    expect(tip()?.textContent).toBe('quarterly-report-final-version-two-reviewed.pdf'),
  )
})

test('a marquee that can slide at its own speed slides, and shows no tooltip', async () => {
  // About 40px hidden at 60px/s: well under 4 seconds.
  const el = mount('Quarterly planning report', 130, { marquee: true }, { delay: 0 })
  await frame()
  expect(el.scrollWidth - el.clientWidth).toBeLessThan(240)
  await userEvent.hover(el)
  await vi.waitFor(() => expect(el.scrollLeft).toBeGreaterThan(0))
  expect(tip()).toBeNull()
})

test('a marquee too long to slide at its own speed shows the tooltip instead of racing', async () => {
  const el = mount(LONG, 120, { marquee: true }, { delay: 0 })
  await frame()
  expect(el.scrollWidth - el.clientWidth).toBeGreaterThan(240)
  await userEvent.hover(el)
  await vi.waitFor(() => expect(tip()?.textContent).toBe(LONG))
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(el.hasAttribute('data-ui-truncate-run')).toBe(false)
  expect(el.scrollLeft).toBe(0)
})

test('with motion off, a marquee shows the tooltip for any cut text', async () => {
  render(() =>
    h(ConfigProvider as never, { motion: false }, () => [
      h(TooltipHost as never, { openDelay: 0 }),
      h('div', { style: { width: '130px' } }, [
        withDirectives(h('span', { 'data-testid': 'calm' }, 'Quarterly planning report'), [
          [vTruncate, { delay: 0 }, '', { marquee: true }],
        ]),
      ]),
    ]),
  )
  const el = document.querySelector<HTMLElement>('[data-testid="calm"]')!
  await frame()
  await userEvent.hover(el)
  await vi.waitFor(() => expect(tip()?.textContent).toBe('Quarterly planning report'))
  expect(el.scrollLeft).toBe(0)
})

test('a cut Button label shows on keyboard focus too', async () => {
  render(() =>
    h('div', [
      h(TooltipHost as never, { openDelay: 0 }),
      h('div', { style: { width: '140px', display: 'flex' } }, [
        withDirectives(
          h(Button as never, { variant: 'ghost', style: 'min-width: 0' }, () => LONG),
          [[vTruncate, undefined, '', { tooltip: true }]],
        ),
      ]),
    ]),
  )
  await frame()
  await tab()
  await vi.waitFor(() => expect(tip()?.textContent).toBe(LONG))
})

test('your own tooltip wins over the cut text', async () => {
  render(() =>
    h('div', [
      h(TooltipHost as never, { openDelay: 0 }),
      h('div', { style: { width: '140px', display: 'flex' } }, [
        withDirectives(
          h(Button as never, { variant: 'ghost', style: 'min-width: 0' }, () => [
            withDirectives(h('span', { 'data-testid': 'label' }, LONG), [
              [vTruncate, undefined, '', { tooltip: true }],
            ]),
          ]),
          [[vTooltip, 'Open the report']],
        ),
      ]),
    ]),
  )
  await frame()
  await userEvent.hover(document.querySelector('[data-testid="label"]')!)
  await vi.waitFor(() => expect(tip()?.textContent).toBe('Open the report'))
})

test('a title of your own wins: no second tooltip', async () => {
  render(() =>
    h('div', [
      h(TooltipHost as never, { openDelay: 0 }),
      h('div', { style: { width: '140px' }, title: LONG }, [
        withDirectives(h('span', { 'data-testid': 'titled' }, LONG), [
          [vTruncate, undefined, '', { tooltip: true }],
        ]),
      ]),
    ]),
  )
  await frame()
  await userEvent.hover(document.querySelector('[data-testid="titled"]')!)
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(tip()).toBeNull()
})

test('a touch shows no tooltip', async () => {
  const el = mount(LONG, 160, { tooltip: true })
  await frame()
  el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }))
  expect(el.hasAttribute('data-ui-tooltip')).toBe(false)
})

test('with no TooltipHost it warns once in development and adds no title', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const el = mount(LONG, 160, { tooltip: true }, undefined, false)
  await frame()
  await userEvent.hover(el)
  await userEvent.hover(away)
  await userEvent.hover(el)
  const ours = warn.mock.calls.filter(([message]) => String(message).includes('v-truncate'))
  expect(ours).toHaveLength(1)
  expect(el.hasAttribute('title')).toBe(false)
  warn.mockRestore()
})

// Its value is a box of its own inside the root, and the root's width comes from the layout (a
// title, a cell): the cut still reads on the element v-truncate is on.
const layouts = {
  inline: { wrap: 'width: 40px', own: '' },
  block: { wrap: 'width: 40px', own: 'display: block; min-inline-size: 0' },
  'flex item': { wrap: 'display: flex; width: 40px', own: 'min-inline-size: 0' },
  'Button row': { wrap: '', own: 'display: block; min-inline-size: 0; max-inline-size: 8rem' },
}
for (const [name, { wrap, own }] of Object.entries(layouts))
  test(`a cut AnimatedText shows whole: ${name}`, async () => {
    const value = ref('Short')
    const text = () =>
      withDirectives(
        h(AnimatedText as never, { value: value.value, 'data-testid': 'cut', style: own }),
        [[vTruncate, undefined, '', { tooltip: true }]],
      )
    // Not stubbed: a real Transition, as in an app, where the value inherits the root's clipping.
    await render(
      () =>
        h('div', [
          h(TooltipHost as never, { openDelay: 0 }),
          name === 'Button row'
            ? h(Button as never, null, () =>
                h('span', { style: 'display: inline-flex; min-inline-size: 0' }, [text()]),
              )
            : h('div', { style: wrap }, [text()]),
        ]),
      { global: { stubs: { transition: false } } },
    )
    // Cut once its text swaps for a long one: the new value is the one measured.
    value.value = LONG
    await new Promise((r) => setTimeout(r, 400))
    await frame()
    await userEvent.hover(document.querySelector<HTMLElement>('[data-testid="cut"]')!)
    await vi.waitFor(() => expect(tip()?.textContent).toBe(LONG))
  })
