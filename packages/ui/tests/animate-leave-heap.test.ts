// Elements with an `exit`, rendered in another component's slot and removed: the component whose
// template they're in never re-renders, and still nothing keeps them.
import '../src/style.css'
import { expect, test } from 'vitest'
import { cdp } from 'vitest/browser'
import { createApp, defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { vAnimate } from '../src/motion/vAnimate'

const session = cdp() as unknown as { send: (method: string) => Promise<unknown> }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test.each([
  ['replaced by key', { exit: { opacity: 0 } }],
  ['with a layoutId', { layoutId: 'card', exit: { opacity: 0 } }],
])('%s: every removed element is collected', async (_, value) => {
  const run = shallowRef(0)
  let renders = 0
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp(
    defineComponent(() => () => {
      renders++
      return h(ConfigProvider, null, {
        default: () =>
          h('section', [
            withDirectives(h('div', { key: run.value, class: 'page' }, `${run.value}`), [
              [vAnimate, { ...value, duration: 30 }],
            ]),
          ]),
      })
    }),
  )
  app.mount(host)
  await nextTick()
  const gone: WeakRef<Element>[] = []
  for (let i = 0; i < 8; i++) {
    gone.push(new WeakRef(host.querySelector('.page:not([inert])')!))
    run.value++
    await wait(80)
  }
  await wait(400)
  expect(renders).toBe(1)
  expect(host.querySelectorAll('.page')).toHaveLength(1)
  for (let i = 0; i < 3; i++) {
    await wait(50)
    await session.send('HeapProfiler.collectGarbage')
  }
  // The last one may still be on the stack of the wait above.
  expect(gone.filter((ref) => ref.deref()).length).toBeLessThanOrEqual(1)
  app.unmount()
  host.remove()
})
