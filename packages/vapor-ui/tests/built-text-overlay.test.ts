/** Text drawn over a field through #display, in the built Vapor build. Run `pnpm build` first. */
import { expect, test, vi } from 'vitest'
import {
  createApp,
  createVaporApp,
  Suspense,
  defineVaporAsyncComponent,
  h,
  vaporInteropPlugin,
} from 'vue'
import TextOverlayVaporRoot from './fixtures/TextOverlayVaporRoot.vue'

const Root = TextOverlayVaporRoot as never
const Slow = {
  async setup() {
    await new Promise((done) => setTimeout(done, 50))
    return () => null
  },
}
const apps = {
  'a Vapor app': () => createVaporApp(Root),
  'a regular app': () => createApp({ render: () => h(Root) }).use(vaporInteropPlugin),
  'a Vapor app, loaded late': () => createVaporApp(defineVaporAsyncComponent(async () => Root)),
  // The field's ref waits for Suspense; the drawn text's doesn't.
  'a regular app, under Suspense': () =>
    createApp({
      render: () => h(Suspense, null, { default: () => h('div', [h(Root), h(Slow)]) }),
    }).use(vaporInteropPlugin),
}

test.each(
  Object.entries(apps).flatMap(([name, make]) =>
    ['area', 'grow', 'input'].map((id) => [id, name, make] as const),
  ),
)('Vapor: #display sits exactly on its field (%s) in %s', async (id, _name, make) => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = make()
  app.mount(host)
  try {
    await vi.waitFor(() => {
      const field = host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
      const drawn = field.parentElement!.querySelector<HTMLElement>('[class$="-display"]')!
      const css = getComputedStyle(field)
      const own = field.getBoundingClientRect()
      const left = own.left + parseFloat(css.borderLeftWidth) + parseFloat(css.paddingLeft)
      expect(drawn.getBoundingClientRect().left).toBeCloseTo(left, 0)
      expect(getComputedStyle(drawn).fontSize).toBe(css.fontSize)
    })
  } finally {
    app.unmount()
    host.remove()
  }
})
