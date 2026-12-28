// One Select opened from many buttons (`triggerEl`): it draws no trigger, and focus goes in and back.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import SelectOutsideFixture from './fixtures/SelectOutsideFixture.vue'

const list = () => document.querySelector<HTMLElement>('[role="listbox"]')
const closed = () => vi.waitFor(() => expect(list()).toBeNull())
const active = () => {
  const id = document.activeElement?.getAttribute('aria-activedescendant')
  return id ? document.getElementById(id)?.textContent?.trim() : undefined
}

test('it draws no trigger, opens at the button and is named by it', async () => {
  const screen = await render(SelectOutsideFixture)
  expect(document.querySelector('.ui-select-trigger')).toBeNull()
  const button = screen.getByRole('button', { name: 'Assignee of two' })
  await button.click()
  await vi.waitFor(() => expect(document.activeElement).toBe(list()))
  expect(list()!.getAttribute('aria-label')).toBe('Assignee of two')
  const at = button.element().getBoundingClientRect()
  const panel = document.querySelector('.ui-select-positioner')!.getBoundingClientRect()
  expect(Math.abs(panel.left - at.left)).toBeLessThan(2)
  expect(panel.top).toBeGreaterThanOrEqual(at.bottom)
})

test('arrows, letters and Enter pick for the row that opened it, and focus goes back', async () => {
  const screen = await render(SelectOutsideFixture)
  const one = screen.getByRole('button', { name: 'Assignee of one' })
  const two = screen.getByRole('button', { name: 'Assignee of two' })
  await one.click()
  await vi.waitFor(() => expect(active()).toBe('Sam Taylor'))
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(active()).toBe('Alex Morgan'))
  await userEvent.keyboard('j')
  await vi.waitFor(() => expect(active()).toBe('Jo Carter'))
  await userEvent.keyboard('{Enter}')
  await closed()
  expect(one.element().textContent?.trim()).toBe('jo')
  expect(two.element().textContent?.trim()).toBe('Nobody')
  expect(document.activeElement).toBe(one.element())
})

test('the same button closes it, another moves it, and Escape changes nothing', async () => {
  const screen = await render(SelectOutsideFixture)
  const one = screen.getByRole('button', { name: 'Assignee of one' })
  const two = screen.getByRole('button', { name: 'Assignee of two' })
  await one.click()
  await vi.waitFor(() => expect(document.activeElement).toBe(list()))
  one.element().dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await closed()
  await one.click()
  await vi.waitFor(() => expect(active()).toBe('Sam Taylor'))
  two
    .element()
    .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }))
  two.element().dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await vi.waitFor(() => {
    expect(two.element().getAttribute('aria-expanded')).toBe('true')
    expect(active()).toBe('Alex Morgan')
  })
  await userEvent.keyboard('{Escape}')
  await closed()
  expect(two.element().textContent?.trim()).toBe('Nobody')
})

test('Tab closes it and carries on from the button', async () => {
  const screen = await render(SelectOutsideFixture)
  await screen.getByRole('button', { name: 'Assignee of two' }).click()
  await vi.waitFor(() => expect(document.activeElement).toBe(list()))
  await userEvent.keyboard('{Tab}')
  await closed()
  expect(document.activeElement?.textContent).toBe('After')
})

test('with `filter` the search box takes focus, and Escape gives it back', async () => {
  const screen = await render(SelectOutsideFixture, { props: { filter: true } })
  const two = screen.getByRole('button', { name: 'Assignee of two' })
  await two.click()
  await vi.waitFor(() => expect(document.activeElement?.tagName).toBe('INPUT'))
  await userEvent.keyboard('jo')
  await vi.waitFor(() => expect(active()).toBe('Jo Carter'))
  await userEvent.keyboard('{Enter}')
  await closed()
  expect(two.element().textContent?.trim()).toBe('jo')
  expect(document.activeElement).toBe(two.element())
  await two.click()
  await vi.waitFor(() => expect(document.activeElement?.tagName).toBe('INPUT'))
  await userEvent.keyboard('{Escape}')
  await closed()
  expect(document.activeElement).toBe(two.element())
})
