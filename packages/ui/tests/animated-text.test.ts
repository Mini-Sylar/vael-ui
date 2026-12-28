import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import AnimatedText from '../src/components/AnimatedText/AnimatedText.vue'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const global = { stubs: { transition: false } }

test('renders the value', async () => {
  const screen = await render(AnimatedText, { props: { value: 'Copy' } })
  await expect.element(screen.getByText('Copy')).toBeInTheDocument()
})

test('a new value crossfades in while the old one leaves, then the old one is removed', async () => {
  const value = shallowRef('Copy')
  const screen = await render({ render: () => h(AnimatedText, { value: value.value }) }, { global })
  value.value = 'Copied to clipboard'
  await nextTick()
  const values = () => screen.container.querySelectorAll('.ui-animated-text-value')
  expect(values()).toHaveLength(2)
  expect(values()[0]).toHaveClass('ui-animated-text-leave-active')
  await vi.waitFor(() => expect(values()).toHaveLength(1))
  expect(values()[0]!.textContent).toBe('Copied to clipboard')
})

test('the width eases from the old text to the new one and is released after', async () => {
  const value = shallowRef('Hi')
  const screen = await render({ render: () => h(AnimatedText, { value: value.value }) }, { global })
  const root = screen.container.querySelector<HTMLElement>('.ui-animated-text')!
  const before = root.getBoundingClientRect().width
  value.value = 'A much longer label'
  await nextTick()
  await nextTick()
  expect(root.style.inlineSize).not.toBe('')
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 40)))
  const mid = root.getBoundingClientRect().width
  expect(mid).toBeGreaterThan(before)
  await vi.waitFor(() => expect(root.style.inlineSize).toBe(''))
})

test('motion false swaps at once', async () => {
  const value = shallowRef('One')
  const screen = await render({
    render: () => h(AnimatedText, { value: value.value, motion: false }),
  })
  value.value = 'Two'
  await nextTick()
  const values = screen.container.querySelectorAll('.ui-animated-text-value')
  expect(values).toHaveLength(1)
  expect(values[0]!.textContent).toBe('Two')
  expect(screen.container.querySelector<HTMLElement>('.ui-animated-text')!.style.inlineSize).toBe(
    '',
  )
})

test('the new text stays on one line while the width eases', async () => {
  const value = shallowRef('Hi')
  const screen = await render(
    { render: () => h(AnimatedText, { value: value.value }) },
    { global: { stubs: { transition: false } } },
  )
  const root = screen.container.querySelector<HTMLElement>('.ui-animated-text')!
  value.value = 'A considerably longer label than before'
  await nextTick()
  await nextTick()
  const entering = root.querySelector<HTMLElement>('.ui-animated-text-enter-active')!
  const fontSize = parseFloat(getComputedStyle(entering).fontSize)
  expect(entering.getBoundingClientRect().height).toBeLessThan(fontSize * 2.5)
})

test('the lazy stand-in shows the text at once, then the real component takes over', async () => {
  const { default: LazyAnimatedText } =
    await import('../src/components/internal/LazyAnimatedText.vue')
  const value = shallowRef('Ready')
  const screen = await render(
    { render: () => h(LazyAnimatedText, { value: value.value }) },
    { global },
  )
  expect(screen.container.querySelector('.ui-animated-text-value')!.textContent).toBe('Ready')
  await vi.waitFor(() => {
    value.value = value.value === 'Ready' ? 'Done' : 'Ready'
    return nextTick().then(() =>
      expect(screen.container.querySelectorAll('.ui-animated-text-value')).toHaveLength(2),
    )
  })
})

test('AnimatedText split: words in pieces, read whole, coming in one after another', async () => {
  const value = shallowRef('Saved two files')
  render(() => h(AnimatedText, { value: value.value, split: 'words' }), {
    global: { stubs: { transition: false } },
  })
  await wait(50)
  // First render: no entrance.
  expect(document.querySelector('[data-enter]')).toBeNull()
  value.value = 'Saved three files'
  await nextTick()
  const pieces = [...document.querySelectorAll<HTMLElement>('[data-enter] .ui-animated-text-piece')]
  expect(pieces.map((p) => p.textContent)).toEqual(['Saved', 'three', 'files'])
  expect(pieces[2]!.style.getPropertyValue('--ui-piece')).toBe('2')
  expect(document.querySelector('[data-enter] .ui-animated-text-read')!.textContent).toBe(
    'Saved three files',
  )
  expect(pieces[0]!.closest('[aria-hidden="true"]')).not.toBeNull()
})

test("AnimatedText split by letters keeps each word's letters together", async () => {
  render(() => h(AnimatedText, { value: 'Hi you', split: 'letters' }))
  await wait(50)
  const words = [...document.querySelectorAll('.ui-animated-text-word')]
  expect(words.map((w) => w.querySelectorAll('.ui-animated-text-piece').length)).toEqual([2, 3])
})

test('a new value reads no layout before the swap: the old width comes from its resize observer', async () => {
  const value = shallowRef('Home')
  const screen = await render({ render: () => h(AnimatedText, { value: value.value }) })
  const root = screen.container.querySelector<HTMLElement>('.ui-animated-text')!
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const reads: string[] = []
  const original = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this === root) reads.push(root.textContent ?? '')
    return original.call(this)
  }
  try {
    value.value = 'My tasks'
    await nextTick()
  } finally {
    Element.prototype.getBoundingClientRect = original
  }
  // Only after the new text is in: never while the old page is still laid out.
  expect(reads.every((text) => text.includes('My tasks'))).toBe(true)
})

test('a narrow box that truncates ends the text in an ellipsis, not mid-letter', async () => {
  const screen = await render(
    () =>
      h(AnimatedText, {
        value: 'SMPP Messaging Platform',
        style: 'width: 80px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap',
      }),
    // The real Transition, which renders no element of its own between the box and its text.
    { global: { stubs: { transition: false } } },
  )
  const value = screen.container.querySelector<HTMLElement>('.ui-animated-text-value')!
  expect(value.clientWidth).toBeLessThanOrEqual(80)
  expect(value.scrollWidth).toBeGreaterThan(value.clientWidth)
  expect(getComputedStyle(value).textOverflow).toBe('ellipsis')
})

test('a truncating value in a tight line keeps its descenders and the line keeps its height', async () => {
  const Button = (await import('../src/components/Button/Button.vue')).default
  const screen = await render(
    {
      render: () => [
        h(Button, { class: 'plain' }, () => 'Hardening'),
        h(Button, { class: 'animated' }, () =>
          h(AnimatedText, {
            value: 'Hardening',
            style: { overflow: 'hidden', textOverflow: 'ellipsis', maxInlineSize: '40px' },
          }),
        ),
      ],
    },
    { global },
  )
  const value = screen.container.querySelector<HTMLElement>('.ui-animated-text-value')!
  const range = document.createRange()
  range.selectNodeContents(value)
  const text = range.getBoundingClientRect()
  const box = value.getBoundingClientRect()
  // The clip box holds the glyphs, descenders included.
  expect(box.top).toBeLessThanOrEqual(text.top)
  expect(box.bottom).toBeGreaterThanOrEqual(text.bottom)
  // Still cut with an ellipsis, and no taller than a plain label.
  expect(text.width).toBeGreaterThan(box.width)
  expect(getComputedStyle(value).textOverflow).toBe('ellipsis')
  const height = (sel: string) =>
    screen.container.querySelector(sel)!.getBoundingClientRect().height
  expect(height('.animated')).toBe(height('.plain'))
})

test.each([
  ['no padding', '', 'ltr'],
  ['a padded box', 'padding: 0.25em 6px; margin-block: -0.25em', 'ltr'],
  ['right to left', 'padding: 0.25em 6px', 'rtl'],
])(
  'the old text leaves from where it stood, in %s, with no ellipsis while sizing',
  async (_, css, dir) => {
    const value = shallowRef('All tasks')
    const screen = await render(
      {
        render: () =>
          h('div', { dir }, [
            h(AnimatedText, {
              value: value.value,
              style: `max-inline-size: 8rem; overflow: hidden; text-overflow: ellipsis; ${css}`,
            }),
          ]),
      },
      { global },
    )
    const root = screen.container.querySelector<HTMLElement>('.ui-animated-text')!
    const before = root
      .querySelector<HTMLElement>('.ui-animated-text-value')!
      .getBoundingClientRect()
    value.value = 'Hardening'
    await nextTick()
    await nextTick()
    const [old, next] = root.querySelectorAll<HTMLElement>('.ui-animated-text-value')
    expect(old).toHaveClass('ui-animated-text-leave-active')
    const at = old!.getBoundingClientRect()
    expect(at.top).toBeCloseTo(before.top, 0)
    if (dir === 'rtl') expect(at.right).toBeCloseTo(before.right, 0)
    else expect(at.left).toBeCloseTo(before.left, 0)
    expect(getComputedStyle(next!).textOverflow).toBe('clip')
  },
)

test('a longer text eases to its width on one line, inside a scaled box that eases to auto', async () => {
  const value = shallowRef('Sending')
  const screen = await render(
    {
      render: () =>
        h('div', { style: 'interpolate-size: allow-keywords; inline-size: 20rem; scale: 0.9' }, [
          h(AnimatedText, { value: value.value }),
        ]),
    },
    { global },
  )
  const root = screen.container.querySelector<HTMLElement>('.ui-animated-text')!
  await wait(60)
  const line = root.querySelector('.ui-animated-text-value')!.getBoundingClientRect().height
  value.value = '3 photos uploaded to the album'
  await nextTick()
  let tallest = 0
  const widths: number[] = []
  const until = performance.now() + 700
  while (performance.now() < until) {
    await new Promise(requestAnimationFrame)
    widths.push(root.offsetWidth)
    for (const el of root.querySelectorAll('.ui-animated-text-value'))
      tallest = Math.max(tallest, el.getBoundingClientRect().height)
  }
  expect(tallest).toBeLessThan(line * 1.5)
  // From the old width, growing all the way, with no jump at the end.
  expect(widths[0]).toBeLessThan(widths.at(-1)! * 0.7)
  expect(widths).toEqual([...widths].sort((a, b) => a - b))
  expect(widths.at(-1)! - widths.at(-20)!).toBeLessThanOrEqual(1)
  expect(root.dataset.sizing).toBeUndefined()
  expect(root.style.inlineSize).toBe('')
})
