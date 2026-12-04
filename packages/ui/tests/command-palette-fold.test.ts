import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'
import type { CommandPaletteItem } from '../src/components/CommandPalette/CommandPalette.vue'

const items: CommandPaletteItem[] = [
  { id: 'cafe', label: 'Open Café' },
  { id: 'lodz', label: 'Go to Łódź' },
  { id: 'street', label: 'Rename', keywords: ['Straße'] },
  { id: 'other', label: 'New File' },
]

test('the search reads letters as Select does, in labels and keywords', async () => {
  await render(CommandPalette, { props: { open: true, items } })
  const input = page.getByRole('combobox')
  for (const [query, label] of [
    ['cafe', 'Open Café'],
    ['lodz', 'Go to Łódź'],
    ['strasse', 'Rename'],
  ]) {
    await userEvent.clear(input)
    await userEvent.type(input, query)
    expect(page.getByRole('option').all()).toHaveLength(1)
    await expect.element(page.getByRole('option').first()).toHaveTextContent(label)
  }
})
