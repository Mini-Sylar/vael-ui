// Sortable's `motion.spring`: the rows' own springs (moving, landing) take it.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'

const springs: unknown[] = []
vi.mock('../src/motion/useSpringValue', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/motion/useSpringValue')>()
  return {
    ...real,
    createSpring: (...args: Parameters<typeof real.createSpring>) => {
      springs.push(args[1])
      return real.createSpring(...args)
    },
  }
})

const frame = () => new Promise(requestAnimationFrame)

async function moveDown(spring: object, styled: boolean) {
  const { default: Sortable } = await import('../src/components/Sortable/Sortable.vue')
  const { default: ConfigProvider } =
    await import('../src/components/ConfigProvider/ConfigProvider.vue')
  const list = () =>
    h(Sortable as never, {
      items: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
        { value: 'c', label: 'C' },
      ],
      motion: styled ? undefined : { spring },
    })
  render(() =>
    styled ? h(ConfigProvider, { motion: { version: 1, sortable: { spring } } }, list) : list(),
  )
  for (let i = 0; i < 3; i++) await frame()
  const handle = document.querySelector<HTMLElement>('.ui-sortable-handle')!
  handle.focus()
  handle.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
  await frame()
  handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  await vi.waitFor(() => expect(springs).toContainEqual(spring))
}

test('a row moved with the keyboard rides your spring', async () => {
  await moveDown({ damping: 0.6, response: 0.45 }, false)
})

test("a style's sortable spring reaches the rows too", async () => {
  document.body.innerHTML = ''
  await moveDown({ damping: 0.7, response: 0.55 }, true)
})
