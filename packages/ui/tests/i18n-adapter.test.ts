/**
 * The i18n `Composer` returned by vue-i18n's `useI18n()` satisfies our
 * `I18nInstance` contract structurally (`{ t: (key) => string }`) — this
 * file proves the adapter works using a hand-rolled fake with the same
 * shape, without pulling `vue-i18n` in as a real dependency of the library.
 * A real vue-i18n instance is exercised in the playground
 * (`packages/playground/src/demos/DialogDemo.vue`).
 */
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { nextTick, shallowRef } from 'vue'
import I18nAdapterFixture from './fixtures/I18nAdapterFixture.vue'
import { defaultMessages, resolveMessagesFromI18n } from '../src/messages'

function closeLabel() {
  return document.querySelector('.ui-dialog-close')?.getAttribute('aria-label')
}

test('resolves the close label from an i18n instance under the uiKit.* namespace', async () => {
  const i18n = { t: (key: string) => (key === 'uiKit.dialog.close' ? 'Fermer' : key) }
  await render(I18nAdapterFixture, { props: { i18n } })
  expect(closeLabel()).toBe('Fermer')
})

test('a missing key falls back to the English default instead of leaking the raw path', async () => {
  const i18n = { t: (key: string) => key } // simulates vue-i18n's own "key not found" behavior
  await render(I18nAdapterFixture, { props: { i18n } })
  expect(closeLabel()).toBe('Close')
})

test('the static messages prop still overrides on top of a resolved i18n instance', async () => {
  const i18n = { t: (key: string) => (key === 'uiKit.dialog.close' ? 'Fermer' : key) }
  await render(I18nAdapterFixture, {
    props: { i18n, messages: { dialog: { close: 'Explicit override' } } },
  })
  expect(closeLabel()).toBe('Explicit override')
})

test('reacts to the i18n instance changing its own locale, like a real vue-i18n Composer would', async () => {
  const locale = shallowRef('en')
  const catalog: Record<string, Record<string, string>> = {
    en: { 'uiKit.dialog.close': 'Close' },
    fr: { 'uiKit.dialog.close': 'Fermer' },
  }
  // t() reads `locale.value` internally, same as a real Composer's t() does —
  // Vue's reactivity tracks that read transparently through the function call.
  const i18n = { t: (key: string) => catalog[locale.value]?.[key] ?? key }

  await render(I18nAdapterFixture, { props: { i18n } })
  expect(closeLabel()).toBe('Close')

  locale.value = 'fr'
  await nextTick() // flush the computed
  expect(closeLabel()).toBe('Fermer')
})

test("asks vue-i18n not to warn about keys the app hasn't translated", async () => {
  const calls: unknown[][] = []
  const i18n = {
    t: (...args: unknown[]) => {
      calls.push(args)
      return args[0] as string
    },
  }
  await render(I18nAdapterFixture, { props: { i18n } })
  expect(calls.length).toBeGreaterThan(0)
  expect(
    calls.every(([, , options]) => {
      const o = options as { missingWarn?: boolean; fallbackWarn?: boolean }
      return o.missingWarn === false && o.fallbackWarn === false
    }),
  ).toBe(true)
  expect(closeLabel()).toBe('Close')
})

test('an app with no uiKit keys hears nothing: it only passed i18n for the locale', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  await render(I18nAdapterFixture, {
    props: { i18n: { t: (key: string) => key, locale: 'xx-none' } },
  })
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})

test('an app translating some uiKit keys gets one warning per locale listing the missing ones', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const locale = shallowRef('xx-partial')
  const i18n = {
    t: (key: string) => (key === 'uiKit.dialog.close' ? 'Fermer' : key),
    locale,
  }
  await render(I18nAdapterFixture, { props: { i18n } })
  await render(I18nAdapterFixture, { props: { i18n } })
  expect(warn).toHaveBeenCalledTimes(1)
  const text = String(warn.mock.calls[0]?.[0])
  expect(text).toContain('"xx-partial"')
  expect(text).toContain('uiKit.toast.dismiss')
  expect(text).not.toContain('uiKit.dialog.close')

  locale.value = 'xx-partial-2'
  await expect.poll(() => warn.mock.calls.length).toBe(2)
  warn.mockRestore()
})

test('resolves the page-size label from uiKit.pagination.pageSize', () => {
  const resolved = resolveMessagesFromI18n({
    t: (key: string) => (key === 'uiKit.pagination.pageSize' ? 'Filas por página' : key),
  })
  expect(resolved.pagination).toEqual({ pageSize: 'Filas por página' })
})

test('resolves the range slider thumb names from uiKit.slider.*', () => {
  const resolved = resolveMessagesFromI18n({
    t: (key: string) =>
      key === 'uiKit.slider.minimum' ? 'Mínimo' : key === 'uiKit.slider.maximum' ? 'Máximo' : key,
  })
  expect(resolved.slider).toEqual({ minimum: 'Mínimo', maximum: 'Máximo' })
})

test('resolves the CascadeSelect count summary from uiKit.cascadeSelect.selectedCount', () => {
  const resolved = resolveMessagesFromI18n({
    t: (key: string) => (key === 'uiKit.cascadeSelect.selectedCount' ? '{count} elegidos' : key),
  })
  expect(resolved.cascadeSelect).toEqual({ selectedCount: '{count} elegidos' })
})

test('every built-in message can be translated through i18n', () => {
  const flat = (o: object, prefix = ''): string[] =>
    Object.entries(o).flatMap(([key, value]) =>
      typeof value === 'object' ? flat(value as object, `${prefix}${key}.`) : [`${prefix}${key}`],
    )
  const i18n = { t: (key: string) => `T:${key}`, locale: 'xx' }
  const resolved = new Set(flat(resolveMessagesFromI18n(i18n as never)))
  expect(flat(defaultMessages).filter((key) => !resolved.has(key))).toEqual([])
})

test('messages: a {count} placeholder survives an i18n that interpolates named params; English is never "missing"', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  // vue-i18n blanks a named param it isn't given.
  const t = (key: string, named: Record<string, string>) =>
    key === 'uiKit.select.selectedCount' ? `${named.count ?? ''} selected` : key
  const resolved = resolveMessagesFromI18n({ t, locale: 'en' } as never)
  expect(resolved.select?.selectedCount).toBe('{count} selected')
  expect(warn).not.toHaveBeenCalled()
  resolveMessagesFromI18n({ t, locale: 'fr' } as never)
  expect(warn).toHaveBeenCalledTimes(1)
  warn.mockRestore()
})
