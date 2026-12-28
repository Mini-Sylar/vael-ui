import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, onMounted, shallowRef } from 'vue'
import type { Component } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Popover from '../src/components/Popover/Popover.vue'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// A page's first closed panel is set up in idle time (warmFirst.ts): the panel, never what's in it.
for (const [name, Panel] of Object.entries({ Dialog, Popover }))
  test(`a closed ${name} runs none of its content until it opens`, async () => {
    const ran: string[] = []
    const Form = defineComponent(() => {
      ran.push('setup')
      onMounted(() => ran.push('mounted'))
      return () => h('input', { autofocus: true, onFocus: () => ran.push('focus') })
    })
    const open = shallowRef(false)
    await render(() =>
      h(Panel as Component, { open: open.value }, { default: () => (ran.push('slot'), h(Form)) }),
    )
    await wait(400)
    expect(ran).toEqual([])
    open.value = true
    await expect.poll(() => ran.filter((step) => step === 'mounted')).toHaveLength(1)
    expect(ran.filter((step) => step === 'setup')).toHaveLength(1)
  })
