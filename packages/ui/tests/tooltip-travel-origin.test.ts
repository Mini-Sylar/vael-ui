// A tooltip gliding between triggers changes size about the trigger's side: beside a rail, its
// near edge stays put while it shrinks or grows.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import Fixture from './fixtures/TooltipRailFixture.vue'

// The drawn box: the panel's ::before, scaled about its origin.
function nearEdge() {
  const panel = document.querySelector<HTMLElement>('.ui-tooltip-positioner .ui-tooltip-panel')!
  const style = getComputedStyle(panel, '::before')
  const sx = style.scale === 'none' ? 1 : Number(style.scale.split(' ')[0])
  const ox = Number.parseFloat(style.transformOrigin.split(' ')[0]!)
  return panel.getBoundingClientRect().left + ox * (1 - sx)
}

test('a right-side tooltip keeps its left edge while it glides to a shorter label', async () => {
  const screen = await render(Fixture)
  await screen.getByTestId('long').hover()
  await new Promise((resolve) => setTimeout(resolve, 600))
  const start = nearEdge()
  const edges: number[] = []
  await screen.getByTestId('short').hover()
  await new Promise<void>((resolve) => {
    const probe = () => {
      edges.push(nearEdge())
      if (edges.length < 12) requestAnimationFrame(probe)
      else resolve()
    }
    requestAnimationFrame(probe)
  })
  for (const edge of edges) expect(Math.abs(edge - start)).toBeLessThan(1)
})
