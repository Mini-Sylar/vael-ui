import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import AnimatedNumber from '../src/components/AnimatedNumber/AnimatedNumber.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { digitGlyphs, numberParts } from '../src/composables/numberParts'

const en = new Intl.NumberFormat('en-US')

test('screen readers get the formatted value and the reels are hidden', async () => {
  const screen = await render(AnimatedNumber, {
    props: { value: 1234.5, locale: 'en-US', format: { style: 'currency', currency: 'USD' } },
  })
  const root = screen.container.querySelector('.ui-animated-number')!
  expect(root.querySelector('.ui-animated-number-text')!.textContent).toBe('$1,234.50')
  expect(root.querySelector('.ui-animated-number-chars')!.getAttribute('aria-hidden')).toBe('true')
})

test('each digit column rests on its digit', async () => {
  const screen = await render(AnimatedNumber, { props: { value: 507, locale: 'en-US' } })
  const digits = [...screen.container.querySelectorAll<HTMLElement>('.ui-animated-number-digit')]
  expect(digits.map((digit) => digit.style.getPropertyValue('--ui-digit'))).toEqual(['5', '0', '7'])
})

test('its text is the value alone, for copying and for tools that read the page', async () => {
  const screen = await render(AnimatedNumber, {
    props: { value: 48210.5, locale: 'en-US', format: { style: 'currency', currency: 'USD' } },
  })
  const root = screen.container.querySelector<HTMLElement>('.ui-animated-number')!
  expect(root.textContent).toBe('$48,210.50')
  expect(root.innerText).toBe('$48,210.50')
})

test('the space before a unit shows', async () => {
  const screen = await render(AnimatedNumber, {
    props: { value: 172, locale: 'en-US', format: { style: 'unit', unit: 'centimeter' } },
  })
  const space = screen.container.querySelector<HTMLElement>('[data-glyph^=" "]')!
  expect(getComputedStyle(space, '::before').content).toMatch(/^" /)
  const bare = document.createElement('span')
  bare.style.font = getComputedStyle(space).font
  bare.textContent = space.dataset.glyph!.trim()
  screen.container.append(bare)
  expect(space.getBoundingClientRect().width).toBeGreaterThan(
    bare.getBoundingClientRect().width + 1,
  )
})

// A reel is one text of ten lines: where line `n` sits.
function rowOf(digit: HTMLElement, n: number) {
  const reel = digit.querySelector('.ui-animated-number-reel')!.getBoundingClientRect()
  const height = reel.height / 10
  return { top: reel.top + n * height, height }
}

test('the reel lands with the column showing exactly its digit', async () => {
  const screen = await render(AnimatedNumber, {
    props: { value: 7, locale: 'en-US', motion: false },
  })
  const column = screen.container.querySelector<HTMLElement>('.ui-animated-number-digit')!
  const a = column.getBoundingClientRect()
  const b = rowOf(column, 7)
  expect(Math.abs(a.top - b.top)).toBeLessThan(1)
  expect(Math.abs(a.height - b.height)).toBeLessThan(1)
})

test('integer digits keep their element by place value as the number grows', async () => {
  const value = shallowRef(999)
  const screen = await render({
    render: () => h(AnimatedNumber, { value: value.value, locale: 'en-US', motion: false }),
  })
  const ones = () =>
    [...screen.container.querySelectorAll('.ui-animated-number-digit')].at(-1) as HTMLElement
  const before = ones()
  value.value = 1000
  await nextTick()
  expect(ones()).toBe(before)
  expect(screen.container.querySelector('.ui-animated-number-text')!.textContent).toBe('1,000')
})

test('locale follows ConfigProvider, including its numbering system', async () => {
  const screen = await render({
    render: () => h(ConfigProvider, { locale: 'ar-EG' }, () => h(AnimatedNumber, { value: 42 })),
  })
  expect(screen.container.querySelector('.ui-animated-number-text')!.textContent).toBe('٤٢')
  const reel = screen.container.querySelector('.ui-animated-number-reel')!
  expect(reel.getAttribute('data-glyph')!.split('\n').join('')).toBe('٠١٢٣٤٥٦٧٨٩')
})

test('motion false marks the root so the reel snaps', async () => {
  const screen = await render(AnimatedNumber, { props: { value: 1, motion: false } })
  const root = screen.container.querySelector('.ui-animated-number')!
  expect(root.getAttribute('data-motion')).toBe('off')
  const reel = root.querySelector<HTMLElement>('.ui-animated-number-reel')!
  expect(getComputedStyle(reel).transitionProperty).toBe('none')
})

test('numberParts keys integers by place value and fractions by position', () => {
  const keys = numberParts(en, 1234.56, digitGlyphs(en)).map((part) => part.key)
  expect(keys).toEqual(['i3', 'g3', 'i2', 'i1', 'i0', 'decimal1', 'f0', 'f1'])
})

test('numberParts keeps signs and symbols as non-digit parts', () => {
  const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
  const parts = numberParts(usd, -5, digitGlyphs(usd))
  expect(parts.filter((part) => part.kind === 'symbol').map((part) => part.text)).toEqual([
    '-',
    '$',
    '.',
  ])
})

test('ui.root merges and el is exposed', async () => {
  const captured = shallowRef<InstanceType<typeof AnimatedNumber> | null>(null)
  const screen = await render({
    render: () => h(AnimatedNumber, { ref: captured, value: 1, ui: { root: 'mine' } }),
  })
  const root = screen.container.querySelector('.ui-animated-number')
  expect(root).toHaveClass('mine')
  expect(captured.value?.el).toBe(root)
})

test('right-to-left numbers keep the order the browser gives their text', async () => {
  const value = 0.042
  const format = { style: 'percent' } as const
  const screen = await render(AnimatedNumber, { props: { value, locale: 'ar-EG', format } })
  const shown = [...screen.container.querySelectorAll('.ui-animated-number-chars > span')].map(
    (char) =>
      (char.querySelector('.ui-animated-number-placeholder') ?? char).getAttribute('data-glyph') ??
      '',
  )
  expect(shown.filter((char) => char.trim() && char !== '؜')).toEqual(['٪', '٤'])
})

test('a right-to-left page shows a negative number with its sign where the browser puts it', async () => {
  const screen = await render({
    render: () => h('div', { dir: 'rtl' }, h(AnimatedNumber, { value: -5, locale: 'en-US' })),
  })
  await nextTick()
  const shown = [...screen.container.querySelectorAll('.ui-animated-number-chars > span')].map(
    (char) =>
      (char.querySelector('.ui-animated-number-placeholder') ?? char).getAttribute('data-glyph') ??
      '',
  )
  expect(shown).toEqual(['5', '-'])
})

test('updating 200 numbers reads no computed style', async () => {
  const value = shallowRef(1)
  await render({
    render: () =>
      h(
        'div',
        Array.from({ length: 200 }, (_, i) =>
          h(AnimatedNumber, { value: value.value + i, motion: false }),
        ),
      ),
  })
  await nextTick()
  const style = vi.spyOn(window, 'getComputedStyle')
  try {
    for (let round = 0; round < 3; round++) {
      value.value += 7
      await nextTick()
    }
    // Was 600: one forced style recalc per number per update, to read its direction.
    expect(style).toHaveBeenCalledTimes(0)
  } finally {
    style.mockRestore()
  }
  expect(document.querySelector('.ui-animated-number-text')?.textContent).toBe('22')
})

test('a number in a scrolling box keeps its read-out text inside it, so the page doesn’t scroll sideways', async () => {
  const screen = await render(
    defineComponent({
      setup: () => () =>
        // A page that scrolls, a positioned card in it, and the card's own sideways-scrolling table
        // with a number at its far end: the number's read-out text belongs to the card, not the table.
        h('div', { 'data-testid': 'page', style: 'width: 300px; overflow: auto' }, [
          h('div', { style: 'position: relative' }, [
            h('div', { style: 'overflow-x: auto' }, [
              h('div', { style: 'width: 900px; text-align: end' }, [
                h(AnimatedNumber, { value: 1284 }),
              ]),
            ]),
          ]),
        ]),
    }),
  )
  await nextTick()
  const page = screen.container.querySelector<HTMLElement>('[data-testid="page"]')!
  expect(page.scrollWidth).toBe(page.clientWidth)
})

test('every digit rests at the same place in its window, whatever its row height', async () => {
  const screen = await render(AnimatedNumber, {
    props: { value: 987654 },
    attrs: { style: 'font-size: 13.3px; line-height: 1.17', 'data-motion': 'off' },
  })
  await nextTick()
  const digits = [...screen.container.querySelectorAll<HTMLElement>('.ui-animated-number-digit')]
  expect(digits).toHaveLength(6)
  const gaps = digits.map((digit, i) => {
    return rowOf(digit, Number('987654'[i])).top - digit.getBoundingClientRect().top
  })
  // The row of the shown digit sits exactly where the window starts, in every column.
  for (const gap of gaps) expect(Math.abs(gap - gaps[0]!)).toBeLessThan(0.01)
  expect(Math.abs(gaps[0]!)).toBeLessThan(0.01)
})

test('symbols sit on the same baseline as the digits', async () => {
  const screen = await render(AnimatedNumber, {
    props: { value: 1234.5, format: { style: 'currency', currency: 'USD' } },
    attrs: { style: 'font-size: 32px' },
  })
  const chars = screen.container.querySelector('.ui-animated-number-chars')!
  const bottom = (el: Element) => el.getBoundingClientRect().bottom
  // The digit's column, like a symbol, is an inline-block on the line: same baseline, same bottom.
  const digit = chars.querySelector('.ui-animated-number-digit')!
  for (const symbol of chars.querySelectorAll('.ui-animated-number-symbol'))
    expect(Math.abs(bottom(symbol) - bottom(digit))).toBeLessThan(1)
})

test('its reel of digits adds nothing to the scroll height around it', async () => {
  // A Collapsible opens to its panel's scrollHeight: the hidden rows made it open far too tall.
  await render({
    render: () =>
      h('div', { class: 'box', style: 'overflow: hidden' }, [
        h('p', { style: 'margin: 0' }, [h(AnimatedNumber, { value: 2 }), ' done']),
      ]),
  })
  const box = document.querySelector<HTMLElement>('.box')!
  expect(box.scrollHeight).toBe(box.clientHeight)
})

// Each used to make its own two, and a formatter is slow to create.
test('50 numbers of one format share a formatter', async () => {
  const create = vi.spyOn(Intl, 'NumberFormat')
  try {
    const screen = await render({
      render: () =>
        h(
          'div',
          Array.from({ length: 50 }, (_, i) =>
            h(AnimatedNumber, { value: i, locale: 'en-GB', format: { minimumFractionDigits: 3 } }),
          ),
        ),
    })
    await nextTick()
    // The formatter, and the one that lists its digits.
    expect(create.mock.calls.length).toBeLessThanOrEqual(2)
    const texts = screen.container.querySelectorAll('.ui-animated-number-text')
    expect(texts[49]?.textContent).toBe('49.000')
  } finally {
    create.mockRestore()
  }
})
