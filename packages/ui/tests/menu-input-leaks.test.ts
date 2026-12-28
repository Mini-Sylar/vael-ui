import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'
import { trackResources } from './utils/resources'

const people = [
  { label: 'Alex Morgan', value: 'alex' },
  { label: 'Sam Taylor', value: 'sam' },
]
const frames = (n = 3) =>
  new Promise<void>((resolve) => {
    const step = () => (n-- ? requestAnimationFrame(step) : setTimeout(resolve, 50))
    step()
  })

// Before tracking: the input chunk, floating code and shared styles load once and stay.
test('warm up', async () => {
  await import('../src/composables/menuInput')
  const open = shallowRef(true)
  const field = shallowRef<HTMLElement | null>(null)
  const screen = await render(
    defineComponent(() => () => [
      h(Textarea, { ref: field, 'aria-label': 'Note' }),
      h(Menu as never, {
        open: open.value,
        items: people,
        triggerEl: field.value,
        'aria-label': 'People',
      }),
    ]),
  )
  await frames(10)
  screen.unmount()
  await frames()
})

// Each way it can end: closed then gone, gone while open, gone in the tick it opened.
for (const ending of ['close then unmount', 'unmount while open', 'unmount as it opens'] as const)
  test(`a field-driven Menu leaves nothing behind: ${ending}`, async () => {
    const tracker = trackResources()
    try {
      const open = shallowRef(ending !== 'unmount as it opens')
      const field = shallowRef<HTMLElement | null>(null)
      const screen = await render(
        defineComponent(() => () => [
          h(Textarea, { ref: field, class: 'field', 'aria-label': 'Note' }),
          h(Menu as never, {
            open: open.value,
            items: people,
            triggerEl: field.value,
            'aria-label': 'People',
          }),
        ]),
      )
      const textarea = () => document.querySelector('.field textarea')!
      if (ending === 'unmount as it opens') {
        await frames()
        open.value = true
        await nextTick()
        screen.unmount()
      } else {
        await frames(10)
        expect(textarea().getAttribute('aria-controls')).toBeTruthy()
        if (ending === 'close then unmount') {
          open.value = false
          await frames()
          // The field gets its own attributes back as soon as it closes.
          expect(textarea().hasAttribute('aria-controls')).toBe(false)
          expect(textarea().hasAttribute('aria-activedescendant')).toBe(false)
        }
        screen.unmount()
      }
      await frames(10)
      const left = tracker.snapshot()
      expect(left.listeners).toEqual([])
      expect(left.observers).toEqual([])
      expect(left.frames).toBe(0)
      expect(left.intervals).toBe(0)
    } finally {
      tracker.restore()
    }
  })
