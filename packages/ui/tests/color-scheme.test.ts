import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import type { Component, VNode } from 'vue'
import { render } from 'vitest-browser-vue'
import ColorSchemeFixture from './fixtures/ColorSchemeFixture.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { useColorScheme } from '../src/composables/useColorScheme'
import type { ColorSchemeContext } from '../src/composables/useColorScheme'

afterEach(async () => {
  for (const animation of document.getAnimations()) animation.finish()
  // A switch still on screen would take the next test's call as a click mid-switch.
  await vi.waitFor(() =>
    expect(
      document
        .getAnimations()
        .some((a) => String((a.effect as KeyframeEffect).pseudoElement).startsWith('::view-')),
    ).toBe(false),
  )
  await new Promise((resolve) => setTimeout(resolve))
  delete document.documentElement.dataset.theme
  document.getElementById('vt-author-css')?.remove()
})

test('defaults to system, applies data-theme on explicit choice, clears it back to system', async () => {
  const screen = await render(ColorSchemeFixture)

  await expect.element(screen.getByTestId('mode')).toHaveTextContent('system')
  expect(document.documentElement.dataset.theme).toBeUndefined()

  await screen.getByTestId('set-dark').click()
  await expect.element(screen.getByTestId('mode')).toHaveTextContent('dark')
  await expect.element(screen.getByTestId('resolved')).toHaveTextContent('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')

  await screen.getByTestId('set-system').click()
  await expect.element(screen.getByTestId('mode')).toHaveTextContent('system')
  expect(document.documentElement.dataset.theme).toBeUndefined()
})

test('persists through the provided get/set pair and restores it on the next mount', async () => {
  let stored: string | null = null
  const persist = { get: () => stored, set: (m: string | null) => (stored = m) }

  const screen = await render(ColorSchemeFixture, { props: { persist } })
  await screen.getByTestId('set-light').click()
  expect(stored).toBe('light')
  await screen.unmount()

  const screen2 = await render(ColorSchemeFixture, { props: { persist } })
  await expect.element(screen2.getByTestId('mode')).toHaveTextContent('light')
})

test('a reveal spreads the new scheme in a circle from the given point', async () => {
  let api: ReturnType<typeof useColorScheme> | undefined
  await render({
    setup() {
      api = useColorScheme()
      return () => null
    },
  })
  api!.setMode('dark', { from: { x: 40, y: 30 }, duration: 400 })
  await vi.waitFor(() => {
    const reveal = document
      .getAnimations()
      .find(
        (animation) =>
          (animation.effect as KeyframeEffect).pseudoElement === '::view-transition-new(root)',
      )
    expect(reveal).toBeDefined()
    const frames = (reveal!.effect as KeyframeEffect).getKeyframes()
    expect(frames[0]!.clipPath).toBe('circle(0px at 40px 30px)')
    // Past the farthest corner, so the curve's slow tail doesn't leave the corners on the old scheme.
    const far = Math.hypot(innerWidth - 40, innerHeight - 30)
    expect(Number.parseFloat(String(frames[1]!.clipPath).slice(7))).toBeGreaterThan(far)
  })
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('without from, the reveal spreads from the centre of the screen', async () => {
  let api: ReturnType<typeof useColorScheme> | undefined
  await render({
    setup() {
      api = useColorScheme()
      return () => null
    },
  })
  api!.setMode('dark', {})
  await vi.waitFor(() => {
    const reveal = document
      .getAnimations()
      .find(
        (animation) =>
          (animation.effect as KeyframeEffect).pseudoElement === '::view-transition-new(root)',
      )
    const frames = (reveal!.effect as KeyframeEffect).getKeyframes()
    expect(frames[0]!.clipPath).toBe(`circle(0px at ${innerWidth / 2}px ${innerHeight / 2}px)`)
  })
})

// A phone's snapshots reach under the browser's toolbars: 56px above the page here, 84px below.
test("on a phone's taller snapshots the circle still starts on the button and reaches every corner", async () => {
  const css = document.head.appendChild(document.createElement('style'))
  css.id = 'vt-author-css'
  css.textContent = `
    ::view-transition { height: ${innerHeight + 140}px; }
    ::view-transition-group(ui-color-scheme-layer) { transform: translate(0, 56px) !important; }`
  let api: ReturnType<typeof useColorScheme> | undefined
  await render({
    setup() {
      api = useColorScheme()
      return () => null
    },
  })
  const x = innerWidth - 40
  const change = api!.setMode('dark', { from: { x, y: 30 } })
  await vi.waitFor(() => expect(circle()).toBeDefined())
  const frames = (circle()!.effect as KeyframeEffect).getKeyframes()
  expect(frames[0]!.clipPath).toBe(`circle(0px at ${x}px 86px)`)
  const radius = Number(/circle\(([\d.]+)px/.exec(String(frames[1]!.clipPath))![1])
  // The far bottom corner, under the lower toolbar.
  expect(radius).toBeGreaterThan(Math.hypot(x, innerHeight + 140 - 86))
  circle()!.finish()
  await change.finished
  // What it was found by leaves with it.
  expect(document.querySelector('body > [style*="ui-color-scheme-layer"]')).toBeNull()
})

test('without View Transitions the scheme switches at once', async () => {
  const original = (document as { startViewTransition?: unknown }).startViewTransition
  ;(document as { startViewTransition?: unknown }).startViewTransition = undefined
  try {
    let api: ReturnType<typeof useColorScheme> | undefined
    await render({
      setup() {
        api = useColorScheme()
        return () => null
      },
    })
    api!.setMode('dark', { from: document.body })
    expect(document.documentElement.dataset.theme).toBe('dark')
  } finally {
    ;(document as { startViewTransition?: unknown }).startViewTransition = original
  }
})

test('every instance shares one scheme, so two toggles stay in step', async () => {
  let header: ReturnType<typeof useColorScheme> | undefined
  let settings: ReturnType<typeof useColorScheme> | undefined
  await render({
    setup() {
      header = useColorScheme()
      settings = useColorScheme()
      return () => null
    },
  })
  settings!.setMode('dark')
  expect(header!.mode.value).toBe('dark')
  expect(header!.resolvedMode.value).toBe('dark')
  header!.setMode('system')
  expect(settings!.mode.value).toBe('system')
})

const OLD = '::view-transition-old(root)'
const NEW = '::view-transition-new(root)'
const onRoot = () =>
  document
    .getAnimations()
    .filter((animation) =>
      [OLD, NEW].includes((animation.effect as KeyframeEffect).pseudoElement ?? ''),
    )
const named = (name: string) =>
  onRoot().find((animation) => (animation as CSSAnimation).animationName === name)
const circle = () =>
  onRoot().find((animation) =>
    (animation.effect as KeyframeEffect)
      .getKeyframes()
      .some((frame) => String(frame.clipPath).startsWith('circle')),
  )

async function mountScheme(
  wrap?: (child: Component) => VNode,
  options?: Parameters<typeof useColorScheme>[0],
) {
  let api: ReturnType<typeof useColorScheme> | undefined
  const Child = defineComponent({
    setup() {
      api = useColorScheme(options)
      return () => h('button', { 'data-testid': 'toggle' }, 'toggle')
    },
  })
  const screen = await render(wrap ? { render: () => wrap(Child) } : Child)
  return { api: api!, button: screen.getByTestId('toggle').element() as HTMLElement }
}

test('the circle replaces only the browser crossfade', async () => {
  const { api } = await mountScheme()
  api.setMode('dark', { from: { x: 10, y: 10 } })
  await vi.waitFor(() => expect(circle()).toBeDefined())
  expect(onRoot().filter((animation) => animation instanceof CSSAnimation)).toEqual([])
})

test('your own CSS animation on the root pseudos plays, and the circle steps aside', async () => {
  const style = document.createElement('style')
  style.id = 'vt-author-css'
  style.textContent = `@keyframes vt-mine { from { opacity: 0 } }
    ::view-transition-new(root) { animation: vt-mine 300ms; }`
  document.head.append(style)
  const { api } = await mountScheme()
  api.setMode('dark', { from: { x: 10, y: 10 } })
  await vi.waitFor(() => expect(named('vt-mine')).toBeDefined())
  await new Promise((resolve) => requestAnimationFrame(resolve))
  expect(named('vt-mine')!.playState).toBe('running')
  expect(circle()).toBeUndefined()
  // The rest of the transition stays the browser's own.
  expect(named('-ua-view-transition-fade-out')).toBeDefined()
})

test('motion plays your values for this switch, about the point it starts from, instead of the circle', async () => {
  const { api } = await mountScheme()
  api.setMode('dark', {
    from: { x: 40, y: 30 },
    duration: 600,
    motion: {
      initial: { new: { opacity: 0, scale: 0.5 } },
      exit: { old: { rotate: -90, blur: { value: 8, delay: 0.1, duration: 200 } } },
    },
  })
  const on = (pseudo: string, prop: string) =>
    onRoot().find(
      (animation) =>
        (animation.effect as KeyframeEffect).pseudoElement === pseudo &&
        (animation.effect as KeyframeEffect).getKeyframes().some((frame) => prop in frame),
    )
  await vi.waitFor(() => expect(on(OLD, 'filter')).toBeDefined())
  // In from its values, out to them, on the switch's timing or a value's own.
  const fade = on(NEW, 'opacity')!.effect as KeyframeEffect
  expect(fade.getKeyframes()[0]!.opacity).toBe('0')
  expect(fade.getComputedTiming().duration).toBe(600)
  const turn = (on(OLD, 'rotate')!.effect as KeyframeEffect).getKeyframes()
  expect(turn.at(-1)!.rotate).toBe('-90deg')
  const blur = on(OLD, 'filter')!.effect as KeyframeEffect
  expect(blur.getTiming().delay).toBe(100)
  expect(blur.getComputedTiming().duration).toBe(200)
  // Both turn and scale about where it started.
  const origin = (on(NEW, 'transformOrigin')!.effect as KeyframeEffect).getKeyframes()
  expect(origin[0]!.transformOrigin).toMatch(/^40px 30px( 0px)?$/)
  // Nothing of the browser's crossfade, nor the circle.
  expect(circle()).toBeUndefined()
  expect(onRoot().some((animation) => animation instanceof CSSAnimation)).toBe(false)
})

test("useColorScheme's motion plays on every switch, from the centre, and a switch's own wins", async () => {
  const { api } = await mountScheme(undefined, {
    motion: { duration: 300, exit: { old: { scale: 0 } } },
  })
  const shrink = () =>
    onRoot().find(
      (animation) =>
        (animation.effect as KeyframeEffect).pseudoElement === OLD &&
        (animation.effect as KeyframeEffect).getKeyframes().some((frame) => 'scale' in frame),
    )
  api.setMode('dark')
  await vi.waitFor(() => expect(shrink()).toBeDefined())
  expect(shrink()!.effect!.getComputedTiming().duration).toBe(300)
  const origin = onRoot().find((animation) =>
    (animation.effect as KeyframeEffect).getKeyframes().some((frame) => 'transformOrigin' in frame),
  )!
  expect(
    String((origin.effect as KeyframeEffect).getKeyframes()[0]!.transformOrigin).replace(
      / 0px$/,
      '',
    ),
  ).toBe(`${innerWidth / 2}px ${innerHeight / 2}px`)
  await vi.waitFor(() => expect(shrink()).toBeUndefined())
  // This switch's motion: retimes the circle instead.
  api.setMode('light', { from: { x: 10, y: 10 }, motion: { duration: 200 } })
  await vi.waitFor(() => expect(circle()).toBeDefined())
  expect(circle()!.effect!.getComputedTiming().duration).toBe(200)
  expect(shrink()).toBeUndefined()
})

test('motion values given as arrays play as keyframes, at their times', async () => {
  const { api } = await mountScheme(undefined, {
    motion: {
      duration: 400,
      exit: { old: { rotate: [0, -90, -360] } },
      initial: { new: { scale: { value: [0, 1.1, 1], times: [0, 0.3, 1], duration: 500 } } },
    },
  })
  api.setMode('dark', { from: { x: 10, y: 10 } })
  const frames = (pseudo: string, prop: string) =>
    (
      onRoot().find(
        (animation) =>
          (animation.effect as KeyframeEffect).pseudoElement === pseudo &&
          (animation.effect as KeyframeEffect).getKeyframes().some((frame) => prop in frame),
      )?.effect as KeyframeEffect | undefined
    )?.getKeyframes()
  await vi.waitFor(() => expect(frames(NEW, 'scale')).toBeDefined())
  expect(frames(OLD, 'rotate')!.map((frame) => frame.rotate)).toEqual(['0deg', '-90deg', '-360deg'])
  expect(frames(NEW, 'scale')!.map((frame) => frame.offset)).toEqual([0, 0.3, 1])
})

test('motion: false switches at once, from useColorScheme or one switch', async () => {
  const doc = document as Document & { startViewTransition: () => unknown }
  const spy = vi.spyOn(doc, 'startViewTransition')
  try {
    const { api } = await mountScheme(undefined, { motion: false })
    api.setMode('dark', { from: { x: 10, y: 10 } })
    let other: ReturnType<typeof useColorScheme> | undefined
    await render({
      setup() {
        other = useColorScheme()
        return () => null
      },
    })
    other!.setMode('light', { from: { x: 10, y: 10 }, motion: false })
    expect(spy).not.toHaveBeenCalled()
    expect(document.documentElement.dataset.theme).toBe('light')
  } finally {
    spy.mockRestore()
  }
})

test('a ConfigProvider with motion: false switches at once', async () => {
  const doc = document as Document & { startViewTransition: () => unknown }
  const spy = vi.spyOn(doc, 'startViewTransition')
  try {
    const { api, button } = await mountScheme((child) =>
      h(ConfigProvider, { motion: false }, () => h(child)),
    )
    api.setMode('dark', { from: button })
    expect(spy).not.toHaveBeenCalled()
    expect(document.documentElement.dataset.theme).toBe('dark')

    // Called above the provider, the toggle inside it still decides.
    let outer: ReturnType<typeof useColorScheme> | undefined
    const screen = await render({
      setup() {
        outer = useColorScheme()
        return () =>
          h(ConfigProvider, { motion: false }, () => h('button', { 'data-testid': 'inner' }, 'x'))
      },
    })
    outer!.setMode('light', { from: screen.getByTestId('inner').element() })
    expect(spy).not.toHaveBeenCalled()
    expect(document.documentElement.dataset.theme).toBe('light')
  } finally {
    spy.mockRestore()
  }
})

test('the default reveal keeps its 500 ms drawer timing', async () => {
  const { api } = await mountScheme()
  api.setMode('dark', { from: { x: 10, y: 10 } })
  await vi.waitFor(() => expect(circle()).toBeDefined())
  const timing = circle()!.effect!.getTiming()
  expect(timing.duration).toBe(500)
  expect(timing.easing).toBe('cubic-bezier(0.32, 0.72, 0, 1)')
})

test('the reveal times itself from the motion tokens where it starts', async () => {
  const { api, button } = await mountScheme()
  button.style.setProperty('--ui-duration-drawer', '0.3s')
  button.style.setProperty('--ui-ease-drawer', 'linear')
  api.setMode('dark', { from: button })
  await vi.waitFor(() => expect(circle()).toBeDefined())
  const timing = circle()!.effect!.getTiming()
  expect(timing.duration).toBe(300)
  expect(timing.easing).toBe('linear')
})

test('explicit duration and easing win over the tokens', async () => {
  const { api, button } = await mountScheme()
  button.style.setProperty('--ui-duration-drawer', '300ms')
  button.style.setProperty('--ui-ease-drawer', 'linear')
  api.setMode('dark', { from: button, duration: 450, easing: 'ease-in' })
  await vi.waitFor(() => expect(circle()).toBeDefined())
  const timing = circle()!.effect!.getTiming()
  expect(timing.duration).toBe(450)
  expect(timing.easing).toBe('ease-in')
})

const spreading = () =>
  document
    .getAnimations()
    .find(
      (animation) =>
        (animation.effect as KeyframeEffect).pseudoElement === '::view-transition-new(root)',
    )
const switching = () =>
  document
    .getAnimations()
    .some((animation) =>
      String((animation.effect as KeyframeEffect).pseudoElement).startsWith('::view-transition'),
    )

test('a click mid-reveal turns the circle back from where it is, then switches back', async () => {
  let api!: ReturnType<typeof useColorScheme>
  await render({
    setup() {
      api = useColorScheme()
      return () => null
    },
  })
  api.setMode('light')
  api.setMode('dark', { from: { x: 40, y: 30 }, duration: 600 })
  await vi.waitFor(() => expect(spreading()?.playState).toBe('running'))
  await new Promise((resolve) => setTimeout(resolve, 150))
  const at = Number(spreading()!.currentTime)
  api.setMode('light', { from: { x: 40, y: 30 } })
  // The same circle, running back from where it was: no new switch, no jump. A rate change lands
  // on the next frame.
  await vi.waitFor(() => expect(spreading()!.playbackRate).toBe(-1))
  // From about where it was (a frame or two either way), not from either end.
  expect(Math.abs(Number(spreading()!.currentTime) - at)).toBeLessThan(60)
  // The page holds the new scheme under it until the circle has closed.
  expect(document.documentElement.dataset.theme).toBe('dark')
  await vi.waitFor(() => expect(switching()).toBe(false), { timeout: 2000 })
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(api.mode.value).toBe('light')
})

test('a third click sends it on again, and it ends on the scheme asked for last', async () => {
  let api!: ReturnType<typeof useColorScheme>
  await render({
    setup() {
      api = useColorScheme()
      return () => null
    },
  })
  api.setMode('light')
  api.setMode('dark', { from: { x: 40, y: 30 }, duration: 600 })
  await vi.waitFor(() => expect(spreading()?.playState).toBe('running'))
  api.setMode('light')
  api.setMode('dark')
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  expect(spreading()!.playbackRate).toBe(1)
  await vi.waitFor(() => expect(switching()).toBe(false), { timeout: 2000 })
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(api.mode.value).toBe('dark')
})

test('setMode returns the switch: ready once it shows, finished once the scheme is settled', async () => {
  const { api } = await mountScheme()
  api.setMode('light')
  const run = api.setMode('dark', { from: { x: 40, y: 30 }, duration: 300 })
  await run.ready
  expect(spreading()).toBeDefined()
  await run.finished
  expect(switching()).toBe(false)
  expect(document.documentElement.dataset.theme).toBe('dark')
  // Without a transition, both resolve at once.
  const quiet = api.setMode('light', { motion: false })
  await Promise.all([quiet.ready, quiet.finished])
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('motion.enter runs your code with a live layer, and the switch lasts until it finishes', async () => {
  const { api } = await mountScheme()
  api.setMode('light')
  let context!: ColorSchemeContext
  let release!: () => void
  const run = api.setMode('dark', {
    from: { x: 40, y: 30 },
    duration: 200,
    motion: {
      enter(given) {
        context = given
        return new Promise<void>((done) => (release = done))
      },
    },
  })
  await vi.waitFor(() => expect(context).toBeDefined())
  expect(context).toMatchObject({ from: { x: 40, y: 30 }, scheme: 'dark', duration: 200 })
  expect(context.layer.isConnected).toBe(true)
  expect(getComputedStyle(context.layer).viewTransitionName).toBe('ui-color-scheme-layer')
  // Shown as you draw it: no crossfade on the layer, no circle, no crossfade on the page.
  const layerRuns = document
    .getAnimations()
    .filter((a) => String((a.effect as KeyframeEffect).pseudoElement).includes('ui-color-scheme'))
  expect(layerRuns).toHaveLength(0)
  expect(circle()).toBeUndefined()
  expect(onRoot().some((animation) => animation instanceof CSSAnimation)).toBe(false)
  // Past its duration, still up while your code runs.
  await new Promise((resolve) => setTimeout(resolve, 400))
  expect(switching()).toBe(true)
  release()
  await run.finished
  expect(switching()).toBe(false)
  expect(context.layer.isConnected).toBe(false)
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('motion.enter plays beside your values, such as a gradient mask sweeping the new scheme in', async () => {
  const { api } = await mountScheme()
  api.setMode('light')
  let ran = false
  const run = api.setMode('dark', {
    duration: 300,
    motion: {
      initial: {
        new: {
          maskImage: 'linear-gradient(black 45%, transparent 55%)',
          maskSize: '100% 300%',
          maskPosition: ['0 85%', '0 15%'],
        },
      },
      enter: ({ layer }) => {
        ran = true
        return layer.animate({ opacity: [1, 0] }, 500)
      },
    },
  })
  await run.ready
  await vi.waitFor(() =>
    expect(
      onRoot().some((a) =>
        (a.effect as KeyframeEffect).getKeyframes().some((frame) => 'maskPosition' in frame),
      ),
    ).toBe(true),
  )
  expect(ran).toBe(true)
  await run.finished
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('a click mid-switch aborts motion.enter, and it ends on the scheme asked for last', async () => {
  const { api } = await mountScheme()
  api.setMode('light')
  let signal!: AbortSignal
  const motion = {
    enter: (context: ColorSchemeContext) => {
      signal = context.signal
      return new Promise<void>((done) => signal.addEventListener('abort', () => done()))
    },
  }
  const run = api.setMode('dark', { duration: 300, motion })
  await vi.waitFor(() => expect(signal).toBeDefined())
  const again = api.setMode('light', { motion })
  // The same switch, turned toward the last ask.
  expect(again).toBe(run)
  expect(signal.aborted).toBe(true)
  await run.finished
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(api.mode.value).toBe('light')
})

test.each([30, 120, 280, 480, 560])(
  'spam-clicking every %i ms never starts a switch while one is still on screen',
  async (gap) => {
    let api!: ReturnType<typeof useColorScheme>
    await render({
      setup() {
        api = useColorScheme()
        return () => null
      },
    })
    api.setMode('light')
    const doc = document as Document & {
      startViewTransition: (cb: () => unknown) => ViewTransition
    }
    const original = doc.startViewTransition.bind(doc)
    let live = 0
    let overlapped = 0
    const spy = vi.spyOn(doc, 'startViewTransition').mockImplementation((cb) => {
      if (live > 0) overlapped++
      live++
      const t = original(cb)
      void t.finished.finally(() => live--)
      return t
    })
    try {
      for (let i = 0; i < 8; i++) {
        api.setMode(i % 2 ? 'light' : 'dark', { from: { x: 40, y: 30 } })
        await new Promise((r) => setTimeout(r, gap))
      }
      await vi.waitFor(() => expect(live).toBe(0), { timeout: 3000 })
      expect(overlapped).toBe(0)
      expect(api.mode.value).toBe('light')
    } finally {
      spy.mockRestore()
    }
  },
)
