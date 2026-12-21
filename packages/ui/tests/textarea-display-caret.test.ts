// A #display part that takes the pointer still puts the caret where it's pressed.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Textarea from '../src/components/Textarea/Textarea.vue'

test('pressing a hoverable word in #display puts the caret in that word', async () => {
  await render(() =>
    h(
      Textarea,
      { modelValue: 'hello @Sam Taylor here', 'aria-label': 'Note', rows: 2 },
      {
        display: ({ value }: { value: string }) => [
          'hello ',
          h('span', { class: 'mention', style: 'pointer-events: auto' }, '@Sam Taylor'),
          value.slice('hello @Sam Taylor'.length),
        ],
      },
    ),
  )
  const field = document.querySelector('textarea')!
  const mention = document.querySelector<HTMLElement>('.mention')!
  const box = mention.getBoundingClientRect()
  // A third of the way into "@Sam Taylor": inside "Sam".
  await userEvent.click(mention, { position: { x: box.width / 3, y: box.height / 2 } })
  expect(document.activeElement).toBe(field)
  expect(field.selectionStart).toBeGreaterThan(6)
  expect(field.selectionStart).toBeLessThan(13)
  expect(field.selectionEnd).toBe(field.selectionStart)
})
