// useModelProp follows defineModel's rules: every scenario runs on both and must match.
import { expect, test } from 'vitest'
import { createApp, defineComponent, h, nextTick, shallowRef, watchEffect } from 'vue'
import type { Component } from 'vue'
import ModelOwn from './fixtures/ModelOwn.vue'
import ModelVue from './fixtures/ModelVue.vue'

type Api = { set: (v: string) => void; get: () => string }
type Step = (ctx: { api: Api; text: () => string; parent: Record<string, unknown> }) => unknown
type Parent = ReturnType<typeof shallowRef<Record<string, unknown>>>

// Mounts `C` with the props `parent` holds, runs the steps, and records what each returns.
async function run(C: Component, initial: Record<string, unknown>, steps: Step[]) {
  const parent: Parent = shallowRef(initial)
  let api!: Api
  const el = document.createElement('div')
  const app = createApp(
    defineComponent(() => () => h(C, { ...parent.value, ref: (r: unknown) => (api = r as Api) })),
  )
  app.mount(el)
  const out: unknown[] = []
  const ctx = {
    get api() {
      return api
    },
    text: () => el.textContent ?? '',
    parent: new Proxy({} as Record<string, unknown>, {
      set: (_, key, value) => ((parent.value = { ...parent.value, [key]: value }), true),
    }),
  }
  for (const step of steps) {
    out.push(await step(ctx))
    await nextTick()
    out.push(ctx.text())
  }
  app.unmount()
  return out
}

function scenario(
  name: string,
  initial: (emitted: unknown[]) => Record<string, unknown>,
  steps: Step[],
) {
  test(name, async () => {
    const results = []
    for (const C of [ModelVue, ModelOwn]) {
      const emitted: unknown[] = []
      const out = await run(C, initial(emitted), steps)
      results.push({ out, emitted })
    }
    expect(results[1]).toEqual(results[0])
  })
}

const accept = (emitted: unknown[], parent?: { value: string }) => (v: string) => {
  emitted.push(v)
  if (parent) parent.value = v
}

scenario('no binding: keeps its own value', () => ({}), [
  ({ api }) => api.get(),
  ({ api }) => api.set('a'),
  ({ api }) => api.get(),
])

scenario(
  'a listener only: keeps its own value and emits',
  (e) => ({ 'onUpdate:modelValue': accept(e) }),
  [({ api }) => api.set('a'), ({ api }) => api.get(), ({ api }) => api.set('a')],
)

scenario(
  'a starting value only: changes locally, until the prop changes',
  () => ({ modelValue: 'x' }),
  [
    ({ api }) => api.set('a'),
    ({ api }) => api.get(),
    ({ parent }) => (parent.title = 'unrelated'),
    ({ api }) => api.get(),
    ({ parent }) => (parent.modelValue = 'y'),
    ({ api }) => api.get(),
    ({ parent }) => (parent.modelValue = undefined),
    ({ api }) => api.get(),
  ],
)

test('v-model: the parent answers', async () => {
  const results = []
  for (const C of [ModelVue, ModelOwn]) {
    const emitted: unknown[] = []
    const box = { value: 'x' }
    let ctxParent: Record<string, unknown> | undefined
    const out = await run(
      C,
      {
        modelValue: 'x',
        'onUpdate:modelValue': (v: string) => {
          emitted.push(v)
          box.value = v
          ctxParent!.modelValue = v
        },
      },
      [
        ({ parent }) => void (ctxParent = parent),
        ({ api }) => api.set('a'),
        ({ api }) => api.get(),
        ({ api }) => api.set('a'),
        ({ parent }) => (parent.modelValue = 'z'),
        ({ api }) => api.get(),
      ],
    )
    results.push({ out, emitted })
  }
  expect(results[1]).toEqual(results[0])
})

scenario(
  'v-model refused: the parent keeps its value, repeats still emit',
  (e) => ({ modelValue: 'x', 'onUpdate:modelValue': accept(e) }),
  [
    ({ api }) => api.set('a'),
    ({ api }) => api.get(),
    ({ api }) => api.set('b'),
    ({ api }) => api.set('b'),
    ({ api }) => api.set('x'),
    ({ api }) => api.get(),
  ],
)

scenario('a set inside an effect', (e) => ({ modelValue: 'x', 'onUpdate:modelValue': accept(e) }), [
  ({ api }) => {
    let runs = 0
    watchEffect(() => {
      runs++
      api.set('e')
    })
    return runs
  },
  ({ api }) => api.get(),
])
