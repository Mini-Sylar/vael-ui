// A theme shapes the selected pill; the hover highlight beside it has the same corners.
import '../src/style.css'
import { cleanup, render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import type { Component } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import SelectButton from '../src/components/SelectButton/SelectButton.vue'
import Tabs from '../src/components/Tabs/Tabs.vue'

afterEach(cleanup)
const cornerOf = (selector: string) =>
  getComputedStyle(document.querySelector(selector)!).borderTopLeftRadius

const items = ['Monthly', 'Yearly'].map((label) => ({ label, value: label }))
const page = (theme: object) =>
  defineComponent(
    () => () =>
      h(ConfigProvider, { theme }, () => [
        h(SelectButton as Component, { items, modelValue: 'Yearly' }),
        h(Tabs as Component, { items: ['Preview', 'Code'], active: 'Code' }),
      ]),
  )

test.each([
  ['round', { radius: '999px' }, '999px'],
  ['the default', {}, undefined],
])('%s', async (_, { radius }: { radius?: string }, corner) => {
  const round = radius
    ? { root: { borderRadius: radius }, indicator: { borderRadius: radius } }
    : {}
  render(page({ selectButton: round, tabs: round }))
  await userEvent.hover(document.querySelector('.ui-select-button-option')!)
  await vi.waitFor(() => expect(document.querySelector('[data-indicated]')).toBeTruthy())
  expect(cornerOf('.ui-select-button-hover')).toBe(
    corner ?? cornerOf('.ui-select-button-indicator'),
  )
  await userEvent.hover(document.querySelector('[role="tab"]')!)
  await vi.waitFor(() =>
    expect(document.querySelector('[role="tab"][data-indicated]')).toBeTruthy(),
  )
  expect(cornerOf('.ui-tabs-hover')).toBe(corner ?? cornerOf('.ui-tabs-indicator'))
})
