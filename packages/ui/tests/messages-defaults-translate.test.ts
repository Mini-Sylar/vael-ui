// Built-in words that used to be English prop defaults or literals follow ConfigProvider's messages.
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Select from '../src/components/Select/Select.vue'
import Tree from '../src/components/Tree/Tree.vue'
import Editable from '../src/components/Editable/Editable.vue'
import ColorPicker from '../src/components/ColorPicker/ColorPicker.vue'
import Sortable from '../src/components/Sortable/Sortable.vue'

const messages = {
  select: { search: 'Chercher' },
  tree: { search: 'Filtrer', empty: 'Rien', roleDescription: 'élément déplaçable' },
  editable: { placeholder: 'Cliquer pour modifier' },
  colorPicker: { label: 'Couleur' },
  sortable: { roleDescription: 'élément triable' },
}
const provided = (child: () => unknown) =>
  render({ render: () => h(ConfigProvider, { messages, motion: false }, { default: child }) })

test('tree search, empty text and row role description come from messages', async () => {
  const screen = await provided(() =>
    h(Tree as never, { items: [], filterable: true, reorderable: true }),
  )
  await expect.element(screen.getByPlaceholder('Filtrer')).toBeVisible()
  await expect.element(screen.getByText('Rien')).toBeVisible()
})

test('a tree row you can drag is described in the app language', async () => {
  const screen = await provided(() =>
    h(Tree as never, { items: [{ value: 'a', label: 'Alpha' }], reorderable: true }),
  )
  await expect
    .element(screen.getByRole('treeitem', { name: 'Alpha' }))
    .toHaveAttribute('aria-roledescription', 'élément déplaçable')
})

test('select search, editable placeholder, color picker label and sortable rows follow messages', async () => {
  const screen = await provided(() => [
    h(Select as never, { items: [{ value: 1, label: 'One' }], filter: true, open: true }),
    h(Editable as never, { modelValue: '' }),
    h(ColorPicker as never, { modelValue: '#ff0000' }),
    h(Sortable as never, { items: [{ value: 1, label: 'One' }] }),
  ])
  await expect.element(screen.getByPlaceholder('Chercher')).toBeInTheDocument()
  await expect.element(screen.getByText('Cliquer pour modifier')).toBeInTheDocument()
  await expect.element(screen.getByRole('button', { name: 'Couleur' })).toBeInTheDocument()
  await expect
    .element(screen.getByRole('button', { name: 'One' }))
    .toHaveAttribute('aria-roledescription', 'élément triable')
})

test('an instance prop still wins over the message', async () => {
  const screen = await provided(() =>
    h(Tree as never, {
      items: [],
      filterable: true,
      filterPlaceholder: 'Mine',
      emptyText: 'None here',
    }),
  )
  await expect.element(screen.getByPlaceholder('Mine')).toBeVisible()
  await expect.element(screen.getByText('None here')).toBeVisible()
})
