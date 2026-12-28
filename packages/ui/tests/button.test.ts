// The loader wrapper is always mounted and crossfades via CSS, so visibility
// assertions need the real stylesheet.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { page, server } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { useAsyncLoading } from '../src/composables/useAsyncLoading'
import ButtonFixture from './fixtures/ButtonFixture.vue'
import ButtonSlotToggle from './fixtures/ButtonSlotToggle.vue'
import { contrast } from './utils/contrast'
import Button from '../src/components/Button/Button.vue'
import AnimatedText from '../src/components/AnimatedText/AnimatedText.vue'
import { h, nextTick, shallowRef, vShow, withDirectives } from 'vue'
import { userEvent } from 'vitest/browser'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Input from '../src/components/Input/Input.vue'
import { clickAndFocus } from './utils/keys'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const loader = () => document.querySelector<HTMLElement>('.ui-button-loader')!
const content = () => document.querySelector<HTMLElement>('.ui-button-content')!

function deferredTask() {
  let resolveTask!: () => void
  const task = () => new Promise<void>((resolve) => (resolveTask = resolve))
  return { task, resolve: () => resolveTask() }
}

test('default loading=false: a promise returned from @click does not trigger loading', async () => {
  const { task, resolve } = deferredTask()
  const { default: Button } = await import('../src/components/Button/Button.vue')
  const screen = await render(Button, {
    props: { onClick: () => task() },
    slots: { default: 'Save' },
  })
  const button = screen.getByRole('button')

  await button.click()
  await expect.element(button).not.toHaveAttribute('aria-busy')
  await expect.element(button).not.toHaveAttribute('aria-disabled')
  resolve()
})

test('loading="auto": a promise returned from @click drives loading', async () => {
  const { task, resolve } = deferredTask()
  const screen = await render(ButtonFixture, { props: { task } })

  const button = screen.getByRole('button')
  await expect.element(button).toHaveTextContent('Save')
  await expect.element(button).not.toHaveAttribute('aria-busy')
  expect(getComputedStyle(loader()).opacity).toBe('0')

  await button.click()
  await expect.element(button).toHaveTextContent('Saving…')
  await expect.element(button).toHaveAttribute('aria-busy', 'true')
  await expect.element(button).toBeDisabled()
  await vi.waitFor(() => expect(getComputedStyle(loader()).opacity).toBe('1'))

  resolve()
  await expect.element(button).toHaveTextContent('Save')
  await expect.element(button).not.toHaveAttribute('aria-busy')
  await vi.waitFor(() => expect(getComputedStyle(loader()).opacity).toBe('0'))
})

test('overlay loader never shifts layout on a static-label button', async () => {
  const { task, resolve } = deferredTask()
  const screen = await render(ButtonFixture, { props: { task, staticLabel: true } })

  const button = screen.getByRole('button')
  const el = () => loader().closest('button')!
  const idleWidth = el().offsetWidth

  await button.click()
  await vi.waitFor(() => expect(getComputedStyle(loader()).opacity).toBe('1'))
  expect(el().offsetWidth).toBe(idleWidth)
  // Content is hidden but keeps its layout box
  expect(getComputedStyle(content()).opacity).toBe('0')

  resolve()
  await vi.waitFor(() => expect(getComputedStyle(loader()).opacity).toBe('0'))
  expect(el().offsetWidth).toBe(idleWidth)
})

test('inline loader keeps the label visible and slides the spinner in', async () => {
  const { task, resolve } = deferredTask()
  const screen = await render(ButtonFixture, {
    props: { task, loader: 'inline', staticLabel: true },
  })

  const button = screen.getByRole('button')
  expect(loader().offsetWidth).toBe(0)

  await button.click()
  await vi.waitFor(() => expect(getComputedStyle(loader()).opacity).toBe('1'))
  await vi.waitFor(() => expect(loader().offsetWidth).toBeGreaterThan(0))
  // The whole point of inline placement: the text stays readable
  expect(getComputedStyle(content()).opacity).toBe('1')

  resolve()
  await vi.waitFor(() => expect(loader().offsetWidth).toBe(0))
})

test('inline loader: the width and the label move once, and the spinner spins until it has gone', async () => {
  const loading = shallowRef(false)
  await render(() =>
    h(Button, { loading: loading.value, loader: 'inline', variant: 'secondary' }, () =>
      loading.value ? 'Saving…' : 'Save as draft',
    ),
  )
  await sleep(200)
  const button = document.querySelector<HTMLElement>('.ui-button')!
  const spinner = () => button.querySelector('.ui-loader-part, .ui-loader')!
  const widths: number[] = []
  const labels: number[] = []
  const heights: number[] = []
  const record = (ms: number) =>
    new Promise<void>((done) => {
      const t0 = performance.now()
      const tick = () => {
        widths.push(button.getBoundingClientRect().width)
        labels.push(button.querySelector('.ui-button-label')!.getBoundingClientRect().left)
        heights.push(button.querySelector('.ui-button-label')!.getBoundingClientRect().height)
        if (performance.now() - t0 < ms) requestAnimationFrame(tick)
        else done()
      }
      tick()
    })
  loading.value = true
  await record(260)
  const loadingWidth = widths.at(-1)!
  // The label slides aside for the spinner: no frame covers most of the way.
  const steps = labels.slice(1).map((left, i) => Math.abs(left - labels[i]!))
  expect(Math.max(...steps)).toBeLessThan(Math.abs(labels.at(-1)! - labels[0]!) * 0.6)
  widths.length = 0
  labels.length = 0
  loading.value = false
  const leaving = record(260)
  await nextTick()
  await new Promise(requestAnimationFrame)
  // Still spinning as it fades out, not frozen.
  expect(button).toHaveAttribute('data-loader-leaving')
  expect(spinner().getAnimations().length).toBeGreaterThan(0)
  await leaving
  const idleWidth = widths.at(-1)!
  // One change between the two widths: never past either end (no jump, then a slide back).
  for (const w of widths) {
    expect(w).toBeLessThanOrEqual(Math.max(loadingWidth, idleWidth) + 0.5)
    expect(w).toBeGreaterThanOrEqual(Math.min(loadingWidth, idleWidth) - 0.5)
  }
  // The label stays on one line the whole way, never wrapping as the box passes through.
  expect(Math.max(...heights)).toBeLessThan(Math.min(...heights) * 1.3)
  await vi.waitFor(() => expect(button).not.toHaveAttribute('data-loader-leaving'))
  expect(spinner().getAnimations().length).toBe(0)
})

test('inline loader with loading="auto": the label slides aside when the click starts loading', async () => {
  await render(() =>
    h(
      Button,
      {
        loading: 'auto',
        loader: 'inline',
        variant: 'secondary',
        onClick: () => new Promise((resolve) => setTimeout(resolve, 400)),
      },
      { default: ({ loading }: { loading: boolean }) => (loading ? 'Saving…' : 'Save as draft') },
    ),
  )
  await sleep(200)
  const button = document.querySelector<HTMLElement>('.ui-button')!
  const left = () => button.querySelector('.ui-button-label')!.getBoundingClientRect().left
  const start = left()
  const lefts: number[] = []
  button.click()
  await new Promise<void>((done) => {
    const t0 = performance.now()
    const tick = () => {
      lefts.push(left())
      if (performance.now() - t0 < 250) requestAnimationFrame(tick)
      else done()
    }
    tick()
  })
  const end = lefts.at(-1)!
  expect(Math.abs(end - start)).toBeGreaterThan(5)
  // Somewhere on its way, not already there in the first frames.
  expect(lefts.some((x) => Math.abs(x - start) > 2 && Math.abs(x - end) > 2)).toBe(true)
})

test('inline loader: a press duration written in seconds (as a minified stylesheet does) still animates', async () => {
  const loading = shallowRef(false)
  await render(() =>
    h(
      Button,
      { loading: loading.value, loader: 'inline', style: { '--ui-duration-press': '.16s' } },
      () => (loading.value ? 'Saving…' : 'Save as draft'),
    ),
  )
  await sleep(100)
  const button = document.querySelector<HTMLElement>('.ui-button')!
  loading.value = true
  await vi.waitFor(() => {
    const widthRun = button
      .getAnimations()
      .find((a) => 'width' in (a.effect as KeyframeEffect).getKeyframes()[0]!)
    expect(widthRun?.effect?.getComputedTiming().duration).toBe(160)
  })
})

test('inline loader: a label in AnimatedText grows the button smoothly, with no jump at the end', async () => {
  const loading = shallowRef(false)
  await render(() =>
    h(Button, { loading: loading.value, loader: 'inline' }, () =>
      h(AnimatedText, { value: loading.value ? 'Publishing…' : 'Publish' }),
    ),
  )
  await sleep(200)
  const button = document.querySelector<HTMLElement>('.ui-button')!
  const widths: number[] = []
  loading.value = true
  await new Promise<void>((done) => {
    const t0 = performance.now()
    const tick = () => {
      widths.push(button.getBoundingClientRect().width)
      if (performance.now() - t0 < 400) requestAnimationFrame(tick)
      else done()
    }
    tick()
  })
  const total = widths.at(-1)! - widths[0]!
  const steps = widths.slice(1).map((w, i) => w - widths[i]!)
  expect(total).toBeGreaterThan(10)
  // No single frame covers most of the way (the old jump came after the ease ended).
  expect(Math.max(...steps)).toBeLessThan(total * 0.6)
})

test('loading keeps focus in the button (aria-disabled, not native disabled) and guards re-entrant clicks', async () => {
  let calls = 0
  const { task, resolve } = deferredTask()
  const wrappedTask = () => {
    calls++
    return task()
  }
  const screen = await render(ButtonFixture, { props: { task: wrappedTask } })
  const button = screen.getByRole('button')

  await clickAndFocus(button.element())
  expect(calls).toBe(1)
  await expect.element(button).toHaveAttribute('aria-disabled', 'true')
  // Native disabled would silently steal focus — this must NOT happen.
  expect(document.activeElement).toBe(button.element())
  expect((button.element() as HTMLButtonElement).disabled).toBe(false)

  // A second click while loading must be a no-op, not a second run. Dispatch
  // at the DOM level directly — Playwright's own `.click()` refuses to click
  // an aria-disabled element at all (its actionability check treats
  // aria-disabled like native disabled), which would make this assertion
  // trivially true for the wrong reason. The guard this proves is
  // onRootClick's own `isLoading` check, for any input path that isn't
  // gated by that same actionability heuristic.
  button.element().dispatchEvent(new MouseEvent('click', { bubbles: true }))
  expect(calls).toBe(1)

  resolve()
  await expect.element(button).not.toHaveAttribute('aria-disabled')
})

test('variant, size and disabled render the expected state classes', async () => {
  const { task } = deferredTask()
  const screen = await render(ButtonFixture, {
    props: { task, variant: 'danger', size: 'lg' },
  })
  const button = screen.getByRole('button')
  await expect.element(button).toHaveClass('ui-button--danger')
  await expect.element(button).toHaveClass('ui-button--lg')
  await expect.element(button).toHaveClass('ui-button--loader-overlay')

  // Busy ≠ off: while loading the button keeps full opacity (only `--disabled` dims it)
  await button.click()
  await expect.element(button).toHaveAttribute('aria-busy', 'true')
  const el = document.querySelector<HTMLElement>('.ui-button')!
  expect(getComputedStyle(el).opacity).toBe('1')
})

test('icon-only button is square per size with an expanded hit area', async () => {
  const { default: Button } = await import('../src/components/Button/Button.vue')
  const screen = await render(Button, {
    props: { icon: true, size: 'sm', 'aria-label': 'Add item' },
    slots: { default: '+' },
  })
  const button = screen.getByRole('button')
  await expect.element(button).toHaveClass('ui-button--icon')
  await expect.element(button).toHaveAccessibleName('Add item')

  const el = document.querySelector<HTMLElement>('.ui-button')!
  expect(el.offsetWidth).toBe(el.offsetHeight)
  // sm is 28px visible; the inner layer's ::after extends the hit target to 40px, both ways.
  const inner = el.querySelector('.ui-button-inner')!
  expect(getComputedStyle(inner, '::after').width).toBe('40px')
  expect(getComputedStyle(inner, '::after').height).toBe('40px')
  // A press 5px outside the visible box still lands on the button.
  const box = el.getBoundingClientRect()
  expect(el.contains(document.elementFromPoint(box.right + 5, box.top + box.height / 2))).toBe(true)
  // The root's own ::after is left free for a theme.
  expect(getComputedStyle(el, '::after').content).toBe('none')
})

test('leading/trailing slots set the optical-alignment classes', async () => {
  const { default: Button } = await import('../src/components/Button/Button.vue')
  const screen = await render(Button, {
    slots: { default: 'Next', trailing: '→' },
  })
  const button = screen.getByRole('button')
  await expect.element(button).toHaveClass('ui-button--has-trailing')
  expect(document.querySelector('.ui-button-trailing')).not.toBeNull()
})

test('ui.root accepts an object with class + style, merged onto the root', async () => {
  const { default: Button } = await import('../src/components/Button/Button.vue')
  const screen = await render(Button, {
    props: { ui: { root: { class: 'consumer-root', style: { '--test-prop': '1px' } } } },
    slots: { default: 'Save' },
  })
  const button = screen.getByRole('button')
  await expect.element(button).toHaveClass('consumer-root')
  await expect.element(button).toHaveClass('ui-button')
  expect(getComputedStyle(button.element()).getPropertyValue('--test-prop').trim()).toBe('1px')
})

test('ui prop still accepts a plain class string (back-compat)', async () => {
  const { default: Button } = await import('../src/components/Button/Button.vue')
  const screen = await render(Button, {
    props: { ui: { root: 'plain-string-class' } },
    slots: { default: 'Save' },
  })
  await expect.element(screen.getByRole('button')).toHaveClass('plain-string-class')
})

test('useAsyncLoading stays true until every overlapping run settles', async () => {
  const { loading, run } = useAsyncLoading()
  let resolveA!: () => void
  let resolveB!: () => void
  const a = run(() => new Promise<void>((r) => (resolveA = r)))
  const b = run(() => new Promise<void>((r) => (resolveB = r)))

  expect(loading.value).toBe(true)
  resolveA()
  await a
  expect(loading.value).toBe(true)
  resolveB()
  await b
  expect(loading.value).toBe(false)
})

test('run() propagates rejections and still clears loading', async () => {
  const failing = () => Promise.reject(new Error('nope'))
  const screen = await render(ButtonFixture, { props: { task: failing } })
  const button = screen.getByRole('button')

  // The fixture fires run() without awaiting; swallow the expected rejection.
  const unhandled = vi.fn()
  window.addEventListener('unhandledrejection', (e) => {
    unhandled()
    e.preventDefault()
  })

  await button.click()
  await expect.element(button).toHaveTextContent('Save')
  await vi.waitFor(() => expect(unhandled).toHaveBeenCalled())
})

test('dark theme: danger keeps a legible label, enabled and disabled', async () => {
  document.documentElement.dataset.theme = 'dark'
  try {
    const screen = await render(Button, {
      props: { variant: 'danger', disabled: true },
      slots: { default: 'Delete' },
    })
    const button = screen.container.querySelector<HTMLElement>('.ui-button')!
    const style = getComputedStyle(button)
    const surface = getComputedStyle(document.documentElement).getPropertyValue('--ui-surface')
    expect(contrast(style.color, style.backgroundColor, surface)).toBeGreaterThanOrEqual(4.5)
    // Disabled opacity applies to fill and label alike; stay within reach of disabled primary (~3:1).
    expect(
      contrast(style.color, style.backgroundColor, surface, Number(style.opacity)),
    ).toBeGreaterThanOrEqual(2.9)
  } finally {
    delete document.documentElement.dataset.theme
  }
})

test.each(['ghost', 'outline', 'secondary'] as const)(
  'a %s toggle button shows its pressed state from aria-pressed alone, unlike a hovered one',
  async (variant) => {
    const { h } = await import('vue')
    const screen = await render(() => [
      h(Button, { variant, 'aria-pressed': false, 'data-testid': 'off' }, () => 'Bold'),
      h(Button, { variant, 'aria-pressed': true, 'data-testid': 'on' }, () => 'Bold'),
    ])
    // The box is painted by the button's ::before layer.
    const bg = (id: string) =>
      getComputedStyle(screen.getByTestId(id).element(), '::before').backgroundColor
    const token = (name: string) => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = `var(${name})`
      document.body.append(probe)
      const value = getComputedStyle(probe).backgroundColor
      probe.remove()
      return value
    }
    expect(bg('on')).not.toBe(bg('off'))
    // Hovering an off button fills it with this; an on button must never look the same.
    expect(bg('on')).not.toBe(token(variant === 'secondary' ? '--ui-muted-hover' : '--ui-muted'))
  },
)

test('a pressed button in a ButtonGroup sits above its neighbours', async () => {
  const { h } = await import('vue')
  const ButtonGroup = (await import('../src/components/ButtonGroup/ButtonGroup.vue')).default
  const screen = await render(() =>
    h(ButtonGroup, null, () => [
      h(Button, { variant: 'outline', 'aria-pressed': false, 'data-testid': 'off' }, () => 'Left'),
      h(Button, { variant: 'outline', 'aria-pressed': true, 'data-testid': 'on' }, () => 'Center'),
    ]),
  )
  const z = (id: string) => getComputedStyle(screen.getByTestId(id).element()).zIndex
  expect(Number(z('on'))).toBeGreaterThan(Number(z('off')) || 0)
})

test('the has-leading class follows a #leading slot added or removed later', async () => {
  const screen = await render(ButtonSlotToggle, { props: { icon: true } })
  const button = () => screen.container.querySelector('.ui-button')!
  expect(button().classList.contains('ui-button--has-leading')).toBe(true)
  await screen.rerender({ icon: false })
  await vi.waitFor(() => expect(button().classList.contains('ui-button--has-leading')).toBe(false))
  await screen.rerender({ icon: true })
  await vi.waitFor(() => expect(button().classList.contains('ui-button--has-leading')).toBe(true))
})

test('the spinner mounts the first time it loads and only turns while loading', async () => {
  const screen = await render(Button, {
    props: { loading: false },
    slots: { default: () => 'Save' },
  })
  const spinner = () => screen.container.querySelector('.ui-loader')
  const running = () =>
    spinner()!
      .getAnimations()
      .filter((a) => a.playState === 'running').length
  expect(spinner()).toBeNull()
  await screen.rerender({ loading: true })
  await vi.waitFor(() => expect(running()).toBeGreaterThan(0))
  await screen.rerender({ loading: false })
  await vi.waitFor(() => expect(running()).toBe(0))
  expect(spinner()).not.toBeNull()
})

test('Button: ui.inner reaches the row that holds the label and icons', async () => {
  const screen = await render(Button, {
    props: { block: true, ui: { inner: { class: 'row-start', style: { flex: '1' } } } },
    slots: { default: () => 'Settings' },
  })
  const inner = screen.container.querySelector<HTMLElement>('.ui-button-inner')!
  expect(inner).toHaveClass('row-start')
  expect(inner.style.flex).toContain('1')
})

// Firefox doesn't make a button `:active` while Space is held.

test.skipIf(server.browser === 'firefox')(
  'Button: motion false keeps it still while pressed, on the button or from a ConfigProvider',
  async () => {
    const screen = await render(() => [
      h(Button, { 'data-testid': 'moves' }, () => 'Moves'),
      h(Button, { 'data-testid': 'still', motion: false }, () => 'Still'),
      h(ConfigProvider, { motion: false }, () => h(Button, { 'data-testid': 'app' }, () => 'App')),
    ])
    const scaleWhilePressed = async (id: string) => {
      const button = screen.getByTestId(id).element() as HTMLElement
      button.focus()
      await userEvent.keyboard('{ >}')
      await sleep(300)
      const scale = getComputedStyle(button.querySelector('.ui-button-inner')!).scale
      await userEvent.keyboard('{/ }')
      return scale
    }
    expect(await scaleWhilePressed('moves')).toBe('0.97')
    expect(screen.getByTestId('still').element()).toHaveAttribute('data-motion', 'off')
    expect(await scaleWhilePressed('still')).toBe('none')
    expect(await scaleWhilePressed('app')).toBe('none')
  },
)

// Firefox doesn't make a button `:active` while Space is held.

test.skipIf(server.browser === 'firefox')(
  'Button: a full-width button presses a few pixels in, not by its width',
  async () => {
    const screen = await render(() =>
      h(Button, { block: true, 'data-testid': 'wide' }, () => 'Wide'),
    )
    const button = screen.getByTestId('wide').element() as HTMLElement
    button.focus()
    await userEvent.keyboard('{ >}')
    await sleep(300)
    const scale = getComputedStyle(button.querySelector('.ui-button-inner')!).scale
    await userEvent.keyboard('{/ }')
    expect(scale).toBe('0.985')
  },
)

// Firefox doesn't make a button `:active` while Space is held.

test.skipIf(server.browser === 'firefox')(
  'Button: pressing goes down on the press curve; letting go rises on the release spring',
  async () => {
    const screen = await render(() => h(Button, { 'data-testid': 'b' }, () => 'Save'))
    const button = screen.getByTestId('b').element() as HTMLElement
    const timing = () =>
      getComputedStyle(button.querySelector('.ui-button-inner')!).transitionTimingFunction
    const release = timing()
    button.focus()
    await userEvent.keyboard('{ >}')
    expect(timing()).not.toBe(release)
    await userEvent.keyboard('{/ }')
    await vi.waitFor(() => expect(timing()).toBe(release))
  },
)

test('Button: as="a" is not underlined; the link variant still underlines on hover', async () => {
  const screen = await render(() => [
    h(Button, { as: 'a', href: '#a', 'data-testid': 'a' }, () => 'Home'),
    h(Button, { as: 'a', href: '#b', variant: 'link', 'data-testid': 'link' }, () => 'Docs'),
  ])
  const line = (id: string) => getComputedStyle(screen.getByTestId(id).element()).textDecorationLine
  expect(line('a')).toBe('none')
  expect(line('link')).toBe('none')
  await screen.getByTestId('link').hover()
  await vi.waitFor(() => expect(line('link')).toBe('underline'))
})

test('Button: an idle button runs no spinner animation; its box is drawn inside the element, border reset or not', async () => {
  const screen = await render(Button, { slots: { default: 'Save' } })
  const button = screen.container.querySelector<HTMLElement>('.ui-button')!
  // Not loaded yet, it has no spinner; once loaded and idle again, it stops (button.test.ts).
  expect(button.querySelector('.ui-loader')?.getAnimations().length ?? 0).toBe(0)
  const box = getComputedStyle(button, '::before')
  expect([box.top, box.left, box.bottom]).toEqual(['0px', '0px', '0px'])
  // Firefox rounds a pseudo-element's width to a whole pixel.
  expect(Number.parseFloat(box.width)).toBeLessThan(button.getBoundingClientRect().width + 1)
  expect(getComputedStyle(button).borderTopWidth).toBe('0px')
  // Same height as an md Input next to it.
  const input = await render(Input)
  expect(button.getBoundingClientRect().height).toBe(
    input.container.querySelector('.ui-input')!.getBoundingClientRect().height,
  )
})

test('a button that has never loaded keeps no loader box, so long lists of buttons stay cheap', async () => {
  const { task } = deferredTask()
  const screen = await render(ButtonFixture, { props: { task, staticLabel: true } })
  expect(getComputedStyle(loader()).display).toBe('none')
  await screen.getByRole('button').click()
  await vi.waitFor(() => expect(getComputedStyle(loader()).opacity).toBe('1'))
})

test('an icon in the label sits on the button’s centre line, not on the text baseline', async () => {
  const icon = (size = '1em') =>
    h('svg', { width: size, height: size, viewBox: '0 0 16 16', 'data-testid': 'icon' }, [
      h('rect', { width: 16, height: 16 }),
    ])
  // A page's reset (Tailwind's preflight, in its base layer) makes svg a block: centred either way.
  for (const reset of ['', '@layer base { svg { display: block } }']) {
    const style = document.head.appendChild(document.createElement('style'))
    style.textContent = reset
    const screen = await render(() =>
      h('div', { style: 'display: grid; justify-items: start; gap: 8px; font-size: 14px' }, [
        h(Button, { 'data-testid': 'text' }, () => [icon(), ' Star']),
        h(Button, { 'data-testid': 'only' }, () => [icon(), icon()]),
        h(Button, { 'data-testid': 'large' }, () => [icon('20px'), ' Star']),
        h(Button, { 'data-testid': 'iconbtn', icon: true, 'aria-label': 'Inbox' }, () =>
          icon('16px'),
        ),
      ]),
    )
    try {
      for (const id of ['text', 'only', 'large', 'iconbtn']) {
        const button = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
        const svg = document
          .querySelector(`[data-testid="${id}"] [data-testid="icon"]`)!
          .getBoundingClientRect()
        const off = svg.top + svg.height / 2 - (button.top + button.height / 2)
        expect(Math.abs(off), `${id} ${reset}`).toBeLessThanOrEqual(0.25)
      }
      // The text stays on the icon's line.
      const text = document.querySelector('[data-testid="text"]')!.getBoundingClientRect()
      expect(text.height, reset).toBeLessThan(40)
    } finally {
      await screen.unmount()
      style.remove()
    }
  }
})

test('a #leading icon with no label sits in the button’s centre', async () => {
  const icon = () => h('svg', { width: '1em', height: '1em', 'data-testid': 'lead' })
  const screen = await render(() =>
    h(Button, { 'aria-label': 'Chat', 'data-testid': 'lone' }, { leading: icon }),
  )
  try {
    const button = document.querySelector('[data-testid="lone"]')!.getBoundingClientRect()
    const svg = document.querySelector('[data-testid="lead"]')!.getBoundingClientRect()
    const off = svg.left + svg.width / 2 - (button.left + button.width / 2)
    expect(Math.abs(off)).toBeLessThanOrEqual(0.5)
  } finally {
    await screen.unmount()
  }
})

test('an Avatar in the label sits on the button’s centre line, like an icon', async () => {
  const Avatar = (await import('../src/components/Avatar/Avatar.vue')).default
  const screen = await render(() =>
    h('div', { style: 'display: flex; gap: 8px; font-size: 14px' }, [
      h(Button, { variant: 'ghost', 'aria-label': 'Me', 'data-testid': 'me' }, () =>
        h(Avatar, { name: 'Alex Morgan', size: 'sm', 'data-testid': 'av' }),
      ),
      h(Button, { 'data-testid': 'named' }, () => [
        h(Avatar, { name: 'Sam Taylor', size: 'sm', 'data-testid': 'av2' }),
        ' Sam',
      ]),
    ]),
  )
  try {
    for (const [btn, av] of [
      ['me', 'av'],
      ['named', 'av2'],
    ]) {
      const b = document.querySelector(`[data-testid="${btn}"]`)!.getBoundingClientRect()
      const a = document.querySelector(`[data-testid="${av}"]`)!.getBoundingClientRect()
      const off = a.top + a.height / 2 - (b.top + b.height / 2)
      expect(Math.abs(off), btn).toBeLessThanOrEqual(0.5)
    }
  } finally {
    await screen.unmount()
  }
})

test('a label with an icon in it still truncates, under an svg reset too', async () => {
  for (const reset of ['', '@layer base { svg { display: block; vertical-align: top } }']) {
    const style = document.head.appendChild(document.createElement('style'))
    style.textContent = reset
    const screen = await render(() =>
      h(
        Button,
        { 'data-testid': 'long', style: 'max-inline-size: 120px', class: 'truncate-me' },
        () => [
          h('svg', { width: '1em', height: '1em', 'data-testid': 'long-icon' }),
          ' A label far too long for its button',
        ],
      ),
    )
    const css = document.head.appendChild(document.createElement('style'))
    css.textContent =
      '.truncate-me { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }'
    try {
      const button = document.querySelector<HTMLElement>('[data-testid="long"]')!
      const label = button.querySelector<HTMLElement>('.ui-button-label')!
      expect(button.getBoundingClientRect().width, reset).toBeLessThanOrEqual(120)
      // An ellipsis is drawn: the button looks different from the same text clipped.
      const shot = () => page.screenshot({ element: button, base64: true, save: false })
      const withEllipsis = await shot()
      button.style.textOverflow = 'clip'
      const clipped = await shot()
      button.style.textOverflow = ''
      expect(withEllipsis, reset).not.toBe(clipped)
      // Icon and text share one line.
      const icon = button.querySelector('[data-testid="long-icon"]')!.getBoundingClientRect()
      expect(icon.bottom, reset).toBeGreaterThan(label.getBoundingClientRect().top)
      expect(label.getBoundingClientRect().height, reset).toBeLessThan(30)
    } finally {
      await screen.unmount()
      style.remove()
      css.remove()
    }
  }
})

test('an icon in the label can still be hidden: by a class, v-show, hidden or a utility layer', async () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.textContent =
    // Tailwind v4's preflight, in its base layer, with its own rule for `hidden`.
    "@layer base { svg { display: block } [hidden]:where(:not([hidden='until-found'])) { display: none !important } } .gone { display: none } @layer utilities { .tw-hidden { display: none } }"
  const svg = (attrs: Record<string, unknown>) =>
    h('svg', { width: 16, height: 16, 'data-testid': 'hide', ...attrs })
  const screen = await render(() =>
    h('div', [
      h(Button, () => [svg({ class: 'gone' }), 'A']),
      h(Button, () => [withDirectives(svg({}), [[vShow, false]]), 'B']),
      h(Button, () => [svg({ hidden: true }), 'C']),
      h(Button, () => [svg({ class: 'tw-hidden' }), 'D']),
    ]),
  )
  try {
    for (const icon of document.querySelectorAll('[data-testid="hide"]'))
      expect(getComputedStyle(icon).display, icon.outerHTML).toBe('none')
  } finally {
    await screen.unmount()
    style.remove()
  }
})

test.each(['ltr', 'rtl'])(
  'a small icon button reaches past its edges evenly in %s',
  async (dir) => {
    const screen = await render(Button, {
      props: { icon: true, size: 'sm' },
      attrs: { 'aria-label': 'Add' },
      container: Object.assign(document.body.appendChild(document.createElement('div')), {
        dir,
        style: 'padding: 40px',
      }),
    })
    const button = screen.container.querySelector('button')!
    const r = button.getBoundingClientRect()
    const y = r.top + r.height / 2
    for (const x of [r.left - 4, r.right + 4])
      expect(button.contains(document.elementFromPoint(x, y))).toBe(true)
  },
)

test('a plain label renders no loader or content box; icons, loading or a themed content part bring them', async () => {
  const shape = async (
    props: Record<string, unknown>,
    slots: Record<string, () => unknown> = {},
  ) => {
    const screen = await render(() => h(Button, props, { default: () => 'Save', ...slots }))
    const el = screen.container.querySelector('.ui-button')!
    const out = {
      loader: !!el.querySelector('.ui-button-loader'),
      content: !!el.querySelector('.ui-button-content'),
      label: el.querySelector('.ui-button-label')?.parentElement?.className,
    }
    screen.unmount()
    return out
  }
  expect(await shape({})).toEqual({ loader: false, content: false, label: 'ui-button-inner' })
  expect(await shape({ icon: true, 'aria-label': 'Save' })).toEqual({
    loader: false,
    content: false,
    label: 'ui-button-inner',
  })
  const full = { loader: true, content: true, label: 'ui-button-content' }
  expect(await shape({ loading: false })).toEqual(full)
  expect(await shape({ ui: { content: 'mine' } })).toEqual({
    ...full,
    label: 'ui-button-content mine',
  })
  expect(await shape({}, { leading: () => '+' })).toEqual(full)
  expect(await shape({}, { trailing: () => '→' })).toEqual(full)
})

test('an attribute the button sets itself replaces yours, and is left off when it comes out unset', async () => {
  const screen = await render(Button, {
    attrs: { 'aria-busy': 'true', 'data-x': '1' },
    slots: { default: 'Save' },
  })
  const button = screen.container.querySelector('button')!
  expect(button.hasAttribute('aria-busy')).toBe(false)
  expect(button.getAttribute('data-x')).toBe('1')
})
