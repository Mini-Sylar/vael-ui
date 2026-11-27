// The loader wrapper is always mounted and crossfades via CSS, so visibility
// assertions need the real stylesheet.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { useAsyncLoading } from '../src/composables/useAsyncLoading'
import ButtonFixture from './fixtures/ButtonFixture.vue'
import ButtonSlotToggle from './fixtures/ButtonSlotToggle.vue'
import { contrast } from './utils/contrast'
import Button from '../src/components/Button/Button.vue'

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

test('loading keeps focus in the button (aria-disabled, not native disabled) and guards re-entrant clicks', async () => {
  let calls = 0
  const { task, resolve } = deferredTask()
  const wrappedTask = () => {
    calls++
    return task()
  }
  const screen = await render(ButtonFixture, { props: { task: wrappedTask } })
  const button = screen.getByRole('button')

  button.element().focus()
  await button.click()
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
  // sm is 28px visible; the ::after pseudo must extend the hit target to 40px
  expect(getComputedStyle(el, '::after').width).toBe('40px')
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
