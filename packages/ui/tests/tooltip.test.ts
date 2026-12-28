import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { effectScope, shallowRef, h, withDirectives } from 'vue'
import TooltipFixture from './fixtures/TooltipFixture.vue'
import TooltipHostFixture from './fixtures/TooltipHostFixture.vue'
import TooltipInDialogFixture from './fixtures/TooltipInDialogFixture.vue'
import { __resetTooltipWarmth } from '../src/composables/useTooltip'
import { vTooltipVapor, vTooltip } from '../src/directives/vTooltip'
import TooltipHost from '../src/components/TooltipHost/TooltipHost.vue'
import Tooltip from '../src/components/Tooltip/Tooltip.vue'
import { tab } from './utils/keys'

beforeEach(() => {
  __resetTooltipWarmth()
  // Teleported positioners can outlive a fixture torn down mid-transition.
  for (const el of document.querySelectorAll('.ui-tooltip-positioner')) el.remove()
})

test('cold open waits for the delay; leave hides after the grace period', async () => {
  const screen = await render(TooltipFixture)
  const trigger = screen.getByTestId('trigger-a')

  // When the pointer came in and when the tooltip appeared, both stamped in the page: the hover
  // command's own round trip can outlast the 120ms delay on a busy runner, so a check after it
  // can't tell a wait from none.
  let entered = 0
  let shown = 0
  trigger.element().addEventListener('pointerover', () => (entered ||= performance.now()), {
    capture: true,
  })
  const watch = new MutationObserver(() => {
    if (!shown && document.querySelector('[data-testid="tip-a"]')) shown = performance.now()
  })
  watch.observe(document.body, { childList: true, subtree: true })
  await trigger.hover()
  await expect.element(screen.getByTestId('tip-a')).toBeVisible()
  watch.disconnect()
  expect(entered).toBeGreaterThan(0)
  // The open delay, less a little timer slack.
  expect(shown - entered).toBeGreaterThanOrEqual(110)

  await vi.waitFor(() => {
    expect(trigger.element().getAttribute('aria-describedby')).toBeTruthy()
  })

  await screen.getByTestId('plain').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('[data-testid="tip-a"]')).toBeNull()
  })
  expect(trigger.element().getAttribute('aria-describedby')).toBeNull()
})

test('warm group: the next tooltip opens instantly with data-instant', async () => {
  const screen = await render(TooltipFixture)

  await screen.getByTestId('trigger-a').hover()
  await expect.element(screen.getByTestId('tip-a')).toBeVisible()

  await screen.getByTestId('trigger-b').hover()
  // No 120ms delay: visible within one poll tick
  await vi.waitFor(
    () => {
      expect(document.querySelector('[data-testid="tip-b"]')).not.toBeNull()
    },
    { timeout: 60 },
  )
  const positioner = document
    .querySelector('[data-testid="tip-b"]')!
    .closest<HTMLElement>('.ui-tooltip-positioner')!
  expect(positioner.dataset.instant).toBe('true')
})

test('warm group: a tooltip that opened at once still fades out when the pointer leaves', async () => {
  // The real Transition: the default stub skips the leave.
  const screen = await render(TooltipFixture, { global: { stubs: { transition: false } } })
  await screen.getByTestId('trigger-a').hover()
  await expect.element(screen.getByTestId('tip-a')).toBeVisible()
  await screen.getByTestId('trigger-b').hover()
  await expect.element(screen.getByTestId('tip-b')).toBeVisible()
  const positioner = document
    .querySelector('[data-testid="tip-b"]')!
    .closest<HTMLElement>('.ui-tooltip-positioner')!
  expect(positioner.dataset.instant).toBe('true')

  // How it leaves, read the moment the leave starts: a fade has no data-instant.
  let leftInstant: string | undefined = 'unseen'
  const watch = new MutationObserver(() => {
    if (leftInstant === 'unseen' && positioner.classList.contains('ui-tooltip-leave-active'))
      leftInstant = positioner.dataset.instant
  })
  watch.observe(positioner, { attributes: true })
  await screen.getByTestId('plain').hover()
  await vi.waitFor(() => expect(leftInstant).not.toBe('unseen'))
  watch.disconnect()
  expect(leftInstant).toBeUndefined()
})

test('keyboard focus shows immediately; Escape hides', async () => {
  const screen = await render(TooltipFixture)
  // Listeners attach reactively post-mount — tabbing immediately can race them.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

  // Focus can start anywhere depending on prior tests — tab until the trigger.
  const trigger = screen.getByTestId('trigger-a').element()
  for (let i = 0; i < 8 && document.activeElement !== trigger; i++) {
    await tab()
  }
  expect(document.activeElement).toBe(trigger)
  await vi.waitFor(
    () => {
      expect(document.querySelector('[data-testid="tip-a"]')).not.toBeNull()
    },
    { timeout: 100 },
  )

  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => {
    expect(document.querySelector('[data-testid="tip-a"]')).toBeNull()
  })
})

test('slot trigger path: hover on a Button inside #trigger opens the tooltip', async () => {
  const screen = await render(TooltipFixture)
  await screen.getByTestId('trigger-slot').hover()
  await expect.element(screen.getByTestId('tip-slot')).toBeVisible()
})

test('v-tooltip + TooltipHost: delegation shows string content and side modifier applies', async () => {
  const screen = await render(TooltipHostFixture)

  await screen.getByTestId('host-a').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent).toContain(
      'Saved via directive',
    )
  })

  await screen.getByTestId('host-b').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent).toContain('Right side')
  })
  await vi.waitFor(() => {
    expect(document.querySelector<HTMLElement>('.ui-tooltip-positioner')?.dataset.side).toBe(
      'right',
    )
  })
})

test('v-tooltip="undefined" renders no tooltip, and toggling to a real value later starts one', async () => {
  const screen = await render(TooltipHostFixture)
  const target = document.querySelector<HTMLElement>('[data-testid="host-conditional"]')!

  // No hint bound yet: no directive attribute, no hover-triggered panel.
  expect(target.hasAttribute('data-ui-tooltip')).toBe(false)
  await screen.getByTestId('host-conditional').hover()
  // Real wait: outlasts the 120ms open delay.
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(document.querySelector('.ui-tooltip-panel')).toBeNull()

  await screen.getByTestId('toggle-conditional-hint').click()
  expect(target.hasAttribute('data-ui-tooltip')).toBe(true)
  await screen.getByTestId('host-conditional').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent).toContain('Now has a hint')
  })

  // Toggling back off tears the target down again, not just hides content.
  await screen.getByTestId('toggle-conditional-hint').click()
  expect(target.hasAttribute('data-ui-tooltip')).toBe(false)
})

test('v-tooltip on a Button anchors to the real button, not a badge wrapper', async () => {
  const screen = await render(TooltipHostFixture)

  // A badge-less Button has no `.ui-button-badge-wrapper` at all (see
  // Button.vue's own comment — an unconditional wrapper broke Vue's
  // "parent scoped styles reach the child root" mechanism), so the
  // directive's target IS the component's real root: the measurable
  // <button> itself, confirmed by the absence of any wrapper ancestor.
  const target = document.querySelector<HTMLElement>('[data-testid="host-component"]')!
  expect(target.tagName).toBe('BUTTON')
  expect(target.hasAttribute('data-ui-tooltip')).toBe(true)
  expect(target.closest('.ui-button-badge-wrapper')).toBeNull()

  await screen.getByTestId('host-component').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent).toContain('On a component')
  })
  const positioner = document.querySelector<HTMLElement>('.ui-tooltip-positioner')!
  const tooltipRect = positioner.getBoundingClientRect()
  const buttonRect = target.getBoundingClientRect()
  // Anchored near the trigger, not clamped to the page's top-left corner
  expect(Math.abs(tooltipRect.left - buttonRect.left)).toBeLessThan(buttonRect.width + 40)
  expect(Math.abs(tooltipRect.top - buttonRect.top)).toBeLessThan(buttonRect.height + 40)
})

test("Tooltip adds its id to the trigger's aria-describedby without dropping the consumer's own ids", async () => {
  const screen = await render(TooltipFixture)
  const trigger = screen.getByTestId('trigger-desc')

  await trigger.hover()
  await expect.element(screen.getByTestId('tip-desc')).toBeVisible()
  const tipId = document.querySelector('[data-testid="tip-desc"]')!.closest('[role="tooltip"]')!.id
  await vi.waitFor(() => {
    expect(trigger.element().getAttribute('aria-describedby')?.split(' ')).toEqual([
      'field-error',
      tipId,
    ])
  })

  await screen.getByTestId('plain').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('[data-testid="tip-desc"]')).toBeNull()
  })
  expect(trigger.element().getAttribute('aria-describedby')).toBe('field-error')
})

test("v-tooltip keeps the target's own aria-describedby ids, also when the tooltip moves to another target", async () => {
  const screen = await render(TooltipHostFixture)
  const target = screen.getByTestId('host-desc').element()

  await screen.getByTestId('host-desc').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent).toContain(
      'Has own description',
    )
  })
  const tipId = document.querySelector('.ui-tooltip-panel')!.id
  await vi.waitFor(() => {
    expect(target.getAttribute('aria-describedby')?.split(' ')).toEqual(['hint-id', tipId])
  })

  // Moves while open: the old target gets back exactly its own ids.
  await screen.getByTestId('host-a').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent).toContain(
      'Saved via directive',
    )
  })
  expect(target.getAttribute('aria-describedby')).toBe('hint-id')
})

test('v-tooltip content that changes while visible updates the open tooltip', async () => {
  const screen = await render(TooltipHostFixture)

  await screen.getByTestId('host-copy').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent?.trim()).toBe('Copy')
  })
  // Programmatic click: a real one would count as a press and close the tooltip.
  const copy = screen.getByTestId('host-copy').element() as HTMLElement
  copy.click()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent?.trim()).toBe('Copied!')
  })
})

test('vTooltipVapor content that changes while visible updates the open tooltip', async () => {
  const screen = await render(TooltipHostFixture)
  const label = shallowRef('Copy')
  const el = document.createElement('button')
  el.textContent = 'Vapor copy'
  el.dataset.testid = 'vapor-copy'
  screen.container.append(el)
  const scope = effectScope()
  scope.run(() => vTooltipVapor(el, () => label.value))

  await screen.getByTestId('vapor-copy').hover()
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent?.trim()).toBe('Copy')
  })
  label.value = 'Copied!'
  await vi.waitFor(() => {
    expect(document.querySelector('.ui-tooltip-panel')?.textContent?.trim()).toBe('Copied!')
  })
  scope.stop()
})

test('Escape on a focus-opened tooltip inside a Dialog closes only the tooltip', async () => {
  const screen = await render(TooltipInDialogFixture)
  const inner = screen.getByTestId('inner')
  await expect.element(inner).toBeVisible()
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

  // The dialog opens on Save without a ring; Tab away and back for a keyboard focus.
  await tab()
  for (let i = 0; i < 8 && document.activeElement !== inner.element(); i++) {
    await tab({ shift: true })
  }
  expect(document.activeElement).toBe(inner.element())
  await expect.element(screen.getByTestId('tip-inner')).toBeVisible()

  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => {
    expect(document.querySelector('[data-testid="tip-inner"]')).toBeNull()
  })
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.getByTestId('dialog-open').element().textContent).toBe('true')

  // A second Escape, with no tooltip showing, still closes the Dialog.
  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('dialog-open')).toHaveTextContent('false')
})

test('a touch long-press shows the tooltip and swallows the click that follows the release', async () => {
  const screen = await render(TooltipFixture)
  const trigger = screen.getByTestId('trigger-a').element() as HTMLElement
  const clicks = vi.fn()
  trigger.addEventListener('click', clicks)
  const touch = { pointerType: 'touch', pointerId: 7, bubbles: true, isPrimary: true }

  trigger.dispatchEvent(new PointerEvent('pointerdown', touch))
  // A long press fires after 500ms of holding still: that elapsed time is the behaviour under test.
  await new Promise((resolve) => setTimeout(resolve, 550))
  await expect.element(screen.getByTestId('tip-a')).toBeVisible()

  trigger.dispatchEvent(new PointerEvent('pointerup', touch))
  trigger.click()
  expect(clicks).not.toHaveBeenCalled()
})

test('a long-press with no click after it (Android) leaves the next tap working', async () => {
  const screen = await render(TooltipFixture)
  const trigger = screen.getByTestId('trigger-a').element() as HTMLElement
  const clicks = vi.fn()
  trigger.addEventListener('click', clicks)
  const touch = { pointerType: 'touch', pointerId: 7, bubbles: true, isPrimary: true }

  trigger.dispatchEvent(new PointerEvent('pointerdown', touch))
  await new Promise((resolve) => setTimeout(resolve, 550))
  await expect.element(screen.getByTestId('tip-a')).toBeVisible()
  // Android sends no click after a long press.
  trigger.dispatchEvent(new PointerEvent('pointerup', touch))

  // The next tap is a new gesture and must land.
  trigger.dispatchEvent(new PointerEvent('pointerdown', { ...touch, pointerId: 8 }))
  trigger.dispatchEvent(new PointerEvent('pointerup', { ...touch, pointerId: 8 }))
  trigger.click()
  expect(clicks).toHaveBeenCalledTimes(1)
})

test('a touch that moves away before the long press fires is a scroll, not a long press', async () => {
  const screen = await render(TooltipFixture)
  const trigger = screen.getByTestId('trigger-a').element() as HTMLElement
  const touch = { pointerType: 'touch', pointerId: 9, bubbles: true, isPrimary: true }
  trigger.dispatchEvent(new PointerEvent('pointerdown', { ...touch, clientX: 10, clientY: 10 }))
  trigger.dispatchEvent(new PointerEvent('pointermove', { ...touch, clientX: 10, clientY: 30 }))
  await new Promise((resolve) => setTimeout(resolve, 550))
  const tip = screen.getByTestId('tip-a').query() as HTMLElement | null
  expect(tip === null || tip.checkVisibility() === false).toBe(true)
})

test('a glide lays the positioner out once, at its destination, and moves it with translate only', async () => {
  const screen = await render(TooltipHostFixture)
  // Room on the left, so the first tooltip isn't held at the window's edge.
  screen.container.style.paddingLeft = '200px'
  await screen.getByTestId('host-a').hover()
  await vi.waitFor(() => expect(document.querySelector('.ui-tooltip-positioner')).not.toBeNull())
  const positioner = document.querySelector<HTMLElement>('.ui-tooltip-positioner')!
  await vi.waitFor(() => expect(positioner.hasAttribute('data-traveling')).toBe(false))
  const from = positioner.getBoundingClientRect().left
  await screen.getByTestId('host-component').hover()
  await vi.waitFor(() => expect(positioner.hasAttribute('data-traveling')).toBe(true))
  const layoutLeft = positioner.style.left
  const lefts = new Set<string>()
  let frames = 0
  while (positioner.hasAttribute('data-traveling') && frames++ < 60) {
    lefts.add(positioner.style.left)
    await new Promise((r) => requestAnimationFrame(r))
  }
  // Layout never changed under the glide; the whole move was the translate.
  expect([...lefts]).toEqual([layoutLeft])
  expect(positioner.style.left).toBe(layoutLeft)
  expect(positioner.style.translate).toBe('')
  expect(positioner.getBoundingClientRect().left).not.toBe(from)
})

test('a tooltip rests on whole device pixels', async () => {
  const screen = await render(TooltipHostFixture)
  await screen.getByTestId('host-a').hover()
  await vi.waitFor(() => expect(document.querySelector('.ui-tooltip-positioner')).not.toBeNull())
  const positioner = document.querySelector<HTMLElement>('.ui-tooltip-positioner')!
  const dpr = window.devicePixelRatio || 1
  for (const value of [positioner.style.left, positioner.style.top]) {
    const device = Number.parseFloat(value) * dpr
    expect(Math.abs(device - Math.round(device))).toBeLessThan(0.001)
  }
})

test('the panel itself is never scaled: the box layer scales in while the text stays put', async () => {
  // The default render stubs <Transition>; the open animation needs the real one.
  const screen = await render(TooltipHostFixture, { global: { stubs: { transition: false } } })
  await screen.getByTestId('host-a').hover()
  let panel: HTMLElement | null = null
  for (let i = 0; i < 120 && !panel; i++) {
    await new Promise((r) => requestAnimationFrame(r))
    panel = document.querySelector<HTMLElement>('.ui-tooltip-panel')
  }
  expect(panel).not.toBeNull()
  const layerScales = new Set<string>()
  for (let i = 0; i < 8; i++) {
    const panelStyle = getComputedStyle(panel!)
    expect(panelStyle.transform).toBe('none')
    expect(panelStyle.scale).toBe('none')
    layerScales.add(getComputedStyle(panel!, '::before').scale)
    await new Promise((r) => requestAnimationFrame(r))
  }
  // The open animation ran on the layer, not on the panel.
  expect(layerScales.size).toBeGreaterThan(1)
})

test('content that changes size while open morphs the box layer from the old size', async () => {
  const label = shallowRef('Short')
  const screen = await render({
    components: { Tooltip: (await import('../src/components/Tooltip/Tooltip.vue')).default },
    setup: () => ({ label }),
    template: `<div style="padding: 80px"><Tooltip :open-delay="0"><template #trigger="{ setTriggerEl }"><button data-testid="morph-trigger" :ref="(el) => setTriggerEl(el)">T</button></template>{{ label }}</Tooltip></div>`,
  })
  await screen.getByTestId('morph-trigger').hover()
  await vi.waitFor(() => expect(document.querySelector('.ui-tooltip-panel')).not.toBeNull())
  const panel = document.querySelector<HTMLElement>('.ui-tooltip-panel')!
  const positioner = panel.closest<HTMLElement>('.ui-tooltip-positioner')!
  await new Promise((r) => setTimeout(r, 200))
  label.value = 'Now a considerably longer label'
  await vi.waitFor(() => expect(positioner.hasAttribute('data-morphing')).toBe(true))
  const scale = Number.parseFloat(getComputedStyle(panel, '::before').scale)
  expect(scale).toBeLessThan(0.9)
  await vi.waitFor(() => expect(positioner.hasAttribute('data-morphing')).toBe(false))
  expect(getComputedStyle(panel, '::before').scale).toBe('1')
})

test('v-tooltip keys render as Kbd after the text', async () => {
  await render(() => [
    h(TooltipHost as never, { openDelay: 0 }),
    withDirectives(h('button', { class: 'target' }, 'Search'), [
      [vTooltip, { content: 'Search', keys: ['⌘', 'K'] }],
    ]),
  ])
  await userEvent.hover(document.querySelector('.target')!)
  await vi.waitFor(() => {
    const keys = document.querySelectorAll('.ui-tooltip-keys .ui-kbd')
    expect(Array.from(keys, (k) => k.textContent)).toEqual(['⌘', 'K'])
  })
})

test('v-tooltip: a button inside the card closes it, so what it opens is not covered', async () => {
  const clicked = vi.fn()
  const Card = {
    render: () =>
      h('div', [
        h('p', 'Ama Mensah'),
        h('button', { class: 'view', onClick: clicked }, 'View profile'),
      ]),
  }
  const screen = await render({
    render: () =>
      h('div', [
        h(TooltipHost as never, { openDelay: 0, closeDelay: 200 }),
        withDirectives(h('button', { class: 'face' }, 'AM'), [[vTooltip, { content: Card }]]),
      ]),
  })
  const face = screen.container.querySelector<HTMLElement>('.face')!
  await userEvent.hover(face)
  const view = await vi.waitFor(() => {
    const el = document.querySelector<HTMLElement>('.ui-tooltip-panel .view')
    expect(el).not.toBeNull()
    return el!
  })
  await userEvent.hover(view)
  await new Promise((r) => setTimeout(r, 250))
  expect(document.querySelector('.ui-tooltip-panel .view')).not.toBeNull()
  await userEvent.click(view)
  expect(clicked).toHaveBeenCalledOnce()
  await vi.waitFor(() =>
    expect(
      document.querySelector<HTMLElement>('.ui-tooltip-positioner')?.isConnected &&
        document.querySelector<HTMLElement>('.ui-tooltip-panel .view'),
    ).toBeFalsy(),
  )
})

// Scrolling moves a trigger out from under a still pointer without a pointer event.
async function scrollingTip() {
  const trigger = shallowRef<HTMLElement | null>(null)
  const screen = await render({
    render: () => [
      h('div', { 'data-testid': 'other', style: 'height:60px;overflow:auto' }, [
        h('div', { style: 'height:400px' }),
      ]),
      h('div', { 'data-testid': 'box', style: 'height:200px;overflow:auto' }, [
        h('button', { ref: trigger, 'data-testid': 'chip' }, 'chip'),
        h('div', { style: 'height:1000px' }),
      ]),
      h(Tooltip, { triggerEl: trigger.value, openDelay: 0, closeDelay: 40 }, () =>
        h('span', { 'data-testid': 'tip' }, 'Tip'),
      ),
    ],
  })
  const tip = () => document.querySelector('[data-testid="tip"]')
  return {
    screen,
    tip,
    scroll: (id: string) => screen.getByTestId(id).element().dispatchEvent(new Event('scroll')),
  }
}

test('a hovered tooltip closes when the box holding its trigger scrolls', async () => {
  const { screen, tip, scroll } = await scrollingTip()
  await userEvent.hover(screen.getByTestId('chip'))
  await vi.waitFor(() => expect(tip()).not.toBeNull())
  scroll('other')
  await new Promise((r) => setTimeout(r, 200))
  expect(tip()).not.toBeNull()
  scroll('box')
  await vi.waitFor(() => expect(tip()).toBeNull())
})

test('a tooltip opened by keyboard focus stays when the page scrolls the trigger into view', async () => {
  const { screen, tip, scroll } = await scrollingTip()
  const chip = screen.getByTestId('chip').element()
  // The scrolling box above takes the first Tab, except in Safari.
  for (let i = 0; i < 3 && document.activeElement !== chip; i++) await tab()
  expect(document.activeElement).toBe(chip)
  await vi.waitFor(() => expect(tip()).not.toBeNull())
  scroll('box')
  await new Promise((r) => setTimeout(r, 200))
  expect(tip()).not.toBeNull()
})

test('v-tooltip with an empty text shows none; a text that arrives later does', async () => {
  const text = shallowRef('')
  await render(() => [
    h(TooltipHost as never, { openDelay: 0 }),
    withDirectives(h('button', { class: 'maybe' }, 'Save'), [[vTooltip, text.value]]),
  ])
  const button = document.querySelector('.maybe')!
  expect(button.hasAttribute('data-ui-tooltip')).toBe(false)
  text.value = 'Saved a minute ago'
  await expect.poll(() => button.hasAttribute('data-ui-tooltip')).toBe(true)
  text.value = ' '
  await expect.poll(() => button.hasAttribute('data-ui-tooltip')).toBe(false)
})
