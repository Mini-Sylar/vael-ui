// Drawer hands Dialog's `target` and `phase` to its slot, and a marked element plays its target.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import type { MotionPhase, MotionRef } from '../src/motion/types'

const frame = () => new Promise(requestAnimationFrame)

test('a Drawer slot element marked with target() animates under its motion.targets name', async () => {
  const open = shallowRef(false)
  const phases: MotionPhase[] = []
  await render(
    {
      setup: () => () =>
        h(
          Drawer,
          {
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            title: 'Orders',
            motion: { targets: { rows: { initial: { opacity: 0 }, duration: 300 } } },
          },
          {
            default: ({
              target,
              phase,
            }: {
              target: (n: string) => MotionRef
              phase: MotionPhase
            }) => {
              phases.push(phase)
              return h('p', { ref: target('rows'), 'data-testid': 'row' }, 'row')
            },
          },
        ),
    },
    { global: { stubs: { transition: false } } },
  )
  open.value = true
  const row = () => document.querySelector<HTMLElement>('[data-testid="row"]')
  await vi.waitFor(() => expect(row()).not.toBeNull())
  // Faded in from 0: part way through a few frames in, then fully shown.
  let lowest = 1
  for (let i = 0; i < 20; i++) {
    lowest = Math.min(lowest, Number(getComputedStyle(row()!).opacity))
    await frame()
  }
  expect(row()!.getAttribute('data-ui-target')).toBe('rows')
  expect(lowest).toBeLessThan(0.9)
  await vi.waitFor(() => expect(Number(getComputedStyle(row()!).opacity)).toBe(1))
  await vi.waitFor(() => expect(phases).toContain('entered'))
})
