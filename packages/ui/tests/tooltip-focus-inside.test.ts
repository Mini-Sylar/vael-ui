import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { beforeEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, withDirectives } from 'vue'
import Button from '../src/components/Button/Button.vue'
import SpeedDial from '../src/components/SpeedDial/SpeedDial.vue'
import TooltipHost from '../src/components/TooltipHost/TooltipHost.vue'
import { __resetTooltipWarmth } from '../src/composables/useTooltip'
import { vTooltip } from '../src/directives/vTooltip'
import { tab } from './utils/keys'

const hint = (text: string) => withDirectives(h('span', text[0]), [[vTooltip, text]])

beforeEach(() => {
  __resetTooltipWarmth()
  for (const el of document.querySelectorAll('.ui-tooltip-positioner')) el.remove()
})

test('focus on a button shows the tooltip of the icon inside it, and leaving hides it', async () => {
  const screen = await render({
    render: () => [
      h(Button, null, { default: () => hint('Photo') }),
      h(Button, null, { default: () => 'Next' }),
      h(TooltipHost),
    ],
  })
  await tab()
  await expect.element(screen.getByRole('tooltip')).toHaveTextContent('Photo')
  // Read out with the button that has the focus.
  expect(document.activeElement?.getAttribute('aria-describedby')).toBe(
    screen.getByRole('tooltip').element().id,
  )
  await tab()
  await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument()
})

test('a SpeedDial action shows the tooltip in its #item slot from the keyboard', async () => {
  const screen = await render({
    render: () => [
      h('div', { style: 'padding: 200px' }, [
        h(
          SpeedDial as any,
          { items: [{ label: 'Photo', icon: 'i' }], ariaLabel: 'Add', motion: false },
          { item: ({ item }: { item: { label: string } }) => hint(item.label) },
        ),
      ]),
      h(TooltipHost),
    ],
  })
  await tab()
  ;(document.activeElement as HTMLElement).click()
  await expect.element(screen.getByRole('menuitem')).toBeVisible()
  ;(screen.getByRole('menuitem').element() as HTMLElement).focus()
  await expect.element(screen.getByRole('tooltip')).toHaveTextContent('Photo')
})

test('focus on a box that only holds a tooltip shows nothing', async () => {
  const screen = await render({
    render: () => [h('section', { tabindex: 0 }, [hint('Inside')]), h(TooltipHost)],
  })
  await tab()
  expect(document.activeElement?.tagName).toBe('SECTION')
  await expect.element(screen.getByRole('tooltip')).not.toBeInTheDocument()
})

test("an icon Button's hit area leaves the pointer to a tooltip on its icon", async () => {
  const screen = await render({
    render: () => [
      h('div', { style: 'padding: 100px' }, [
        h(Button, { icon: true, ariaLabel: 'Photo' }, { default: () => hint('Photo') }),
      ]),
      h(TooltipHost, { openDelay: 0 }),
    ],
  })
  const button = screen.getByRole('button').element()
  await userEvent.hover(button.querySelector('span[data-ui-tooltip]')!)
  await expect.element(screen.getByRole('tooltip')).toHaveTextContent('Photo')
  // The area still reaches past the inner content, on every side.
  const inner = button.querySelector('.ui-button-inner')!.getBoundingClientRect()
  const under = document.elementFromPoint(inner.left - 1, inner.top + inner.height / 2)
  expect(button.contains(under)).toBe(true)
})
