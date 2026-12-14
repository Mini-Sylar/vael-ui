// @env browser
// Colour maths on what the browser resolved: read through a 1×1 canvas, so any CSS colour works.

let pixel: CanvasRenderingContext2D | null = null

/** A colour's [r, g, b, a] in 0–255; zeros while prerendering, where there's no canvas. */
export function channels(colour: string): number[] {
  if (typeof document === 'undefined') return [0, 0, 0, 0]
  pixel ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!pixel || !colour) return [0, 0, 0, 0]
  pixel.clearRect(0, 0, 1, 1)
  pixel.fillStyle = colour
  pixel.fillRect(0, 0, 1, 1)
  return [...pixel.getImageData(0, 0, 1, 1).data]
}

/** WCAG relative luminance. */
export function luminance([r, g, b]: number[]): number {
  return [r!, g!, b!]
    .map((c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0)
}

/** WCAG contrast ratio of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(channels(a)), luminance(channels(b))]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** A colour as `#rrggbb`, its alpha dropped. */
export function toHex(colour: string): string {
  const [r, g, b] = channels(colour)
  return `#${[r, g, b].map((c) => c!.toString(16).padStart(2, '0')).join('')}`
}

/** Whether the browser reads a value as a colour on its own (no `var()`). */
export const isColour = (value: string): boolean =>
  typeof CSS !== 'undefined' && !value.includes('var(') && CSS.supports('color', value)
