// The current page's number shows over the indicator from the first render in the Vapor build.
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import PaginationVaporRoot from './fixtures/PaginationVaporRoot.vue'

test('Vapor: the current page number is clipped to the indicator on first render', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(PaginationVaporRoot)
  app.mount(host)
  try {
    const indicator = host.querySelector<HTMLElement>('.ui-pagination-indicator')!
    const labels = host.querySelector<HTMLElement>('.ui-pagination-indicator-labels')!
    await vi.waitFor(() => expect(indicator.style.inlineSize).not.toBe(''))
    // Settled past the mount, a later style pass must not hide the labels again.
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(labels.style.clipPath).toContain(indicator.style.insetInlineStart)
    // A label over each page button, and a spacer for each of the four nav buttons.
    const faces = [...labels.querySelectorAll('.ui-button.ui-pagination-label')]
    expect(faces.map((face) => face.textContent!.trim())).toEqual([
      '',
      '',
      '1',
      '2',
      '3',
      '4',
      '',
      '',
    ])
    const real = host.querySelector('.ui-pagination-page-button')!.getBoundingClientRect()
    const copy = faces[2]!.getBoundingClientRect()
    expect([copy.left, copy.width, copy.height]).toEqual([real.left, real.width, real.height])
  } finally {
    app.unmount()
    host.remove()
  }
})
