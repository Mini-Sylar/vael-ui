import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, type Component, type VNode } from 'vue'
import Input from '../src/components/Input/Input.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import { isWebKit } from './utils/keys'

// A button already has focus, then a field appears: the browser's own autofocus is spent by then.
function shownLater(field: () => VNode) {
  const shown = shallowRef(false)
  const inert = shallowRef(false)
  const App = defineComponent({
    setup: () => () => {
      const child = shown.value ? field() : null
      return [
        h('button', { id: 'toggle' }, 'Search'),
        h('button', { id: 'other' }, 'Other'),
        h('div', { inert: inert.value || undefined }, child ? [child] : []),
      ]
    },
  })
  return { App, shown, inert }
}

test('an autofocus Input shown later takes focus', async () => {
  const { App, shown } = shownLater(() => h(Input, { autofocus: true, 'aria-label': 'Find' }))
  const screen = await render(App)
  ;(screen.container.querySelector('#toggle') as HTMLElement).focus()
  shown.value = true
  await nextTick()
  expect(document.activeElement).toBe(screen.container.querySelector('input'))
})

test('Textarea and Combobox take focus the same way', async () => {
  for (const field of [
    () => h(Textarea as Component, { autofocus: '', 'aria-label': 'Note' }),
    () => h(Combobox as Component, { autofocus: true, items: ['A'], 'aria-label': 'Pick' }),
  ]) {
    const { App, shown } = shownLater(field)
    const screen = await render(App)
    ;(screen.container.querySelector('#toggle') as HTMLElement).focus()
    shown.value = true
    await nextTick()
    expect(document.activeElement).toBe(screen.container.querySelector('input, textarea'))
    screen.unmount()
  }
})

test('inside an inert column it waits for inert to lift', async () => {
  const { App, shown, inert } = shownLater(() =>
    h(Input, { autofocus: true, 'aria-label': 'Find' }),
  )
  const screen = await render(App)
  inert.value = true
  shown.value = true
  await nextTick()
  const input = screen.container.querySelector('input')
  expect(document.activeElement).not.toBe(input)
  inert.value = false
  await nextTick()
  await new Promise((r) => setTimeout(r))
  expect(document.activeElement).toBe(input)
})

// Safari's own autofocus takes it, with no code of ours.
test.skipIf(isWebKit)('focus moved elsewhere before inert lifts wins', async () => {
  const { App, shown, inert } = shownLater(() =>
    h(Input, { autofocus: true, 'aria-label': 'Find' }),
  )
  const screen = await render(App)
  inert.value = true
  shown.value = true
  await nextTick()
  const other = screen.container.querySelector('#other') as HTMLElement
  other.focus()
  inert.value = false
  await nextTick()
  await new Promise((r) => setTimeout(r))
  expect(document.activeElement).toBe(other)
})

test('without autofocus nothing moves', async () => {
  const { App, shown } = shownLater(() => h(Input, { 'aria-label': 'Find' }))
  const screen = await render(App)
  const toggle = screen.container.querySelector('#toggle') as HTMLElement
  toggle.focus()
  shown.value = true
  await nextTick()
  expect(document.activeElement).toBe(toggle)
})
