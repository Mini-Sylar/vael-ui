import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import './utils/touch'

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  isIOS: true,
}))

const { useScrollLock } = await import('../src/composables/useScrollLock')

function scroller(scrollTop: number): HTMLElement {
  const el = document.createElement('div')
  el.style.cssText = 'overflow-y: auto; block-size: 300px'
  const row = document.createElement('p')
  row.style.cssText = 'block-size: 1000px; margin: 0'
  el.append(row)
  document.body.append(el)
  el.scrollTop = scrollTop
  return row
}

// A finger from y 400 to `toY`; true when the lock cancelled the move.
function swipe(target: Element, toY: number): boolean {
  const touch = (y: number) => new Touch({ identifier: 1, target, clientX: 100, clientY: y })
  target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(400)] }))
  const move = new TouchEvent('touchmove', {
    bubbles: true,
    cancelable: true,
    touches: [touch(toY)],
  })
  target.dispatchEvent(move)
  return move.defaultPrevented
}

describe('useScrollLock on iOS', () => {
  const scope = effectScope()
  afterEach(() => {
    scope.stop()
    document.body.innerHTML = ''
  })

  function lock() {
    scope.run(() => {
      const locked = useScrollLock()
      locked.value = true
    })
  }

  it('a list scrolled to its end: pushing on is cancelled, pulling back scrolls it', () => {
    const row = scroller(700)
    lock()
    expect(swipe(row, 300)).toBe(true)
    expect(swipe(row, 500)).toBe(false)
  })

  it('a list at its top: pulling down is cancelled, pushing up scrolls it', () => {
    const row = scroller(0)
    lock()
    expect(swipe(row, 500)).toBe(true)
    expect(swipe(row, 300)).toBe(false)
  })

  it('outside any scroller every move is cancelled', () => {
    const plain = document.createElement('div')
    document.body.append(plain)
    lock()
    expect(swipe(plain, 300)).toBe(true)
  })
})
