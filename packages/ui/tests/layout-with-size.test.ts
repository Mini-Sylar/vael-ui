import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion'

const LINE = 20
const frame = () => new Promise((done) => requestAnimationFrame(done))

/** A chat log kept at its end: the last bubble grows, and everything above it moves up. */
function log() {
  const lines = shallowRef([1, 1, 1])
  render(
    defineComponent(
      () => () =>
        h(
          'div',
          {
            style:
              'display:flex;flex-direction:column;justify-content:end;height:300px;width:200px;font:16px/20px monospace',
          },
          lines.value.map((count, i) =>
            withDirectives(
              h(
                'p',
                { key: i, 'data-testid': `said-${i}`, style: 'margin:0;white-space:pre' },
                Array.from({ length: count }, () => 'words').join('\n'),
              ),
              [[vAnimate, { layout: true, duration: 200, easing: 'linear' }]],
            ),
          ),
        ),
    ),
  )
  const top = (i: number) =>
    document.querySelector(`[data-testid="said-${i}"]`)!.getBoundingClientRect().top
  return { lines, top }
}

test('layout: true, growing at its end: it opens up from where it is, and never jumps down first', async () => {
  const { lines, top } = log()
  await frame()
  await frame()
  const [first, last] = [top(0), top(2)]
  lines.value = [1, 1, 2]
  await nextTick()
  const seen: number[][] = []
  for (let i = 0; i < 24; i++) {
    await frame()
    seen.push([top(0), top(2)])
  }
  for (const [at, start] of [
    [0, first],
    [1, last],
  ] as const) {
    const path = seen.map((one) => one[at]!)
    // Up by a line, all the way, with no frame below where it began and no step back.
    expect(Math.max(...path)).toBeLessThanOrEqual(start + 0.5)
    path.forEach((y, i) => i && expect(y).toBeLessThanOrEqual(path[i - 1]! + 0.5))
    expect(path.at(-1)).toBeCloseTo(start - LINE, 0)
  }
})

test('layout: true: words added while it still grows do not push it back', async () => {
  const { lines, top } = log()
  await frame()
  await frame()
  const start = top(0)
  const path: number[] = []
  for (let i = 0; i < 30; i++) {
    if (i === 0) lines.value = [1, 1, 2]
    if (i === 6) lines.value = [1, 1, 3]
    await frame()
    path.push(top(0))
  }
  expect(Math.max(...path)).toBeLessThanOrEqual(start + 0.5)
  path.forEach((y, i) => i && expect(y).toBeLessThanOrEqual(path[i - 1]! + 0.5))
  expect(path.at(-1)).toBeCloseTo(start - 2 * LINE, 0)
})
