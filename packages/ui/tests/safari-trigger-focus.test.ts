// Safari doesn't focus a clicked button: its press focuses the nearest focusable ancestor instead.
import '../src/style.css'
import { h, shallowRef } from 'vue'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'
import Button from '../src/components/Button/Button.vue'
import SpeedDial from '../src/components/SpeedDial/SpeedDial.vue'

const items = [{ label: 'Home' }, { label: 'Files' }]
const trigger = () => h(Button, null, () => 'Open')
const cases = {
  SpeedDial: (props: object) => h(SpeedDial, { items, ...props }),
  Menu: (props: object) => h(Menu, { items, ...props }, { trigger }),
  Popover: (props: object) =>
    h(Popover, { openOnTriggerClick: true, ...props }, { trigger, default: () => 'Panel' }),
}

test.each(Object.entries(cases))(
  '%s closes on a second click of its trigger inside a focusable box',
  async (_, draw) => {
    const open = shallowRef(false)
    const told: boolean[] = []
    const { container } = await render({
      render: () =>
        h('main', { tabindex: -1, style: 'padding: 200px' }, [
          draw({
            open: open.value,
            'onUpdate:open': (now: boolean) => told.push((open.value = now)),
          }),
        ]),
    })
    const button = container.querySelector('button')!
    await userEvent.click(button)
    expect(told).toEqual([true])
    // As Safari does on the press, whatever this browser does.
    container.querySelector('main')!.focus()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(told).toEqual([true])
    await userEvent.click(button)
    expect(told).toEqual([true, false])
  },
)
