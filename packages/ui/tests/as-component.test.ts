// `as` takes a component (a router's link): it renders with what the tag gets, keys and roles included.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, markRaw, shallowRef } from 'vue'
import Breadcrumb from '../src/components/Breadcrumb/Breadcrumb.vue'
import Button from '../src/components/Button/Button.vue'
import Card from '../src/components/Card/Card.vue'
import Menu from '../src/components/Menu/Menu.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'

const navigated: string[] = []
// Like a router's link: a real href, and it navigates in its own click handler unless prevented.
const FakeLink = markRaw(
  defineComponent({
    props: { to: { type: String, required: true } },
    setup(props, { slots }) {
      const navigate = (event: MouseEvent) => {
        if (event.defaultPrevented) return
        event.preventDefault()
        navigated.push(props.to)
      }
      return () => h('a', { href: props.to, onClick: navigate }, slots.default?.())
    },
  }),
)

beforeEach(() => {
  navigated.length = 0
  for (const el of document.querySelectorAll('.ui-menu-positioner')) el.remove()
})

test('Button: a link with its classes and listeners, and its element exposed', async () => {
  const onClick = vi.fn()
  const button = shallowRef<{ el: HTMLElement | null }>()
  const screen = await render(() =>
    h(
      Button,
      { ref: button, as: FakeLink, to: '/docs', variant: 'secondary', onClick },
      () => 'Docs',
    ),
  )
  const link = screen.container.querySelector('a')!
  expect(link.getAttribute('href')).toBe('/docs')
  expect(link.classList.contains('ui-button--secondary')).toBe(true)
  // A link keeps its own semantics: no button role, no extra tab stop, no type.
  expect(link.hasAttribute('role')).toBe(false)
  expect(link.hasAttribute('tabindex')).toBe(false)
  expect(link.hasAttribute('type')).toBe(false)
  expect(button.value!.el).toBe(link)
  link.click()
  expect(navigated).toEqual(['/docs'])
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('Button: disabled, a component link neither navigates nor clicks', async () => {
  const onClick = vi.fn()
  const screen = await render(() =>
    h(Button, { as: FakeLink, to: '/docs', disabled: true, onClick }, () => 'Docs'),
  )
  const link = screen.container.querySelector('a')!
  expect(link.getAttribute('aria-disabled')).toBe('true')
  expect(link.getAttribute('tabindex')).toBe('-1')
  link.click()
  expect(navigated).toEqual([])
  expect(onClick).not.toHaveBeenCalled()
})

test('Card: a component link is interactive and its root is the link', async () => {
  const card = shallowRef<{ el: HTMLElement | null }>()
  const screen = await render(() =>
    h(Card, { ref: card, as: FakeLink, to: '/post', title: 'Post' }, () => 'Body'),
  )
  const link = screen.container.querySelector('a')!
  expect(link.getAttribute('href')).toBe('/post')
  expect(card.value!.el).toBe(link)
  await vi.waitFor(() => expect(link.classList.contains('ui-card--interactive')).toBe(true))
})

test('Breadcrumb: an item `as` a component gets its `to` through attrs', async () => {
  const screen = await render(Breadcrumb, {
    props: {
      items: [
        { label: 'Docs', as: FakeLink, attrs: { to: '/docs' } },
        { label: 'Here', as: FakeLink, attrs: { to: '/docs/here' } },
      ],
    },
  })
  const links = screen.container.querySelectorAll('a')
  // The last crumb is the current page, not a link.
  expect(links).toHaveLength(1)
  expect(links[0]!.getAttribute('href')).toBe('/docs')
  expect(links[0]!.classList.contains('ui-breadcrumb-link')).toBe(true)
})

test('MenuList: component rows stay links in the arrow-key order, with aria-current', async () => {
  const screen = await render(MenuList, {
    props: {
      active: 'b',
      items: [
        { label: 'A', value: 'a', as: FakeLink, attrs: { to: '/a' } },
        { label: 'B', value: 'b', as: FakeLink, attrs: { to: '/b' } },
      ],
    },
  })
  const rows = screen.container.querySelectorAll<HTMLAnchorElement>('a[data-menu-item]')
  expect([...rows].map((row) => row.getAttribute('href'))).toEqual(['/a', '/b'])
  expect(rows[1]!.getAttribute('aria-current')).toBe('page')
  rows[0]!.focus()
  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(rows[1])
  rows[1]!.click()
  expect(navigated).toEqual(['/b'])
})

test('Menu: component rows are menu items that navigate and close the menu', async () => {
  const open = shallowRef(false)
  const onSelect = vi.fn()
  const screen = await render(() =>
    h(
      Menu as never,
      {
        open: open.value,
        'onUpdate:open': (value: boolean) => (open.value = value),
        onSelect,
        items: [
          { label: 'Profile', as: FakeLink, attrs: { to: '/profile' } },
          { label: 'Billing', as: FakeLink, attrs: { to: '/billing' } },
        ],
      },
      { trigger: () => h('button', { 'data-testid': 'trigger' }, 'Account') },
    ),
  )
  await screen.getByTestId('trigger').click()
  const item = screen.getByRole('menuitem', { name: 'Billing' })
  await expect.element(item).toBeInTheDocument()
  const el = item.element() as HTMLElement
  expect(el.tagName).toBe('A')
  expect(el.getAttribute('href')).toBe('/billing')
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(document.activeElement).toBe(el))
  el.click()
  expect(navigated).toEqual(['/billing'])
  expect(onSelect).toHaveBeenCalledTimes(1)
  await vi.waitFor(() => expect(open.value).toBe(false))
})
