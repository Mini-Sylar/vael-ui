// Tabs' default slot with vael-ui Buttons bound by itemProps, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import TabsButtonVaporRoot from './fixtures/TabsButtonVaporRoot.vue'

test('Vapor: a Button bound with itemProps is a full tab; the indicator follows it', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(TabsButtonVaporRoot)
  app.mount(host)
  try {
    const text = (id: string) => host.querySelector(`[data-testid="${id}"]`)!.textContent
    const tabs = Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'))
    expect(tabs).toHaveLength(3)
    expect(
      tabs.every((tab) => tab.tagName === 'BUTTON' && tab.classList.contains('ui-tabs-item')),
    ).toBe(true)
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1])
    const indicator = host.querySelector<HTMLElement>('.ui-tabs-indicator')!
    const placedAt = (tab: HTMLElement) =>
      vi.waitFor(() => {
        const a = indicator.getBoundingClientRect()
        const b = tab.getBoundingClientRect()
        expect(Math.abs(a.left - b.left)).toBeLessThan(1)
        expect(Math.abs(a.width - b.width)).toBeLessThan(1)
      })
    await placedAt(tabs[0]!)

    await userEvent.click(tabs[1]!)
    await vi.waitFor(() => expect(text('active')).toBe('two'))
    expect(Number(text('pressed'))).toBeGreaterThan(0)
    await vi.waitFor(() => expect(tabs[1]!.getAttribute('aria-selected')).toBe('true'))
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, 0, -1])
    await placedAt(tabs[1]!)

    await userEvent.keyboard('{ArrowRight}')
    await vi.waitFor(() => expect(text('active')).toBe('three'))
    await vi.waitFor(() => expect(document.activeElement).toBe(tabs[2]))
    await placedAt(tabs[2]!)
    // A second click right after keeps working: the listener survives the re-render.
    await userEvent.click(tabs[0]!)
    await vi.waitFor(() => expect(text('active')).toBe('one'))
  } finally {
    app.unmount()
    host.remove()
  }
})
