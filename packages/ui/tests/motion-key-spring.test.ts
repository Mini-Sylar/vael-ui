// A style's component key and ConfigProvider's `{ spring }` reach the components that spring on their own.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Accordion from '../src/components/Accordion/Accordion.vue'
import SwipeToReveal from '../src/components/SwipeToReveal/SwipeToReveal.vue'
import Toaster from '../src/components/Toaster/Toaster.vue'
import { toast } from '../src/composables/useToast'
import { springEasing } from '../src/motion/springEasing'
import { catchAnimations, runsOn } from './utils/startedAnimations'

catchAnimations()
afterEach(() => {
  toast.dismiss()
  document.body.innerHTML = ''
})

const SLOW = { damping: 1, response: 3 }
const QUICK = { damping: 1, response: 0.1 }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

test("a style's accordion spring times its height, over the style's spring", async () => {
  const screen = await render(() =>
    h(ConfigProvider, { motion: { version: 1, spring: QUICK, accordion: { spring: SLOW } } }, () =>
      h(Accordion as never, { items: [{ value: 'a', title: 'A', content: 'Body' }] }),
    ),
  )
  const root = screen.container.querySelector<HTMLElement>('.ui-accordion')!
  expect(root.style.getPropertyValue('--ui-accordion-duration')).toBe(
    `${springEasing(SLOW).duration}ms`,
  )
})

test("a swipe row glides on ConfigProvider's { spring }", async () => {
  const row = ref<{ reveal: (side?: 'leading' | 'trailing') => void } | null>(null)
  const screen = await render(() =>
    h(ConfigProvider, { motion: { spring: SLOW } }, () =>
      h(
        SwipeToReveal,
        { ref: row, motion: true },
        {
          default: () => 'Content',
          'trailing-actions': () => h('button', { style: 'width: 100px' }, 'Delete'),
        },
      ),
    ),
  )
  const content = screen.container.querySelector<HTMLElement>('.ui-swipe-reveal-content')!
  row.value!.reveal('trailing')
  await wait(400)
  // On the default spring (0.32 s) it would be all but open by now.
  expect(new DOMMatrix(getComputedStyle(content).transform).m41).toBeGreaterThan(-60)
})

test("a toast's states ride ConfigProvider's { spring }", async () => {
  const motion = {
    states: { loading: { toast: { opacity: 0.999 } }, error: { toast: { x: 24 } } },
  }
  const screen = await render(() =>
    h(ConfigProvider, { motion: { spring: SLOW } }, () => h(Toaster, { motion })),
  )
  let fail!: () => void
  void toast
    .promise(new Promise<void>((_, reject) => (fail = () => reject(new Error('no')))), {
      loading: 'Saving…',
      success: 'Saved',
      error: 'Failed',
    })
    .catch(() => {})
  const card = await vi.waitFor(() => {
    const el = screen.container.ownerDocument.querySelector<HTMLElement>('.ui-toast')
    expect(el).not.toBeNull()
    return el!
  })
  await vi.waitFor(() => expect(runsOn(card).some((run) => run.id === 'ui-state')).toBe(true))
  fail()
  const run = await vi.waitFor(() => {
    const found = runsOn(card).find(
      (r) =>
        r.id === 'ui-state' &&
        (r.effect as KeyframeEffect).getKeyframes().some((k) => k.translate === '24px'),
    )
    expect(found).toBeDefined()
    return found!
  })
  expect(Number(run.effect!.getComputedTiming().duration)).toBeGreaterThan(1500)
})
