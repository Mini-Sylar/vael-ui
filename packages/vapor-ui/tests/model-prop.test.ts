// In Vapor too, useModelProp follows defineModel's rules: every scenario runs on both and must match.
import { expect, test } from 'vitest'
import { createVaporApp, nextTick, shallowReactive } from 'vue'
import type { Component } from 'vue'
import ParentOwn from './fixtures/VModelParentOwn.vue'
import ParentVue from './fixtures/VModelParentVue.vue'

type Api = { set: (v: string) => void; get: () => string }
type Ctx = { api: Api; text: () => string; set: (key: string, value: unknown) => void }
type Step = (ctx: Ctx) => unknown

async function run(Parent: Component, initial: Record<string, unknown>, steps: Step[]) {
  const state = shallowReactive({ props: initial })
  const el = document.createElement('div')
  const app = createVaporApp(Parent as never, { state: () => state } as never)
  const root = app.mount(el) as unknown as { child: () => Api }
  const ctx: Ctx = {
    get api() {
      return root.child()
    },
    text: () => el.textContent ?? '',
    set: (key, value) => void (state.props = { ...state.props, [key]: value }),
  }
  const out: unknown[] = []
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
  initial: (emitted: unknown[], ctx: () => Ctx) => Record<string, unknown>,
  steps: Step[],
) {
  test(name, async () => {
    const results = []
    for (const Parent of [ParentVue, ParentOwn]) {
      const emitted: unknown[] = []
      let ctx!: Ctx
      const out = await run(
        Parent,
        initial(emitted, () => ctx),
        [(c) => void (ctx = c), ...steps],
      )
      results.push({ out, emitted })
    }
    expect(results[1]).toEqual(results[0])
  })
}

const log = (e: unknown[]) => (v: string) => void e.push(v)

scenario('no binding: keeps its own value', () => ({}), [
  ({ api }) => api.get(),
  ({ api }) => api.set('a'),
  ({ api }) => api.get(),
])
scenario(
  'a listener only: keeps its own value and emits',
  (e) => ({ 'onUpdate:modelValue': log(e) }),
  [({ api }) => api.set('a'), ({ api }) => api.get()],
)
scenario(
  'a starting value only: changes locally, until the prop changes',
  () => ({ modelValue: 'x' }),
  [
    ({ api }) => api.set('a'),
    ({ api }) => api.get(),
    ({ set }) => set('title', 'unrelated'),
    ({ api }) => api.get(),
    ({ set }) => set('modelValue', 'y'),
    ({ api }) => api.get(),
  ],
)
scenario(
  'v-model: the parent answers',
  (e, ctx) => ({
    modelValue: 'x',
    'onUpdate:modelValue': (v: string) => (e.push(v), ctx().set('modelValue', v)),
  }),
  [
    ({ api }) => api.set('a'),
    ({ api }) => api.get(),
    ({ set }) => set('modelValue', 'z'),
    ({ api }) => api.get(),
  ],
)
scenario(
  'v-model refused: the parent keeps its value, repeats still emit',
  (e) => ({ modelValue: 'x', 'onUpdate:modelValue': log(e) }),
  [
    ({ api }) => api.set('a'),
    ({ api }) => api.get(),
    ({ api }) => api.set('b'),
    ({ api }) => api.set('b'),
    ({ api }) => api.set('x'),
    ({ api }) => api.get(),
  ],
)
