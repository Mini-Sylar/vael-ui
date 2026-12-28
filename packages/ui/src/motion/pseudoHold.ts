// Where a pseudo-element's motion ends is held by a rule of ours, the way commitStyles() holds an
// element's inline. Chrome drops a run on a pseudo-element whenever the pseudo-element is made
// again (its element hidden and shown, moved, or animated before it was in the page), so a run's
// fill can't hold it. Runs still play over the rule: animations beat every author rule.
import { cssName } from './values'

let sheet: CSSStyleSheet | undefined
let count = 0
const ids = new WeakMap<Element, string>()
const rules = new Map<string, CSSStyleRule>()
// An element that's gone takes its rules with it.
const gone =
  typeof FinalizationRegistry === 'undefined'
    ? undefined
    : new FinalizationRegistry<string>((id) => {
        for (const pseudo of ['::before', '::after']) drop(id + pseudo)
      })

const kebab = (key: string) => (key.startsWith('--') ? key : cssName(key))
const META = new Set(['offset', 'easing', 'composite', 'computedOffset'])

function drop(key: string) {
  const rule = rules.get(key)
  if (!rule || !sheet) return
  const at = Array.prototype.indexOf.call(sheet.cssRules, rule)
  if (at !== -1) sheet.deleteRule(at)
  rules.delete(key)
}

function ruleOf(el: Element, pseudo: string, make: boolean): CSSStyleRule | undefined {
  let id = ids.get(el)
  if (!id) {
    if (!make) return
    id = String(++count)
    ids.set(el, id)
    el.setAttribute('data-ui-pseudo', id)
    gone?.register(el, id)
  }
  let rule = rules.get(id + pseudo)
  if (!rule && make) {
    if (!sheet) {
      sheet = new CSSStyleSheet()
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    }
    // Two `:not(#\#)` weigh as two ids: it beats your rules for the pseudo-element, as inline would.
    const at = sheet.insertRule(
      `[data-ui-pseudo='${id}']:not(#\\#):not(#\\#)${pseudo} {}`,
      sheet.cssRules.length,
    )
    rule = sheet.cssRules[at] as CSSStyleRule
    rules.set(id + pseudo, rule)
  }
  return rule
}

/** Holds these values on the pseudo-element until they're let go. */
export function holdPseudo(el: Element, pseudo: string, frame: Keyframe): void {
  const entries = Object.entries(frame).filter(([key, v]) => !META.has(key) && v != null)
  if (!entries.length) return
  const rule = ruleOf(el, pseudo, true)!
  for (const [key, value] of entries) rule.style.setProperty(kebab(key), String(value))
}

/** Lets these values go (all of them without `keys`): the pseudo-element's own CSS shows again. */
export function releasePseudo(el: Element, pseudo: string, keys?: Iterable<string>): void {
  const rule = ruleOf(el, pseudo, false)
  if (!rule) return
  if (keys) for (const key of keys) rule.style.removeProperty(kebab(key))
  if (!keys || !rule.style.length) drop(ids.get(el)! + pseudo)
}

/** Where a finished run ends: its last keyframe, or its first if it ended going back. */
export function endOf(run: Animation): Keyframe {
  const effect = run.effect as KeyframeEffect | null
  if (!effect) return {}
  const frames = effect.getKeyframes()
  const back = effect.getComputedTiming().progress === 0
  const frame = (back ? frames[0] : frames.at(-1)) ?? {}
  return Object.fromEntries(Object.entries(frame).filter(([key]) => !META.has(key))) as Keyframe
}

/**
 * Once every run on the pseudo-element has finished: their ends go into the rule, later runs
 * winning, and the runs go. One still running (a loop) keeps them all.
 */
export function restPseudo(el: Element, pseudo: string, runs: Animation[]): void {
  const live = runs.filter((run) => run.playState !== 'idle')
  if (!live.length || live.some((run) => run.playState !== 'finished')) return
  const ends: Keyframe = Object.assign({}, ...live.map(endOf))
  // One adds onto another (x and y timed apart): where they stand together.
  if (live.some((run) => (run.effect as KeyframeEffect).composite === 'add'))
    ends.translate = getComputedStyle(el, pseudo).translate
  holdPseudo(el, pseudo, ends)
  for (const run of live) run.cancel()
}

/**
 * Scrubs keyframes on a pseudo-element: they play, paused, on a hidden element of ours, and what
 * that shows at each point goes into the rule.
 */
export function scrubPseudo(el: Element, pseudo: string) {
  const stand = document.createElement('div')
  // No box, as with `none`, but Safari doesn't animate `none`.
  stand.style.display = 'contents'
  stand.setAttribute('aria-hidden', 'true')
  document.body.append(stand)
  const runs: Animation[] = []
  const keys = new Set<string>()
  return {
    add(frames: Keyframe[], composite?: CompositeOperation) {
      for (const frame of frames)
        for (const key of Object.keys(frame)) if (!META.has(key)) keys.add(key)
      const run = stand.animate(frames, {
        duration: 1000,
        fill: 'both',
        easing: 'linear',
        composite,
      })
      run.pause()
      runs.push(run)
      return run
    },
    seek(at: number) {
      for (const run of runs) run.currentTime = at * 1000
      const style = getComputedStyle(stand)
      const frame: Keyframe = {}
      for (const key of keys) frame[key] = style.getPropertyValue(kebab(key))
      holdPseudo(el, pseudo, frame)
    },
    stop() {
      for (const run of runs) run.cancel()
      stand.remove()
      releasePseudo(el, pseudo, keys)
    },
  }
}
