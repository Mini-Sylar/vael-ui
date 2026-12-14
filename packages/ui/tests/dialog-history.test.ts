import '../src/style.css'
import { page } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import HistoryDialogsFixture from './fixtures/HistoryDialogsFixture.vue'

const settle = () => new Promise((resolve) => setTimeout(resolve, 150))

function waitForPopState() {
  return new Promise<void>((resolve) =>
    window.addEventListener('popstate', () => setTimeout(resolve), { once: true }),
  )
}

test('closing a nested closeOnHistoryBack dialog leaves the outer one open', async () => {
  const startLength = history.length
  const screen = await render(HistoryDialogsFixture)
  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()
  await screen.getByTestId('open-b').click()
  await expect.element(page.getByRole('dialog', { name: 'Inner' })).toBeVisible()

  const popped = waitForPopState()
  await page.getByRole('dialog', { name: 'Inner' }).getByRole('button', { name: 'Close' }).click()
  await popped
  await settle()

  await expect.element(screen.getByTestId('state-b')).toHaveTextContent('closed')
  await expect.element(screen.getByTestId('state-a')).toHaveTextContent('open')

  // A real back gesture still closes the outer dialog.
  history.back()
  await vi.waitFor(() => expect(screen.getByTestId('state-a').element().textContent).toBe('closed'))
  expect(history.length).toBeGreaterThanOrEqual(startLength)
})

test('reopening a closeOnHistoryBack dialog right after closing it keeps it open', async () => {
  const screen = await render(HistoryDialogsFixture)
  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()

  // Behind the overlay, so dispatch the click directly.
  ;(screen.getByTestId('reopen-a').element() as HTMLElement).click()
  await settle()

  await expect.element(screen.getByTestId('state-a')).toHaveTextContent('open')
  expect(history.state?.__uiDialog).toBeTruthy()

  history.back()
  await vi.waitFor(() => expect(screen.getByTestId('state-a').element().textContent).toBe('closed'))
})

test('a page change that begins as the dialog closes is not undone by its back()', async () => {
  const screen = await render(HistoryDialogsFixture)
  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()

  ;(screen.getByTestId('leave-a').element() as HTMLElement).click()
  await settle()

  await expect.element(screen.getByTestId('state-a')).toHaveTextContent('closed')
  expect(history.state?.page).toBe('elsewhere')
})

test('a link in the dialog whose page is still loading is not cancelled by its back()', async () => {
  history.replaceState({ page: 'start' }, '')
  const screen = await render(HistoryDialogsFixture)
  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()

  await page.getByRole('dialog', { name: 'Outer' }).getByTestId('go-later').click()
  await vi.waitFor(() => expect(history.state?.page).toBe('loaded later'))

  // The page took the dialog's entry: one step back is the page before the dialog.
  history.back()
  await vi.waitFor(() => expect(history.state?.page).toBe('start'))
})

test('a page change that commits as the dialog closes takes its entry', async () => {
  history.replaceState({ page: 'start' }, '')
  const screen = await render(HistoryDialogsFixture)
  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()

  ;(screen.getByTestId('leave-a').element() as HTMLElement).click()
  await settle()
  expect(history.state?.page).toBe('elsewhere')
  history.back()
  await vi.waitFor(() => expect(history.state?.page).toBe('start'))
})

test('after the app closes a dialog with no page change, one step back leaves the page', async () => {
  history.replaceState({ page: 'before' }, '')
  history.pushState({ page: 'here' }, '')
  const screen = await render(HistoryDialogsFixture)
  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()

  await page.getByRole('dialog', { name: 'Outer' }).getByTestId('done-a').click()
  await settle()
  await expect.element(screen.getByTestId('state-a')).toHaveTextContent('closed')

  // The dialog's entry showed this same page: the step back goes on past it.
  history.back()
  await vi.waitFor(() => expect(history.state?.page).toBe('before'))
})

test('a close by the back gesture does not make the next close, by the app, step back', async () => {
  history.replaceState({ page: 'start' }, '')
  const screen = await render(HistoryDialogsFixture)
  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()
  history.back()
  await vi.waitFor(() => expect(screen.getByTestId('state-a').element().textContent).toBe('closed'))

  await screen.getByTestId('open-a').click()
  await expect.element(page.getByRole('dialog', { name: 'Outer' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Outer' }).getByTestId('go-later').click()
  // The page change that was on its way lands, instead of being cancelled by a step back.
  await vi.waitFor(() => expect(history.state?.page).toBe('loaded later'))
})
