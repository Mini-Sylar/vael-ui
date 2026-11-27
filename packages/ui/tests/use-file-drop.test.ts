// useFileDrop: browse() opens a file picker, with or without a drop target.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import { useFileDrop } from '../src/composables/useFileDrop'

afterEach(() => {
  vi.restoreAllMocks()
})

// Catches the picker input instead of opening the OS dialog, and picks `files` in it.
function stubPicker() {
  const opened: HTMLInputElement[] = []
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
    this: HTMLInputElement,
  ) {
    opened.push(this)
  })
  return {
    opened,
    pick(files: File[]) {
      const input = opened.at(-1)!
      const transfer = new DataTransfer()
      for (const file of files) transfer.items.add(file)
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
    },
  }
}

const pdf = new File(['a'], 'a.pdf', { type: 'application/pdf' })

const png = new File(['b'], 'b.png', { type: 'image/png' })

test('useFileDrop: browse() opens a picker with accept and multiple, with no drop target', async () => {
  const picker = stubPicker()
  const onFiles = vi.fn()
  const multiple = shallowRef(true)
  let browse!: () => void
  const screen = await render(
    defineComponent({
      setup() {
        ;({ browse } = useFileDrop({ onFiles, accept: 'image/*', multiple }))
        return () => h('div')
      },
    }),
  )
  expect(picker.opened).toHaveLength(0)
  browse()
  const input = picker.opened[0]!
  expect(input.type).toBe('file')
  expect(input.accept).toBe('image/*')
  expect(input.multiple).toBe(true)
  expect(input.isConnected).toBe(false)
  picker.pick([pdf, png])
  expect(onFiles).toHaveBeenLastCalledWith([pdf, png])
  // Cleared, so the same file can be picked again.
  expect(input.value).toBe('')

  multiple.value = false
  browse()
  expect(picker.opened[1]).toBe(input)
  expect(input.multiple).toBe(false)
  picker.pick([png])
  expect(onFiles).toHaveBeenLastCalledWith([png])
  await screen.unmount()
})

test('useFileDrop: browse() does nothing while disabled; a drop target still takes drops', async () => {
  const picker = stubPicker()
  const onFiles = vi.fn()
  const disabled = shallowRef(true)
  let browse!: () => void
  const screen = await render(
    defineComponent({
      setup() {
        const zone = shallowRef<HTMLElement | null>(null)
        ;({ browse } = useFileDrop(zone, { onFiles, disabled, multiple: false }))
        return () => h('div', { ref: zone, 'data-testid': 'zone' })
      },
    }),
  )
  browse()
  expect(picker.opened).toHaveLength(0)
  disabled.value = false
  const zone = screen.container.querySelector('[data-testid="zone"]')!
  const transfer = new DataTransfer()
  transfer.items.add(pdf)
  transfer.items.add(png)
  zone.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
  // multiple: false passes the first file of a drop.
  expect(onFiles).toHaveBeenCalledWith([pdf])
  await screen.unmount()
})
