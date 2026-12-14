// Button's loading choreography, after the render. Loaded only by a Button with `loading`, at setup.
// No imports: a chunk with none loads without a preload list.

/** What the Button read before the update: its width, the label's text and where the movers sat. */
export interface LoadingBefore {
  width: number
  text: string | null | undefined
  /** The content (its last child is the label), then the trailing icon. */
  movers: (HTMLElement | null)[]
  lefts: (number | undefined)[]
}

export interface ButtonLoading {
  settle: (root: HTMLElement, now: boolean, before: LoadingBefore) => void
  dispose: () => void
}

export function createButtonLoading(o: {
  /** Motion off on the Button or its provider, or reduced by the user. */
  motionOff: () => boolean
  inline: () => boolean
  part: (selector: string) => HTMLElement | null
}): ButtonLoading {
  let leaveTimer: ReturnType<typeof setTimeout> | undefined
  // The button eases to its new width as one change, a changed label clears from a short blur, and
  // a leaving spinner spins on until it has faded.
  function settle(root: HTMLElement, now: boolean, { width, text, movers, lefts }: LoadingBefore) {
    const style = getComputedStyle(root)
    // In ms, whichever unit it's written in: a minified stylesheet writes 160ms as .16s.
    const raw = style.getPropertyValue('--ui-duration-press').trim()
    const value = Number.parseFloat(raw)
    const ms = Number.isFinite(value) ? (raw.endsWith('ms') ? value : value * 1000) : 160
    clearTimeout(leaveTimer)
    root.toggleAttribute('data-loader-leaving', !now)
    if (!now) leaveTimer = setTimeout(() => root.removeAttribute('data-loader-leaving'), ms)
    if (o.motionOff()) return
    const easing = style.getPropertyValue('--ui-ease-out').trim() || 'ease-out'
    let after = root.getBoundingClientRect().width
    // An AnimatedText inside eases to its new width itself: aim for where it's going, not where it is.
    for (const sizing of root.querySelectorAll<HTMLElement>('[data-sizing]')) {
      const target = Number.parseFloat(sizing.style.inlineSize)
      if (Number.isFinite(target)) after += target - sizing.getBoundingClientRect().width
    }
    if (Math.abs(after - width) >= 0.5) {
      // Its own width property, whatever its box-sizing.
      const edges =
        style.boxSizing === 'border-box'
          ? 0
          : ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce(
              (sum, key) => sum + (Number.parseFloat(style[key as 'paddingLeft']) || 0),
              0,
            )
      // The label keeps its line through too-narrow widths; growing, what isn't shown is clipped.
      const hold = { whiteSpace: 'nowrap', ...(after > width ? { overflow: 'hidden' } : {}) }
      root.animate(
        [
          { width: `${width - edges}px`, ...hold },
          { width: `${after - edges}px`, ...hold },
        ],
        { duration: ms, easing },
      )
    }
    if (!o.inline()) return
    movers.forEach((mover, i) => {
      const from = lefts[i]
      if (!mover?.isConnected || from === undefined) return
      const dx = from - mover.getBoundingClientRect().left
      if (Math.abs(dx) < 0.5) return
      const slide = { translate: [`${dx}px 0`, '0 0'] }
      mover.animate(slide, { duration: ms, easing })
      // A leaving spinner sits just before the label: it moves with it while it fades.
      const spinner = o.part(':scope > .ui-button-loader')?.firstElementChild
      if (!now && i === 0 && spinner instanceof HTMLElement)
        spinner.animate(slide, { duration: ms, easing })
    })
    const content = movers[0]
    if (content?.isConnected && content.lastElementChild?.textContent !== text)
      content.animate(
        { filter: ['blur(2px)', 'blur(0px)'], opacity: [0.7, 1] },
        { duration: 200, easing: 'ease' },
      )
  }
  return { settle, dispose: () => clearTimeout(leaveTimer) }
}
