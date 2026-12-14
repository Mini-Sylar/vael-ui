import { beforeEach, expect, test, vi } from 'vitest'

// Real `addComponent`/`defineNuxtModule` need a live Nuxt module-loading
// context (`useNuxt()` under the hood) that doesn't exist in a plain vitest
// run — the actual end-to-end behavior (SSR render, real component
// registration) is verified against a real Nuxt app in playground/nuxt
// instead. This fake keeps defineNuxtModule's real shape (a callable
// carrying the definition) just enough to exercise setup()'s own logic —
// which component names it registers, respecting `exclude` — in isolation.
const addComponent = vi.fn()
const addPluginTemplate = vi.fn()
type ViteHook = (
  config: { optimizeDeps?: { include?: string[] } },
  env: { isClient: boolean },
) => void
function fakeNuxt(dev = true) {
  const hooks: Record<string, ViteHook> = {}
  return {
    options: { vue: {} as { vapor?: boolean }, dev },
    hooks,
    hook: (name: string, fn: ViteHook) => void (hooks[name] = fn),
  }
}
vi.mock('@nuxt/kit', () => ({
  addComponent,
  addPluginTemplate,
  defineNuxtModule: (def: {
    defaults: unknown
    setup: (options: unknown, nuxt: unknown) => void
    meta: unknown
  }) =>
    Object.assign(
      (options: Record<string, unknown> = {}, nuxt: unknown = fakeNuxt()) =>
        def.setup({ ...(def.defaults as object), ...options }, nuxt),
      {
        getMeta: () => def.meta,
      },
    ),
}))

beforeEach(() => {
  addComponent.mockClear()
  addPluginTemplate.mockClear()
})

test('registers every known component name by default', async () => {
  const { default: vaelUiNuxtModule } = await import('../src/nuxt/index')
  const { COMPONENT_NAMES } = await import('../src/resolver/generated/component-names')

  vaelUiNuxtModule(undefined, undefined)

  expect(addComponent).toHaveBeenCalledTimes(COMPONENT_NAMES.size)
  const registeredNames = addComponent.mock.calls.map((call) => call[0].name)
  expect(new Set(registeredNames)).toEqual(COMPONENT_NAMES)
})

test('by default every registration resolves name/export from "vael-ui"', async () => {
  const { default: vaelUiNuxtModule } = await import('../src/nuxt/index')
  vaelUiNuxtModule(undefined, undefined)

  for (const call of addComponent.mock.calls) {
    const options = call[0]
    // Chart has its own entry: TanStack Charts is an optional peer.
    expect(options.filePath).toBe(options.name === 'Chart' ? 'vael-ui/chart' : 'vael-ui')
    expect(options.export).toBe(options.name)
  }
})

test("variant 'vapor' registers from vael-ui/vapor and turns on Nuxt's vue.vapor", async () => {
  const { default: vaelUiNuxtModule } = await import('../src/nuxt/index')
  const nuxt = fakeNuxt()
  vaelUiNuxtModule({ variant: 'vapor' }, nuxt)

  expect(nuxt.options.vue.vapor).toBe(true)
  expect(addComponent).toHaveBeenCalled()
  for (const call of addComponent.mock.calls)
    expect(call[0].filePath).toBe(
      call[0].name === 'Chart' ? 'vael-ui/vapor/chart' : 'vael-ui/vapor',
    )
})

test('exclude skips those component names and no others', async () => {
  const { default: vaelUiNuxtModule } = await import('../src/nuxt/index')
  const { COMPONENT_NAMES } = await import('../src/resolver/generated/component-names')

  vaelUiNuxtModule({ exclude: ['Button', 'DataTable'] }, undefined)

  const registeredNames = new Set(addComponent.mock.calls.map((call) => call[0].name))
  expect(registeredNames.has('Button')).toBe(false)
  expect(registeredNames.has('DataTable')).toBe(false)
  expect(registeredNames.size).toBe(COMPONENT_NAMES.size - 2)
})

test('module metadata: name/configKey used to identify + configure it in nuxt.config.ts', async () => {
  const { default: vaelUiNuxtModule } = await import('../src/nuxt/index')
  const meta = (
    vaelUiNuxtModule as unknown as { getMeta: () => { name: string; configKey: string } }
  ).getMeta()
  expect(meta.name).toBe('vael-ui')
  expect(meta.configKey).toBe('vaelUi')
})

test('in dev, the client pre-bundles the dependencies vael-ui loads at runtime', async () => {
  const { default: vaelUiNuxtModule } = await import('../src/nuxt/index')
  const dev = fakeNuxt(true)
  vaelUiNuxtModule({}, dev)
  const client = { optimizeDeps: { include: ['existing'] } }
  dev.hooks['vite:extendConfig']!(client, { isClient: true })
  expect(client.optimizeDeps.include).toEqual([
    'existing',
    'vael-ui > @floating-ui/dom',
    'vael-ui > @vueuse/core',
  ])
  const server: { optimizeDeps?: { include?: string[] } } = {}
  dev.hooks['vite:extendConfig']!(server, { isClient: false })
  expect(server.optimizeDeps).toBeUndefined()

  const prod = fakeNuxt(false)
  vaelUiNuxtModule({}, prod)
  const prodClient: { optimizeDeps?: { include?: string[] } } = {}
  prod.hooks['vite:extendConfig']!(prodClient, { isClient: true })
  expect(prodClient.optimizeDeps).toBeUndefined()
})

test('v-animate is registered in every template, from the object form both variants and the server use', async () => {
  const { default: vaelUiNuxtModule } = await import('../src/nuxt/index')
  for (const variant of ['vdom', 'vapor'] as const) {
    addPluginTemplate.mockClear()
    vaelUiNuxtModule({ variant }, fakeNuxt())
    expect(addPluginTemplate).toHaveBeenCalledTimes(1)
    const code = addPluginTemplate.mock.calls[0]![0].getContents() as string
    expect(code).toContain(`import { vAnimate } from 'vael-ui/motion'`)
    expect(code).toContain(`nuxtApp.vueApp.directive('animate', vAnimate)`)
  }
})
