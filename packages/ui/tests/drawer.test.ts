// Real layout matters here (edge anchoring, overlay hit-testing), so load the CSS
import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import DrawerFixture from './fixtures/DrawerFixture.vue'
import { h } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('position="right" renders a full-height panel anchored to the right edge, modal by default', async () => {
  const screen = await render(DrawerFixture, { props: { position: 'right' } })
  await screen.getByTestId('trigger-modal').click()
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog--right')).not.toBeNull())
  await expect.element(page.getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
  expect(document.querySelector('.ui-dialog-overlay')).not.toBeNull()
  const panel = document.querySelector<HTMLElement>('.ui-dialog--right .ui-dialog-panel')!
  const rect = panel.getBoundingClientRect()
  expect(rect.height).toBeCloseTo(window.innerHeight, 0)
  expect(rect.right).toBeCloseTo(window.innerWidth, 0)
})

test('position="left" renders a full-height panel anchored to the left edge', async () => {
  const screen = await render(DrawerFixture, { props: { position: 'left' } })
  await screen.getByTestId('trigger-modal').click()
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog--left')).not.toBeNull())
  const panel = document.querySelector<HTMLElement>('.ui-dialog--left .ui-dialog-panel')!
  const rect = panel.getBoundingClientRect()
  expect(rect.height).toBeCloseTo(window.innerHeight, 0)
  expect(rect.left).toBeCloseTo(0, 0)
})

test('modal=false renders no overlay, does not lock scroll, takes focus on open, and leaves the page clickable', async () => {
  const screen = await render(DrawerFixture)
  await screen.getByTestId('trigger-pinned').click()
  await expect.element(screen.getByTestId('pinned-state')).toHaveTextContent('open')

  expect(document.querySelector('.ui-dialog-overlay')).toBeNull()
  expect(document.body.style.overflow).toBe('')
  // Focus moves in, as for any dialog; only the trap and the inert page are modal-only.
  await vi.waitFor(() =>
    expect(document.querySelector('.ui-dialog-panel')!.contains(document.activeElement)).toBe(true),
  )

  await screen.getByTestId('outside').click()
  await expect.element(screen.getByTestId('outside-clicks')).toHaveTextContent('1')

  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('pinned-state')).toHaveTextContent('closed')
})

test('a bottom drawer sits on the viewport edge, with or without flush', async () => {
  const { h } = await import('vue')
  const { default: Drawer } = await import('../src/components/Drawer/Drawer.vue')
  await render({
    render: () => [
      h(Drawer, { open: true, side: 'bottom', title: 'Flush', flush: true }),
      h(Drawer, { open: true, side: 'bottom', title: 'Plain', modal: false }),
    ],
  })
  await vi.waitFor(() => expect(document.querySelectorAll('.ui-dialog-panel').length).toBe(2))
  for (const panel of document.querySelectorAll<HTMLElement>('.ui-dialog-panel'))
    await vi.waitFor(() =>
      expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0),
    )
})

test('Drawer forwards the overlay as overlayEl', async () => {
  const { h, ref } = await import('vue')
  const { default: Drawer } = await import('../src/components/Drawer/Drawer.vue')
  const drawer = ref<InstanceType<typeof Drawer> | null>(null)
  await render({ render: () => h(Drawer, { ref: drawer, open: true, title: 'Overlay' }) })
  await vi.waitFor(() => expect(drawer.value?.overlayEl).toBeInstanceOf(HTMLElement))
  expect(drawer.value!.overlayEl).toBe(document.querySelector('.ui-dialog-overlay'))
})

test('a closing drawer lets taps through to the page under it while it slides away', async () => {
  // The exit is what this is about, so <Transition> runs for real.
  const screen = await render(DrawerFixture, {
    props: { position: 'left' },
    global: { stubs: { transition: false } },
  })
  await screen.getByTestId('trigger-modal').click()
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog--left')).not.toBeNull())
  await new Promise((r) => setTimeout(r, 400))
  const outside = document.querySelector<HTMLElement>('[data-testid="outside"]')!
  const box = outside.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  // Open, the drawer is what's under that point.
  expect(document.elementFromPoint(x, y)?.closest('.ui-dialog')).not.toBeNull()
  // Hit-test the moment the exit starts: the click's round trip can outlast the
  // whole slide on a slow runner, so checking after it returns would race.
  let hitWhileLeaving: Element | null | undefined
  const watch = new MutationObserver(() => {
    if (hitWhileLeaving === undefined && document.querySelector('.ui-dialog[data-ui-leaving]'))
      hitWhileLeaving = document.elementFromPoint(x, y)
  })
  watch.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['data-ui-leaving'],
  })
  await screen.getByTestId('done').click()
  await vi.waitFor(() => expect(hitWhileLeaving).not.toBeUndefined())
  watch.disconnect()
  // Still on screen and leaving, yet the button under it is what a tap would hit.
  expect(hitWhileLeaving).toBe(outside)
})

test('a drawer leaves on a spring from rest, its backdrop on the same curve', async () => {
  const screen = await render(DrawerFixture, {
    props: { position: 'right' },
    global: { stubs: { transition: false } },
  })
  await screen.getByTestId('trigger-modal').click()
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog--right')).not.toBeNull())
  await new Promise((r) => setTimeout(r, 700))
  const panel = document.querySelector<HTMLElement>('.ui-dialog--right .ui-dialog-panel')!
  const overlay = document.querySelector<HTMLElement>('.ui-dialog-overlay')!
  const timingOf = (el: HTMLElement, prop: string) =>
    new RegExp(`${prop} (\\d+ms (?:[a-z-]+\\([^)]*\\)|[^ ,]+))`).exec(el.style.transition)?.[1] ??
    ''
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(timingOf(panel, 'translate')).toMatch(/^\d+ms linear\(/))
  // Below a straight line at its first sample: it starts from rest, it isn't thrown.
  // WebKit leaves out each stop's place when they're evenly spaced: then it's its index.
  const stops = /linear\(([^)]*)\)/.exec(timingOf(panel, 'translate'))![1]!.split(',')
  const [value, at] = stops[1]!.trim().split(' ')
  const share = at ? Number.parseFloat(at) / 100 : 1 / (stops.length - 1)
  expect(Number(value) / share).toBeLessThan(1)
  expect(timingOf(overlay, 'opacity')).toBe(timingOf(panel, 'translate'))
})

// The peak of a close's `linear()` curve: past 1 when the spring overshoots.
async function closePeak(provider: Record<string, unknown> | undefined, motion?: unknown) {
  const drawer = () =>
    h(Dialog as never, { open: true, position: 'right', 'aria-label': 'Drawer', motion }, () => 'x')
  const screen = await render(
    { setup: () => () => (provider ? h(ConfigProvider, provider, drawer) : drawer()) },
    { global: { stubs: { transition: false } } },
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog--right')).not.toBeNull())
  await sleep(700)
  const panel = document.querySelector<HTMLElement>('.ui-dialog--right .ui-dialog-panel')!
  await userEvent.keyboard('{Escape}')
  let curve = ''
  await vi.waitFor(() => {
    curve = /translate \d+ms linear\(([^)]*)\)/.exec(panel.style.transition)?.[1] ?? ''
    expect(curve).not.toBe('')
  })
  await screen.unmount()
  return Math.max(...curve.split(',').map((stop) => Number.parseFloat(stop.trim())))
}

test('Drawer: the close follows motion.spring, yours or the ConfigProvider’s, else the fling', async () => {
  const bouncy = { damping: 0.3, response: 0.4 }
  expect(await closePeak(undefined)).toBeLessThanOrEqual(1)
  expect(await closePeak(undefined, { spring: bouncy })).toBeGreaterThan(1)
  expect(await closePeak({ motion: { spring: bouncy } })).toBeGreaterThan(1)
})
