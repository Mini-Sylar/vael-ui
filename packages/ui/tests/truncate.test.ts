// v-truncate: the middle tail drawn after the ellipsis, and the marquee's slide to the end.
import '../src/style.css'
import { cdp, page, server, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, effectScope, h, nextTick, shallowRef, withDirectives } from 'vue'
import AnimatedText from '../src/components/AnimatedText/AnimatedText.vue'
import Button from '../src/components/Button/Button.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { truncateTail, vTruncate, vTruncateVapor } from '../src/directives/vTruncate'
import type { TruncateValue } from '../src/directives/vTruncate'

const frame = () => new Promise(requestAnimationFrame)
const NAME = 'quarterly-report-final-v2.pdf'

function mountText(
  modifiers: Record<string, boolean>,
  text = shallowRef(NAME),
  width = shallowRef(160),
  value: TruncateValue = undefined,
  color = shallowRef('red'),
) {
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: { width: `${width.value}px` } }, [
        withDirectives(
          h('span', { 'data-testid': 'text', style: { color: color.value } }, text.value),
          [[vTruncate, value, '', modifiers]],
        ),
      ]),
  })
  render(Host)
  return document.querySelector<HTMLElement>('[data-testid="text"]')!
}

test('the tail keeps an extension and the 4 characters before it, or the last 8', () => {
  expect(truncateTail(NAME)).toBe('l-v2.pdf')
  expect(truncateTail('Assigned and following')).toBe('ollowing')
  expect(truncateTail('family-photos-🏖️👨‍👩‍👧‍👦.zip')).toBe('s-🏖️👨‍👩‍👧‍👦.zip')
  expect(truncateTail(NAME, 3)).toBe('pdf')
})

test('.middle draws the tail after the ellipsis and leaves the text whole', async () => {
  const el = mountText({ middle: true })
  await frame()
  expect(el.getAttribute('data-ui-truncate')).toBe('middle')
  expect(el.getAttribute('data-ui-truncate-tail')).toBe('l-v2.pdf')
  // Vue's text is untouched: a screen reader and a copy get the whole name.
  expect(el.textContent).toBe(NAME)
  expect(el.childNodes).toHaveLength(1)
  expect(Number.parseFloat(el.style.getPropertyValue('--ui-truncate-tail-width'))).toBeGreaterThan(
    20,
  )
  expect(
    Number.parseFloat(el.style.getPropertyValue('--ui-truncate-shift')),
  ).toBeGreaterThanOrEqual(0)
})

// The widest run of blank columns between the first and last ink of an element's screenshot, in px.
async function widestBlank(el: HTMLElement): Promise<number> {
  // With `save: false` the screenshot comes back as the base64 string itself.
  const shot: unknown = await page.screenshot({ element: el, base64: true, save: false })
  const base64 = typeof shot === 'string' ? shot : (shot as { base64: string }).base64
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  const inked = (x: number) => {
    for (let y = 0; y < bitmap.height; y++) if (data[(y * bitmap.width + x) * 4]! < 160) return true
    return false
  }
  let first = -1
  let last = -1
  for (let x = 0; x < bitmap.width; x++) {
    if (!inked(x)) continue
    if (first < 0) first = x
    last = x
  }
  let widest = 0
  let run = 0
  for (let x = first; x <= last; x++) {
    run = inked(x) ? 0 : run + 1
    widest = Math.max(widest, run)
  }
  return widest / (bitmap.width / el.getBoundingClientRect().width)
}

async function probe(width: number, modifiers: Record<string, boolean>) {
  const box = document.createElement('div')
  box.style.cssText = `width:${width}px;font:14px system-ui;color:#000;background:#fff`
  document.body.append(box)
  const Host = defineComponent({
    setup: () => () =>
      withDirectives(h('span', { class: 'probe' }, NAME), [[vTruncate, undefined, '', modifiers]]),
  })
  const mounted = await render(Host, { container: box })
  await frame()
  const el = box.querySelector<HTMLElement>('.probe')!
  return { el, done: () => (mounted.unmount(), box.remove()) }
}

test('the tail sits against the ellipsis: no blank wider than the name has on its own', async () => {
  const whole = await probe(600, {})
  const natural = await widestBlank(whole.el)
  whole.done()
  for (const width of [110, 125, 140, 155]) {
    const { el, done } = await probe(width, { middle: true })
    expect(el.hasAttribute('data-ui-truncate-tail')).toBe(true)
    expect(await widestBlank(el), `width ${width}`).toBeLessThanOrEqual(natural + 1.5)
    done()
  }
})

test('a name that fits has no tail, and one that grows past its box gets one', async () => {
  const width = shallowRef(600)
  const text = shallowRef('short.pdf')
  const el = mountText({ middle: true }, text, width)
  await frame()
  expect(el.hasAttribute('data-ui-truncate-tail')).toBe(false)

  text.value = NAME.replace('.pdf', '-with-a-much-longer-name-than-before-v7.pdf')
  width.value = 200
  await nextTick()
  await vi.waitFor(() => expect(el.getAttribute('data-ui-truncate-tail')).toBe('e-v7.pdf'))

  width.value = 1200
  await vi.waitFor(() => expect(el.hasAttribute('data-ui-truncate-tail')).toBe(false))
})

test('a style binding that changes keeps the tail placed', async () => {
  const color = shallowRef('red')
  const el = mountText({ middle: true }, undefined, undefined, undefined, color)
  await frame()
  const width = el.style.getPropertyValue('--ui-truncate-tail-width')
  color.value = 'blue'
  await nextTick()
  await frame()
  expect(el.style.color).toBe('blue')
  expect(el.style.getPropertyValue('--ui-truncate-tail-width')).toBe(width)
})

test('a number value sets the tail length', async () => {
  const el = mountText({ middle: true }, undefined, undefined, 3)
  await frame()
  expect(el.getAttribute('data-ui-truncate-tail')).toBe('pdf')
})

test('.marquee slides to the end on hover, rests there, and goes home on leaving', async () => {
  const el = mountText({ marquee: true }, undefined, undefined, { delay: 0.25, speed: 500 })
  await frame()
  const hidden = el.scrollWidth - el.clientWidth
  await userEvent.hover(el)
  expect(el.hasAttribute('data-ui-truncate-run')).toBe(false)
  await vi.waitFor(() => expect(el.hasAttribute('data-ui-truncate-run')).toBe(true))
  await vi.waitFor(() => expect(el.scrollLeft).toBeCloseTo(hidden, 0))
  // Still pointed at: the end of the text sits at the end of the box, and stays.
  await new Promise((resolve) => setTimeout(resolve, 150))
  expect(el.scrollLeft).toBeCloseTo(hidden, 0)
  // The ellipsis has faded out, and the end edge no longer fades: nothing is cut there.
  expect(el.style.getPropertyValue('--ui-truncate-dots')).toBe('0')
  expect(el.style.getPropertyValue('--ui-truncate-fade-end')).toBe('0px')

  await userEvent.unhover(el)
  await vi.waitFor(() => expect(el.hasAttribute('data-ui-truncate-run')).toBe(false))
  expect(el.scrollLeft).toBe(0)
  expect(el.style.getPropertyValue('--ui-truncate-fade-start')).toBe('')
})

test('.marquee slides an AnimatedText laid out by its parent', async () => {
  await render(
    () =>
      h('div', { style: 'width: 80px' }, [
        withDirectives(
          h(AnimatedText as never, {
            value: 'Prepare the quarterly planning report',
            'data-testid': 'slide',
            style: 'display: block; min-inline-size: 0',
          }),
          [[vTruncate, { delay: 0, speed: 500 }, '', { marquee: true }]],
        ),
      ]),
    // A real Transition, as in an app: the value inherits the root's clipping.
    { global: { stubs: { transition: false } } },
  )
  await frame()
  const root = document.querySelector<HTMLElement>('[data-testid="slide"]')!
  const value = root.querySelector<HTMLElement>('.ui-animated-text-value')!
  await userEvent.hover(root)
  await vi.waitFor(() => expect(value.scrollLeft).toBeGreaterThan(0))
})

test('the slide moves in whole device pixels, at its speed', async () => {
  const el = mountText({ marquee: true }, undefined, undefined, { delay: 0, speed: 40 })
  await frame()
  await userEvent.hover(el)
  await vi.waitFor(() => expect(el.scrollLeft).toBeGreaterThan(0))
  const seen: number[] = []
  const began = performance.now()
  const from = el.scrollLeft
  while (performance.now() - began < 500) {
    await frame()
    seen.push(el.scrollLeft)
  }
  for (const at of seen) expect((at * devicePixelRatio) % 1).toBeCloseTo(0, 3)
  // Never backwards, and about 20px in half a second.
  expect(seen.every((at, i) => i === 0 || at >= seen[i - 1]!)).toBe(true)
  expect(seen.at(-1)! - from).toBeGreaterThan(14)
  expect(seen.at(-1)! - from).toBeLessThan(26)
})

test('leaving mid-slide goes back the way it came', async () => {
  const el = mountText({ marquee: true }, undefined, undefined, { delay: 0, speed: 60 })
  await frame()
  await userEvent.hover(el)
  await vi.waitFor(() => expect(el.scrollLeft).toBeGreaterThan(8))
  await userEvent.unhover(el)
  const seen = [el.scrollLeft]
  while (el.hasAttribute('data-ui-truncate-run')) {
    await frame()
    seen.push(el.scrollLeft)
  }
  // Backwards from where it was, a step at a time: never forward, never a jump home.
  expect(seen.length).toBeGreaterThan(5)
  expect(seen.every((at, i) => i === 0 || at <= seen[i - 1]!)).toBe(true)
  expect(Math.max(...seen.slice(1).map((at, i) => seen[i]! - at))).toBeLessThan(seen[0]! / 2)
  expect(el.scrollLeft).toBe(0)
  expect(el.style.getPropertyValue('--ui-truncate-push')).toBe('')
})

test('the ellipsis and tail fade into the text as it starts, and back as it comes home', async () => {
  const el = mountText({ middle: true, marquee: true }, undefined, undefined, {
    delay: 0,
    speed: 40,
  })
  await frame()
  expect(el.getAttribute('data-ui-truncate-tail')).toBe('l-v2.pdf')
  const dots = () => Number(el.style.getPropertyValue('--ui-truncate-dots'))
  await userEvent.hover(el)
  await vi.waitFor(() => expect(el.hasAttribute('data-ui-truncate-run')).toBe(true))
  // A crossfade, not a swap: both are part shown on the way, and nothing moves meanwhile.
  await vi.waitFor(() => expect(dots()).toBeLessThan(0.9))
  expect(dots()).toBeGreaterThan(0)
  expect(el.getAttribute('data-ui-truncate-run')).toBe('blend')
  expect(el.style.getPropertyValue('--ui-truncate-shown')).not.toBe('0%')
  expect(el.scrollLeft).toBe(0)
  // Then it slides as plain text: the gradient paint would not follow the scroll.
  await vi.waitFor(() => expect(el.scrollLeft).toBeGreaterThan(4))
  expect(el.getAttribute('data-ui-truncate-run')).toBe('slide')
  expect(dots()).toBe(0)

  await userEvent.unhover(el)
  const seen: number[] = []
  while (el.hasAttribute('data-ui-truncate-run')) {
    seen.push(dots())
    await frame()
  }
  // It fades back in on the way home, never popping in at the end.
  expect(seen.some((value) => value > 0.2 && value < 0.95)).toBe(true)
  expect(el.getAttribute('data-ui-truncate-tail')).toBe('l-v2.pdf')
  expect(el.style.getPropertyValue('--ui-truncate-shown')).toBe('')
})

test('a pointer that leaves before the delay starts nothing', async () => {
  const el = mountText({ marquee: true }, undefined, undefined, { delay: 0.2 })
  await frame()
  await userEvent.hover(el)
  await userEvent.unhover(el)
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(el.hasAttribute('data-ui-truncate-run')).toBe(false)
})

test('a slide that would have to hurry stays put: it never races past', async () => {
  // 2000 characters at 1px/s would take far more than 4 seconds.
  const text = shallowRef('x'.repeat(2000))
  const el = mountText({ marquee: true }, text, undefined, { delay: 0, speed: 1 })
  await frame()
  await userEvent.hover(el)
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(el.scrollLeft).toBe(0)
  expect(el.hasAttribute('data-ui-truncate-run')).toBe(false)
})

test('a control that becomes selected shows its end, then goes home: the tap on a phone', async () => {
  const selected = shallowRef(false)
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 120px' }, [
        h(
          'button',
          { role: 'tab', 'aria-selected': String(selected.value), style: 'width: 100%' },
          [
            withDirectives(h('span', { 'data-testid': 'label' }, 'Assigned and following'), [
              [vTruncate, { delay: 0, speed: 3000 }, '', { marquee: true }],
            ]),
          ],
        ),
      ]),
  })
  render(Host)
  const label = document.querySelector<HTMLElement>('[data-testid="label"]')!
  await frame()
  // The pointer may rest here from the test before: a hover would hold the text at its end.
  await userEvent.unhover(label)
  selected.value = true
  await vi.waitFor(() => expect(label.hasAttribute('data-ui-truncate-run')).toBe(true))
  // Nothing holds it: it rests, then goes home on its own.
  await vi.waitFor(() => expect(label.hasAttribute('data-ui-truncate-run')).toBe(false))
})

test('motion off slides nothing', async () => {
  const Host = defineComponent({
    setup: () => () =>
      h(ConfigProvider, { motion: false }, () =>
        h('div', { style: 'width: 120px' }, [
          withDirectives(h('span', { 'data-testid': 'text' }, NAME), [
            [vTruncate, { delay: 0 }, '', { marquee: true }],
          ]),
        ]),
      ),
  })
  render(Host)
  const el = document.querySelector<HTMLElement>('[data-testid="text"]')!
  await frame()
  await userEvent.hover(el)
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(el.hasAttribute('data-ui-truncate-run')).toBe(false)
})

test('on a Button the label truncates, and the button keeps its box', async () => {
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 140px; display: flex' }, [
        withDirectives(
          h(Button as never, { 'data-testid': 'button' }, () => NAME),
          [[vTruncate, undefined, '', { middle: true }]],
        ),
      ]),
  })
  render(Host)
  await frame()
  await frame()
  const button = document.querySelector<HTMLElement>('[data-testid="button"]')!
  const label = button.querySelector<HTMLElement>('.ui-button-label')!
  expect(label.getAttribute('data-ui-truncate-tail')).toBe('l-v2.pdf')
  expect(button.getBoundingClientRect().width).toBeLessThanOrEqual(140.5)
  expect(label.textContent).toBe(NAME)
})

test('a full-width Button row: only the label shortens, the trailing icon stays at the far end', async () => {
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 180px' }, [
        withDirectives(
          h(
            Button as never,
            { block: true, style: 'justify-content: space-between', 'data-testid': 'row' },
            {
              leading: () =>
                h('i', { 'data-testid': 'lead', style: 'display:block;width:1em;height:1em' }),
              default: () => 'Quarterly planning and the roadmap review for every team',
              trailing: () =>
                h('i', { 'data-testid': 'trail', style: 'display:block;width:1em;height:1em' }),
            },
          ),
          [[vTruncate]],
        ),
      ]),
  })
  render(Host)
  await frame()
  await frame()
  const row = document.querySelector<HTMLElement>('[data-testid="row"]')!
  const label = row.querySelector<HTMLElement>('.ui-button-label')!
  const box = row.getBoundingClientRect()
  const trail = document
    .querySelector<HTMLElement>('[data-testid="trail"]')!
    .getBoundingClientRect()
  const lead = document.querySelector<HTMLElement>('[data-testid="lead"]')!.getBoundingClientRect()
  expect(box.width).toBeLessThanOrEqual(180.5)
  // The label is cut, not the row: it ends in an ellipsis inside the button.
  expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
  expect(getComputedStyle(label).textOverflow).toBe('ellipsis')
  // Both icons stay whole and inside, the trailing one against the far edge.
  expect(lead.left).toBeGreaterThanOrEqual(box.left)
  expect(trail.right).toBeLessThanOrEqual(box.right + 0.5)
  expect(box.right - trail.right).toBeLessThan(24)
  expect(trail.width).toBeGreaterThan(8)
})

test('false turns it off and removes everything it set', async () => {
  const value = shallowRef<TruncateValue>(undefined)
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 160px' }, [
        withDirectives(h('span', { 'data-testid': 'text' }, NAME), [
          [vTruncate, value.value, '', { middle: true }],
        ]),
      ]),
  })
  render(Host)
  const el = document.querySelector<HTMLElement>('[data-testid="text"]')!
  await frame()
  expect(el.hasAttribute('data-ui-truncate-tail')).toBe(true)
  value.value = false
  await nextTick()
  expect([...el.attributes].map((a) => a.name).filter((n) => n.startsWith('data-ui'))).toEqual([])
  expect(el.style.getPropertyValue('--ui-truncate-tail-width')).toBe('')
})

test('FileUpload keeps the end of a long file name: its version and extension', async () => {
  const { default: FileUpload } = await import('../src/components/FileUpload/FileUpload.vue')
  const files = [
    new File(['a'], 'quarterly-report-final-v2.pdf'),
    new File(['b'], 'quarterly-report-final-v3.pdf'),
  ]
  await render(() =>
    h('div', { style: 'width: 180px' }, [
      h(FileUpload as never, { files, multiple: true, motion: false }),
    ]),
  )
  await vi.waitFor(() => {
    const names = [...document.querySelectorAll<HTMLElement>('.ui-file-upload-item-name')]
    expect(names.map((el) => el.getAttribute('data-ui-truncate-tail'))).toEqual([
      'l-v2.pdf',
      'l-v3.pdf',
    ])
  })
})

// Layout counts come from Chromium's devtools protocol.
test.runIf(server.browser === 'chromium')(
  'rows a virtualized list lets go force no layout each',
  async () => {
    const session = cdp() as unknown as {
      send: (method: string, params?: object) => Promise<unknown>
    }
    const layouts = async () => {
      const { metrics } = (await session.send('Performance.getMetrics')) as {
        metrics: { name: string; value: number }[]
      }
      return metrics.find((m) => m.name === 'LayoutCount')!.value
    }
    await session.send('Performance.enable')
    const list = document.createElement('div')
    list.style.width = '120px'
    document.body.append(list)
    const add = (i: number) => {
      const row = document.createElement('div')
      const text = document.createElement('span')
      text.textContent = `${NAME} row ${i}`
      row.append(text)
      list.append(row)
      const scope = effectScope()
      const dispose = scope.run(() =>
        vTruncateVapor(text, undefined, undefined, { marquee: true }),
      )!
      return { row, scope, dispose }
    }
    let rows = Array.from({ length: 60 }, (_, i) => add(i))
    await frame()
    await frame()
    const before = await layouts()
    for (let pass = 1; pass <= 5; pass++) {
      const next = Array.from({ length: 60 }, (_, i) => add(pass * 60 + i))
      await Promise.resolve()
      // Vapor's order: a row's scope stops, then the row leaves.
      for (const { row, scope, dispose } of rows) {
        scope.stop()
        dispose()
        row.remove()
      }
      rows = next
      await new Promise((done) => setTimeout(done))
    }
    const forced = (await layouts()) - before
    list.remove()
    // 300 rows came and went: a layout or two per pass, not one per row (it was 300).
    expect(forced).toBeLessThan(20)
  },
)

test('the crossfade paints a dimmed inner span in its own colour, not the label colour', async () => {
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 120px' }, [
        withDirectives(
          h('span', { 'data-testid': 'text', style: 'color: rgb(255, 0, 0)' }, [
            h('span', { style: 'color: rgb(0, 128, 0)' }, NAME),
          ]),
          [[vTruncate, { delay: 0, speed: 40 }, '', { marquee: true }]],
        ),
      ]),
  })
  render(Host)
  const el = document.querySelector<HTMLElement>('[data-testid="text"]')!
  await frame()
  await userEvent.hover(el)
  await vi.waitFor(() => expect(el.getAttribute('data-ui-truncate-run')).toBe('blend'))
  expect(el.style.getPropertyValue('--ui-truncate-color')).toBe('rgb(0, 128, 0)')
  await userEvent.unhover(el)
  await vi.waitFor(() => expect(el.hasAttribute('data-ui-truncate-run')).toBe(false))
  expect(el.style.getPropertyValue('--ui-truncate-color')).toBe('')
})
