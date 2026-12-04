// One spring step, apart from useSpringValue so the spring compiler (springEasing) and the motion
// engines can use the physics without pulling in the composable.
export interface SpringState {
  value: number
  velocity: number
}

export const DEFAULT_DAMPING = 1
export const DEFAULT_RESPONSE = 0.35

/**
 * Advances a spring by `dt` seconds, exactly: the closed-form damped oscillator (Apple's damping
 * ratio and response), so a step of any size lands where the spring is. Pure, so the physics is
 * testable with plain numbers instead of through rAF timing (same reasoning as `dockFalloff` and
 * `resolveSwipeCommit`).
 */
export function stepSpring(
  state: SpringState,
  target: number,
  dt: number,
  damping: number = DEFAULT_DAMPING,
  response: number = DEFAULT_RESPONSE,
): SpringState {
  if (dt <= 0) return { value: state.value, velocity: state.velocity }
  // A zero or invalid spring would never settle; it arrives at once instead.
  if (!(response > 0) || !(damping >= 0)) return { value: target, velocity: 0 }
  const omega = (2 * Math.PI) / response
  const a = damping * omega
  const k = omega * Math.sqrt(Math.abs(damping * damping - 1))
  const x0 = state.value - target
  const v0 = state.velocity
  // e^(−at)·C(t) and e^(−at)·S(t), where C and S solve the undamped part (S' = C, C' = ±k²S).
  let c = Math.exp(-a * dt)
  let s: number
  if (damping > 1) {
    // Over-damped: cosh and sinh, as two decays so neither overflows.
    const slow = Math.exp((k - a) * dt)
    const fast = Math.exp(-(k + a) * dt)
    c = (slow + fast) / 2
    s = (slow - fast) / 2 / k
  } else {
    // Under-damped, it rings at k as it decays; critically damped (k = 0), C = 1 and S = t.
    s = k ? (c * Math.sin(k * dt)) / k : c * dt
    c *= Math.cos(k * dt)
  }
  return {
    value: target + x0 * c + (v0 + a * x0) * s,
    velocity: v0 * c - (omega * omega * x0 + a * v0) * s,
  }
}
