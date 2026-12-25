// The tooltip follows the row an arrow key reaches while the list keeps the focus. Left and Right
// too, where they move the row; in a field they move the caret.
import { afterEach, expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createApp, defineComponent, h, withDirectives } from 'vue'
import TooltipHost from '../src/components/TooltipHost/TooltipHost.vue'
import { vTooltip } from '../src/directives/vTooltip'

let app: ReturnType<typeof createApp> | undefined
afterEach(() => {
  app?.unmount()
  document.body.replaceChildren()
})
const seat = (id: string) =>
  withDirectives(h('span', { id, role: 'option' }, id), [[vTooltip, `Seat ${id}`]])

async function setup(tag: 'div' | 'input') {
  const holder = { 'aria-activedescendant': 'b', 'data-testid': 'holder', 'aria-label': 'Seats' }
  const Fixture = defineComponent(() => () => [
    tag === 'div'
      ? h('div', { ...holder, tabindex: 0, role: 'listbox' }, [seat('a'), seat('b')])
      : [h('input', holder), seat('a'), seat('b')],
    h(TooltipHost, { openDelay: 0 }),
  ])
  const root = document.createElement('div')
  root.style.padding = '80px'
  document.body.append(root)
  app = createApp(Fixture)
  app.mount(root)
  ;(page.getByTestId('holder').element() as HTMLElement).focus()
}
const shown = () => document.querySelector('.ui-tooltip-content')?.textContent?.trim()

test('Right shows the tooltip of the option it reached', async () => {
  await setup('div')
  await userEvent.keyboard('{ArrowRight}')
  await expect.poll(shown).toBe('Seat b')
})

test('Right in a field moves the caret and shows nothing', async () => {
  await setup('input')
  await userEvent.keyboard('{ArrowRight}')
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(shown()).toBeUndefined()
  await userEvent.keyboard('{ArrowDown}')
  await expect.poll(shown).toBe('Seat b')
})
