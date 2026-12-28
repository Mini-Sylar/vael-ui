/**
 * In a run's last millisecond Safari tells scripts where its first frame was, on any page. It isn't
 * drawn there: a test that reads every frame leaves that one out.
 */
export const inLastMoment = (el: Element): boolean =>
  el.getAnimations().some((run) => {
    const end = Number(run.effect?.getComputedTiming().endTime)
    return run.playState === 'running' && end - Number(run.currentTime) <= 1
  })
