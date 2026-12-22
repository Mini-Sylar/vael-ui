// Run `pnpm build` before this test — it consumes the built output, not source.
import { expect, test, vi } from 'vitest'
import { createComponent, createVaporApp, defineVaporComponent } from 'vue'
import type { Component } from 'vue'
import { toast } from 'vael-ui/vapor'
import SharedStateRoot from './fixtures/SharedStateRoot.vue'
import ToastIconSlotVapor from './fixtures/ToastIconSlotVapor.vue'
import ToastIconVapor from './fixtures/ToastIconVapor.vue'

const icon = (name: string) =>
  defineVaporComponent(() =>
    createComponent(ToastIconVapor, { name: () => name }),
  ) as unknown as Component
const mount = (root: Component) => {
  const host = document.createElement('div')
  document.body.append(host)
  createVaporApp(root as never).mount(host)
}
const drawn = (title: string) =>
  [...document.querySelectorAll('.ui-toast')]
    .find((el) => el.textContent?.includes(title))
    ?.querySelector<SVGElement>('.ui-toast-icon svg')?.dataset.name

test("a Vapor icon shows on a toast, updates by id, and a Toaster's #icon slot draws the rest", async () => {
  mount(SharedStateRoot)
  mount(ToastIconSlotVapor)
  toast('Copied', { id: 'a', icon: icon('link') })
  await vi.waitFor(() => expect(drawn('Copied')).toBe('link'))
  toast('Copied', { id: 'a', icon: icon('check') })
  await vi.waitFor(() => expect(drawn('Copied')).toBe('check'))

  toast('Archived', { toaster: 'icons', icon: icon('box') })
  toast.error('Failed', { toaster: 'icons' })
  toast('Plain', { toaster: 'icons' })
  await vi.waitFor(() => expect(drawn('Archived')).toBe('box'))
  expect(drawn('Failed')).toBe('error')
  expect(drawn('Plain')).toBeUndefined()
})
