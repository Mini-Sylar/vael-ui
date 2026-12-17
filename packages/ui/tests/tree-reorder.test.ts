import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { reactive } from 'vue'
import { beforeAll, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { loadSortableEngine } from '../src/composables/useLazySortable'
import type { RenderResult } from 'vitest-browser-vue'
import TreeReorderFixture from './fixtures/TreeReorderFixture.vue'
import Tree from '../src/components/Tree/Tree.vue'
import type { TreeNode } from '../src/components/Tree/Tree.vue'
import type { SortableDropDetails } from '../src/composables/useSortable'

// Tree loads the drag engine on demand. Loading it up front means a test can drag as soon as the
// tree renders.
beforeAll(() => loadSortableEngine())

function rowFor(screen: RenderResult<unknown>, value: string): HTMLElement {
  return screen.container.querySelector<HTMLElement>(`[data-tree-value="${value}"]`)!
}
function shape(screen: RenderResult<unknown>): string {
  return screen.container.querySelector('[data-testid="shape"]')!.textContent!
}
function live(screen: RenderResult<unknown>): string {
  return screen.container.querySelector('[aria-live="polite"]')?.textContent?.trim() ?? ''
}

test('a reorderable tree marks its rows as draggable for assistive tech', async () => {
  const screen = await render(TreeReorderFixture)
  expect(rowFor(screen, 'a').getAttribute('aria-roledescription')).toBe('draggable tree item')
  expect(screen.container.querySelector('[aria-live="polite"]')).not.toBeNull()
})

test('keyboard: Space grabs a row and arrows move it among its siblings', async () => {
  const screen = await render(TreeReorderFixture)
  expect(shape(screen)).toBe('a,folder(f1,f2),z')

  rowFor(screen, 'a').focus()
  await userEvent.keyboard(' ')
  expect(live(screen)).toContain('Grabbed a')

  await userEvent.keyboard('{ArrowDown} ')
  await vi.waitFor(() => expect(shape(screen)).toBe('folder(f1,f2),a,z'))
})

test('keyboard: Escape cancels without touching the tree', async () => {
  const screen = await render(TreeReorderFixture)
  rowFor(screen, 'a').focus()
  await userEvent.keyboard(' {ArrowDown}{Escape}')
  expect(shape(screen)).toBe('a,folder(f1,f2),z')
  expect(live(screen)).toContain('cancelled')
})

test('keyboard: ArrowRight nests a row under the sibling above it', async () => {
  const screen = await render(TreeReorderFixture)
  rowFor(screen, 'z').focus()
  await userEvent.keyboard(' {ArrowRight} ')
  // z moves inside folder rather than staying at the root.
  await vi.waitFor(() => expect(shape(screen)).toContain('folder('))
  expect(shape(screen)).not.toBe('a,folder(f1,f2),z')
})

test('a nested child can be pulled back out to the root', async () => {
  const screen = await render(TreeReorderFixture)
  // ArrowRight on an unheld row still expands, as it always did — reorder only
  // claims the arrows once something is actually grabbed.
  rowFor(screen, 'folder').focus()
  await userEvent.keyboard('{ArrowRight}')
  await vi.waitFor(() => expect(rowFor(screen, 'f1')).not.toBeNull())
  rowFor(screen, 'f1').focus()
  await userEvent.keyboard(' {ArrowUp}{ArrowUp} ')
  await vi.waitFor(() => expect(shape(screen)).not.toBe('a,folder(f1,f2),z'))
  // f1 left the folder.
  expect(shape(screen)).not.toContain('folder(f1,f2)')
})

test('canDrop=false blocks the move and flags the tree invalid', async () => {
  const screen = await render(TreeReorderFixture, { props: { canDrop: () => false } })
  rowFor(screen, 'a').focus()
  await userEvent.keyboard(' {ArrowDown}')
  expect(screen.container.querySelector('[data-invalid-drop]')).not.toBeNull()
  await userEvent.keyboard(' ')
  expect(shape(screen)).toBe('a,folder(f1,f2),z')
})

test('an async beforeDrop gates the tree move, and a rejection reverts and reports via drop-error', async () => {
  let fail!: (error: Error) => void
  const gate = new Promise<boolean>((_, reject) => {
    fail = reject
  })
  const screen = await render(TreeReorderFixture, { props: { beforeDrop: () => gate } })
  rowFor(screen, 'a').focus()
  await userEvent.keyboard(' {ArrowDown} ')
  await vi.waitFor(() =>
    expect(screen.container.querySelector('[data-drop-pending]')).not.toBeNull(),
  )
  expect(shape(screen)).toBe('a,folder(f1,f2),z')

  fail(new Error('server said no'))
  await vi.waitFor(() =>
    expect(screen.container.querySelector('[data-testid="drop-errors"]')!.textContent).toContain(
      'server said no',
    ),
  )
  expect(shape(screen)).toBe('a,folder(f1,f2),z')
  expect(screen.container.querySelector('[data-drop-pending]')).toBeNull()
})

test('dropping a folder into its own descendant is refused', async () => {
  const seen: SortableDropDetails[] = []
  const screen = await render(TreeReorderFixture, {
    props: {
      canDrop: (d: SortableDropDetails) => {
        seen.push(d)
        return true
      },
    },
  })
  // Grab the folder and try to walk it down into its own children.
  rowFor(screen, 'folder').focus()
  await userEvent.keyboard(' {ArrowDown}{ArrowDown} ')
  await vi.waitFor(() => expect(shape(screen)).not.toBe(''))
  // Whatever the engine resolved, the folder must still contain its children
  // and must not have been nested inside them.
  expect(shape(screen)).toContain('f1')
  expect(shape(screen)).toContain('f2')
  expect(shape(screen)).not.toContain('f1(folder')
  expect(shape(screen)).not.toContain('f2(folder')
})

test('sticky pinning is suspended while a drag is in flight', async () => {
  const screen = await render(TreeReorderFixture)
  rowFor(screen, 'a').focus()
  await userEvent.keyboard(' ')
  expect(screen.container.querySelector('[data-reordering]')).not.toBeNull()
  await userEvent.keyboard('{Escape}')
  expect(screen.container.querySelector('[data-reordering]')).toBeNull()
})

test('a row lifted with Space stays visible and raised while the arrows move it', async () => {
  const screen = await render(TreeReorderFixture)
  rowFor(screen, 'a').focus()
  await userEvent.keyboard(' ')
  const row = rowFor(screen, 'a')
  await vi.waitFor(() => expect(row.hasAttribute('data-dragging')).toBe(true))
  expect(getComputedStyle(row).opacity).toBe('1')
  expect(getComputedStyle(row).boxShadow).not.toBe('none')
  await userEvent.keyboard('{ArrowDown}')
  expect(getComputedStyle(rowFor(screen, 'a')).opacity).toBe('1')
  await userEvent.keyboard('{Escape}')
})

test('preview-mode element: the row a pointer carries is the one on screen, not hidden', async () => {
  const screen = await render(TreeReorderFixture, { props: { previewMode: 'element' } })
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()
  const at = (dy: number) => ({
    bubbles: true,
    pointerId: 1,
    button: 0,
    clientX: box.left + 10,
    clientY: box.top + box.height / 2 + dy,
  })
  row.dispatchEvent(new PointerEvent('pointerdown', at(0)))
  window.dispatchEvent(new PointerEvent('pointermove', at(40)))
  await vi.waitFor(() => expect(row.hasAttribute('data-dragging')).toBe(true))
  expect(getComputedStyle(row).opacity).toBe('1')
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }))
  await vi.waitFor(() => expect(row.hasAttribute('data-dragging')).toBe(false))
})

test('a pointer drag lifts the row out into a floating preview, leaving a hole', async () => {
  const screen = await render(TreeReorderFixture)
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()

  row.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 1,
      button: 0,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 1,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2 + 40,
    }),
  )

  const preview = document.querySelector<HTMLElement>('[data-sortable-preview]')
  expect(preview).not.toBeNull()
  // Carried, not slid: fixed, inert to the pointer, and out of the tree.
  expect(getComputedStyle(preview!).position).toBe('fixed')
  expect(getComputedStyle(preview!).pointerEvents).toBe('none')
  expect(preview!.parentElement).toBe(document.body)
  // The row it left behind is a hole, not a second visible copy.
  expect(getComputedStyle(row).opacity).toBe('0')

  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }))
  await vi.waitFor(() => expect(document.querySelector('[data-sortable-preview]')).toBeNull())
})

test('previewMode "element" moves the real row itself instead of a floating clone', async () => {
  const screen = await render(TreeReorderFixture, { props: { previewMode: 'element' } })
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()

  row.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 4,
      button: 0,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 4,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2 + 40,
    }),
  )

  expect(document.querySelector('[data-sortable-preview]')).toBeNull()
  expect(getComputedStyle(row).position).toBe('fixed')

  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 4 }))
  await vi.waitFor(() => expect(getComputedStyle(row).position).not.toBe('fixed'))
})

test('touch: an early move scrolls the page when the row has no closer scroll container', async () => {
  // Most real pages don't box a Tree in its own overflow:auto container —
  // the page itself scrolls. Without a fallback to document.scrollingElement,
  // touch-action: none (set the instant the hold begins, so a real drag
  // isn't lost to the browser's own scroll decision) leaves an early move
  // with nothing to scroll at all, on either axis.
  const spacer = document.createElement('div')
  spacer.style.blockSize = '3000px'
  document.body.appendChild(spacer)
  window.scrollTo(0, 0)

  try {
    const screen = await render(TreeReorderFixture)
    const row = rowFor(screen, 'a')
    const box = row.getBoundingClientRect()

    row.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 7,
        button: 0,
        pointerType: 'touch',
        clientX: box.left + 10,
        clientY: box.top + box.height / 2,
      }),
    )
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerId: 7,
        pointerType: 'touch',
        clientX: box.left + 10,
        clientY: box.top + box.height / 2 - 60,
      }),
    )
    expect(window.scrollY).toBeGreaterThan(0)
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 }))
  } finally {
    spacer.remove()
    window.scrollTo(0, 0)
  }
})

test('touch: moving past the threshold before the hold completes cancels the pending grab', async () => {
  // A tap-to-select/expand row and a drag handle are the same element on
  // Tree — without a hold delay, touch's natural drift past DRAG_THRESHOLD
  // reads as a completed drag on every tap. This proves the opposite: an
  // early move (a scroll, or just an imprecise tap) is let through instead.
  const screen = await render(TreeReorderFixture)
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()

  row.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 5,
      button: 0,
      pointerType: 'touch',
      clientX: box.left + 10,
      clientY: box.top + box.height / 2,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 5,
      pointerType: 'touch',
      clientX: box.left + 10,
      clientY: box.top + box.height / 2 + 40,
    }),
  )

  expect(document.querySelector('[data-sortable-preview]')).toBeNull()
  expect(row.hasAttribute('data-dragging')).toBe(false)
  expect(getComputedStyle(row).opacity).not.toBe('0')

  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5 }))
})

test('touch: holding still past the delay grabs the row even before it moves', async () => {
  const screen = await render(TreeReorderFixture)
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()

  row.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 6,
      button: 0,
      pointerType: 'touch',
      clientX: box.left + 10,
      clientY: box.top + box.height / 2,
    }),
  )
  // Default touchDragDelay is 150ms — held still, no pointermove at all.
  await vi.waitFor(() => expect(row.hasAttribute('data-dragging')).toBe(true), { timeout: 1000 })

  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 6 }))
  await vi.waitFor(() => expect(row.hasAttribute('data-dragging')).toBe(false))
})

test('Escape aborts a pointer drag, not just a keyboard one', async () => {
  const screen = await render(TreeReorderFixture)
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()
  row.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 3,
      button: 0,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 3,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2 + 50,
    }),
  )
  expect(document.querySelector('[data-sortable-preview]')).not.toBeNull()

  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await vi.waitFor(() => expect(document.querySelector('[data-sortable-preview]')).toBeNull())
  expect(shape(screen)).toBe('a,folder(f1,f2),z')
})

test('reorderSiblings=false: hovering a non-nestable row shows no indicator and blocks the drop', async () => {
  const screen = await render(TreeReorderFixture, { props: { reorderSiblings: false } })
  const aRow = rowFor(screen, 'a')
  const zRow = rowFor(screen, 'z')
  const aBox = aRow.getBoundingClientRect()
  const zBox = zRow.getBoundingClientRect()

  aRow.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 6,
      button: 0,
      clientX: aBox.left + 10,
      clientY: aBox.top + aBox.height / 2,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 6,
      clientX: zBox.left + 10,
      clientY: zBox.top + zBox.height / 2,
    }),
  )
  await vi.waitFor(() =>
    expect(screen.container.querySelector('[data-invalid-drop]')).not.toBeNull(),
  )
  expect(zRow.hasAttribute('data-drop-into')).toBe(false)
  expect(zRow.hasAttribute('data-drop-edge')).toBe(false)

  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 6 }))
  await vi.waitFor(() => expect(document.querySelector('[data-sortable-preview]')).toBeNull())
  expect(shape(screen)).toBe('a,folder(f1,f2),z')
})

test('reorderSiblings=false: dragging past the last row does not reorder', async () => {
  const screen = await render(TreeReorderFixture, { props: { reorderSiblings: false } })
  const aRow = rowFor(screen, 'a')
  const zRow = rowFor(screen, 'z')
  const aBox = aRow.getBoundingClientRect()
  const zBox = zRow.getBoundingClientRect()

  aRow.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 9,
      button: 0,
      clientX: aBox.left + 10,
      clientY: aBox.top + aBox.height / 2,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 9,
      clientX: zBox.left + 10,
      clientY: zBox.bottom + 40,
    }),
  )
  await vi.waitFor(() => expect(document.querySelector('[data-sortable-preview]')).not.toBeNull())
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9 }))
  await vi.waitFor(() => expect(document.querySelector('[data-sortable-preview]')).toBeNull())
  expect(shape(screen)).toBe('a,folder(f1,f2),z')
})

test('reorderSiblings=false: hovering a folder always resolves inside', async () => {
  const screen = await render(TreeReorderFixture, { props: { reorderSiblings: false } })
  const aRow = rowFor(screen, 'a')
  const folderRow = rowFor(screen, 'folder')
  const aBox = aRow.getBoundingClientRect()
  const folderBox = folderRow.getBoundingClientRect()

  aRow.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 7,
      button: 0,
      clientX: aBox.left + 10,
      clientY: aBox.top + aBox.height / 2,
    }),
  )
  // Right at the top edge, which would normally resolve to 'before' — with
  // sibling reorder off there's no edge mode left to detect.
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 7,
      clientX: folderBox.left + 10,
      clientY: folderBox.top + 2,
    }),
  )
  await vi.waitFor(() => expect(folderRow.hasAttribute('data-drop-into')).toBe(true))
  expect(folderRow.hasAttribute('data-drop-edge')).toBe(false)

  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 7,
      clientX: folderBox.left + 10,
      clientY: folderBox.top + folderBox.height / 2,
    }),
  )
  await vi.waitFor(() => expect(folderRow.hasAttribute('data-drop-into')).toBe(true))

  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 }))
  await vi.waitFor(() => expect(document.querySelector('[data-sortable-preview]')).toBeNull())
})

test('reorderSiblings=false: keyboard Up/Down no-ops at the same depth, Left/Right still reparents', async () => {
  const screen = await render(TreeReorderFixture, { props: { reorderSiblings: false } })
  rowFor(screen, 'z').focus()
  await userEvent.keyboard(' {ArrowUp}')
  expect(shape(screen)).toBe('a,folder(f1,f2),z')

  await userEvent.keyboard('{ArrowRight} ')
  await vi.waitFor(() => expect(shape(screen)).not.toBe('a,folder(f1,f2),z'))
  expect(shape(screen)).toContain('folder(')
})

test('dragging a folder hides its whole subtree, not just its own row', async () => {
  const screen = await render(TreeReorderFixture)
  // Expand so the children are rendered.
  rowFor(screen, 'folder').focus()
  await userEvent.keyboard('{ArrowRight}')
  await vi.waitFor(() => expect(rowFor(screen, 'f1')).not.toBeNull())

  const box = rowFor(screen, 'folder').getBoundingClientRect()
  rowFor(screen, 'folder').dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 4,
      button: 0,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 4,
      clientX: box.left + 10,
      clientY: box.top + box.height / 2 + 40,
    }),
  )
  // Children travel with the folder — left visible they'd sit in the same
  // space the shifting rows pass through and read as overlapping text.
  await vi.waitFor(() => {
    for (const value of ['folder', 'f1', 'f2']) {
      expect(rowFor(screen, value).hasAttribute('data-dragging')).toBe(true)
    }
  })
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
})

test('unmounting mid-drag removes the floating preview from <body>', async () => {
  const screen = await render(TreeReorderFixture)
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()
  const at = { clientX: box.left + 10, clientY: box.top + box.height / 2 }

  row.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, button: 0, ...at }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      pointerId: 1,
      clientX: at.clientX,
      clientY: at.clientY + 40,
    }),
  )
  expect(document.querySelector('[data-sortable-preview]')).not.toBeNull()

  await screen.unmount()
  expect(document.querySelector('[data-sortable-preview]')).toBeNull()
  // A late pointerup from the abandoned gesture is harmless.
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }))
})

test('the reorder live region sits beside the tree, since a tree may only hold tree items', async () => {
  const screen = await render(TreeReorderFixture)
  const status = screen.container.querySelector('[role="status"]')!
  expect(status).not.toBeNull()
  expect(status.closest('[role="tree"]')).toBeNull()
})

// Dragged up past the tree's first row (into whatever sits above the tree), a row goes first. It
// went last: the pointer was above every row, and that read as past the end.
test('a row dragged above the tree lands first, not last', async () => {
  const screen = await render(TreeReorderFixture)
  const row = rowFor(screen, 'z')
  const box = row.getBoundingClientRect()
  const top = rowFor(screen, 'a').getBoundingClientRect().top
  const x = box.left + 10
  row.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 9,
      button: 0,
      clientX: x,
      clientY: box.top + box.height / 2,
    }),
  )
  for (const y of [box.top, top + 4, top - 30, top - 60]) {
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 9, clientX: x, clientY: y }),
    )
    await new Promise(requestAnimationFrame)
  }
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9 }))
  await vi.waitFor(() => expect(shape(screen)).toBe('z,a,folder(f1,f2)'))
})

test('a filtered tree drops a row where it was shown, past a hidden sibling', async () => {
  const items = reactive<TreeNode[]>([
    { label: 'Beta notes', value: 'beta' },
    { label: 'Alpha report', value: 'report' },
    { label: 'Alpha plan', value: 'plan' },
  ])
  const screen = await render(Tree, { props: { items, reorderable: true } })
  await userEvent.fill(screen.container.querySelector('input')!, 'alpha')
  await vi.waitFor(() => expect(rowFor(screen, 'beta')).toBeNull())

  rowFor(screen, 'report').focus()
  await userEvent.keyboard(' {ArrowDown} ')
  await vi.waitFor(() => expect(items.map((n) => n.value).join()).toBe('beta,plan,report'))
})

// Dropped "after" an expanded folder, a row lands past its children; the gap opened under the
// folder row, between it and its first child.
test('a row dropped after an expanded folder opens its gap past the children, where it lands', async () => {
  const screen = await render(TreeReorderFixture)
  rowFor(screen, 'folder').focus()
  await userEvent.keyboard('{ArrowRight}')
  await vi.waitFor(() => expect(rowFor(screen, 'f1')).not.toBeNull())
  const row = rowFor(screen, 'a')
  const box = row.getBoundingClientRect()
  const folder = rowFor(screen, 'folder').getBoundingClientRect()
  const pitch = rowFor(screen, 'f1').getBoundingClientRect().top - folder.top
  const top = (value: string) => rowFor(screen, value).getBoundingClientRect().top
  const x = box.left + 10
  // The folder row's bottom tenth reads as "after" it.
  const target = folder.top + folder.height * 0.9
  row.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 9,
      button: 0,
      clientX: x,
      clientY: box.top + box.height / 2,
    }),
  )
  for (const y of [box.top + box.height / 2 + 10, target - 10, target]) {
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 9, clientX: x, clientY: y }),
    )
    await new Promise(requestAnimationFrame)
  }
  // The children stay under the folder; the gap opens between f2 and z.
  await vi.waitFor(() => {
    expect(Math.round(top('f1') - top('folder'))).toBe(Math.round(pitch))
    expect(Math.round(top('z') - top('f2'))).toBe(Math.round(2 * pitch))
  })
  window.dispatchEvent(
    new PointerEvent('pointerup', { bubbles: true, pointerId: 9, clientX: x, clientY: target }),
  )
  await vi.waitFor(() => expect(shape(screen)).toBe('folder(f1,f2),a,z'))
})
