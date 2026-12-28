// Desktop Safari has touch events but won't let a page build them. Stand-ins, so the touch tests
// run in Safari's engine too. Import for the effect.
const constructible = (() => {
  try {
    new Touch({ identifier: 0, target: document.body })
    return true
  } catch {
    return false
  }
})()

if (!constructible) {
  class StandInTouch {
    constructor(init: TouchInit) {
      Object.assign(this, init)
    }
  }
  class StandInTouchEvent extends UIEvent {
    touches: Touch[]
    targetTouches: Touch[]
    changedTouches: Touch[]
    constructor(type: string, init: TouchEventInit = {}) {
      super(type, init)
      this.touches = init.touches ?? []
      this.targetTouches = init.targetTouches ?? []
      this.changedTouches = init.changedTouches ?? []
    }
  }
  Object.assign(globalThis, { Touch: StandInTouch, TouchEvent: StandInTouchEvent })
}
