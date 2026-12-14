import type { DialogMotion } from 'vael-ui'

// The genie: the window's bottom pinches toward its taskbar button, then it pours down into it.
// A clip-path funnel and a shrink toward the button, on the compositor-friendly side of a warp.
const DURATION = 520
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'

function frames(panel: HTMLElement, target: HTMLElement | undefined): Keyframe[] | null {
  if (!target) return null
  const p = panel.getBoundingClientRect()
  const t = target.getBoundingClientRect()
  if (!p.width || !p.height || !t.width) return null
  const w = p.width
  const h = p.height
  // The button, in the window's own coordinates.
  const x0 = t.left - p.left
  const x1 = t.right - p.left
  const box = (pts: [number, number][]) =>
    `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`
  const full = box([
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ])
  // Halfway: the top keeps its width, the bottom has narrowed onto the button's span.
  const funnel = box([
    [0, 0],
    [w, 0],
    [x1, h],
    [x0, h],
  ])
  // Then the top narrows too while the whole window slides and shrinks into the button.
  const neck = box([
    [x0 * 0.55, 0],
    [w - (w - x1) * 0.55, 0],
    [x1, h],
    [x0, h],
  ])
  const into = `translate(${t.left - p.left}px, ${t.top - p.top}px) scale(${t.width / w}, ${t.height / h})`
  return [
    { clipPath: full, transform: 'none', opacity: 1, offset: 0 },
    { clipPath: funnel, transform: 'none', opacity: 1, offset: 0.4 },
    {
      clipPath: neck,
      transform: `translateY(${(t.top - p.top) * 0.45}px) scaleY(0.75)`,
      opacity: 1,
      offset: 0.7,
    },
    { clipPath: full, transform: into, opacity: 0.2, offset: 1 },
  ]
}

/** Dialog motion that minimizes into `target` with a genie and restores out of it the same way. */
export function genie(target: () => HTMLElement | undefined): DialogMotion {
  const play = (panel: HTMLElement, direction: PlaybackDirection) => {
    const keys = frames(panel, target())
    if (!keys) return
    panel.style.transformOrigin = '0 0'
    const run = panel.animate(keys, { duration: DURATION, easing: EASE, direction, fill: 'both' })
    // Leaves nothing behind once it's done: the window keeps its own transform and clip.
    void run.finished.then(
      () => {
        panel.style.transformOrigin = ''
        if (direction === 'reverse') run.cancel()
      },
      () => {},
    )
    return run
  }
  return {
    resize: false,
    enter: ({ panel }) => play(panel, 'reverse'),
    leave: ({ panel }) => play(panel, 'normal'),
  }
}
