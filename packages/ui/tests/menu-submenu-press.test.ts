// Pressing the row a submenu hangs off doesn't move the submenu.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'

test('the submenu stays where it is while its row is pressed and let go', async () => {
  await render(() =>
    h(
      Menu as never,
      {
        items: [
          { label: 'Text', value: 'text' },
          { label: 'Media', value: 'media', items: [{ label: 'Image', value: 'image' }] },
        ],
        open: true,
      },
      { trigger: () => h('button', 'Insert') },
    ),
  )
  const row = await vi.waitFor(() => {
    const el = document.querySelector<HTMLElement>('[aria-haspopup="menu"][role="menuitem"]')
    expect(el).toBeTruthy()
    return el!
  })
  await userEvent.hover(row)
  const submenu = await vi.waitFor(() => {
    const el = document.querySelectorAll<HTMLElement>('.ui-menu-positioner')[1]
    expect(el?.style.visibility).toBe('visible')
    return el!
  })
  await new Promise((resolve) => setTimeout(resolve, 400))
  const rest = submenu.getBoundingClientRect().left
  const seen: number[] = []
  let on = true
  const sample = () => {
    seen.push(submenu.getBoundingClientRect().left, row.getBoundingClientRect().width)
    if (on) requestAnimationFrame(sample)
  }
  const width = row.getBoundingClientRect().width
  sample()
  await userEvent.click(row, { delay: 300 })
  await new Promise((resolve) => setTimeout(resolve, 300))
  on = false
  expect([...new Set(seen)]).toEqual([rest, width])
})
