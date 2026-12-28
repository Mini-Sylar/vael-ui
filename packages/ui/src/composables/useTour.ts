import {
  computed,
  nextTick,
  shallowRef,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import type { Side } from '@floating-ui/dom'
import type { Align } from './useFloatingPosition'
import { resolveDOMTarget, type DOMTarget } from './dom'

export interface TourStep {
  /** What the step points at: an element, a component's ref, or a selector. `null` centres the callout. */
  target: DOMTarget
  /** Steps sharing a group cluster together (for a "Section 2 of 3" progress UI), in first-seen order, even when they aren't adjacent in `steps`. */
  group?: string
  title?: string
  description?: string
  side?: Side
  align?: Align
  /** Space between the target and the callout, in pixels. Unset, 8, or clear of a wider spotlight. */
  sideOffset?: number
  alignOffset?: number
  spotlightPadding?: number
  spotlightRadius?: number
  /** When true, the target also goes inert like the rest of the page — a "look, don't touch" step. Default false: the target stays clickable. */
  disableInteraction?: boolean
  /**
   * Runs before this step's target is resolved and spotlighted — the place to open whatever
   * `target` lives behind (a drawer, an accordion panel, a route change) so it actually exists
   * in the DOM by the time Tour goes looking for it. Awaited: `target` isn't resolved until it
   * settles, so an `await nextTick()` (or whatever signal the opened thing provides) is enough
   * to guarantee the DOM has caught up.
   */
  onBeforeEnter?: () => void | Promise<void>
}

export interface TourGroup<T extends TourStep = TourStep> {
  group: string | undefined
  steps: T[]
}

/** How a step change happened — `next()`/`prev()` clicked, jumped via `goTo`/`goToGroup`, or the tour just opened onto its first step. */
export type TourNavigationReason = 'open' | 'next' | 'prev' | 'goto' | 'group'

export interface TourStepChangeDetails<T extends TourStep = TourStep> {
  index: number
  step: T
  reason: TourNavigationReason
  previousIndex: number
  previousStep: T | undefined
  id: string | undefined
}

export interface TourEndDetails<T extends TourStep = TourStep> {
  index: number
  step: T
  id: string | undefined
}

export interface UseTourOptions<T extends TourStep = TourStep> {
  /** Identifies this tour instance. Not used internally — threaded through to callback details and available for a consumer's own analytics/persistence keying once they have more than one tour on a page. */
  id?: string
  steps: MaybeRefOrGetter<readonly T[]>
  onStepChange?: (details: TourStepChangeDetails<T>) => void
  onSkip?: (details: TourEndDetails<T>) => void
  onFinish?: (details: TourEndDetails<T>) => void
  /** How finishing and skipping close the tour. Defaults to `open.value = false`. */
  close?: () => void
}

export interface UseTourReturn<T extends TourStep = TourStep> {
  id: string | undefined
  currentIndex: Ref<number>
  currentStep: ComputedRef<T | undefined>
  currentGroup: ComputedRef<string | undefined>
  groups: ComputedRef<TourGroup<T>[]>
  total: ComputedRef<number>
  isFirst: ComputedRef<boolean>
  isLast: ComputedRef<boolean>
  /** True while a step's `onBeforeEnter` is pending — the previous step stays visible until it settles. */
  isTransitioning: Ref<boolean>
  /** True while the tour works out its first step on opening; nothing shows until it's found. */
  isStarting: Ref<boolean>
  next: () => Promise<void>
  prev: () => Promise<void>
  skip: () => void
  goTo: (index: number) => Promise<void>
  goToGroup: (group: string) => Promise<void>
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const shows = (target: DOMTarget) => {
  if (target === null) return true
  const el = resolveDOMTarget(target)
  if (!el?.isConnected) return false
  const box = el.getBoundingClientRect()
  return box.width > 0 || box.height > 0
}
// A step's target is on the page with a size. One still drawing in gets about a second.
async function targetShows(target: DOMTarget, wait: boolean): Promise<boolean> {
  if (typeof window === 'undefined') return true
  for (let frames = 0; !shows(target); frames++) {
    if (!wait || frames >= 60) return false
    await frame()
  }
  return true
}

export function useTour<T extends TourStep = TourStep>(
  open: Ref<boolean>,
  options: UseTourOptions<T>,
): UseTourReturn<T> {
  const close = options.close ?? (() => (open.value = false))
  const currentIndex = shallowRef(0)
  const isTransitioning = shallowRef(false)
  // One that starts open shows nothing until its first step is found, as one opened later.
  const isStarting = shallowRef(open.value)

  const steps = computed(() => toValue(options.steps) ?? [])
  const total = computed(() => steps.value.length)
  const currentStep = computed(() => steps.value[currentIndex.value])
  const currentGroup = computed(() => currentStep.value?.group)
  const isFirst = computed(() => currentIndex.value <= 0)
  const isLast = computed(() => currentIndex.value >= total.value - 1)

  const groups = computed<TourGroup<T>[]>(() => {
    const list: TourGroup<T>[] = []
    for (const step of steps.value) {
      let bucket = list.find((g) => g.group === step.group)
      if (!bucket) {
        bucket = { group: step.group, steps: [] }
        list.push(bucket)
      }
      bucket.steps.push(step)
    }
    return list
  })

  // Not reentrant: a step change already in flight (awaiting onBeforeEnter) ignores further
  // calls rather than racing two target resolutions against each other. A step whose target
  // isn't on the page is passed over, in the direction of travel.
  async function goTo(index: number, reason: TourNavigationReason = 'goto') {
    if (isTransitioning.value) return
    if (index < 0 || index >= total.value) return
    const previousIndex = currentIndex.value
    const previousStep = currentStep.value
    const direction = reason === 'prev' ? -1 : 1
    let landed: number | undefined
    isTransitioning.value = true
    if (reason === 'open') isStarting.value = true
    try {
      let wait = true
      for (let i = index; i >= 0 && i < total.value; i += direction) {
        await steps.value[i]!.onBeforeEnter?.()
        if (await targetShows(steps.value[i]!.target, wait)) {
          landed = i
          break
        }
        // The page has had its moment: the rest are checked as they are.
        wait = false
      }
    } finally {
      isTransitioning.value = false
    }
    // A tour that never showed closes quietly, before it's shown.
    if (landed === undefined && reason === 'open' && open.value) open.value = false
    isStarting.value = false
    if (!open.value) return
    if (landed === undefined) {
      // Past the last step there is: it's done.
      if (reason === 'next' && previousStep) {
        options.onFinish?.({ index: previousIndex, step: previousStep, id: options.id })
        close()
      }
      return
    }
    currentIndex.value = landed
    const step = steps.value[landed]!
    options.onStepChange?.({
      index: landed,
      step,
      reason,
      previousIndex,
      previousStep,
      id: options.id,
    })
  }

  async function goToGroup(group: string) {
    const index = steps.value.findIndex((step) => step.group === group)
    if (index !== -1) await goTo(index, 'group')
  }

  // Reset to the first step whenever the tour (re)opens, so re-running a finished tour starts over.
  function start() {
    // No steps yet: open, with nothing to find.
    if (open.value && total.value) void goTo(0, 'open')
    else isStarting.value = false
  }
  watch(open, start)
  // Once mounted, so `onBeforeEnter` finds the page. Never on the server.
  if (open.value && typeof window !== 'undefined') void nextTick(start)

  async function next() {
    if (isLast.value) {
      const step = currentStep.value
      if (step) options.onFinish?.({ index: currentIndex.value, step, id: options.id })
      close()
      return
    }
    await goTo(currentIndex.value + 1, 'next')
  }

  async function prev() {
    if (isFirst.value) return
    await goTo(currentIndex.value - 1, 'prev')
  }

  function skip() {
    const step = currentStep.value
    if (step) options.onSkip?.({ index: currentIndex.value, step, id: options.id })
    close()
  }

  return {
    id: options.id,
    currentIndex,
    currentStep,
    currentGroup,
    groups,
    total,
    isFirst,
    isLast,
    isTransitioning,
    isStarting,
    next,
    prev,
    skip,
    goTo,
    goToGroup,
  }
}
