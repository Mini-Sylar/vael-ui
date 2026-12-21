// closeAllDialogs and closeAllPopovers ask every overlay the services opened to close, as its own
// close() would; non-modal windows close one at a time with Escape.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import DialogHost from '../src/components/DialogHost/DialogHost.vue'
import PopoverHost from '../src/components/PopoverHost/PopoverHost.vue'
import { confirmAction } from '../src/composables/confirmAction'
import { closeAllDialogs, openDialog, useDialogQueue } from '../src/composables/useDialogService'
import {
  closeAllPopovers,
  openPopover,
  usePopoverQueue,
} from '../src/composables/usePopoverService'

const Body = defineComponent({ render: () => h('p', 'Body') })

test('closeAllDialogs closes every opened dialog and confirm, and their results settle', async () => {
  const queue = useDialogQueue()
  await render({ render: () => h(DialogHost) })
  const first = openDialog(Body, { title: 'First' })
  const second = openDialog(Body, { title: 'Second' })
  const confirm = confirmAction({ title: 'Delete it?' })
  await vi.waitFor(() => expect(document.querySelectorAll('.ui-dialog').length).toBe(3))

  closeAllDialogs()
  await expect(first.result).resolves.toBeUndefined()
  await expect(second.result).resolves.toBeUndefined()
  await expect(confirm.result).resolves.toBeUndefined()
  await vi.waitFor(() => expect(queue.length).toBe(0))
})

test('closeAllDialogs still asks a beforeClose guard', async () => {
  const queue = useDialogQueue()
  await render({ render: () => h(DialogHost) })
  const kept = openDialog(Body, { title: 'Unsaved', beforeClose: () => false })
  const gone = openDialog(Body, { title: 'Plain' })
  await vi.waitFor(() => expect(document.querySelectorAll('.ui-dialog').length).toBe(2))

  closeAllDialogs()
  await expect(gone.result).resolves.toBeUndefined()
  await vi.waitFor(() => expect(queue.length).toBe(1))
  expect(document.querySelector('.ui-dialog')?.textContent).toContain('Unsaved')
  // The refused close is forgotten: closing again still works once allowed.
  kept.close('later')
  expect(queue.length).toBe(1)
})

test('closeAllPopovers closes every opened popover', async () => {
  const queue = usePopoverQueue()
  await render({
    render: () => [h(PopoverHost), h('button', { id: 'a' }, 'A'), h('button', { id: 'b' }, 'B')],
  })
  const a = openPopover(Body, { triggerEl: document.getElementById('a')! })
  const b = openPopover(Body, { triggerEl: document.getElementById('b')! })
  await vi.waitFor(() => expect(queue.length).toBe(2))

  closeAllPopovers()
  await expect(a.result).resolves.toBeUndefined()
  await expect(b.result).resolves.toBeUndefined()
  await vi.waitFor(() => expect(queue.length).toBe(0))
})

test('Escape closes only the focused non-modal window', async () => {
  const notes = shallowRef(true)
  const preview = shallowRef(true)
  await render({
    render: () => [
      h(
        Dialog as never,
        {
          open: notes.value,
          'onUpdate:open': (v: boolean) => (notes.value = v),
          modal: false,
          title: 'Notes',
        },
        () => h('button', { id: 'in-notes' }, 'In notes'),
      ),
      h(
        Dialog as never,
        {
          open: preview.value,
          'onUpdate:open': (v: boolean) => (preview.value = v),
          modal: false,
          title: 'Preview',
        },
        () => h('button', { id: 'in-preview' }, 'In preview'),
      ),
    ],
  })
  await vi.waitFor(() => expect(document.getElementById('in-notes')).not.toBeNull())
  // Focus moving into Notes, as a press or Tab would, brings it to the front.
  document.getElementById('in-notes')!.focus()
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(notes.value).toBe(false))
  expect(preview.value).toBe(true)
})
