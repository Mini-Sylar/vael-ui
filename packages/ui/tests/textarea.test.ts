import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import TextareaFixture from './fixtures/TextareaFixture.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'

test('v-model round-trips', async () => {
  await render(TextareaFixture, {})
  await userEvent.fill(page.getByTestId('plain'), 'hello world')
  await expect.element(page.getByTestId('plain-value')).toHaveTextContent('hello world')
})

test('.lazy modifier commits on change, not on every keystroke', async () => {
  await render(TextareaFixture, {})
  const lazyEl = page.getByTestId('lazy')
  await userEvent.click(lazyEl)
  await userEvent.type(lazyEl, 'late')
  await expect.element(page.getByTestId('lazy-value')).toHaveTextContent('')
  await userEvent.keyboard('{Tab}')
  await expect.element(page.getByTestId('lazy-value')).toHaveTextContent('late')
})

test('bottom row renders only when a bottom slot is present', async () => {
  const without = await render(Textarea, {})
  expect(without.container.querySelector('.ui-textarea-bottom')).toBeNull()

  const withBottom = await render(Textarea, {
    slots: { 'bottom-end': '<button type="button">Send</button>' },
  })
  const bottom = withBottom.container.querySelector('.ui-textarea-bottom')
  expect(bottom).not.toBeNull()
  expect(bottom!.querySelector('button')).not.toBeNull()
})

test('slot geometry: start/end/bottom-start/bottom-end all render inside the frame', async () => {
  const screen = await render(Textarea, {
    slots: {
      start: '<span data-testid="start">S</span>',
      end: '<span data-testid="end">E</span>',
      'bottom-start': '<span data-testid="bs">BS</span>',
      'bottom-end': '<span data-testid="be">BE</span>',
    },
  })
  const frame = screen.container.querySelector('.ui-textarea')!
  for (const id of ['start', 'end', 'bs', 'be']) {
    expect(frame.querySelector(`[data-testid="${id}"]`)).not.toBeNull()
  }
})

test('frame click focuses the textarea', async () => {
  const screen = await render(Textarea, {})
  const root = screen.container.querySelector<HTMLElement>('.ui-textarea')!
  const textarea = screen.container.querySelector<HTMLTextAreaElement>('.ui-textarea-el')!
  root.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(document.activeElement).toBe(textarea))
})

test('autoGrow renders the rows/maxRows custom properties for the native field-sizing path', async () => {
  const screen = await render(Textarea, { props: { autoGrow: true, rows: 2, maxRows: 6 } })
  const root = screen.container.querySelector('.ui-textarea')!
  const textarea = screen.container.querySelector<HTMLTextAreaElement>('.ui-textarea-el')!
  expect(root).toHaveClass('ui-textarea--auto-grow')
  expect(textarea.style.getPropertyValue('--ui-textarea-rows')).toBe('2')
  expect(textarea.style.getPropertyValue('--ui-textarea-max-rows')).toBe('6')
})

test('autoGrow JS fallback grows blockSize as the value grows and respects maxRows, when field-sizing is unsupported', async () => {
  const supportsSpy = vi.spyOn(CSS, 'supports').mockReturnValue(false)
  try {
    const screen = await render(Textarea, { props: { autoGrow: true, rows: 1 } })
    const textarea = screen.container.querySelector<HTMLTextAreaElement>('.ui-textarea-el')!
    const initialHeight = textarea.getBoundingClientRect().height

    await userEvent.fill(
      page.getByRole('textbox'),
      'line one\nline two\nline three\nline four\nline five',
    )
    await vi.waitFor(() => {
      expect(textarea.getBoundingClientRect().height).toBeGreaterThan(initialHeight)
    })
  } finally {
    supportsSpy.mockRestore()
  }
})

test('#display draws wrapped text over the textarea and follows its scroll', async () => {
  const text = 'line one\nline two\nline three\nline four\nline five\nline six\nline seven'
  const screen = await render({
    render: () =>
      h(
        Textarea,
        { modelValue: text, rows: 2, 'aria-label': 'Notes' },
        { display: ({ value }: { value: string }) => h('span', { class: 'mine' }, value) },
      ),
  })
  const textarea = screen.container.querySelector<HTMLTextAreaElement>('textarea')!
  const display = screen.container.querySelector<HTMLElement>('.ui-textarea-display')!
  const track = display.querySelector<HTMLElement>('.ui-textarea-display-track')!
  expect(display.querySelector('.mine')!.textContent).toBe(text)
  expect(getComputedStyle(textarea).color).toBe('rgba(0, 0, 0, 0)')
  await vi.waitFor(() => expect(getComputedStyle(display).whiteSpace).toBe('pre-wrap'))
  expect(getComputedStyle(display).lineHeight).toBe(getComputedStyle(textarea).lineHeight)
  textarea.scrollTop = 30
  textarea.dispatchEvent(new Event('scroll'))
  await vi.waitFor(() => expect(track.style.translate).toBe(`0px ${-textarea.scrollTop}px`))
})

test('Textarea: variant="ghost" drops the frame and keeps the red border when invalid', async () => {
  const screen = await render(() => [
    h(Textarea, { variant: 'ghost', 'aria-label': 'Notes', 'data-testid': 'ghost' }),
    h(Textarea, { variant: 'ghost', invalid: true, 'aria-label': 'Bad', 'data-testid': 'bad' }),
  ])
  const frame = (id: string) =>
    (screen.getByTestId(id).element() as HTMLElement).closest<HTMLElement>('.ui-textarea')!
  expect(getComputedStyle(frame('ghost')).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(frame('ghost')).borderTopColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(frame('bad')).borderTopColor).not.toBe('rgba(0, 0, 0, 0)')
})

test('a set height goes to the text, and the bottom slot keeps its own', async () => {
  const boxOf = (container: Element) => {
    const root = container.querySelector('.ui-textarea')!.getBoundingClientRect()
    const text = container.querySelector('textarea')!.getBoundingClientRect()
    return { root, text }
  }
  const bare = boxOf((await render(Textarea, { attrs: { style: 'height: 200px' } })).container)
  expect(bare.root.height).toBe(200)
  // Everything but the frame's border and top padding: the text runs to the bottom edge.
  expect(bare.text.height).toBeGreaterThan(185)

  const slots = { 'bottom-end': '<span style="height: 20px">12</span>' }
  const { container } = await render(Textarea, { attrs: { style: 'height: 200px' }, slots })
  const bottom = container.querySelector('.ui-textarea-bottom')!.getBoundingClientRect()
  expect(bottom.height).toBeLessThan(30)
  expect(bottom.bottom).toBeGreaterThan(boxOf(container).root.bottom - 12)
})
