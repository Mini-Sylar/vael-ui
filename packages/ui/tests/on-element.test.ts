// Everything a component follows on one element ref shares one watcher, and each part acts alone.
import { expect, test } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { onElement, useListeners } from '../src/composables/listen'
import { watchResize } from '../src/composables/watchResize'

const count = (scope: any) => {
  let n = 0
  for (let link = scope.deps; link; link = link.nextDep) n++
  return n
}

test('calls on one ref share a watcher; a late one gets the element at once', async () => {
  const a = document.createElement('div')
  const b = document.createElement('div')
  const el = shallowRef<HTMLElement | null>(a)
  const seen: string[] = []
  const scope = effectScope()
  scope.run(() => {
    onElement(el, (now, old) => seen.push(`1:${now === a ? 'a' : now === b ? 'b' : 'null'}:${old}`))
    onElement(el, (now, old) => seen.push(`2:${now === a ? 'a' : 'b'}:${old}`))
  })
  expect(count(scope)).toBe(1)
  expect(seen).toEqual(['1:a:undefined', '2:a:undefined'])
  el.value = b
  await nextTick()
  expect(seen.slice(2)).toEqual(['1:b:[object HTMLDivElement]', '2:b:[object HTMLDivElement]'])
  scope.stop()
})

test('a stop leaves the others following; the last stop ends the watcher', async () => {
  const el = shallowRef<HTMLElement | null>(document.createElement('div'))
  let first = 0
  let second = 0
  const scope = effectScope()
  const stops = scope.run(() => [onElement(el, () => first++), onElement(el, () => second++)])!
  stops[0]()
  el.value = document.createElement('div')
  await nextTick()
  expect([first, second]).toEqual([1, 2])
  stops[1]()
  expect(count(scope)).toBe(0)
  el.value = null
  await nextTick()
  expect(second).toBe(2)
  scope.stop()
})

test('listeners and a resize observer on one ref: one watcher, both follow the element', async () => {
  const a = document.createElement('div')
  const b = document.createElement('div')
  document.body.append(a, b)
  const el = shallowRef<HTMLElement | null>(a)
  const clicks: string[] = []
  let resized = 0
  const scope = effectScope()
  scope.run(() => {
    useListeners(el, {
      click: (e: MouseEvent) => clicks.push((e.currentTarget as HTMLElement) === a ? 'a' : 'b'),
    })
    watchResize(el, () => resized++)
  })
  expect(count(scope)).toBe(1)
  a.click()
  el.value = b
  await nextTick()
  a.click()
  b.click()
  expect(clicks).toEqual(['a', 'b'])
  b.style.width = '50px'
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  expect(resized).toBeGreaterThan(0)
  scope.stop()
  b.click()
  expect(clicks).toEqual(['a', 'b'])
  a.remove()
  b.remove()
})
