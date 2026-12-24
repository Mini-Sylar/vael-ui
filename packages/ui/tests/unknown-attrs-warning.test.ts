// In development an attribute no prop or element takes warns once, instead of silently doing nothing.
import { afterEach, expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Button from '../src/components/Button/Button.vue'
import ButtonGroup from '../src/components/ButtonGroup/ButtonGroup.vue'
import Input from '../src/components/Input/Input.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Popover from '../src/components/Popover/Popover.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'

const warns = () =>
  (console.warn as unknown as { mock: { calls: unknown[][] } }).mock.calls
    .map((c) => String(c[0]))
    .filter((m) => m.startsWith('[vael-ui] <'))

afterEach(() => vi.restoreAllMocks())

test('a misspelled prop warns, naming the component and the attribute', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(Textarea, { attrs: { 'auto-resize': '' } })
  await vi.waitFor(() => expect(warns()).toHaveLength(1))
  expect(warns()[0]).toContain('<Textarea> has no `auto-resize` prop')
})

test('an attribute the element ignores warns: size on a ButtonGroup', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(ButtonGroup, {
    attrs: { size: 'sm' },
    slots: { default: () => h(Button, () => 'A') },
  })
  await vi.waitFor(() => expect(warns().join()).toContain('<ButtonGroup> has no `size` prop'))
  expect(warns()[0]).toContain('on a <div>')
})

test('a prop on a panel that renders later warns once it opens: disabled on a Menu', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(Menu, {
    props: { items: [{ label: 'One' }] },
    attrs: { disabled: true },
    slots: { trigger: () => h(Button, () => 'Open') },
  })
  await page.getByRole('button', { name: 'Open' }).click()
  await vi.waitFor(() => expect(warns().join()).toContain('<Menu> has no `disabled` prop'))
})

test('a misspelled prop on an open Dialog names the Dialog, not its inner panel', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(Dialog, { props: { open: true, title: 'T' }, attrs: { disabled: true } })
  await vi.waitFor(() => expect(warns().join()).toContain('<Dialog> has no `disabled` prop'))
})

test('a misspelled prop on an open Popover names the Popover, not its inner panel', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(Popover, { props: { open: true }, attrs: { disabled: true } })
  await vi.waitFor(() => expect(warns().join()).toContain('<Popover> has no `disabled` prop'))
})

test('an attribute a child component takes stays quiet: to on a Button as a link component', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const Link = { props: ['to'], render: () => h('a', { href: '#' }, 'Go') }
  await render(Button, { props: { as: Link }, attrs: { to: '/home' } })
  await new Promise((r) => setTimeout(r, 50))
  expect(warns()).toEqual([])
})

test('real HTML attributes, aria, data and listeners stay quiet', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(Input, {
    attrs: {
      autocomplete: 'email',
      maxlength: 20,
      inputmode: 'email',
      'aria-label': 'Email',
      'data-tour': 'x',
      onFocus: () => {},
    },
  })
  await render(Button, {
    attrs: { title: 'Save', form: 'f', 'aria-label': 'Save' },
    slots: { default: () => 'Save' },
  })
  await new Promise((r) => setTimeout(r, 50))
  expect(warns()).toEqual([])
})

test('each component and attribute warns only once', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(Textarea, { attrs: { 'auto-sizing': '' } })
  await render(Textarea, { attrs: { 'auto-sizing': '' } })
  await new Promise((r) => setTimeout(r, 50))
  expect(warns()).toHaveLength(1)
})

test('hints for a touch keyboard never warn, in browsers that do not know them either', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(Input, {
    attrs: { autocapitalize: 'none', autocorrect: 'off', enterkeyhint: 'go', inputmode: 'email' },
  })
  expect(warns()).toEqual([])
})
