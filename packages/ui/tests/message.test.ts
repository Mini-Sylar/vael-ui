import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref } from 'vue'
import MessageFixture from './fixtures/MessageFixture.vue'
import Message from '../src/components/Message/Message.vue'
import { tab } from './utils/keys'

test.each([
  [{}, 'status'],
  [{ variant: 'error' }, 'alert'],
  [{ variant: 'warning' }, 'alert'],
  [{ variant: 'error', role: 'status' }, 'status'],
] as const)('%o renders role="%s"', async (props, role) => {
  const screen = await render(Message, { props, slots: { default: 'Heads up' } })
  await expect.element(screen.getByRole(role)).toBeVisible()
  expect(screen.container.querySelector('.ui-message')!.getAttribute('role')).toBe(role)
})

test('showIcon renders the variant icon; false omits the icon wrapper', async () => {
  const withIcon = await render(Message, { props: { variant: 'success' }, slots: { default: 'x' } })
  expect(withIcon.container.querySelector('.ui-message-icon svg')).not.toBeNull()

  const withoutIcon = await render(Message, {
    props: { variant: 'success', showIcon: false },
    slots: { default: 'x' },
  })
  expect(withoutIcon.container.querySelector('.ui-message-icon')).toBeNull()
})

test('closable renders a localized dismiss button that flips the model closed', async () => {
  const screen = await render(Message, { props: { closable: true }, slots: { default: 'Bye' } })
  const button = page.getByRole('button', { name: 'Dismiss' })
  await expect.element(button).toBeVisible()
  await button.click()
  await vi.waitFor(() => expect(screen.container.querySelector('.ui-message')).toBeNull())
})

test('beforeClose defers the close: data-state="closing" until the guard allows it', async () => {
  const captured: Array<() => void> = []
  const screen = await render(MessageFixture, {
    props: {
      beforeClose: () => new Promise<boolean>((allow) => void captured.push(() => allow(true))),
    },
  })

  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  await page.getByRole('button', { name: 'Dismiss' }).click()
  expect(captured.length).toBe(1)
  await expect.element(screen.getByTestId('closing-state')).toHaveTextContent('closing')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  expect(document.querySelector<HTMLElement>('.ui-message')!.dataset.state).toBe('closing')

  captured[0]()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('cancelClose reverses a pending close and voids a late answer', async () => {
  const captured: Array<() => void> = []
  const screen = await render(MessageFixture, {
    props: {
      beforeClose: () => new Promise<boolean>((allow) => void captured.push(() => allow(true))),
    },
  })

  await screen.getByTestId('trigger').click()
  await page.getByRole('button', { name: 'Dismiss' }).click()
  expect(captured.length).toBe(1)
  await expect.element(screen.getByTestId('closing-state')).toHaveTextContent('closing')

  await screen.getByTestId('cancel-close').click()
  await expect.element(screen.getByTestId('closing-state')).toHaveTextContent('open')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  captured[0]()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

test('details.cancel() on open-change vetoes the close', async () => {
  const screen = await render(MessageFixture, { props: { veto: true } })
  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

test('programmatic close() via the exposed instance works the same as the dismiss button', async () => {
  const screen = await render(MessageFixture)
  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  await screen.getByTestId('programmatic-close').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('forceMount keeps the node mounted (display:none) instead of removing it', async () => {
  const screen = await render(Message, {
    props: { forceMount: true, open: false },
    slots: { default: 'Always mounted' },
  })
  const el = screen.container.querySelector<HTMLElement>('.ui-message')
  expect(el).not.toBeNull()
  expect(getComputedStyle(el!).display).toBe('none')
})

test('escape hatch: keyboard-only dismiss is unaffected — no Escape handling of its own (stationary, not floating)', async () => {
  const screen = await render(Message, { props: { closable: true }, slots: { default: 'x' } })
  await userEvent.keyboard('{Escape}')
  expect(screen.container.querySelector('.ui-message')).not.toBeNull()
})

test('appearance="bare" drops the box, keeps variant/role/icon behavior', async () => {
  const screen = await render(Message, {
    props: { variant: 'error', appearance: 'bare' },
    slots: { default: 'Required' },
  })
  const el = screen.container.querySelector('.ui-message')!
  expect(el).toHaveClass('ui-message--bare')
  expect(el.getAttribute('role')).toBe('alert')
  expect(el.querySelector('.ui-message-icon svg')).not.toBeNull()
})

test('the status icon is vertically centred on the title line', async () => {
  const screen = await render(Message, {
    props: { variant: 'success', title: 'Saved' },
    slots: { default: 'All changes are stored.' },
  })
  const icon = screen.container.querySelector<HTMLElement>('.ui-message-icon')!
  const title = screen.container.querySelector<HTMLElement>('.ui-message-title')!
  const i = icon.getBoundingClientRect()
  const t = title.getBoundingClientRect()
  const lineHeight = parseFloat(getComputedStyle(title).lineHeight)
  expect(Math.abs(i.top + i.height / 2 - (t.top + lineHeight / 2))).toBeLessThan(0.5)
})

async function renderBetweenButtons() {
  const open = ref(true)
  const screen = await render({
    render: () => [
      h('button', { type: 'button' }, 'Before'),
      h(
        Message,
        {
          closable: true,
          open: open.value,
          'onUpdate:open': (value: boolean) => (open.value = value),
        },
        { default: () => 'Heads up' },
      ),
      h('button', { type: 'button' }, 'After'),
    ],
  })
  return { screen, open }
}

test('closing by keyboard moves focus to the next focusable element, not <body>', async () => {
  const { screen, open } = await renderBetweenButtons()
  ;(screen.getByRole('button', { name: 'Before' }).element() as HTMLElement).focus()
  await tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dismiss' }).element())
  await userEvent.keyboard('{Enter}')
  await vi.waitFor(() => expect(open.value).toBe(false))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'After' }).element())
})

test('closing with the mouse leaves focus where the browser puts it', async () => {
  const { screen, open } = await renderBetweenButtons()
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
  await vi.waitFor(() => expect(open.value).toBe(false))
  expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'After' }).element())
})

test.each(['success', 'error', 'warning', 'info'] as const)(
  'the %s icon draws as SVG',
  async (variant) => {
    const screen = await render(Message, { props: { variant }, slots: { default: 'x' } })
    const shape = screen.container.querySelector('.ui-message-icon svg')!.firstElementChild!
    expect(shape).toBeInstanceOf(SVGGeometryElement)
    expect((shape as SVGGeometryElement).getBBox().width).toBeGreaterThan(0)
  },
)
