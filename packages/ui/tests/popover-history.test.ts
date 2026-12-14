import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import HistoryMenuFixture from './fixtures/HistoryMenuFixture.vue'

const settle = () => new Promise((resolve) => setTimeout(resolve, 150))
const text = (screen: Awaited<ReturnType<typeof render>>, id: string) =>
  screen.getByTestId(id).element().textContent

async function openBoth() {
  const screen = await render(HistoryMenuFixture)
  await screen.getByTestId('open-dialog').click()
  await expect.element(page.getByRole('dialog', { name: 'Sheet' })).toBeVisible()
  await page.getByTestId('trigger').click()
  await expect.element(page.getByRole('menu')).toBeVisible()
  return screen
}

test('a back gesture closes the menu first, then the dialog under it', async () => {
  const screen = await openBoth()
  history.back()
  await vi.waitFor(() => expect(text(screen, 'state-menu')).toBe('closed'))
  await settle()
  expect(text(screen, 'state-dialog')).toBe('open')

  history.back()
  await vi.waitFor(() => expect(text(screen, 'state-dialog')).toBe('closed'))
})

test('Escape on the menu takes its entry back, so one back gesture closes the dialog', async () => {
  const screen = await openBoth()
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(text(screen, 'state-menu')).toBe('closed'))
  await settle()
  expect(text(screen, 'state-dialog')).toBe('open')

  history.back()
  await vi.waitFor(() => expect(text(screen, 'state-dialog')).toBe('closed'))
})

test('a menu item whose page is still loading is not cancelled by the close', async () => {
  history.replaceState({ page: 'start' }, '')
  await openBoth()
  await page.getByRole('menuitem', { name: 'Open page' }).click()
  await vi.waitFor(() => expect(history.state?.page).toBe('loaded later'))
})
