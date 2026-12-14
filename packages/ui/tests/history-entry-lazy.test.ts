// The history code loads apart from the panels. Its own file, so it isn't loaded already.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import type { Component } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'

const settle = () => new Promise((resolve) => setTimeout(resolve, 150))

test('opened and closed before the history code arrives, a dialog leaves no entry', async () => {
  const startLength = history.length
  const open = shallowRef(false)
  const on = shallowRef(false)
  await render(() =>
    h(Dialog as Component, {
      open: open.value,
      'onUpdate:open': (value: boolean) => (open.value = value),
      closeOnHistoryBack: on.value,
      'aria-label': 'Sheet',
      motion: false,
    }),
  )
  // Turned on after setup: nothing fetched until the open asks.
  on.value = true
  open.value = true
  await nextTick()
  open.value = false
  await settle()
  expect(history.length).toBe(startLength)
  expect(history.state?.__uiDialog).toBeFalsy()
})

test('a dialog open from the start gets its entry once the code arrives, and back closes it', async () => {
  const open = shallowRef(true)
  await render(() =>
    h(Dialog as Component, {
      open: open.value,
      'onUpdate:open': (value: boolean) => (open.value = value),
      closeOnHistoryBack: true,
      'aria-label': 'Sheet',
      motion: false,
    }),
  )
  await vi.waitFor(() => expect(history.state?.__uiDialog).toBeTruthy())
  history.back()
  await vi.waitFor(() => expect(open.value).toBe(false))
})
