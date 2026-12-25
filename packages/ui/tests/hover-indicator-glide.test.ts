import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref, useTemplateRef } from 'vue'
import { useHoverIndicator } from '../src/composables/useHoverIndicator'
import { WEBKIT } from '../src/composables/dom'

const List = defineComponent({
  props: { motion: { type: Boolean, default: undefined } },
  setup(props) {
    const list = useTemplateRef<HTMLElement>('list')
    const indicatorEl = useTemplateRef<HTMLElement>('indicator')
    useHoverIndicator(list, { itemSelector: '.row', indicatorEl, motion: () => props.motion })
    return () =>
      h('div', { ref: 'list', style: 'position: relative; isolation: isolate; width: 200px' }, [
        h('div', { ref: 'indicator', class: 'ui-indicator', 'aria-hidden': 'true' }),
        ...['One', 'Two', 'Three', 'Four', 'Five'].map((label) =>
          h('button', { class: 'row', style: 'display: block; width: 100%; height: 40px' }, label),
        ),
      ])
  },
})

const frames = async (n: number) => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}
const indicator = () => document.querySelector<HTMLElement>('.ui-indicator')!
const row = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('.row')].find((el) => el.textContent === label)!
const glides = () =>
  indicator()
    .getAnimations()
    .filter((run) => !(run instanceof CSSTransition) && run.playState === 'running')
const settled = async () => {
  for (let i = 0; i < 60 && indicator().getAnimations().length; i++) await frames(1)
}

test.runIf(WEBKIT)(
  'in Safari a glide runs as its own animation on the transition timing, and hands back the transition when it lands',
  async () => {
    render(List)
    await userEvent.hover(row('One'))
    await frames(2)
    await settled()
    await userEvent.hover(row('Three'))
    await frames(2)
    const [run] = glides()
    expect(run).toBeDefined()
    const timing = run!.effect!.getTiming()
    const css = getComputedStyle(indicator())
    // The indicator's own CSS timing, and its translate no longer transitions underneath.
    expect(timing.duration).toBeGreaterThan(0)
    expect(css.transitionProperty).not.toMatch(/(^|, )translate(,|$)/)
    expect(
      indicator()
        .getAnimations()
        .some((a) => a instanceof CSSTransition),
    ).toBe(false)
    await settled()
    expect(indicator().style.transitionProperty).toBe('')
    const listTop = indicator().parentElement!.getBoundingClientRect().top
    expect(indicator().getBoundingClientRect().top - listTop).toBeCloseTo(80, 0)
  },
)

test.runIf(WEBKIT)(
  'in Safari its own translate stays at the start for the first frames',
  async () => {
    render(List)
    await userEvent.hover(row('One'))
    await frames(2)
    await settled()
    await userEvent.hover(row('Three'))
    await vi.waitFor(() => expect(glides()).toHaveLength(1))
    // Safari can draw it for one frame before the glide: that frame shows the row it left.
    expect(indicator().style.translate).not.toBe('0px 80px')
    await vi.waitFor(() => expect(indicator().style.translate).toBe('0px 80px'))
  },
)

test.runIf(!WEBKIT)('elsewhere a glide is the plain CSS transition', async () => {
  render(List)
  await userEvent.hover(row('One'))
  await frames(2)
  await settled()
  await userEvent.hover(row('Three'))
  await vi.waitFor(() => expect(indicator().getAnimations().length).toBeGreaterThan(0))
  expect(glides()).toEqual([])
})

test.runIf(WEBKIT)(
  'a new row mid-glide starts the glide from where the highlight shows',
  async () => {
    render(List)
    await userEvent.hover(row('One'))
    await frames(2)
    await settled()
    await userEvent.hover(row('Five'))
    await frames(3)
    const before = glides()[0]!
    expect(before).toBeDefined()
    await userEvent.hover(row('Two'))
    // The new glide's first keyframe is the old one's value on the frame it took over.
    let next: Animation | undefined
    for (let i = 0; i < 5 && !next; i++) {
      await frames(1)
      next = glides().find((run) => run !== before)
    }
    expect(next).toBeDefined()
    expect(before.playState).toBe('idle')
    // Safari's glide has a lead-in keyframe between the two.
    const keyframes = (next!.effect as KeyframeEffect).getKeyframes()
    const [from, to] = [keyframes[0], keyframes.at(-1)]
    const fromY = Number.parseFloat(String(from!.translate).split(' ')[1] ?? '0')
    expect(fromY).toBeGreaterThan(0)
    expect(fromY).toBeLessThan(160)
    expect(String(to!.translate)).toBe('0px 40px')
    expect(next!.startTime).not.toBeNull()
  },
)

test('with motion off the highlight moves at once, with no animation', async () => {
  render(List, { props: { motion: false } })
  await userEvent.hover(row('One'))
  await frames(2)
  await userEvent.hover(row('Four'))
  await frames(2)
  expect(
    indicator()
      .getAnimations()
      .filter((a) => a.playState === 'running'),
  ).toEqual([])
  const listTop = indicator().parentElement!.getBoundingClientRect().top
  expect(indicator().getBoundingClientRect().top - listTop).toBeCloseTo(120, 0)
})

test('a scrolled list never holds its place by the highlight, or Safari scrolls along with it', async () => {
  render(List)
  await userEvent.hover(row('One'))
  await frames(2)
  expect(getComputedStyle(indicator()).getPropertyValue('overflow-anchor')).toBe('none')
})

// Pinned to the section above, its row leaves from under the pointer, which is left on the heading.
test('a highlight whose row moves to another section goes, with the pointer left on a label', async () => {
  const pinned = ref(['Zero'])
  const rows = ref(['One', 'Two'])
  const Sections = defineComponent({
    setup() {
      const list = useTemplateRef<HTMLElement>('list')
      const indicatorEl = useTemplateRef<HTMLElement>('indicator')
      useHoverIndicator(list, { itemSelector: '.row', indicatorEl })
      const button = (label: string) =>
        h(
          'button',
          { key: label, class: 'row', style: 'display: block; width: 100%; height: 40px' },
          label,
        )
      return () =>
        h('div', { ref: 'list', style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { ref: 'indicator', class: 'ui-indicator', 'aria-hidden': 'true' }),
          h('div', pinned.value.map(button)),
          h('div', { style: 'height: 40px' }, 'A label'),
          h('div', rows.value.map(button)),
        ])
    },
  })
  render(Sections)
  await userEvent.hover(row('One'))
  await vi.waitFor(() => expect(getComputedStyle(indicator()).opacity).toBe('1'))
  pinned.value = ['Zero', 'One']
  rows.value = ['Two']
  await vi.waitFor(() => expect(getComputedStyle(indicator()).opacity).toBe('0'))
})
