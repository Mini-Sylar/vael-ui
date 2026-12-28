// Safari plays linear() on the page's thread: a spring becomes keyframes there, and must look the same.
import { afterEach, describe, expect, test } from 'vitest'
import { server } from 'vitest/browser'
import { WEBKIT } from '../src/composables/dom'
import { easedProgress, SHOWN_IN, smooth, smoothSprings } from '../src/motion/smooth'
import { createMoveSpring, mixer, stopsOf, wipe } from '../src/motion/smoothSpring'
import { springEasing } from '../src/motion/springEasing'
import { stepSpring } from '../src/motion/springStep'
import { firstPaintEasing } from '../src/motion/springTokens'

afterEach(() => document.body.replaceChildren())
const box = (style = '') => {
  const el = document.createElement('div')
  el.style.cssText = `width: 50px; height: 50px; ${style}`
  document.body.append(el)
  return el
}

describe('stops', () => {
  test('points with no place of their own sit evenly between those that have', () => {
    expect(stopsOf('linear(0, 0.5, 0.8 80%, 1)')).toEqual([
      [0, 0],
      [0.4, 0.5],
      [0.8, 0.8],
      [1, 1],
    ])
    expect(stopsOf('linear(0 0%, 0.5 20% 40%, 1 100%)')).toEqual([
      [0, 0],
      [0.2, 0.5],
      [0.4, 0.5],
      [1, 1],
    ])
  })
})

// A server-rendered entrance plays before our code: Safari needs a plain curve there.
describe('a first paint', () => {
  test.each([
    { damping: 1, response: 0.32 },
    'snappy',
    'smooth',
    'gentle',
    { damping: 1, response: 0.8 },
  ] as const)('%o looks the same as a plain curve', (spring) => {
    const exact = springEasing(spring)
    const paint = firstPaintEasing(spring)
    expect(paint.easing).toMatch(/^cubic-bezier/)
    const shown = (timing: typeof exact, at: number) => {
      const el = box()
      const run = el.animate({ opacity: [0, 1] }, timing)
      run.pause()
      run.currentTime = at
      return Number(getComputedStyle(el).opacity)
    }
    for (let at = 0; at < exact.duration; at += 20)
      expect(Math.abs(shown(paint, at) - shown(exact, at))).toBeLessThan(0.016)
  })
  test('a bouncy one keeps its bounce', () => {
    expect(firstPaintEasing('bouncy')).toEqual(springEasing('bouncy'))
  })
})

describe('mixing', () => {
  test.each([
    ['translate', '100px 0px', '0px 20px', '50px 10px'],
    ['translate', 'none', '100px', '50px 0px'],
    ['translate', '0px 100%', '0px 0px', '0px 50%'],
    ['scale', '0.5', 'none', '0.75 0.75'],
    ['rotate', 'none', '-90deg', '-45deg'],
    ['opacity', '0', '1', '0.5'],
    ['filter', 'blur(4px)', 'none', 'blur(2px)'],
    ['transform', 'translate(10px, 4px) scale(2, 3)', 'none', 'translate(5px, 2px) scale(1.5, 2)'],
  ])('%s from %s to %s', (prop, from, to, half) => {
    expect(mixer(prop, from, to)!(0.5)).toBe(half)
  })
  test('what is not written alike is left to the browser', () => {
    expect(mixer('translate', '10px 0px', '50% 0px')).toBeUndefined()
    expect(mixer('transform', 'matrix(1, 0, 0, 1, 5, 5)', 'none')).toBeUndefined()
    expect(mixer('filter', 'brightness(2)', 'none')).toBeUndefined()
  })
  test('a fade never overshoots', () => {
    expect(mixer('opacity', '0', '1')!(1.1)).toBe('1')
  })
})

describe.runIf(WEBKIT)("in Safari's engine", () => {
  const { easing } = springEasing({ damping: 0.6, response: 0.4 })
  const at = (el: Element, time: number, run: Animation) => {
    run.currentTime = time
    const { translate, scale, opacity } = getComputedStyle(el)
    return [...translate.split(' '), ...scale.split(' '), opacity].map(
      (n) => Number.parseFloat(n) || 0,
    )
  }
  test.each([
    [
      'both ends said',
      [
        { translate: '200px 0px', scale: '0.5' },
        { translate: '0px 0px', scale: '1' },
      ],
    ],
    ['its own look as the end', [{ translate: '200px 0px', opacity: 0 }, {}]],
    ['one frame, at the end', [{ translate: '200px 0px', offset: 1 }]],
  ])('%s: the same look all the way', async (_, frames) => {
    await smoothSprings()
    const timing = { duration: 1000, easing, fill: 'both' as const }
    const [a, b] = [box('opacity: 0.8'), box('opacity: 0.8')]
    const plain = a.animate(frames, timing)
    const run = smooth(b.animate(frames, timing))
    plain.pause()
    run.pause()
    await Promise.resolve()
    expect(run.effect!.getTiming().easing).toBe('linear')
    for (const time of [0, 90, 210, 333, 500, 800, 999]) {
      const [want, got] = [at(a, time, plain), at(b, time, run)]
      got.forEach((n, i) => expect(Math.abs(n - want[i]!)).toBeLessThan(0.1))
      const eased = plain.effect!.getComputedTiming().progress!
      expect(Math.abs(easedProgress(run) - eased)).toBeLessThan(0.002)
    }
  })

  test('added onto another run, what it leaves out adds nothing', async () => {
    await smoothSprings()
    const el = box('translate: 40px 0px')
    const run = el.animate([{}, { translate: '0px 100px' }], {
      duration: 1000,
      easing,
      fill: 'both',
      composite: 'add',
    })
    run.pause()
    smooth(run)
    await Promise.resolve()
    expect(run.effect!.getTiming().easing).toBe('linear')
    expect(getComputedStyle(el).translate).toBe('40px')
  })

  test('a CSS transition on a spring plays its points, and still turns back from where it is', async () => {
    await smoothSprings()
    const el = box(`transition: translate 400ms ${easing}`)
    void el.offsetWidth
    el.style.translate = '200px'
    await expect
      .poll(() => el.getAnimations()[0]?.effect?.getTiming().easing, { interval: 5 })
      .toBe('linear')
    await new Promise((go) => setTimeout(go, 60))
    const from = Number.parseFloat(getComputedStyle(el).translate)
    el.style.translate = ''
    const after = Number.parseFloat(getComputedStyle(el).translate)
    expect(Math.abs(after - from)).toBeLessThan(25)
    await Promise.all(el.getAnimations().map((run) => run.finished))
    expect(getComputedStyle(el).translate).toBe('none')
  })

  test('a wipe leaves its own styles as they were', () => {
    const el = box('opacity: 0.4; transition: scale 1s')
    const before = el.style.cssText
    wipe([[el, { opacity: 0, scale: '0.6' }]])
    expect(el.style.cssText).toBe(before)
    expect(el.getAnimations()).toHaveLength(0)
  })

  // Safari draws a move added onto `translate: none` at twice its distance.
  describe('a move added onto the element', () => {
    const slide = (el: Element, duration = 60) =>
      smooth(
        el.animate([{ translate: '0px 100px' }, { translate: '0px 0px' }], {
          duration,
          easing,
          composite: 'add',
        }),
      )
    const base = (el: Element) => {
      const runs = el.getAnimations().map((run) => [run, run.effect] as const)
      for (const [run] of runs) run.effect = null
      const { translate } = getComputedStyle(el)
      for (const [run, effect] of runs) run.effect = effect
      return translate
    }
    test('has a place under it while it runs, and none after', async () => {
      await smoothSprings()
      const el = box()
      const runs = [slide(el), slide(el, 120)]
      await Promise.resolve()
      expect(base(el)).not.toBe('none')
      await runs[0]!.finished
      expect(base(el)).not.toBe('none')
      await runs[1]!.finished
      await expect.poll(() => getComputedStyle(el).translate).toBe('none')
      expect(el.getAttributeNames()).toEqual(['style'])
    })
    test("the element's own offset wins", async () => {
      await smoothSprings()
      const el = box('translate: 0 10px')
      slide(el)
      await Promise.resolve()
      expect(base(el)).toBe('0px 10px')
    })
    test('a transition under it is not started over, and hands over as it ends', async () => {
      await smoothSprings()
      const el = box('translate: 50px 0px')
      void getComputedStyle(el).translate
      el.style.transition = 'translate 50ms'
      el.style.translate = ''
      const [enter] = el.getAnimations()
      const run = slide(el, 300)
      await Promise.resolve()
      expect(el.hasAttribute('data-ui-added')).toBe(false)
      await enter!.finished
      await expect.poll(() => el.hasAttribute('data-ui-added')).toBe(true)
      run.cancel()
      await expect.poll(() => el.hasAttribute('data-ui-added')).toBe(false)
    })
  })
})

// Rows making room for a drag in Safari: played by the compositor, on createSpring's physics.
describe('a moving row', () => {
  const config = { damping: 1, response: 0.3 }
  const css = (value: number) => (value ? `0 ${value}px` : '')
  const y = (el: HTMLElement) =>
    Number.parseFloat(getComputedStyle(el).translate.split(' ')[1] ?? '0')
  const seek = (el: HTMLElement, ms: number) => {
    const [run] = el.getAnimations()
    run!.pause()
    run!.currentTime = SHOWN_IN + ms
  }
  const frame = () => new Promise(requestAnimationFrame)

  test('is where the spring is, all the way', async () => {
    const el = box()
    createMoveSpring(el, config, css).set(100)
    expect(el.style.translate).toBe('0px 100px')
    for (const ms of [0, 40, 100, 200, 400]) {
      seek(el, ms)
      const { value } = stepSpring({ value: 0, velocity: 0 }, 100, ms / 1000, 1, 0.3)
      expect(y(el)).toBeCloseTo(value, 0)
    }
  })
  // Only Safari plays rows this way.
  test.skipIf(server.browser === 'firefox')(
    'turns around mid-way from where it shows, with its speed',
    async () => {
      const el = box()
      const spring = createMoveSpring(el, config, css)
      spring.set(100)
      for (let i = 0; i < 6; i++) await frame()
      const { value, velocity } = spring
      expect(value).toBeGreaterThan(0)
      expect(velocity).toBeGreaterThan(0)
      expect(Math.abs(y(el) - value)).toBeLessThan(2)
      spring.set(0)
      expect(el.getAnimations()).toHaveLength(1)
      expect(Math.abs(y(el) - value)).toBeLessThan(2)
      // Still on its way out for a moment: a spring keeps its speed.
      seek(el, 16)
      expect(y(el)).toBeGreaterThan(value)
    },
  )
  test('ends at rest, and a jump or a take-over leaves nothing playing', async () => {
    const el = box()
    const spring = createMoveSpring(el, config, css)
    spring.set(10)
    await el.getAnimations()[0]!.finished
    await frame()
    expect([spring.value, spring.velocity, spring.isAnimating, y(el)]).toEqual([10, 0, false, 10])
    spring.set(50)
    spring.jump(5)
    expect([spring.value, y(el), el.getAnimations().length]).toEqual([5, 5, 0])
    spring.set(50)
    el.style.translate = '0px 7px'
    spring.destroy()
    expect([y(el), el.getAnimations().length]).toEqual([7, 0])
  })
})

// Safari paints a finished, held move at its start while another part of the same element still moves.
describe.runIf(WEBKIT)('a held move beside one still going', () => {
  const kept = (el: Element) => el.getAnimations().filter((run) => run.id === 'ui-kept')
  const move = (el: Element, duration = 40) =>
    smooth(el.animate({ translate: ['0px', '80px'] }, { duration, fill: 'forwards' }))
  const pulse = (el: Element) =>
    smooth(el.animate({ scale: ['1', '0.8'] }, { duration: 100, iterations: Infinity }))

  test('is kept painted until the other ends, and adds nothing', async () => {
    await smoothSprings()
    const el = box()
    const held = move(el)
    const loop = pulse(el)
    await held.finished
    await Promise.resolve()
    expect(kept(el)).toHaveLength(1)
    expect(held.playState).toBe('finished')
    expect(getComputedStyle(el).translate).toMatch(/^80px/)
    // Whoever holds it lets go as before, at once.
    held.cancel()
    expect(Number.parseFloat(getComputedStyle(el).translate) || 0).toBe(0)
    loop.cancel()
    await expect.poll(() => kept(el)).toHaveLength(0)
  })
  test('by a run already under way as it ends: Safari shows a new one a frame or two late', async () => {
    await smoothSprings()
    const el = box()
    const held = move(el, 200)
    const longer = smooth(el.animate({ scale: ['1', '0.8'] }, { duration: 400, fill: 'forwards' }))
    await new Promise((go) => setTimeout(go, 100))
    const [keep] = kept(el)
    expect([keep?.playState, keep?.pending, held.playState]).toEqual(['running', false, 'running'])
    await held.finished
    expect(kept(el)).toEqual([keep])
    await longer.finished
    await expect.poll(() => kept(el)).toHaveLength(0)
    expect(getComputedStyle(el).translate).toMatch(/^80px/)
  })
  test('nothing extra once one of the two is called off', async () => {
    await smoothSprings()
    const el = box()
    const other = pulse(el)
    move(el, 400)
    await Promise.resolve()
    expect(kept(el)).toHaveLength(1)
    other.cancel()
    await expect.poll(() => kept(el), { timeout: 200 }).toHaveLength(0)
  })
  test('nothing extra for moves that end together', async () => {
    await smoothSprings()
    const el = box()
    move(el, 100)
    smooth(el.animate({ scale: ['1', '0.8'] }, { duration: 100, fill: 'forwards' }))
    await new Promise(requestAnimationFrame)
    expect(kept(el)).toHaveLength(0)
  })
  test('so is one held before the other starts', async () => {
    await smoothSprings()
    const el = box()
    await move(el).finished
    expect(kept(el)).toHaveLength(0)
    const loop = pulse(el)
    await expect.poll(() => kept(el)).toHaveLength(1)
    loop.cancel()
    await expect.poll(() => kept(el)).toHaveLength(0)
  })
  test('nothing extra for a move alone, or beside a fade', async () => {
    await smoothSprings()
    const el = box()
    const held = move(el)
    smooth(el.animate({ opacity: [1, 0.5] }, { duration: 200 }))
    await held.finished
    await new Promise(requestAnimationFrame)
    expect(kept(el)).toHaveLength(0)
  })
})
