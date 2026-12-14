import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import CascadeSelectFixture from './fixtures/CascadeSelectFixture.vue'
import type { CascadeSelectItem } from '../src/components/CascadeSelect/CascadeSelect.vue'

beforeEach(() => {
  for (const el of document.querySelectorAll('.ui-menu-positioner')) el.remove()
})

const focusedText = () => document.activeElement?.textContent?.trim()

// Over 100 rows, so the menu runs its own windowed typeahead.
function cities(extra: string[]): CascadeSelectItem[] {
  const rows = Array.from({ length: 120 }, (_, i) => ({ label: `City ${i}`, value: `c${i}` }))
  rows.splice(60, 0, ...extra.map((label, i) => ({ label, value: `x${i}` })))
  return rows
}

test('a long menu reads letters as Select does: "l" reaches Łódź, "e" reaches Évian', async () => {
  const screen = await render(CascadeSelectFixture, {
    props: { items: cities(['Łódź', '  Évian']) },
  })
  await screen.getByRole('button').first().click()
  await vi.waitFor(() => expect(focusedText()).toBe('City 0'))

  await userEvent.keyboard('l')
  await vi.waitFor(() => expect(focusedText()).toBe('Łódź'))
  // Past the typeahead's 500 ms reset, so "e" starts a new search.
  await new Promise((resolve) => setTimeout(resolve, 600))
  await userEvent.keyboard('e')
  await vi.waitFor(() => expect(focusedText()).toBe('Évian'))
})
