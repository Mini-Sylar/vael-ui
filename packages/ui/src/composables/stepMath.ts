// Stepped values without float drift, shared by InputNumber, Slider, Knob and Dial.

/** @internal Digits after the point in `n`'s shortest form, exponent included (1e-7 → 7). */
export function decimalsOf(n: number): number {
  if (Number.isInteger(n)) return 0
  const [digits, exponent] = Math.abs(n).toString().split('e')
  return Math.max(0, (digits!.split('.')[1] ?? '').length - Number(exponent ?? 0))
}

function roundTo(n: number, decimals: number): number {
  return Number(n.toFixed(Math.min(decimals, 100)))
}

/** @internal `raw` on the nearest step from `origin`, as exact as `origin` and `step` are (0.25 + 0.5k). */
export function snapToStep(raw: number, origin: number, step: number): number {
  const snapped = Math.round((raw - origin) / step) * step + origin
  return roundTo(snapped, Math.max(decimalsOf(step), decimalsOf(origin)))
}

/** @internal `value` moved by `steps` steps, as exact as `value` and `step` are (0.25 + 0.1 → 0.35). */
export function stepFrom(value: number, steps: number, step: number): number {
  return roundTo(value + steps * step, Math.max(decimalsOf(step), decimalsOf(value)))
}
